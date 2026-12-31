const test = require("node:test");
const assert = require("node:assert");
const { execFileSync } = require("node:child_process");

// Run one filter function from the script. The script is sourced by a fixed
// relative path, so no file system path becomes part of the shell command.
function filter(fn, input) {
  return execFileSync("bash", ["-c", `source ./vps-diagnose.sh; ${fn}`], {
    cwd: __dirname,
    input,
    encoding: "utf8",
  });
}

test("log lines are reduced to known error phrases", () => {
  const out = filter(
    "count_errors",
    "prisma:error P1001 Can't reach database server at db.internal:5432 for R200001 a@b.com\n" +
      'postgresql://admin:hunter2@10.0.0.1/uniz password authentication failed for user "admin"\n',
  );
  assert.match(out, /P1001/);
  assert.match(out, /password authentication failed/);
  assert.doesNotMatch(out, /hunter2|admin|R200001|a@b\.com|db\.internal/);
});

test("public addresses are masked and private ones kept", () => {
  const out = filter(
    "mask_public_ips",
    "10.42.0.1:5432 127.0.0.1:6432 203.0.113.9:5432\n",
  );
  assert.strictEqual(
    out.trim(),
    "10.42.0.1:5432 127.0.0.1:6432 <public-ip>:5432",
  );
});
