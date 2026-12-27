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
