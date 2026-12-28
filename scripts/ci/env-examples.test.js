// Fails when a tracked env example carries something that looks like a real
// credential. Failure messages name the file and variable, never the value.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const root = path.resolve(__dirname, "../..");
const files = execFileSync("git", ["ls-files", "*.env.example"], {
  cwd: root,
  encoding: "utf8",
})
  .split("\n")
  .filter(Boolean);

const SECRET_KEYS =
  /^(INTERNAL_SECRET|INTERNAL_BOT_SECRET|JWT_SECURITY_KEY|LANDING_JWT_SECURITY_KEY|VAPID_(PUBLIC|PRIVATE)_KEY)$/;
// Throwaway logins of the local Docker Compose database, or obvious blanks.
const DB_PASSWORDS = /^(password|your_[a-z_]+)$/;

function assignments(file) {
  return fs
    .readFileSync(path.join(root, file), "utf8")
    .split("\n")
    .map((line) => line.match(/^\s*(?:#\s*)?([A-Z][A-Z0-9_]*)=(.*)$/))
    .filter(Boolean)
    .map(([, key, raw]) => {
      const quoted = raw.match(/^(["'])(.*?)\1/);
      return { key, value: quoted ? quoted[2] : raw.split(/\s+#/)[0].trim() };
    });
}

test("env example files are tracked", () => {
  assert.ok(files.includes("secrets.env.example"));
  assert.ok(files.includes("apps/uniz-notifications/.env.example"));
});

for (const file of files) {
  test(`${file} holds placeholders only`, () => {
    for (const { key, value } of assignments(file)) {
      if (SECRET_KEYS.test(key) && value) {
        assert.ok(
          value.startsWith("your_"),
          `${file}: ${key} must be a your_... placeholder`,
        );
      }
      const login = value.match(/^postgres(?:ql)?:\/\/[^:/@]+:([^@]+)@/);
      if (login) {
        assert.ok(
          DB_PASSWORDS.test(login[1]),
          `${file}: ${key} must use a placeholder database password`,
        );
      }
    }
  });
}
