const test = require("node:test");
const assert = require("node:assert");
const ExcelJS = require("exceljs");
const {
  BRANCH_TEMPLATE_HEADERS,
  CATEGORIES,
  MAX_SUBJECT_ROWS,
  buildBranchTemplate,
  parseBranchWorkbook,
  validateBranchRows,
} = require("../dist/services/branch-template.service");
const {
  SUBMISSION_STATUSES,
  nextSubmissionStatus,
} = require("../dist/utils/submission-workflow");
const { BRANCH_KEYS, branchKey, profileBranchSpellings } = require("../dist/utils/branch.util");
const {
  validateRegistrationSubjectIds,
} = require("../dist/services/registration-validation.service");

// Raise with FUZZ_CASES for a longer run; the seed makes any failure repeatable.
const CASES = Number(process.env.FUZZ_CASES || 2000);
let seed = Number(process.env.FUZZ_SEED || 20261228);
const random = () => {
  seed = (seed * 48271) % 2147483647;
  return seed / 2147483647;
};
const int = (n) => Math.floor(random() * n);
const pick = (list) => list[int(list.length)];

const identity = { semesterId: "AY-2026-27-SEM-2", semesterName: "AY 2026-27 SEM-2", branch: "CSE" };
const row = (cells, number = 2) => ({ row: number, cells });
const core = (code, year = "E2") => row([year, code, `Subject ${code}`, "3", "Core", "", ""]);

async function filled(rows, mutate) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await buildBranchTemplate(identity));
  rows.forEach((cells) => wb.getWorksheet("Subjects").addRow(cells));
  if (mutate) mutate(wb);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

test("a filled template round-trips", async () => {
  const buffer = await filled([
    ["E2", "CS2201", "Operating Systems", 4, "Core", "", ""],
    ["E2", "CS2291", "Cloud Computing", 3, "Professional Elective", "PE 1", 1],
    ["E2", "CS2292", "Data Mining", 3, "Professional Elective", "PE 1", 1],
    ["E2", "NP01", "Python", 1.5, "NPTEL", "", ""],
  ]);
  const parsed = await parseBranchWorkbook(buffer, identity);
  assert.deepStrictEqual(parsed.errors, []);
  assert.strictEqual(parsed.subjects.length, 4);
  assert.deepStrictEqual(parsed.groups, [
    { academicYear: "E2", groupCode: "E2-PE-1", groupName: "PE 1", selectionLimit: 1, options: 2 },
  ]);
  assert.strictEqual(parsed.subjects[3].isMandatory, true);
});

test("only this semester and branch's own template is accepted", async () => {
  const good = [["E2", "CS1", "A", 3, "Core", "", ""]];
  const reason = async (buffer, expected = identity) =>
    (await parseBranchWorkbook(buffer, expected)).errors[0].message;

  assert.match(await reason(await filled(good), { ...identity, branch: "ECE" }), /is for CSE/);
  assert.match(await reason(await filled(good), { ...identity, semesterId: "OTHER" }), /not CSE in OTHER/);
  assert.match(await reason(Buffer.from("not a workbook")), /not a readable/);

  const own = new ExcelJS.Workbook();
  own.addWorksheet("Subjects").addRow([...BRANCH_TEMPLATE_HEADERS]);
  assert.match(await reason(Buffer.from(await own.xlsx.writeBuffer())), /not the UniZ subject template/);

  const renamed = await filled(good, (wb) => {
    wb.getWorksheet("Subjects").getCell("B1").value = "Code";
  });
  assert.match(await reason(renamed), /headings were changed/);
  const extra = await filled(good, (wb) => {
    wb.getWorksheet("Subjects").getCell("H1").value = "Internal Code";
  });
  assert.match(await reason(extra), /headings were changed/);
});

test("row mistakes are reported with their row", () => {
  const bad = [
    [row(["E5", "A", "n", "3", "Core", "", ""]), /Year/],
    [row(["E1", "", "n", "3", "Core", "", ""]), /Code is required/],
    [row(["E1", "=1+1", "n", "3", "Core", "", ""]), /Subject Code can use/],
    [row(["E1", "A", "", "3", "Core", "", ""]), /Name is required/],
    [row(["E1", "A", "n", "", "Core", "", ""]), /Credits/],
    [row(["E1", "A", "n", "31", "Core", "", ""]), /Credits/],
    [row(["E1", "A", "n", "3", "Elective", "", ""]), /Category/],
    [row(["E1", "A", "n", "3", "Open Elective", "", ""]), /need an Elective Group/],
    [row(["E1", "A", "n", "3", "Core", "G", "1"]), /Core subjects cannot/],
    [row(["E1", "A", "n", "3", "NPTEL", "", "2"]), /only for rows with/],
    [row(["E1", "A", "n", "3", "NPTEL", "G", "2"]), /lists only 1/],
  ];
  for (const [input, message] of bad) {
    const result = validateBranchRows([input]);
    assert.ok(result.errors.some((e) => message.test(e.message)), `${input.cells} -> ${message}`);
  }
  assert.match(validateBranchRows([]).errors[0].message, /at least one/);
  assert.match(validateBranchRows([core("A"), { ...core("A"), row: 3 }]).errors[0].message, /already used/);
  const many = Array.from({ length: MAX_SUBJECT_ROWS + 1 }, (_, i) => core(`C${i}`));
  assert.match(validateBranchRows(many).errors[0].message, /limit is/);
});

test(`generated sheets: accepted ones are consistent (${CASES} cases)`, () => {
  const junk = ["", " ", "x", "0", "-1", "1.3", "NaN", "Infinity", "E9", "=A1", "<b>", "é", "a".repeat(200), "1e9"];
  let accepted = 0;
  for (let n = 0; n < CASES; n++) {
    const good = () => [
      pick(["E1", "E2", "E3", "E4", "e2"]),
      `C${int(40)}`,
      `Name ${int(100)}`,
      pick(["0", "1", "1.5", "3", "4", "30"]),
      pick([...CATEGORIES, "core"]),
      pick(["", "", "PE 1", "pe 1", "OE"]),
      pick(["", "", "1", "2"]),
    ];
    const rows = Array.from({ length: int(12) }, (_, i) => {
      const cells = good();
      if (random() < 0.7 && !["Professional Elective", "Open Elective", "NPTEL"].includes(cells[4])) {
        cells[5] = "";
        cells[6] = "";
      }
      if (random() < 0.05) cells[int(7)] = pick(junk);
      return row(cells, i + 2);
    });

    const result = validateBranchRows(rows);
    if (result.errors.length) continue;
    accepted++;
    assert.strictEqual(result.subjects.length, rows.length);
    const codes = new Set(result.subjects.map((s) => `${s.academicYear}|${s.code}`));
    assert.strictEqual(codes.size, rows.length);
    for (const group of result.groups) {
      const options = result.subjects.filter((s) => s.groupCode === group.groupCode);
      assert.strictEqual(options.length, group.options);
      assert.ok(group.selectionLimit >= 1 && group.selectionLimit <= options.length);
      assert.ok(options.every((s) => s.chooseCount === group.selectionLimit && !s.isMandatory));
    }
    assert.ok(result.subjects.every((s) => s.isMandatory === (s.groupCode === "")));
  }
  assert.ok(accepted > CASES / 20, `only ${accepted} sheets were accepted`);
});

test(`generated action runs never skip a reviewer (${CASES} cases)`, () => {
  const roles = ["hod", "dean", "coe", "webadmin", "director", "student", "faculty", ""];
  const actions = ["upload", "submit", "forward", "send_back", "publish"];
  let published = 0;
  for (let n = 0; n < CASES; n++) {
    let status = null;
    let approvals = [];
    for (let i = 0; i < 40; i++) {
      const role = pick(roles);
      const action = pick(actions);
      const result = nextSubmissionStatus(action, role, status);
      if (!result.ok) continue;
      assert.ok(SUBMISSION_STATUSES.includes(result.next));
      assert.ok(status !== "PUBLISHED", "nothing moves after publishing");
      if (action === "upload" || action === "send_back") approvals = [];
      if (action === "forward") approvals.push(role);
      status = result.next;
      if (status === "PUBLISHED") {
        assert.deepStrictEqual(approvals, ["dean", "coe"]);
        assert.strictEqual(role, "webadmin");
        published++;
      }
    }
  }
  assert.ok(published > 0);
});

test(`generated selections: only exactly offered choices pass (${CASES} cases)`, () => {
  for (let n = 0; n < CASES; n++) {
    const allocations = [];
    const groups = [];
    const cores = int(4);
    for (let i = 0; i < cores; i++) {
      allocations.push({ subjectId: `c${i}`, isMandatory: true, electiveGroupId: "", electiveLimit: 1, subject: { name: `c${i}` } });
    }
    for (let g = 0; g < int(3); g++) {
      const size = 1 + int(4);
      const limit = 1 + int(size);
      groups.push({ ids: Array.from({ length: size }, (_, i) => `g${g}-${i}`), limit });
      for (const id of groups[g].ids) {
        allocations.push({ subjectId: id, isMandatory: false, electiveGroupId: `g${g}`, electiveLimit: limit, subject: { name: id } });
      }
    }
    const chosen = allocations.filter((a) => a.isMandatory || random() < 0.5).map((a) => a.subjectId);
    if (random() < 0.1) chosen.push("foreign-branch-subject");
    if (random() < 0.1 && chosen.length) chosen.push(chosen[0]);
    if (random() < 0.1) chosen.shift();

    const offered = new Set(allocations.map((a) => a.subjectId));
    const set = new Set(chosen);
    const expected =
      chosen.length > 0 &&
      set.size === chosen.length &&
      chosen.every((id) => offered.has(id)) &&
      allocations.every((a) => !a.isMandatory || set.has(a.subjectId)) &&
      groups.every((g) => g.ids.filter((id) => set.has(id)).length === g.limit);
    assert.strictEqual(validateRegistrationSubjectIds(chosen, allocations).ok, expected, JSON.stringify(chosen));
  }
});

test("every spelling of a branch resolves to one key", () => {
  for (const key of BRANCH_KEYS) {
    for (const spelling of profileBranchSpellings(key)) {
      assert.strictEqual(branchKey(spelling), key);
      assert.strictEqual(branchKey(spelling.toLowerCase()), key);
    }
  }
  assert.strictEqual(branchKey("Computer Science and Engineering"), "CSE");
  assert.strictEqual(branchKey(""), "");
});
