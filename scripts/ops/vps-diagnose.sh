#!/usr/bin/env bash
# Read-only health report for the production VPS.
# The repository is public, so its Actions logs are public too. This script never
# prints raw log lines, environment values or connection strings: logs are reduced
# to counts of known error phrases, and public IP addresses are masked.

# Error phrases that are safe to publish. Add to this list, do not print log lines.
KNOWN_ERRORS="P1[0-9]{3}|P2024|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EHOSTUNREACH|ENOTFOUND|Can't reach database server|Authentication failed against database server|password authentication failed|no pg_hba\.conf entry|too many clients|too many connections|remaining connection slots|Timed out fetching a new connection|Server has closed the connection|No space left on device|the database system is (starting up|shutting down|in recovery mode)|could not bind|Cannot assign requested address|server login failed|query_wait_timeout|OOMKilled|Out of memory"

count_errors() {
  local out
  out=$(grep -ohiE "$KNOWN_ERRORS" | sort | uniq -c | sort -rn)
  printf '%s\n' "${out:-  no known error phrases}"
}

# Keep loopback and private addresses, hide every other IPv4 address.
mask_public_ips() {
  awk '{
    line = $0; out = ""
    while (match(line, /[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+/)) {
      ip = substr(line, RSTART, RLENGTH)
      if (ip !~ /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.|0\.0\.0\.0$)/) ip = "<public-ip>"
      out = out substr(line, 1, RSTART - 1) ip
      line = substr(line, RSTART + RLENGTH)
    }
    print out line
  }'
}

section() { printf '\n== %s ==\n' "$1"; }

main() {
  export KUBECONFIG="${KUBECONFIG:-/etc/rancher/k3s/k3s.yaml}"

  section "host"
  uptime
  df -h / | tail -1
  free -h | head -2

  section "services"
  local units unit
  units=$( { echo postgresql.service; echo pgbouncer.service; echo k3s.service
    systemctl list-units --all --plain --no-legend 'postgresql@*' 2>/dev/null | awk '{print $1}'; } | sort -u)
  for unit in $units; do
    printf '%-32s %-10s since %s\n' "$unit" "$(systemctl is-active "$unit" 2>/dev/null)" \
      "$(systemctl show -p ActiveEnterTimestamp --value "$unit" 2>/dev/null)"
  done

  section "docker containers (database)"
  docker ps -a --format '{{.Names}}  {{.Status}}' 2>/dev/null | grep -iE 'postgres|bouncer' || echo "none"

  section "database container history"
  docker inspect -f 'restart policy: {{.HostConfig.RestartPolicy.Name}}
restart count:  {{.RestartCount}}
started at:     {{.State.StartedAt}}
finished at:    {{.State.FinishedAt}}
exit code:      {{.State.ExitCode}}
killed for memory: {{.State.OOMKilled}}' uniz-postgres 2>/dev/null || echo "uniz-postgres not found"
  echo "errors in its log, last 3 days:"
  docker logs --since 72h uniz-postgres 2>&1 | count_errors
  echo "recent reboots:"
  last -x reboot 2>/dev/null | head -3 | awk '{print $5, $6, $7, $8}'

  section "listening database ports"
  ss -ltn 2>/dev/null | awk '$4 ~ /:(5432|5433|6432)$/ {print $4}' | mask_public_ips

  section "firewall"
  ufw status verbose 2>/dev/null | mask_public_ips | sed -E 's/#.*$//'

  section "pods"
  kubectl get pods 2>&1 | grep -E 'NAME|uniz-' | mask_public_ips

  section "database query from the auth pod"
  kubectl exec deploy/uniz-auth-service -- node -e '
    const paths = ["./src/generated/prisma", "./dist/generated/prisma", "@prisma/client"];
    let Client;
    for (const p of paths) { try { Client = require(require.resolve(p, { paths: [process.cwd()] })).PrismaClient; break; } catch {} }
    if (!Client) { console.log("prisma client not found"); process.exit(0); }
    const db = new Client();
    db.$queryRawUnsafe("SELECT 1").then(
      () => { console.log("query ok"); process.exit(0); },
      (e) => { console.log("query failed", e.errorCode || e.code || "", e.message); process.exit(0); });
  ' </dev/null 2>&1 | grep -ohiE "query ok|query failed|prisma client not found|$KNOWN_ERRORS" | sort -u

  local dep
  for dep in uniz-auth-service uniz-user-service; do
    section "errors in $dep logs, last 2 hours"
    kubectl logs "deploy/$dep" --since=2h 2>&1 | count_errors
  done

  for unit in $units pgbouncer; do
    section "errors in $unit journal, last 3 days"
    journalctl -u "$unit" --since "3 days ago" --no-pager 2>/dev/null | count_errors
  done

  section "errors in postgres and pgbouncer log files"
  local file
  for file in /var/log/postgresql/*.log; do
    [[ -r "$file" ]] || continue
    echo "$(basename "$file"):"
    tail -n 2000 "$file" | count_errors
  done
}

if [[ "${BASH_SOURCE[0]:-$0}" == "$0" ]]; then
  main "$@"
fi
