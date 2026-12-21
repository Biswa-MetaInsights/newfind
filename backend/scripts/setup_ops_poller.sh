#!/usr/bin/env bash
# One-time setup: lets NewFind's backend be operated without a computer.
#
# Run once on the NewFind server as root (the Hetzner web console works):
#   cd /opt/newfind && git pull --ff-only origin deployment/hetzner-backend && bash backend/scripts/setup_ops_poller.sh
#
# It installs a timer that, every 2 minutes, reads ops/request.json on the
# repository's main branch (public, read-only; nothing on this server listens
# for it). When that file's "id" changes, it runs the requested action once:
#   deploy        fast-forward to deployment/hetzner-backend, then the guarded
#                 release (backup + verified restore, health-gated rollout)
#   grant-admin   make an existing account an admin   (value = email)
#   status        record branch/commit/containers in the log
# Only these actions exist; values are validated. A request runs at most once.
# Log: /var/log/newfind-ops.log. Remove: systemctl disable --now newfind-ops.timer
set -euo pipefail
umask 077
[ "$(id -u)" -eq 0 ] || { echo "Run as root." >&2; exit 1; }
[ -d /opt/newfind/.git ] || { echo "/opt/newfind is not a git checkout." >&2; exit 1; }
command -v curl >/dev/null || { echo "curl is required." >&2; exit 1; }

install -d -m 700 /var/lib/newfind-ops
cat > /usr/local/sbin/newfind-ops <<'OPS'
#!/usr/bin/env bash
# Runs one NewFind operation. Usage: newfind-ops ACTION [VALUE]
set -euo pipefail
umask 077
cd /opt/newfind
action=${1:-status}; value=${2:-}
BRANCH=deployment/hetzner-backend
case "$action" in
  status)
    echo "branch: $(git rev-parse --abbrev-ref HEAD)  commit: $(git rev-parse HEAD)"
    docker ps --filter label=com.docker.compose.project=newfind --format '{{.Names}}\t{{.Status}}'
    ;;
  deploy)
    if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
      echo "Server checkout has local changes; not deploying:"; git status --short --untracked-files=no; exit 1
    fi
    before=$(git rev-parse HEAD)
    git fetch --quiet origin "$BRANCH"
    [ "$(git rev-parse --abbrev-ref HEAD)" = "$BRANCH" ] || git checkout --quiet "$BRANCH"
    git merge --ff-only --quiet FETCH_HEAD
    echo "code: $before -> $(git rev-parse HEAD)"
    python3 backend/scripts/release_core.py
    ;;
  grant-admin)
    [[ "$value" =~ ^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]] || { echo "grant-admin needs an email"; exit 2; }
    python3 backend/scripts/grant_admin.py "$value"
    ;;
  *) echo "unknown action: $action"; exit 2 ;;
esac
OPS
chmod 755 /usr/local/sbin/newfind-ops

cat > /usr/local/sbin/newfind-ops-poll <<'POLL'
#!/usr/bin/env bash
# Reads ops/request.json from main and runs it once per new id.
set -uo pipefail
exec 9>/run/newfind-ops.lock
flock -n 9 || exit 0
url=https://api.github.com/repos/Biswa-MetaInsights/newfind/contents/ops/request.json?ref=main
request=$(curl -fsS --max-time 20 -H 'Accept: application/vnd.github.raw+json' "$url") || exit 0
read -r id action value < <(python3 -c '
import json, re, sys
try:
    r = json.loads(sys.stdin.read())
    i, a, v = str(r.get("id", "")), str(r.get("action", "")), str(r.get("value", ""))
except Exception:
    sys.exit(0)
ok = re.fullmatch(r"[A-Za-z0-9_-]{1,64}", i) and a in {"status", "deploy", "grant-admin"} \
     and re.fullmatch(r"[A-Za-z0-9@._%+-]{0,254}", v)
print(i, a, v or "-") if ok else None
' <<<"$request")
[ -n "${id:-}" ] || exit 0
last=$(cat /var/lib/newfind-ops/last-id 2>/dev/null || true)
[ "$id" != "$last" ] || exit 0
echo "$id" > /var/lib/newfind-ops/last-id   # record first: a request never runs twice
[ "$value" = "-" ] && value=""
{
  echo "=== $(date -Is) request $id: $action $value"
  /usr/local/sbin/newfind-ops "$action" "$value"; echo "=== exit $?"
} >> /var/log/newfind-ops.log 2>&1
POLL
chmod 755 /usr/local/sbin/newfind-ops-poll

# Requests already on main when this is installed are treated as done.
curl -fsS --max-time 20 -H 'Accept: application/vnd.github.raw+json' \
  https://api.github.com/repos/Biswa-MetaInsights/newfind/contents/ops/request.json?ref=main 2>/dev/null \
  | python3 -c 'import json,sys; print(json.load(sys.stdin).get("id",""))' > /var/lib/newfind-ops/last-id 2>/dev/null || true

cat > /etc/systemd/system/newfind-ops.service <<'UNIT'
[Unit]
Description=Run a requested NewFind operation (ops/request.json on main)
After=network-online.target docker.service
[Service]
Type=oneshot
ExecStart=/usr/local/sbin/newfind-ops-poll
TimeoutStartSec=45min
UNIT
cat > /etc/systemd/system/newfind-ops.timer <<'UNIT'
[Unit]
Description=Check for NewFind operation requests every 2 minutes
[Timer]
OnBootSec=2min
OnUnitActiveSec=2min
[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
systemctl enable --now newfind-ops.timer
echo "NewFind ops poller installed. Log: /var/log/newfind-ops.log"
