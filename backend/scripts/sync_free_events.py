"""Run the free European catalogue refresh in the existing NewFind container."""
import argparse
import json
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[2]


def install_timer():
    service = ('[Unit]\nDescription=Refresh NewFind free European event listings\nAfter=docker.service\n'
               '[Service]\nType=oneshot\nWorkingDirectory=' + str(ROOT) + '\n'
               'ExecStart=/usr/bin/python3 ' + str(Path(__file__).resolve()) + '\n'
               'UMask=0077\nTimeoutStartSec=1800\n')
    timer = ('[Unit]\nDescription=Refresh NewFind free event listings twice daily\n'
             '[Timer]\nOnCalendar=*-*-* 05,17:15:00 UTC\nPersistent=true\n'
             'RandomizedDelaySec=300\n[Install]\nWantedBy=timers.target\n')
    for suffix, content in [('service', service), ('timer', timer)]:
        path = Path('/etc/systemd/system/newfind-free-events.' + suffix)
        if path.exists() and path.read_text() != content:
            raise RuntimeError('Refusing to overwrite an unrecognized sync unit')
        path.write_text(content)
    subprocess.run(['systemctl', 'daemon-reload'], check=True, capture_output=True)
    subprocess.run(['systemctl', 'enable', '--now', 'newfind-free-events.timer'], check=True, capture_output=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--dry-run', action='store_true')
    parser.add_argument('--install-timer', action='store_true')
    args = parser.parse_args()
    command = ['docker', 'compose', '-p', 'newfind', 'exec', '-T', 'event',
               'python', '-m', 'backend.shared.free_events']
    if args.dry_run:
        command.append('--dry-run')
    result = subprocess.run(command, cwd=ROOT, capture_output=True, timeout=1800)
    if result.returncode:
        raise SystemExit('Free event refresh failed; inspect private service logs')
    summary = json.loads(result.stdout)
    print(json.dumps(summary), flush=True)
    if summary['failed'] or summary['errors']:
        raise SystemExit('Some event sources failed; automatic refresh was not enabled')
    if args.install_timer:
        if args.dry_run or not summary['imported']:
            raise SystemExit('Verify a successful live import before enabling refresh')
        install_timer()
        print('Free European event refresh enabled', flush=True)
