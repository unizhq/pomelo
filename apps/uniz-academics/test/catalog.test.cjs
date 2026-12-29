const test = require("node:test");
const assert = require("node:assert");
const {
  catalogCode,
  findCatalogConflicts,
  pickAllocation,
  registrationBranchWhere,
} = require("../dist/services/catalog.service");
const { validateBranchRows } = require("../dist/services/branch-template.service");

const entry = (code, credits, row = 2) => ({
  code,
  credits,
  row,
  name: "Maths",
  department: "CSE",
  semester: "E1-SEM-1",
});

/** A catalog with one 4-credit row, used by another list or not. */
const db = (used) => {
  const none = { findFirst: async () => null };
  return {
    subject: {
      findUnique: async ({ where }) =>
        where.code === "23MA101" ? { id: "23MA101", code: "23MA101", credits: 4 } : null,
    },
    grade: used ? { findFirst: async () => ({ id: "g" }) } : none,
    attendance: none,
    registration: none,
    seatingArrangement: none,
    branchAllocation: none,
  };
};

test("spacing, case and separators do not make a new code", () => {
  for (const spelled of ["23MA101", "23ma101", "23 MA-101", "23/MA.101", "23_MA_101"]) {
    assert.equal(catalogCode(spelled), "23MA101");
  }
});

test("one sheet cannot list a code twice for a year under two spellings", () => {
  const row = (number, code) => ({ row: number, cells: ["E1", code, "Maths", "4", "Core", "", ""] });
  const { errors } = validateBranchRows([row(2, "23MA101"), row(3, "23 MA-101")]);
  assert.match(errors[0].message, /already used/);
});

test("credits of a subject already in use cannot be changed", async () => {
  const [error] = await findCatalogConflicts(db(true), [entry("23 MA 101", 3)], "S1");
  assert.match(error.message, /already has 4 credits/);
  assert.deepEqual(await findCatalogConflicts(db(true), [entry("23MA101", 4)], "S1"), []);
});

test("credits of an unused subject can be corrected", async () => {
  assert.deepEqual(await findCatalogConflicts(db(false), [entry("23MA101", 3)], "S1"), []);
});

test("one file cannot give a code two credit values", async () => {
  const errors = await findCatalogConflicts(db(false), [entry("23CS1", 3), entry("23CS1", 4, 3)], "S1");
  assert.equal(errors[0].row, 3);
});

test("a branch filter covers every spelling and older rows", () => {
  assert.deepEqual(registrationBranchWhere("AI/ML"), [
    { branch: { in: ["AI/ML", "AIML"] } },
    { branch: null, subject: { department: { in: ["AI/ML", "AIML"] } } },
  ]);
});

test("an export row uses the offering of the student's branch and batch", () => {
  const offering = (branch, batch) => ({ branch, batch, id: `${branch}-${batch}` });
  const list = [offering("CSE", "O25"), offering("CSE", "O26"), offering("ECE", "O26")];
  assert.equal(pickAllocation(list, { branch: "CSE", batch: "O25" }).id, "CSE-O25");
  assert.equal(pickAllocation(list, { branch: "CSE", batch: "O26" }).id, "CSE-O26");
  assert.equal(pickAllocation(list, { branch: "ECE", batch: "O25" }).id, "ECE-O26");
  assert.equal(pickAllocation([], { branch: "CSE" }), undefined);
});
