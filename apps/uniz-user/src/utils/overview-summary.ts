/**
 * SQL for the webadmin overview and the student home.
 * Aggregates stay in the database (COUNT / GROUP BY / AVG). Callers pass a
 * schema name that has already passed schemaIdent — never interpolate raw input.
 */

const SCHEMA_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

export function schemaIdent(
  name: string | undefined,
  fallback: string,
): string {
  const value = (name || "").trim();
  if (SCHEMA_RE.test(value)) return value;
  return fallback;
}

export const ACADEMICS_SCHEMA = schemaIdent(
  process.env.ACADEMICS_DB_SCHEMA,
  "uniz_academics",
);
export const AUTH_SCHEMA = schemaIdent(process.env.AUTH_DB_SCHEMA, "uniz_auth");
export const USER_SCHEMA = schemaIdent(process.env.USER_DB_SCHEMA, "uniz_user");

export function num(value: unknown): number {
  if (typeof value === "bigint") return Number(value);
  if (value === null || value === undefined || value === "") return 0;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function numOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function campusSnapshotSql(): string {
  return `
    SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE "isSuspended" = false)::int AS active,
      COUNT(*) FILTER (WHERE "isSuspended" = false AND "isPresentInCampus" = true)::int AS on_campus,
      COUNT(*) FILTER (WHERE "isSuspended" = false AND "isPresentInCampus" = false)::int AS off_campus,
      COUNT(*) FILTER (WHERE "isSuspended" = true)::int AS suspended,
      COUNT(*) FILTER (WHERE "isApplicationPending" = true)::int AS pending_requests,
      COUNT(*) FILTER (WHERE "totalBacklogs" > 0 AND "isSuspended" = false)::int AS with_backlogs,
      COUNT(*) FILTER (WHERE "profileUrl" <> '' AND "isSuspended" = false)::int AS with_photo,
      ROUND(AVG(cgpa) FILTER (WHERE "isSuspended" = false AND cgpa > 0)::numeric, 2)::float AS avg_cgpa
    FROM "StudentProfile"
  `;
}

export function branchDistributionSql(): string {
  return `
    SELECT branch, COUNT(*)::int AS count
    FROM "StudentProfile"
    WHERE "isSuspended" = false AND branch <> ''
    GROUP BY branch
    ORDER BY count DESC
    LIMIT 8
  `;
}

export function grievanceSummarySql(): string {
  return `
    SELECT category, status, COUNT(*)::int AS count
    FROM "Grievance"
    GROUP BY category, status
    ORDER BY count DESC
  `;
}

export function authAccountsSql(schema: string): string {
  return `
    SELECT
      role,
      COUNT(*) FILTER (WHERE "isDisabled" = false)::int AS active,
      COUNT(*) FILTER (WHERE "isDisabled" = true)::int AS disabled,
      COUNT(*) FILTER (
        WHERE "isDisabled" = false AND "mustChangePassword" = true
      )::int AS pending,
      COUNT(*) FILTER (
        WHERE "isDisabled" = false AND "mustChangePassword" = false
      )::int AS registered
    FROM ${schema}."AuthCredential"
    GROUP BY role
  `;
}

/** Active (non-suspended) students in the campus cohort. */
export function activeStudentCountSql(userSchema: string): string {
  return `
    SELECT COUNT(*)::int AS count
    FROM ${userSchema}."StudentProfile"
    WHERE "isSuspended" = false
  `;
}

/**
 * First-login onboarding for every imported student batch. StudentProfile is
 * the cohort list; AuthCredential carries the issued-password gate, so a
 * credential with mustChangePassword = false has completed the first reset.
 */
export function studentOnboardingSql(
  userSchema: string,
  authSchema: string,
): string {
  return `
    SELECT
      sp.batch,
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE ac.username IS NULL)::int AS missing_account,
      COUNT(*) FILTER (WHERE ac."isDisabled" = true)::int AS disabled,
      COUNT(*) FILTER (
        WHERE ac.username IS NOT NULL
          AND ac."isDisabled" = false
          AND ac."mustChangePassword" = true
      )::int AS pending,
      COUNT(*) FILTER (
        WHERE ac.username IS NOT NULL
          AND ac."isDisabled" = false
          AND ac."mustChangePassword" = false
      )::int AS registered
    FROM ${userSchema}."StudentProfile" sp
    LEFT JOIN ${authSchema}."AuthCredential" ac
      ON lower(ac.username) = lower(sp.username)
     AND ac.role = 'student'
    WHERE sp.batch <> ''
    GROUP BY sp.batch
    ORDER BY sp.batch DESC
  `;
}

/**
 * Student-level rows for the onboarding drawer. The caller supplies batch,
 * status, search, and pagination; batch/status are validated before they
 * reach the query and the search term is passed as a parameter.
 */
export function studentOnboardingListSql(
  userSchema: string,
  authSchema: string,
): string {
  return `
    SELECT
      sp.username,
      sp.name,
      sp.branch,
      sp.section,
      sp.year,
      (ac.username IS NOT NULL) AS has_account,
      COALESCE(ac."isDisabled", false) AS is_disabled,
      COALESCE(ac."mustChangePassword", true) AS must_change_password,
      COUNT(*) OVER()::int AS filtered_total
    FROM ${userSchema}."StudentProfile" sp
    LEFT JOIN ${authSchema}."AuthCredential" ac
      ON lower(ac.username) = lower(sp.username)
     AND ac.role = 'student'
    WHERE upper(sp.batch) = upper($1)
      AND (
        $2 = ''
        OR sp.username ILIKE '%' || $2 || '%'
        OR sp.name ILIKE '%' || $2 || '%'
      )
      AND (
        $3 = 'all'
        OR ($3 = 'pending' AND ac.username IS NOT NULL AND ac."isDisabled" = false AND ac."mustChangePassword" = true)
        OR ($3 = 'registered' AND ac.username IS NOT NULL AND ac."isDisabled" = false AND ac."mustChangePassword" = false)
        OR ($3 = 'disabled' AND ac.username IS NOT NULL AND ac."isDisabled" = true)
        OR ($3 = 'missing' AND ac.username IS NULL)
      )
    ORDER BY sp.name ASC, sp.username ASC
    LIMIT $4 OFFSET $5
  `;
}

export function academicsOverviewSql(schema: string): {
  semester: string;
  counts: string;
} {
  return {
    semester: `
      SELECT id, name
      FROM ${schema}."AcademicSemester"
      WHERE status::text <> 'DRAFT'
      ORDER BY "createdAt" DESC
      LIMIT 1
    `,
    counts: `
      SELECT
        (SELECT COUNT(*)::int FROM ${schema}."AcademicSemester" WHERE status::text <> 'DRAFT') AS active_semesters,
        (SELECT ROUND(AVG("grade")::numeric, 2)::float
           FROM ${schema}."Grade"
          WHERE ($1::text IS NULL OR "semesterId" = $1)) AS avg_gpa,
        (SELECT COUNT(*)::int
           FROM ${schema}."Grade"
          WHERE "grade" < 5
            AND ($1::text IS NULL OR "semesterId" = $1)) AS backlog_count,
        (SELECT COUNT(DISTINCT "studentId")::int
           FROM ${schema}."Registration"
          WHERE status = 'REGISTERED'
            AND ($1::text IS NULL OR "semesterId" = $1)) AS registered_students
    `,
  };
}

export function studentAttendanceSql(schema: string): string {
  return `
    SELECT CASE
      WHEN COALESCE(SUM("totalClasses"), 0) > 0
        THEN ROUND((SUM("attendedClasses")::numeric / SUM("totalClasses")) * 100, 1)::float
      ELSE NULL
    END AS pct
    FROM ${schema}."Attendance"
    WHERE "studentId" = $1
  `;
}

export type StudentGradeRow = {
  semesterId: string;
  subjectId: string;
  grade: number | string;
  attemptNumber?: number | null;
  passDate?: Date | string | null;
  updatedAt?: Date | string | null;
  courseCode?: string | null;
  credits?: number | string | null;
  subjectName?: string | null;
};

/** Raw transcript rows with the course identity used by summarizeGrades. */
export function studentGradeRowsSql(schema: string): string {
  return `
    SELECT
      g."semesterId" AS "semesterId",
      g."subjectId" AS "subjectId",
      g.grade::float8 AS grade,
      g."attemptNumber" AS "attemptNumber",
      g."passDate" AS "passDate",
      g."updatedAt" AS "updatedAt",
      COALESCE(NULLIF(s.code, ''), NULLIF(g."subjectCode", '')) AS "courseCode",
      COALESCE(s.credits, 0)::float8 AS credits,
      COALESCE(
        NULLIF(g."subjectNameOverride", ''),
        NULLIF(g."subjectName", ''),
        NULLIF(s.name, ''),
        NULLIF(g."subjectCode", ''),
        'Subject'
      ) AS "subjectName"
    FROM ${schema}."Grade" g
    LEFT JOIN ${schema}."Subject" s ON s.id = g."subjectId"
    WHERE g."studentId" = $1
  `;
}

const STUDENT_YEAR_SEMESTER_RE = /(?:^|-)E(\d+)-SEM-?(\d+)$/i;
const STUDENT_AY_SEMESTER_RE = /^AY-(\d{4})-\d{2}-[A-Z](\d{2})-SEM-?(\d+)$/i;

/** Zero-based rank of an E#-SEM-# or AY-YYYY-YY-O##-SEM-# semester id. */
export function semesterRank(semesterId: string): number | null {
  const id = String(semesterId || "");
  const yearMatch = STUDENT_YEAR_SEMESTER_RE.exec(id);
  if (yearMatch) {
    return (Number(yearMatch[1]) - 1) * 2 + (Number(yearMatch[2]) - 1);
  }
  const ayMatch = STUDENT_AY_SEMESTER_RE.exec(id);
  if (!ayMatch) return null;
  const studyYear = Number(ayMatch[1]) - (2000 + Number(ayMatch[2])) - 1;
  if (studyYear < 1) return null;
  return (studyYear - 1) * 2 + (Number(ayMatch[3]) - 1);
}

export type EffectiveStudentGrade = {
  semesterId: string;
  subjectId: string;
  grade: number;
  courseCode: string;
  credits: number;
  subjectName: string;
};

function gradeTimestamp(value?: Date | string | null): number {
  if (!value) return 0;
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeGradeRow(row: StudentGradeRow): EffectiveStudentGrade {
  const courseCode = String(row.courseCode || "").trim();
  return {
    semesterId: String(row.semesterId || ""),
    subjectId: String(row.subjectId || ""),
    grade: num(row.grade),
    courseCode,
    credits: num(row.credits),
    subjectName: String(row.subjectName || courseCode || "Subject"),
  };
}

/**
 * Collapse repeated attempts to one effective grade per course, matching
 * summarizeGrades in uniz-academics: latest attempt supplies the grade while
 * the earliest semester stays the semester the course belongs to.
 */
export function effectiveStudentGrades(
  rows: StudentGradeRow[],
): EffectiveStudentGrade[] {
  type Attempt = {
    row: StudentGradeRow;
    normalized: EffectiveStudentGrade;
    key: string;
  };
  const byCourse = new Map<string, Attempt[]>();
  for (const row of rows) {
    const normalized = normalizeGradeRow(row);
    const key = normalized.courseCode.toUpperCase() || normalized.subjectId;
    if (!key) continue;
    const attempts = byCourse.get(key);
    if (attempts) attempts.push({ row, normalized, key });
    else byCourse.set(key, [{ row, normalized, key }]);
  }

  return Array.from(byCourse.values()).map((attempts) => {
    let latest = attempts[0];
    for (const current of attempts.slice(1)) {
      const latestNumber = Number(latest.row.attemptNumber ?? 1);
      const currentNumber = Number(current.row.attemptNumber ?? 1);
      if (currentNumber !== latestNumber) {
        if (currentNumber > latestNumber) latest = current;
      } else if (
        gradeTimestamp(current.row.passDate) >=
        gradeTimestamp(latest.row.passDate)
      ) {
        latest = current;
      }
    }
    let earliest = attempts[0].normalized.semesterId;
    for (const current of attempts.slice(1)) {
      const earliestRank = semesterRank(earliest);
      const currentRank = semesterRank(current.normalized.semesterId);
      if (currentRank == null) continue;
      if (earliestRank == null || currentRank < earliestRank) {
        earliest = current.normalized.semesterId;
      }
    }
    return { ...latest.normalized, semesterId: earliest };
  });
}

export type StudentGradeSummary = {
  cgpa: number;
  totalCredits: number;
  totalBacklogs: number;
  gpaBySemester: Record<string, { gpa: number; credits: number }>;
  effectiveGrades: EffectiveStudentGrade[];
};

function round2(value: number): number {
  return Number(value.toFixed(2));
}

/** Same SGPA/CGPA/backlog math as summarizeGrades, applied to raw query rows. */
export function summarizeStudentGrades(
  rows: StudentGradeRow[],
): StudentGradeSummary {
  const effective = effectiveStudentGrades(rows);
  const pointsBySemester = new Map<string, number>();
  const creditsBySemester = new Map<string, number>();
  let totalPoints = 0;
  let totalCredits = 0;

  for (const grade of effective) {
    if (grade.credits <= 0) continue;
    const points = grade.grade * grade.credits;
    pointsBySemester.set(
      grade.semesterId,
      (pointsBySemester.get(grade.semesterId) || 0) + points,
    );
    creditsBySemester.set(
      grade.semesterId,
      (creditsBySemester.get(grade.semesterId) || 0) + grade.credits,
    );
    totalPoints += points;
    totalCredits += grade.credits;
  }

  const gpaBySemester: Record<string, { gpa: number; credits: number }> = {};
  for (const [semesterId, credits] of creditsBySemester) {
    if (credits <= 0) continue;
    gpaBySemester[semesterId] = {
      gpa: round2((pointsBySemester.get(semesterId) || 0) / credits),
      credits: round2(credits),
    };
  }

  return {
    cgpa: totalCredits > 0 ? round2(totalPoints / totalCredits) : 0,
    totalCredits: round2(totalCredits),
    totalBacklogs: effective.filter((grade) => grade.grade === 0).length,
    gpaBySemester,
    effectiveGrades: effective,
  };
}

export function studentRegistrationSql(schema: string): string {
  return `
    SELECT sem.name AS semester_name,
           sem.status::text AS semester_status,
           COUNT(r.id) FILTER (WHERE r.status = 'REGISTERED')::int AS subject_count
    FROM ${schema}."AcademicSemester" sem
    LEFT JOIN ${schema}."Registration" r
      ON r."semesterId" = sem.id AND r."studentId" = $1
    WHERE sem.status::text <> 'DRAFT'
      AND (sem.batch IS NULL OR sem.batch = '' OR sem.batch = $2)
    GROUP BY sem.id, sem.name, sem.status, sem."academicYear", sem."createdAt"
    ORDER BY sem."academicYear" DESC,
             CASE WHEN sem.name ILIKE '%SEM-2%' THEN 2 ELSE 1 END DESC,
             sem."createdAt" DESC
    LIMIT 1
  `;
}

export function visibleNotificationsSql(): string {
  return `
    SELECT id::text AS id, title, content, link, "createdAt"
    FROM "PublicNotification"
    WHERE "isVisible" = true
    ORDER BY "createdAt" DESC
    LIMIT 5
  `;
}

export type RegistrationInput = {
  semesterName: string | null;
  semesterStatus: string | null;
  subjectCount: number;
};

export function registrationStatus(input: RegistrationInput): {
  label: string;
  detail: string;
  registered: boolean;
  empty: boolean;
} {
  if (!input.semesterName) {
    return {
      label: "Not open",
      detail: "No semester is open for registration.",
      registered: false,
      empty: true,
    };
  }
  if (input.subjectCount > 0) {
    const subjects =
      input.subjectCount === 1 ? "1 subject" : `${input.subjectCount} subjects`;
    return {
      label: "Registered",
      detail: `${input.semesterName} · ${subjects}`,
      registered: true,
      empty: false,
    };
  }
  const status = (input.semesterStatus || "").toUpperCase();
  if (status === "REGISTRATION_OPEN") {
    return {
      label: "Action needed",
      detail: `${input.semesterName} is open and you have not registered.`,
      registered: false,
      empty: false,
    };
  }
  if (status === "REGISTRATION_CLOSED") {
    return {
      label: "Closed",
      detail: `${input.semesterName} registration is closed.`,
      registered: false,
      empty: false,
    };
  }
  if (status === "APPROVED") {
    return {
      label: "Awaiting registration",
      detail: `Awaiting registration for ${input.semesterName}.`,
      registered: false,
      empty: false,
    };
  }
  return {
    label: "Awaiting registration",
    detail: `Awaiting registration for ${input.semesterName}.`,
    registered: false,
    empty: false,
  };
}

export type StudentAttendanceRow = {
  semesterId: string;
  attended: number | string | null;
  total: number | string | null;
};

/** Per-semester attendance totals for one student. */
export function studentAttendanceBySemesterSql(schema: string): string {
  return `
    SELECT
      "semesterId" AS "semesterId",
      SUM("attendedClasses")::float8 AS attended,
      SUM("totalClasses")::float8 AS total
    FROM ${schema}."Attendance"
    WHERE "studentId" = $1
    GROUP BY "semesterId"
  `;
}

export type SemesterTrendRow = {
  semester: string;
  points: number | string | null;
  credits: number | string | null;
  attended: number | string | null;
  total: number | string | null;
};

export type SemesterTrendPoint = {
  semesterId: string;
  label: string;
  sgpa: number | null;
  cgpa: number | null;
  attendancePct: number | null;
  inProgress: boolean;
};

/** Chronological order key and short label for a semester id. */
export function semesterOrder(id: string): { key: number; label: string } {
  const value = String(id || "").toUpperCase();
  const e = value.match(/(?:^|-)E(\d+)-SEM-?([12])$/);
  if (e) {
    return {
      key: (Number(e[1]) - 1) * 2 + (Number(e[2]) - 1),
      label: `E${e[1]} · S${e[2]}`,
    };
  }
  const ay = value.match(/^AY-(\d{4})-(\d{2})(?:-[A-Z]\d{2})?-SEM-?([12])$/);
  if (ay) {
    const rank = semesterRank(value);
    return {
      key:
        rank != null
          ? rank
          : 100 + (Number(ay[1]) - 2000) * 2 + (Number(ay[3]) - 1),
      label: `${ay[1].slice(2)}-${ay[2]} · S${ay[3]}`,
    };
  }
  return { key: 1000, label: value };
}

/** Per-semester SGPA, running CGPA and attendance, oldest first. */
export function buildSemesterTrend(rows: SemesterTrendRow[]): SemesterTrendPoint[] {
  const ordered = rows
    .filter((row) => row.semester)
    .map((row) => ({ row, order: semesterOrder(row.semester) }))
    .sort((a, b) => a.order.key - b.order.key);

  let points = 0;
  let credits = 0;
  return ordered.map(({ row, order }) => {
    const rowCredits = numOrNull(row.credits);
    const rowPoints = numOrNull(row.points);
    const graded = rowCredits !== null && rowCredits > 0 && rowPoints !== null;
    if (graded) {
      points += rowPoints as number;
      credits += rowCredits as number;
    }
    const total = numOrNull(row.total);
    const attended = numOrNull(row.attended);
    const attendancePct =
      total !== null && total > 0 && attended !== null
        ? Math.round((attended / total) * 1000) / 10
        : null;
    return {
      semesterId: row.semester,
      label: order.label,
      sgpa: graded
        ? Math.round(((rowPoints as number) / (rowCredits as number)) * 100) / 100
        : null,
      cgpa: graded && credits > 0 ? Math.round((points / credits) * 100) / 100 : null,
      attendancePct,
      inProgress: !graded,
    };
  });
}

export type StudentHomeAcademics = {
  cgpa: number | null;
  backlogs: number;
  attendancePct: number | null;
  latestSemester: string | null;
  latestSgpa: number | null;
  latestResults: { subject: string; grade: number }[];
  trend: SemesterTrendPoint[];
};

/** Live home-summary metrics using the same effective-grade rules as results. */
export function buildStudentHomeAcademics(
  gradeRows: StudentGradeRow[],
  attendanceRows: StudentAttendanceRow[],
): StudentHomeAcademics {
  const summary = summarizeStudentGrades(gradeRows);
  const attendanceBySemester = new Map<
    string,
    { attended: number; total: number }
  >();
  let attendedTotal = 0;
  let classesTotal = 0;
  for (const row of attendanceRows) {
    const semesterId = String(row.semesterId || "").trim();
    if (!semesterId) continue;
    const attended = num(row.attended);
    const total = num(row.total);
    const current = attendanceBySemester.get(semesterId) || {
      attended: 0,
      total: 0,
    };
    current.attended += attended;
    current.total += total;
    attendanceBySemester.set(semesterId, current);
    attendedTotal += attended;
    classesTotal += total;
  }

  const pointsBySemester = new Map<string, number>();
  const creditsBySemester = new Map<string, number>();
  const gradeSemesters = new Set<string>();
  for (const grade of summary.effectiveGrades) {
    gradeSemesters.add(grade.semesterId);
    if (grade.credits <= 0) continue;
    pointsBySemester.set(
      grade.semesterId,
      (pointsBySemester.get(grade.semesterId) || 0) +
        grade.grade * grade.credits,
    );
    creditsBySemester.set(
      grade.semesterId,
      (creditsBySemester.get(grade.semesterId) || 0) + grade.credits,
    );
  }

  const semesterIds = new Set<string>([
    ...gradeSemesters,
    ...attendanceBySemester.keys(),
  ]);
  const trendRows: SemesterTrendRow[] = Array.from(semesterIds).map(
    (semester) => {
      const attendance = attendanceBySemester.get(semester);
      return {
        semester,
        points: pointsBySemester.has(semester)
          ? (pointsBySemester.get(semester) as number)
          : null,
        credits: creditsBySemester.has(semester)
          ? (creditsBySemester.get(semester) as number)
          : null,
        attended: attendance ? attendance.attended : null,
        total: attendance ? attendance.total : null,
      };
    },
  );

  const latestSemester =
    Array.from(gradeSemesters)
      .map((semester) => ({ semester, order: semesterOrder(semester) }))
      .sort(
        (a, b) =>
          a.order.key - b.order.key || a.semester.localeCompare(b.semester),
      )
      .pop()?.semester || null;

  const latestResults = latestSemester
    ? summary.effectiveGrades
        .filter((grade) => grade.semesterId === latestSemester)
        .sort(
          (a, b) =>
            (a.courseCode || "").localeCompare(b.courseCode || "") ||
            a.subjectName.localeCompare(b.subjectName),
        )
        .slice(0, 4)
        .map((grade) => ({
          subject: grade.subjectName || grade.courseCode || "Subject",
          grade: grade.grade,
        }))
    : [];

  return {
    cgpa: summary.totalCredits > 0 ? summary.cgpa : null,
    backlogs: summary.totalBacklogs,
    attendancePct:
      classesTotal > 0
        ? Math.round((attendedTotal / classesTotal) * 1000) / 10
        : null,
    latestSemester,
    latestSgpa: latestSemester
      ? (summary.gpaBySemester[latestSemester]?.gpa ?? null)
      : null,
    latestResults,
    trend: buildSemesterTrend(trendRows),
  };
}
