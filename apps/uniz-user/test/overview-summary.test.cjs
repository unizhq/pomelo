const test = require("node:test");
const assert = require("node:assert/strict");
const {
  schemaIdent,
  num,
  numOrNull,
  registrationStatus,
  buildSemesterTrend,
  campusSnapshotSql,
  branchDistributionSql,
  grievanceSummarySql,
  authAccountsSql,
  activeStudentCountSql,
  studentRegistrationSql,
  academicsOverviewSql,
  studentAttendanceBySemesterSql,
  studentGradeRowsSql,
  semesterOrder,
  summarizeStudentGrades,
  buildStudentHomeAcademics,
  studentOnboardingSql,
  studentOnboardingListSql,
} = require("../dist/utils/overview-summary");

test("schema names stay identifiers", () => {
  assert.equal(schemaIdent("uniz_academics", "fallback"), "uniz_academics");
  assert.equal(schemaIdent("bad-name", "fallback"), "fallback");
  assert.equal(schemaIdent("1abc", "fallback"), "fallback");
  assert.equal(schemaIdent("", "fallback"), "fallback");
});

test("numeric helpers coerce database values", () => {
  assert.equal(num(BigInt(12)), 12);
  assert.equal(num(null), 0);
  assert.equal(num("4.5"), 4.5);
  assert.equal(num("nope"), 0);
  assert.equal(numOrNull(null), null);
  assert.equal(numOrNull(""), null);
  assert.equal(numOrNull("8.2"), 8.2);
});

test("registration status covers the home states", () => {
  assert.equal(registrationStatus({ semesterName: null, semesterStatus: null, subjectCount: 0 }).label, "Not open");
  assert.equal(
    registrationStatus({ semesterName: "E4-S1", semesterStatus: "REGISTRATION_OPEN", subjectCount: 2 }).label,
    "Registered",
  );
  assert.equal(
    registrationStatus({ semesterName: "E4-S1", semesterStatus: "REGISTRATION_OPEN", subjectCount: 0 }).label,
    "Action needed",
  );
  assert.equal(
    registrationStatus({ semesterName: "E4-S1", semesterStatus: "REGISTRATION_CLOSED", subjectCount: 0 }).label,
    "Closed",
  );
  assert.equal(
    registrationStatus({ semesterName: "AY 2026-27 SEM-2", semesterStatus: "APPROVED", subjectCount: 0 }).label,
    "Awaiting registration",
  );
});

test("overview SQL aggregates in the database", () => {
  const campus = campusSnapshotSql();
  assert.match(campus, /COUNT\(\*\)/);
  assert.match(campus, /FILTER/);
  assert.doesNotMatch(campus, /SELECT \*/);

  const branches = branchDistributionSql();
  assert.match(branches, /GROUP BY branch/);
  assert.match(branches, /COUNT\(\*\)/);

  const grievances = grievanceSummarySql();
  assert.match(grievances, /GROUP BY category, status/);

  const accounts = authAccountsSql("uniz_auth");
  assert.match(accounts, /FROM uniz_auth\."AuthCredential"/);
  assert.match(accounts, /GROUP BY role/);
  assert.match(accounts, /COUNT\(\*\) FILTER/);

  const activeStudents = activeStudentCountSql("uniz_user");
  assert.match(activeStudents, /FROM uniz_user\."StudentProfile"/);
  assert.match(activeStudents, /"isSuspended" = false/);
  assert.doesNotMatch(activeStudents, /mustChangePassword/);
  assert.doesNotMatch(activeStudents, /"AuthCredential"/);

  const academics = academicsOverviewSql("uniz_academics");
  assert.match(academics.counts, /AVG\("grade"\)/);
  assert.match(academics.counts, /COUNT\(DISTINCT "studentId"\)/);
  assert.match(academics.semester, /LIMIT 1/);

  const onboarding = studentOnboardingSql("uniz_user", "uniz_auth");
  assert.match(
    onboarding,
    /FROM uniz_user\."StudentProfile" sp/,
  );
  assert.match(
    onboarding,
    /uniz_auth\."AuthCredential" ac/,
  );
  assert.match(onboarding, /"mustChangePassword" = false/);
  assert.match(onboarding, /GROUP BY sp\.batch/);

  const studentList = studentOnboardingListSql("uniz_user", "uniz_auth");
  assert.match(studentList, /FROM uniz_user\."StudentProfile" sp/);
  assert.match(studentList, /uniz_auth\."AuthCredential" ac/);
  assert.match(studentList, /upper\(sp\.batch\) = upper\(\$1\)/);
  assert.match(studentList, /"mustChangePassword" = true/);
  assert.match(studentList, /LIMIT \$4 OFFSET \$5/);
  assert.doesNotMatch(studentList, /SELECT \*/);

  const attendance = studentAttendanceBySemesterSql("uniz_academics");
  assert.match(attendance, /SUM\("attendedClasses"\)/);
  assert.match(attendance, /GROUP BY "semesterId"/);
  assert.match(attendance, /WHERE "studentId" = \$1/);

  const gradeRows = studentGradeRowsSql("uniz_academics");
  assert.match(gradeRows, /LEFT JOIN uniz_academics\."Subject"/);
  assert.match(gradeRows, /COALESCE\(NULLIF\(s\.code, ''\), NULLIF\(g\."subjectCode", ''\)\)/);
  assert.match(gradeRows, /g\."attemptNumber"/);
  assert.match(gradeRows, /WHERE g\."studentId" = \$1/);
});

test("semester trend is chronological with a running CGPA", () => {
  const trend = buildSemesterTrend([
    { semester: "AY-2026-27-SEM-1", points: null, credits: null, attended: 90, total: 100 },
    { semester: "O21-E2-SEM-1", points: 80, credits: 10, attended: 88, total: 100 },
    { semester: "O21-E1-SEM-2", points: "90", credits: "10", attended: null, total: null },
  ]);
  assert.deepEqual(
    trend.map((point) => point.label),
    ["E1 · S2", "E2 · S1", "26-27 · S1"],
  );
  assert.equal(trend[0].sgpa, 9);
  assert.equal(trend[1].sgpa, 8);
  assert.equal(trend[1].cgpa, 8.5);
  assert.equal(trend[1].attendancePct, 88);
  assert.equal(trend[2].sgpa, null);
  assert.equal(trend[2].inProgress, true);
  assert.equal(trend[2].attendancePct, 90);
});

test("student registration semester is filtered to the student's own batch", () => {
  const sql = studentRegistrationSql("uniz_academics");
  assert.match(sql, /sem\.batch\s*=\s*\$2/);
  assert.match(sql, /"studentId"\s*=\s*\$1/);
});

test("AY semester ids follow the batch timeline", () => {
  assert.deepEqual(semesterOrder("AY-2026-27-O21-SEM-1"), {
    key: 6,
    label: "26-27 · S1",
  });
  assert.ok(
    semesterOrder("AY-2026-27-O21-SEM-1").key >
      semesterOrder("O21-E3-SEM-2").key,
  );
});

test("academic summary merges course attempts across semesters", () => {
  const rows = [
    { semesterId: "O21-E1-SEM-1", subjectId: "s1", courseCode: "CS101", subjectName: "Programming", credits: 4, grade: 8, attemptNumber: 1 },
    { semesterId: "O21-E1-SEM-2", subjectId: "s2", courseCode: "MA201", subjectName: "Maths", credits: 4, grade: 6, attemptNumber: 1 },
    { semesterId: "O21-E1-SEM-2", subjectId: "s3", courseCode: "CS201", subjectName: "Data Structures", credits: 4, grade: 0, attemptNumber: 1 },
    { semesterId: "AY-2026-27-O21-SEM-1", subjectId: "legacy-201", courseCode: "CS201", subjectName: "Data Structures", credits: 4, grade: 8, attemptNumber: 2, passDate: "2026-12-01" },
    { semesterId: "AY-2026-27-O21-SEM-1", subjectId: "s5", courseCode: "CS301", subjectName: "Algorithms", credits: 4, grade: 9, attemptNumber: 1 },
  ];
  const summary = summarizeStudentGrades(rows);
  assert.equal(summary.cgpa, 7.75);
  assert.equal(summary.totalBacklogs, 0);
  assert.equal(summary.gpaBySemester["O21-E1-SEM-1"].gpa, 8);
  assert.equal(summary.gpaBySemester["O21-E1-SEM-2"].gpa, 7);
  assert.equal(summary.gpaBySemester["AY-2026-27-O21-SEM-1"].gpa, 9);
  const passed = summary.effectiveGrades.find((row) => row.courseCode === "CS201");
  assert.equal(passed.semesterId, "O21-E1-SEM-2");
  assert.equal(passed.grade, 8);
});

test("home academics picks the AY latest semester and keeps trend in sync", () => {
  const attendanceRows = [
    { semesterId: "O21-E1-SEM-1", attended: 90, total: 100 },
    { semesterId: "AY-2026-27-O21-SEM-1", attended: 80, total: 100 },
    { semesterId: "O21-E2-SEM-1", attended: 50, total: 100 },
  ];
  const home = buildStudentHomeAcademics(
    [
      { semesterId: "O21-E1-SEM-1", subjectId: "s1", courseCode: "CS101", subjectName: "Programming", credits: 4, grade: 8 },
      { semesterId: "AY-2026-27-O21-SEM-1", subjectId: "s2", courseCode: "CS301", subjectName: "Algorithms", credits: 4, grade: 9 },
    ],
    attendanceRows,
  );
  assert.equal(home.cgpa, 8.5);
  assert.equal(home.backlogs, 0);
  assert.equal(home.attendancePct, 73.3);
  assert.equal(home.latestSemester, "AY-2026-27-O21-SEM-1");
  assert.equal(home.latestSgpa, 9);
  assert.deepEqual(home.latestResults, [{ subject: "Algorithms", grade: 9 }]);
  assert.deepEqual(
    home.trend.map((point) => point.semesterId),
    ["O21-E1-SEM-1", "O21-E2-SEM-1", "AY-2026-27-O21-SEM-1"],
  );
  assert.equal(home.trend[1].inProgress, true);
  assert.equal(home.trend[1].attendancePct, 50);
  assert.equal(home.trend[2].sgpa, 9);
  assert.equal(home.trend[2].cgpa, 8.5);
});
