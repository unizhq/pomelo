const test = require("node:test");
const assert = require("node:assert");
const { execFileSync } = require("node:child_process");
const path = require("node:path");

const script = path.join(__dirname, "vps-diagnose.sh");

function filter(fn, input) {
  return execFileSync("bash", ["-c", `source "$1"; ${fn}`, "bash", script], {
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
