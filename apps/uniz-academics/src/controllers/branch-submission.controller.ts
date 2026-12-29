import { Response } from "express";
import { resolveHodBranch, sanitizeLog } from "@uniz/shared";
import prisma from "../utils/prisma.util";
import { AuthenticatedRequest } from "../middlewares/auth.middleware";
import {
  BRANCH_KEYS,
  branchKey,
  isBranchKey,
  profileBranchSpellings,
  sameBranch,
} from "../utils/branch.util";
import {
  SubmissionAction,
  SubmissionStatus,
  nextSubmissionStatus,
} from "../utils/submission-workflow";
import { buildBranchTemplate, parseBranchWorkbook } from "../services/branch-template.service";
import {
  CatalogConflict,
  CatalogEntry,
  catalogCode,
  findCatalogConflicts,
  registrationBranchWhere,
  removeUnusedUploads,
  saveToCatalog,
} from "../services/catalog.service";
import { postNotice, sendPush } from "../utils/notify.util";

const REVIEWERS = ["dean", "coe", "webadmin"];

class Refusal extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

function roleOf(req: AuthenticatedRequest): string {
  return String(req.user?.role || "");
}

/** The branches this caller may see. HODs get exactly their own. */
function visibleBranches(req: AuthenticatedRequest): readonly string[] {
  const role = roleOf(req);
  if (REVIEWERS.includes(role)) return BRANCH_KEYS;
  if (role === "hod") {
    const own = branchKey(resolveHodBranch(req.user as any));
    if (isBranchKey(own)) return [own];
    throw new Refusal(403, "Your account has no engineering branch. Ask webadmin to set your department.");
  }
  throw new Refusal(403, "Not authorized");
}

function requireBranch(req: AuthenticatedRequest): string {
  const branch = branchKey(req.params.branch);
  if (!isBranchKey(branch)) throw new Refusal(400, "Unknown branch.");
  if (!visibleBranches(req).includes(branch)) {
    throw new Refusal(403, "You can only work on your own branch.");
  }
  return branch;
}

async function requireOpenableSemester(id: string) {
  const semester = await prisma.academicSemester.findUnique({ where: { id } });
  if (!semester) throw new Refusal(404, "Semester not found.");
  if (semester.status === "REGISTRATION_CLOSED") {
    throw new Refusal(409, "Registration for this semester is closed.");
  }
  return semester;
}

function handle(
  work: (req: AuthenticatedRequest, res: Response) => Promise<unknown>,
) {
  return async (req: AuthenticatedRequest, res: Response) => {
    try {
      await work(req, res);
    } catch (error: any) {
      if (error instanceof CatalogConflict) {
        return res.status(409).json({ error: error.message });
      }
      if (error instanceof Refusal) {
        return res.status(error.status).json({ error: error.message });
      }
      console.error("[branch-submission]", sanitizeLog(error?.message));
      res.status(500).json({ error: "Something went wrong. Refresh and try again." });
    }
  };
}

/** Serialises every write for one branch of one semester. */
async function lockBranch(tx: any, semesterId: string, branch: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`submission:${semesterId}:${branch}`}))`;
}

function step(action: SubmissionAction, role: string, current: SubmissionStatus | null) {
  const result = nextSubmissionStatus(action, role, current);
  if (!result.ok) throw new Refusal(result.status, result.error);
  return result.next;
}

export const listSubmissions = handle(async (req, res) => {
  const branches = visibleBranches(req);
  const semesters = await prisma.academicSemester.findMany({
    // Webadmin also keeps closed semesters here, to track who registered.
    where:
      roleOf(req) === "webadmin"
        ? {
            OR: [
              { status: { not: "REGISTRATION_CLOSED" } },
              { branchSubmissions: { some: {} } },
              { registrations: { some: {} } },
            ],
          }
        : { status: { not: "REGISTRATION_CLOSED" } },
    include: {
      branchSubmissions: true,
      branchAllocations: { select: { branch: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  res.json({
    branches,
    semesters: semesters.map((semester) => ({
      id: semester.id,
      name: semester.name,
      status: semester.status,
      registrationStart: semester.registrationStart,
      registrationEnd: semester.registrationEnd,
      submissions: branches.map((branch) => {
        const submission = semester.branchSubmissions.find((s) => s.branch === branch);
        return {
          branch,
          status: submission?.status ?? null,
          note: submission?.note ?? null,
          updatedAt: submission?.updatedAt ?? null,
          subjects: semester.branchAllocations.filter((a) => sameBranch(a.branch, branch)).length,
        };
      }),
    })),
  });
});

export const getSubmission = handle(async (req, res) => {
  const branch = requireBranch(req);
  const semesterId = String(req.params.semesterId);
  const [submission, allocations, groups] = await Promise.all([
    prisma.branchSubmission.findUnique({
      where: { semesterId_branch: { semesterId, branch } },
    }),
    prisma.branchAllocation.findMany({
      where: { semesterId, branch: { in: profileBranchSpellings(branch) } },
      include: { subject: true },
      orderBy: [{ academicYear: "asc" }, { customCode: "asc" }],
    }),
    prisma.electiveGroup.findMany({
      where: { semesterId, branch: { in: profileBranchSpellings(branch) } },
    }),
  ]);
  res.json({
    branch,
    status: submission?.status ?? null,
    note: submission?.note ?? null,
    subjects: allocations.map((a) => ({
      academicYear: a.academicYear,
      code: a.customCode || a.subject.code,
      name: a.customName || a.subject.name,
      credits: a.customCredits ?? a.subject.credits,
      subjectType: a.subjectType,
      isMandatory: a.isMandatory,
      groupCode: a.electiveGroupId || "",
      groupName: a.electiveGroupName || "",
      chooseCount: a.electiveLimit || 1,
    })),
    groups,
  });
});

export const downloadBranchTemplate = handle(async (req, res) => {
  const branch = requireBranch(req);
  const semester = await requireOpenableSemester(String(req.params.semesterId));
  const buffer = await buildBranchTemplate({
    semesterId: semester.id,
    semesterName: semester.name,
    branch,
  });
  const safe = `${branch}-${semester.id}`.replace(/[^A-Za-z0-9_-]/g, "_");
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="subjects-${safe}.xlsx"`);
  res.send(buffer);
});

/** "AY 2026-27" and E3 give batch O24. Empty when the year cannot be read. */
export function batchFor(academicYear: string | null, year: string): string {
  const start = String(academicYear || "").match(/(\d{4})/)?.[1];
  if (!start) return "";
  return `O${String(Number(start) - (Number(year.slice(1)) - 1)).slice(-2)}`;
}

export const uploadBranchSubjects = handle(async (req, res) => {
  const branch = requireBranch(req);
  const role = roleOf(req);
  const semester = await requireOpenableSemester(String(req.params.semesterId));
  const file = (req as any).file as { buffer: Buffer; originalname: string } | undefined;
  if (!file?.buffer) throw new Refusal(400, "Choose the filled Excel template.");
  if (!/\.xlsx$/i.test(file.originalname)) {
    throw new Refusal(400, "Only the .xlsx subject template is accepted.");
  }

  const parsed = await parseBranchWorkbook(file.buffer, { semesterId: semester.id, branch });
  const semSuffix = `SEM-${`${semester.name} ${semester.id}`.match(/SEM[-\s]?([12])/i)?.[1] || "1"}`;
  const entries: CatalogEntry[] = parsed.subjects.map((row) => ({
    row: row.row,
    code: row.code,
    name: row.name,
    credits: row.credits,
    department: branch,
    semester: `${row.academicYear}-${semSuffix}`,
  }));
  if (!parsed.errors.length) {
    const conflicts = await findCatalogConflicts(prisma, entries, semester.id);
    parsed.errors.push(
      ...conflicts.map((c) => ({ row: c.row, message: `Row ${c.row}: ${c.message}` })),
    );
  }

  const dryRun = req.body?.dryRun === true || req.body?.dryRun === "true";
  if (dryRun || parsed.errors.length) {
    return res.status(!dryRun && parsed.errors.length ? 400 : 200).json({
      dryRun,
      valid: parsed.errors.length === 0,
      ...(parsed.errors.length && !dryRun ? { error: "The file needs fixes before it can be saved." } : {}),
      subjects: parsed.subjects,
      groups: parsed.groups,
      errors: parsed.errors.slice(0, 200),
      errorCount: parsed.errors.length,
    });
  }

  const spellings = profileBranchSpellings(branch);

  await prisma.$transaction(
    async (tx) => {
      await lockBranch(tx, semester.id, branch);
      const existing = await tx.branchSubmission.findUnique({
        where: { semesterId_branch: { semesterId: semester.id, branch } },
      });
      const next = step("upload", role, existing?.status ?? null);

      // Never pull subjects out from under students.
      const live = await tx.branchAllocation.findMany({
        where: { semesterId: semester.id, branch: { in: spellings } },
        select: { subjectId: true, isApproved: true },
      });
      // Another branch registering for a common subject must not block this one.
      const registered = live.length
        ? await tx.registration.count({
            where: {
              semesterId: semester.id,
              subjectId: { in: live.map((a) => a.subjectId) },
              OR: registrationBranchWhere(branch),
            },
          })
        : 0;
      if (registered || (semester.status === "REGISTRATION_OPEN" && live.some((a) => a.isApproved))) {
        throw new Refusal(409, `${branch} subjects are already open to students and cannot be replaced.`);
      }

      await tx.branchAllocation.deleteMany({
        where: { semesterId: semester.id, branch: { in: spellings } },
      });
      await tx.electiveGroup.deleteMany({
        where: { semesterId: semester.id, branch: { in: spellings } },
      });

      for (const group of parsed.groups) {
        await tx.electiveGroup.create({
          data: {
            semesterId: semester.id,
            branch,
            academicYear: group.academicYear,
            groupCode: group.groupCode,
            groupName: group.groupName,
            selectionLimit: group.selectionLimit,
          },
        });
      }

      const kept = new Set<string>();
      for (const [index, row] of parsed.subjects.entries()) {
        const batch = semester.batch || batchFor(semester.academicYear || semester.name, row.academicYear);
        const subjectId = await saveToCatalog(tx, entries[index], semester.id);
        kept.add(subjectId);
        await tx.branchAllocation.create({
          data: {
            branch,
            semesterId: semester.id,
            subjectId,
            academicYear: row.academicYear,
            batch,
            customCode: row.code,
            customName: row.name,
            customCredits: Number.isInteger(row.credits) ? row.credits : null,
            subjectType: row.subjectType,
            isMandatory: row.isMandatory,
            electiveGroupId: row.groupCode,
            electiveGroupName: row.groupName,
            electiveLimit: row.chooseCount,
            status: "DEAN_PENDING",
            isApproved: false,
          },
        });
      }

      await removeUnusedUploads(
        tx,
        live.map((a) => a.subjectId).filter((id) => !kept.has(id)),
      );

      await tx.branchSubmission.upsert({
        where: { semesterId_branch: { semesterId: semester.id, branch } },
        update: { status: next, uploadedBy: req.user!.username, note: null },
        create: { semesterId: semester.id, branch, status: next, uploadedBy: req.user!.username },
      });
    },
    { timeout: 60000, maxWait: 10000 },
  );

  res.status(201).json({
    success: true,
    valid: true,
    subjects: parsed.subjects,
    groups: parsed.groups,
    errors: [],
    errorCount: 0,
  });
});

/** Move one branch a step. The row lock makes a double click or a race a no-op. */
async function move(
  req: AuthenticatedRequest,
  semesterId: string,
  branch: string,
  action: SubmissionAction,
  note: string | null = null,
) {
  return prisma.$transaction(async (tx) => {
    await lockBranch(tx, semesterId, branch);
    const submission = await tx.branchSubmission.findUnique({
      where: { semesterId_branch: { semesterId, branch } },
    });
    const next = step(action, roleOf(req), submission?.status ?? null);
    await tx.branchSubmission.update({
      where: { id: submission!.id },
      data: {
        status: next,
        note,
        ...(action === "submit" ? { submittedAt: new Date() } : {}),
      },
    });
    return next;
  });
}

export const submitToDean = handle(async (req, res) => {
  const branch = requireBranch(req);
  const semester = await requireOpenableSemester(String(req.params.semesterId));
  const status = await move(req, semester.id, branch, "submit");
  const notified = await sendPush({
    target: "dean",
    title: `${branch} subjects to review`,
    body: `${branch} sent its subjects for ${semester.name}.`,
  });
  res.json({ success: true, status, notified });
});

function requestedBranches(req: AuthenticatedRequest): string[] {
  const raw = Array.isArray(req.body?.branches) ? req.body.branches : [];
  const branches = [...new Set<string>(raw.map(branchKey))];
  if (!branches.length || branches.some((b) => !isBranchKey(b))) {
    throw new Refusal(400, "Choose at least one branch.");
  }
  return branches;
}

export const forwardSubmissions = handle(async (req, res) => {
  const role = roleOf(req);
  if (role !== "dean" && role !== "coe") {
    throw new Refusal(403, "Only the Dean or the COE can forward subjects.");
  }
  const semester = await requireOpenableSemester(String(req.params.semesterId));
  const forwarded: string[] = [];
  const skipped: Array<{ branch: string; reason: string }> = [];
  for (const branch of requestedBranches(req)) {
    try {
      await move(req, semester.id, branch, "forward");
      forwarded.push(branch);
    } catch (error) {
      if (!(error instanceof Refusal)) throw error;
      skipped.push({ branch, reason: error.message });
    }
  }
  if (!forwarded.length) throw new Refusal(409, skipped[0].reason);
  const notified = await sendPush({
    target: role === "dean" ? "coe" : "webadmin",
    title: role === "dean" ? "Subjects to review" : "Registration ready to publish",
    body: `${forwarded.join(", ")} subjects for ${semester.name} are waiting for you.`,
  });
  res.json({ success: true, forwarded, skipped, notified });
});

export const sendBackSubmission = handle(async (req, res) => {
  const branch = requireBranch(req);
  const semester = await requireOpenableSemester(String(req.params.semesterId));
  const note = String(req.body?.note || "").trim().slice(0, 500);
  if (!note) throw new Refusal(400, "Say what the HOD needs to change.");
  const status = await move(req, semester.id, branch, "send_back", note);
  // Profiles spell some branches differently (AI/ML, CE, ME).
  const pushes = await Promise.all(
    profileBranchSpellings(branch).map((spelling) =>
      sendPush({
        target: "hod",
        branch: spelling,
        title: `${branch} subjects sent back`,
        body: `${semester.name}: ${note}`,
      }),
    ),
  );
  const notified = pushes.every(Boolean);
  res.json({ success: true, status, notified });
});

export const publishSubmissions = handle(async (req, res) => {
  const role = roleOf(req);
  if (role !== "webadmin") throw new Refusal(403, "Only webadmin can publish registration.");
  const semester = await requireOpenableSemester(String(req.params.semesterId));
  if (semester.registrationEnd && semester.registrationEnd.getTime() <= Date.now()) {
    throw new Refusal(409, "The registration window has already ended. Change the dates, then publish.");
  }
  const branches = requestedBranches(req).sort();

  const audience = await prisma.$transaction(async (tx) => {
    for (const branch of branches) {
      await lockBranch(tx, semester.id, branch);
      const submission = await tx.branchSubmission.findUnique({
        where: { semesterId_branch: { semesterId: semester.id, branch } },
      });
      const next = step("publish", role, submission?.status ?? null);
      await tx.branchSubmission.update({
        where: { id: submission!.id },
        data: { status: next, publishedAt: new Date(), note: null },
      });
    }
    const where = {
      semesterId: semester.id,
      branch: { in: branches.flatMap(profileBranchSpellings) },
    };
    await tx.branchAllocation.updateMany({ where, data: { status: "APPROVED", isApproved: true } });
    await tx.academicSemester.update({
      where: { id: semester.id },
      data: { status: "REGISTRATION_OPEN" },
    });
    return tx.branchAllocation.findMany({
      where,
      select: { branch: true, academicYear: true },
      distinct: ["branch", "academicYear"],
    });
  });

  const years = [...new Set(audience.map((a) => a.academicYear || ""))].filter(Boolean).sort();
  const pushes = await Promise.all(
    audience.flatMap((row) =>
      profileBranchSpellings(branchKey(row.branch)).map((spelling) =>
        sendPush({
          target: "students",
          branch: spelling,
          year: row.academicYear,
          title: "Semester registration is open",
          body: `Registration for ${semester.name} is open. Choose your subjects on the Registration page.`,
        }),
      ),
    ),
  );
  const noticed = await postNotice(
    `Semester registration is open for ${years.join(", ")} (${branches.join(", ")})`,
    `Registration for ${semester.name} has been released for ${branches.join(", ")}. Students can choose their subjects on the Registration page.`,
  );

  res.json({
    success: true,
    published: branches,
    notified: pushes.every(Boolean),
    noticePosted: noticed,
    message: `Registration is open for ${branches.join(", ")}.`,
  });
});
