const test = require("node:test");
const assert = require("node:assert/strict");
const {
  institutionalEmail,
  resolveAccountEmail,
} = require("../dist/admin-role");

test("O20 batch mailboxes keep the leading r", () => {
  assert.equal(institutionalEmail("O200039"), "ro200039@rguktong.ac.in");
  assert.equal(institutionalEmail("o200724"), "ro200724@rguktong.ac.in");
});

test("other batches keep the plain username mailbox", () => {
  assert.equal(institutionalEmail("O210008"), "o210008@rguktong.ac.in");
  assert.equal(institutionalEmail("S220647"), "s220647@rguktong.ac.in");
  assert.equal(
    resolveAccountEmail({ username: "O200039" }),
    "ro200039@rguktong.ac.in",
  );
});
