const test = require("node:test");
const assert = require("node:assert/strict");
const {
  StudentUpdateSchema,
  AdminUpdateStudentSchema,
} = require("../dist/utils/student-update-schema");

test("an address-only save keeps the address", () => {
  assert.deepEqual(StudentUpdateSchema.parse({ address: "523213" }), {
    address: "523213",
  });
});

test("a student can clear optional fields", () => {
  const body = { address: "", bloodGroup: "", fatherEmail: "", motherName: "" };
  assert.deepEqual(StudentUpdateSchema.parse(body), body);
});

test("clearing the phone number is rejected with a readable message", () => {
  const result = StudentUpdateSchema.safeParse({ phoneNumber: "" });
  assert.equal(result.success, false);
  assert.match(result.error.issues[0].message, /10 to 15 digits/);
});

test("admin saves still ignore blank inputs", () => {
  assert.deepEqual(
    AdminUpdateStudentSchema.parse({ address: "", phone: "", section: "A" }),
    { section: "A" },
  );
});

test("students can self-correct name, gender, date of birth and room", () => {
  const parsed = StudentUpdateSchema.parse({
    name: "Nadipudi Tejesh",
    gender: "M",
    dateOfBirth: "2004-05-12",
    roomno: "B-214",
  });
  assert.equal(parsed.name, "Nadipudi Tejesh");
  assert.equal(parsed.gender, "M");
  assert.equal(parsed.roomno, "B-214");
  assert.ok(parsed.dateOfBirth instanceof Date);
});

test("invalid self-service gender values are rejected", () => {
  const result = StudentUpdateSchema.safeParse({ gender: "X" });
  assert.equal(result.success, false);
});
