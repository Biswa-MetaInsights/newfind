#!/usr/bin/env bash
# One-time setup so NewFind's backend can be deployed from GitHub Actions
# (the "Backend operations" workflow), e.g. from a phone.
#
# Run once on the NewFind server as root:
#   curl -fsSL https://raw.githubusercontent.com/Biswa-MetaInsights/newfind/main/backend/scripts/setup_deploy_access.sh | bash
#
# What it does:
#   1. Installs /usr/local/sbin/newfind-ops, the ONLY thing the new key can run.
#      It offers a fixed list of actions (status, deploy, grant-admin, organizers,
#      set-openai-key); no shell, no port forwarding.
#   2. Creates a fresh ed25519 key pair, authorises its public half for root with
#      a forced command, and prints ONE line (host, port, key, host key) to paste
#      into the GitHub secret NEWFIND_DEPLOY. The private key is then deleted
#      from this server, so the secret is the only copy.
# Re-running replaces the previous key (the old GitHub secret stops working).
# Remove access: delete the line containing "newfind-actions" from
# /root/.ssh/authorized_keys.
set -euo pipefail
umask 077

[ "$(id -u)" -eq 0 ] || { echo "Run as root (sudo -i first)." >&2; exit 1; }
[ -d /opt/newfind/.git ] || { echo "/opt/newfind is not a git checkout." >&2; exit 1; }
root_login=$(sshd -T 2>/dev/null | awk '$1=="permitrootlogin"{print $2}')
case "$root_login" in
  yes|prohibit-password|without-password|forced-commands-only) ;;
  *) echo "sshd does not allow root key login (PermitRootLogin=$root_login). Stopping." >&2; exit 1 ;;
esac

cat > /usr/local/sbin/newfind-ops <<'OPS'
#!/usr/bin/env bash
# Forced command for the GitHub Actions deploy key. Accepts only these actions.
set -euo pipefail
umask 077
cd /opt/newfind
exec 9>/run/newfind-ops.lock
flock -n 9 || { echo "Another NewFind operation is running." >&2; exit 75; }
read -r action value _ <<<"${SSH_ORIGINAL_COMMAND:-status}"
COMPOSE=(docker compose -p newfind)
BRANCH=deployment/hetzner-backend

case "$action" in
  status)
    echo "branch: $(git rev-parse --abbrev-ref HEAD)  commit: $(git rev-parse HEAD)"
    git status --short --untracked-files=no
    docker ps --filter label=com.docker.compose.project=newfind --format '{{.Names}}\t{{.Status}}'
    ;;
  deploy)
    if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
      echo "Server checkout has local changes; not deploying:" >&2
      git status --short --untracked-files=no >&2; exit 1
    fi
    before=$(git rev-parse HEAD)
    git remote set-url origin https://github.com/Biswa-MetaInsights/newfind.git
    git fetch --quiet origin "$BRANCH"
    if [ "$(git rev-parse --abbrev-ref HEAD)" != "$BRANCH" ]; then git checkout --quiet "$BRANCH"; fi
    git merge --ff-only --quiet FETCH_HEAD
    echo "Code: $before -> $(git rev-parse HEAD)"
    # Guarded release: DB backup + verified restore, one-at-a-time builds,
    # startup preflights, health-gated rollout, TalktoFile start-time check.
    python3 backend/scripts/release_core.py
    ;;
  grant-admin)
    [[ "$value" =~ ^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]] || { echo "Give an email address." >&2; exit 2; }
    python3 backend/scripts/grant_admin.py "$value"
    ;;
  organizers)
    status=${value:-pending}
    [[ "$status" =~ ^(pending|verified|unverified)$ ]] || { echo "Status must be pending, verified or unverified." >&2; exit 2; }
    python3 backend/scripts/review_organizer.py list --status "$status" | python3 -c "$(cat <<'PY'
import json, sys
rows = json.load(sys.stdin)
for o in rows:
    print("%s  %-10s  %s  <%s>" % (o["user_id"], o["verification_status"], o["company_name"], o["company_email"]))
print("%d organiser(s) %s" % (len(rows), sys.argv[1] if len(sys.argv) > 1 else ""))
PY
)" "$status"
    ;;
  set-openai-key)
    IFS= read -r key || true
    [[ "$key" =~ ^sk-[A-Za-z0-9_-]{20,}$ ]] || { echo "No valid OpenAI key received (check the OPENAI_API_KEY secret)." >&2; exit 2; }
    grep -q 'OPENAI_API_KEY' docker-compose.yml || { echo "This release does not pass OPENAI_API_KEY to the event service yet; deploy first." >&2; exit 1; }
    cp -p .env ".env.bak-$(date -u +%Y%m%dT%H%M%SZ)"
    grep -v '^OPENAI_API_KEY=' .env > .env.new || true
    printf 'OPENAI_API_KEY=%s\n' "$key" >> .env.new
    chmod 600 .env.new && mv .env.new .env
    "${COMPOSE[@]}" up -d --no-deps --wait --wait-timeout 180 event
    echo "OpenAI key stored (value not shown); event service restarted and healthy."
    ;;
  *)
    echo "Unknown action. Allowed: status, deploy, grant-admin EMAIL, organizers [STATUS], set-openai-key" >&2
    exit 2
    ;;
esac
OPS
chmod 755 /usr/local/sbin/newfind-ops

workdir=$(mktemp -d)
trap 'rm -rf "$workdir"' EXIT
ssh-keygen -q -t ed25519 -N '' -C newfind-actions -f "$workdir/key"
mkdir -p /root/.ssh && touch /root/.ssh/authorized_keys
grep -v 'newfind-actions' /root/.ssh/authorized_keys > "$workdir/auth" || true
echo "command=\"/usr/local/sbin/newfind-ops\",no-port-forwarding,no-agent-forwarding,no-X11-forwarding,no-pty $(cat "$workdir/key.pub")" >> "$workdir/auth"
cat "$workdir/auth" > /root/.ssh/authorized_keys
chmod 700 /root/.ssh && chmod 600 /root/.ssh/authorized_keys

host=$(ip -4 route get 1.1.1.1 | awk '{for (i = 1; i < NF; i++) if ($i == "src") print $(i + 1)}')
port=$(sshd -T 2>/dev/null | awk '$1=="port"{print $2; exit}')
hostkey=$(cat /etc/ssh/ssh_host_ed25519_key.pub | awk '{print $1" "$2}')
blob=$(python3 - "$host" "${port:-22}" "$workdir/key" "$hostkey" <<'PY'
import base64, json, sys
host, port, key_path, hostkey = sys.argv[1:]
print(base64.b64encode(json.dumps({"host": host, "port": int(port), "user": "root",
      "key": open(key_path).read(),
      "known_hosts": (host if port == "22" else f"[{host}]:{port}") + " " + hostkey}).encode()).decode())
PY
)
echo
echo "=== Copy the ONE line below into the GitHub secret NEWFIND_DEPLOY ==="
echo
echo "$blob"
echo
echo "=== End. The private key is not kept on this server. ==="
