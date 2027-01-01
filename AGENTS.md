# Agent instructions

Before any UI change (components, pages, styles, tokens, assets, or user-facing copy), read [docs/ui-guidance/design-rules.md](docs/ui-guidance/design-rules.md) and follow it.

Open pull requests against `staging` if that branch exists on the remote; otherwise against `main`.

Do not add AI attribution in commits or pull requests. No `Co-Authored-By` lines, and no "generated with" or similar footers.

## Reading and changing the production VPS

There is no direct SSH from cloud agent sessions. Use these GitHub Actions workflows, which connect over SSH with the deploy secrets. Logs are public, so never add a step that prints raw log lines or secrets.

- **VPS diagnostics** (`vps-diagnose.yml`): read-only report of services, database container, ports, firewall, pods and counts of known errors. Start here.
- **VPS restart** (`vps-restart.yml`): restarts `auth`, `pgbouncer` or `database`. Run it only when the owner asks. Type `restart` to confirm.
- **Login monitor** (`login-monitor.yml`): checks every 15 minutes that the login path can query the database.

The app database is the `uniz-postgres` Docker container. The host also runs a `postgresql` service, which is not the app database. Anything else on the server needs a new or extended workflow, merged to `main` first.
