const test = require("node:test");
const assert = require("node:assert/strict");
const {
  generateTemporaryPassword,
} = require("../dist/utils/temporary-password");

test("temporary passwords are long, mixed and unique", () => {
  const seen = new Set();
  for (let i = 0; i < 500; i += 1) {
    const password = generateTemporaryPassword();
    assert.equal(password.length, 14);
    assert.match(password, /[A-Z]/);
    assert.match(password, /[a-z]/);
    assert.match(password, /[2-9]/);
    assert.match(password, /[#$%&*+\-=?]/);
    assert.doesNotMatch(password, /[0O1lI@\s]/);
    seen.add(password);
  }
  assert.equal(seen.size, 500);
});
