import { branchKey, profileBranchSpellings, sameBranch } from "../utils/branch.util";

/**
 * The subject catalog holds one row per official code. What changes from one
 * semester to the next (name shown, category, year, batch) lives on the
 * BranchAllocation.
 */
export function catalogCode(official: unknown): string {
  return String(official ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

export type CatalogEntry = {
  code: string;
  name: string;
  credits: number;
  department: string;
  semester: string;
  row?: number;
};

export type CatalogError = { row?: number; message: string };

export class CatalogConflict extends Error {}

/** Rows typed by hand may carry separators, so the exact spelling counts too. */
async function findSubject(db: any, official: string) {
  const code = catalogCode(official);
  const raw = official.trim().toUpperCase();
  return (
    (await db.subject.findUnique({ where: { code } })) ||
    (raw === code ? null : await db.subject.findUnique({ where: { code: raw } }))
  );
}

/**
 * Whether anything besides this branch's list for this semester relies on the
 * row. GPA and grade sheets read credits from it, so a used row never changes.
 */
async function usedElsewhere(
  db: any,
  subjectId: string,
  semesterId: string,
  branch: string,
): Promise<boolean> {
  const where = { subjectId };
  const found = await Promise.all([
    db.grade.findFirst({ where, select: { id: true } }),
    db.attendance.findFirst({ where, select: { id: true } }),
    db.registration.findFirst({ where, select: { id: true } }),
    db.seatingArrangement.findFirst({ where, select: { id: true } }),
    db.branchAllocation.findFirst({
      where: {
        subjectId,
        NOT: { semesterId, branch: { in: profileBranchSpellings(branchKey(branch)) } },
      },
      select: { id: true },
    }),
  ]);
  return found.some(Boolean);
}

function creditsMessage(code: string, current: number, wanted: number): string {
  return `${code} already has ${current} credits in the catalog and this file says ${wanted}. Use the existing credits, or give the changed subject a new code.`;
}

/** Everything that would stop these rows from being saved. Reads only. */
export async function findCatalogConflicts(
  db: any,
  entries: CatalogEntry[],
  semesterId: string,
): Promise<CatalogError[]> {
  const errors: CatalogError[] = [];
  const firstByCode = new Map<string, CatalogEntry>();

  for (const entry of entries) {
    const code = catalogCode(entry.code);
    // Blank or unreadable cells are reported by the sheet's own checks.
    if (!code || !Number.isFinite(entry.credits)) continue;
    const first = firstByCode.get(code);
    if (first) {
      if (first.credits !== entry.credits) {
        errors.push({
          row: entry.row,
          message: `${entry.code} is listed with both ${first.credits} and ${entry.credits} credits. One code has one credit value.`,
        });
      }
      continue;
    }
    firstByCode.set(code, entry);

    const existing = await findSubject(db, entry.code);
    if (
      existing &&
      existing.credits !== entry.credits &&
      (await usedElsewhere(db, existing.id, semesterId, entry.department))
    ) {
      errors.push({
        row: entry.row,
        message: creditsMessage(entry.code, existing.credits, entry.credits),
      });
    }
  }
  return errors;
}

/** Find or create the catalog row for one uploaded subject and return its id. */
export async function saveToCatalog(
  tx: any,
  entry: CatalogEntry,
  semesterId: string,
): Promise<string> {
  const code = catalogCode(entry.code);
  if (!code) throw new CatalogConflict(`"${entry.code}" is not a subject code.`);

  const details = {
    name: entry.name,
    credits: entry.credits,
    department: entry.department,
    semester: entry.semester,
  };

  let existing = await findSubject(tx, entry.code);
  if (!existing) {
    // skipDuplicates: another branch may be saving the same common subject now.
    await tx.subject.createMany({
      data: [{ id: code, code, ...details, fromUpload: true }],
      skipDuplicates: true,
    });
    existing = await tx.subject.findUniqueOrThrow({ where: { code } });
  }

  if (!(await usedElsewhere(tx, existing.id, semesterId, entry.department))) {
    await tx.subject.update({ where: { id: existing.id }, data: details });
  } else if (existing.credits !== entry.credits) {
    throw new CatalogConflict(creditsMessage(entry.code, existing.credits, entry.credits));
  }
  return existing.id;
}

/** Drop rows an upload created that nothing points at any more. */
export async function removeUnusedUploads(tx: any, subjectIds: string[]) {
  if (!subjectIds.length) return;
  await tx.subject.deleteMany({
    where: {
      id: { in: subjectIds },
      fromUpload: true,
      grades: { none: {} },
      attendance: { none: {} },
      registrations: { none: {} },
      seatingArrangements: { none: {} },
      branchAllocations: { none: {} },
    },
  });
}

/** True when another branch offers this subject in any semester. */
export async function offeredByOtherBranch(
  db: any,
  subjectId: string,
  branch: string,
): Promise<boolean> {
  const other = await db.branchAllocation.findFirst({
    where: { subjectId, branch: { notIn: profileBranchSpellings(branchKey(branch)) } },
    select: { id: true },
  });
  return Boolean(other);
}

/**
 * A branch can offer one code to two years at once, so pick the offering that
 * matches the student: branch first, then batch.
 */
export function pickAllocation<T extends { branch: string; batch?: string | null }>(
  offerings: T[],
  student: { branch?: unknown; batch?: string | null },
): T | undefined {
  const batch = String(student.batch || "").toUpperCase();
  const score = (a: T) =>
    (sameBranch(a.branch, student.branch) ? 2 : 0) +
    (batch && String(a.batch || "").toUpperCase() === batch ? 1 : 0);
  return offerings.reduce<T | undefined>(
    (best, a) => (!best || score(a) > score(best) ? a : best),
    undefined,
  );
}

/**
 * Registrations of one branch. Older rows carry no branch, so they fall back to
 * the catalog department.
 */
export function registrationBranchWhere(branch: unknown) {
  const spellings = profileBranchSpellings(branchKey(branch));
  return [
    { branch: { in: spellings } },
    { branch: null, subject: { department: { in: spellings } } },
  ];
}
