"""Run the reviewed collector inside NewFind's existing event container.

No images are rebuilt and no application is restarted. The default is a dry run;
--apply first makes and verifies a protected NewFind database backup. Credentials
remain inside the event container. This command installs no recurring timer.
"""
import argparse
import json
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[2]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apply', action='store_true')
    parser.add_argument('--per-country', type=int, default=300, choices=range(1, 1001))
    args = parser.parse_args()
    if args.apply:
        backup = ROOT / 'backend/scripts/database_backup.py'
        subprocess.run([sys.executable, str(backup)], cwd=ROOT, check=True, timeout=900)
        subprocess.run([sys.executable, str(backup), '--verify-latest'],
                       cwd=ROOT, check=True, timeout=900)
    command = ['docker', 'compose', '-p', 'newfind', 'exec', '-T', 'event',
               'python', '-', '--per-country', str(args.per_country)]
    if not args.apply:
        command.append('--dry-run')
    source = (ROOT / 'backend/shared/free_events.py').read_bytes()
    result = subprocess.run(command, cwd=ROOT, input=source, capture_output=True, timeout=1800)
    if result.returncode:
        raise SystemExit('Catalogue refresh failed; inspect private service logs')
    summary = json.loads(result.stdout)
    compact = {key: value for key, value in summary.items() if key != 'cities'}
    compact['city_count'] = len(summary.get('cities', {}))
    print(json.dumps(compact), flush=True)
    if summary['errors'] or summary['failed']:
        raise SystemExit('Some event sources failed; review the summary before retrying')


if __name__ == '__main__':
    main()
