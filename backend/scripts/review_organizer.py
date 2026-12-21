"""Review organiser applications: only a verified organiser can publish events.

Runs inside NewFind's existing user container, so the internal key never leaves
it and no service port is opened. Nothing is restarted.

    python backend/scripts/review_organizer.py list                 # pending applications
    python backend/scripts/review_organizer.py list --status verified
    python backend/scripts/review_organizer.py approve <user_id>
    python backend/scripts/review_organizer.py revoke <user_id>     # back to unverified

Revoking stops new publishing; it does not unpublish events that are already live.
"""
import argparse
import json
from pathlib import Path
import subprocess
from uuid import UUID

ROOT = Path(__file__).resolve().parents[2]

# Executed by the container's own Python; reads INTERNAL_API_KEY from its env.
CLIENT = r'''
import json, os, sys, urllib.request
method, path, body = sys.argv[1], sys.argv[2], sys.argv[3] or None
request = urllib.request.Request('http://127.0.0.1:8002' + path, method=method,
    data=body.encode() if body else None,
    headers={'X-Internal-Key': os.environ['INTERNAL_API_KEY'], 'Content-Type': 'application/json'})
with urllib.request.urlopen(request, timeout=10) as response:
    print(response.read().decode())
'''


def call(method, path, body=None):
    command = ['docker', 'compose', '-p', 'newfind', 'exec', '-T', 'user',
               'python', '-c', CLIENT, method, path, json.dumps(body) if body else '']
    result = subprocess.run(command, cwd=ROOT, capture_output=True, text=True, timeout=60)
    if result.returncode:
        raise SystemExit('Organizer review failed: ' + (result.stderr.strip().splitlines() or ['no output'])[-1])
    return json.loads(result.stdout)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest='action', required=True)
    listing = sub.add_parser('list')
    listing.add_argument('--status', default='pending', choices=['pending', 'verified', 'unverified'])
    for action in ('approve', 'revoke'):
        sub.add_parser(action).add_argument('user_id', type=UUID)
    args = parser.parse_args()
    if args.action == 'list':
        print(json.dumps(call('GET', f'/users/internal/organizers?status={args.status}'), indent=2))
        return
    status = 'verified' if args.action == 'approve' else 'unverified'
    print(json.dumps(call('PUT', f'/users/internal/{args.user_id}/organizer/verification',
                          {'verification_status': status})))


if __name__ == '__main__':
    main()
