#!/usr/bin/env bash
# Restart one part of the login path on the VPS, then check that it recovered.
# Sent to the VPS by .github/workflows/vps-restart.yml.
# Usage: vps-restart.sh pgbouncer|postgresql|auth
set -euo pipefail

export KUBECONFIG="${KUBECONFIG:-/etc/rancher/k3s/k3s.yaml}"
API_URL="${API_URL:-https://api-uniz.rguktong.in/api/v1}"

case "${1:-}" in
  pgbouncer)
    systemctl restart pgbouncer
    echo "pgbouncer: $(systemctl is-active pgbouncer)"
    ;;
  postgresql)
    # The umbrella unit restarts every installed cluster.
    systemctl restart postgresql
    echo "postgresql: $(systemctl is-active postgresql)"
    ;;
  auth)
    kubectl rollout restart deployment/uniz-auth-service
    kubectl rollout status deployment/uniz-auth-service --timeout=180s
    ;;
  *)
    echo "Usage: $0 pgbouncer|postgresql|auth" >&2
    exit 2
    ;;
esac

# An unknown user answers 400 only when the database query worked.
sleep 10
code=$(curl -sS -o /dev/null -w '%{http_code}' --max-time 20 -X POST "$API_URL/auth/otp/verify" \
  -H 'Content-Type: application/json' -d '{"username":"SMOKENOUSER","otp":"000000"}' || echo 000)
if [[ "$code" == "400" ]]; then
  echo "Database check passed (400)."
else
  echo "Database check failed (got $code, want 400)."
  exit 1
fi
