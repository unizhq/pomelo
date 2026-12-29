const test = require("node:test");
const assert = require("node:assert");
const { facultyConflictMessage } = require("../dist/utils/faculty-conflict");

test("the message names the value that clashed", () => {
  assert.match(facultyConflictMessage({ meta: { target: ["email"] } }), /email is already used/);
  assert.match(facultyConflictMessage({ meta: { target: ["username"] } }), /this username already exists/);
  assert.match(
    facultyConflictMessage({ meta: { target: "FacultyProfile_username_lower_key" } }),
    /this username already exists/,
  );
  assert.equal(facultyConflictMessage({}), "This faculty profile already exists.");
});
