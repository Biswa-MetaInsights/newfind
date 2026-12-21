"""Grant or revoke NewFind admin access (the organizer approval page).

Admin sign-up is disabled, so this is the only way to make an admin. The person
signs up normally first, then an operator runs, on the host:

    python backend/scripts/grant_admin.py person@example.org
    python backend/scripts/grant_admin.py person@example.org --revoke

It runs inside the existing auth container; nothing is restarted. Both actions
sign the account out everywhere (token version bump), so the new role applies
at their next sign-in and a revoked admin's open sessions stop working at once.
"""
import argparse
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

# Executed by the auth container's own Python, against its own database.
CLIENT = r'''
import sys
from sqlalchemy import func
from app.db.session import SessionLocal
from app.models.user_credentials import UserCredentials, UserRole
email, revoke = sys.argv[1].strip().lower(), sys.argv[2] == "revoke"
with SessionLocal() as db:
    user = db.query(UserCredentials).filter(func.lower(UserCredentials.email) == email).first()
    if not user:
        sys.exit("No account with that email; they must sign up first")
    user.role = UserRole.USER if revoke else UserRole.ADMIN
    user.token_version = (user.token_version or 0) + 1
    db.commit()
    print(f"{email}: role is now {user.role.value}")
'''


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('email')
    parser.add_argument('--revoke', action='store_true')
    args = parser.parse_args()
    command = ['docker', 'compose', '-p', 'newfind', 'exec', '-T', 'auth', 'python', '-c', CLIENT,
               args.email, 'revoke' if args.revoke else 'grant']
    result = subprocess.run(command, cwd=ROOT, capture_output=True, text=True, timeout=60)
    if result.returncode:
        raise SystemExit('Admin change failed: ' + (result.stderr.strip().splitlines() or ['no output'])[-1])
    print(result.stdout.strip())


if __name__ == '__main__':
    main()
