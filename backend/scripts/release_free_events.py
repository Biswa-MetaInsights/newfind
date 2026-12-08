"""Deploy only the NewFind event API after verified backup and rollback tagging."""
import json
import os
from datetime import datetime, timezone
from pathlib import Path
import sys

from release_core import ROOT, COMPOSE, run, output


def main():
    os.chdir(ROOT)
    os.umask(0o077)
    run(COMPOSE + ['config', '--quiet'])
    stamp = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')
    state = ROOT / '.releases' / ('free-events-' + stamp)
    state.mkdir(mode=0o700, parents=True)
    watched = ['talktofile-backend-1', 'talktofile-web-1', 'voicetranslator-voicetranslator-1',
               'newfind-auth-1', 'newfind-user-1', 'newfind-ticketing-1', 'newfind-gateway-1']
    starts = {name: output(['docker', 'inspect', '-f', '{{.State.StartedAt}}', name]) for name in watched}
    image = output(['docker', 'inspect', '-f', '{{.Image}}', 'newfind-event-1'])
    rollback = 'newfind-event:rollback-free-events-' + stamp
    run(['docker', 'tag', image, rollback])
    (state / 'rollback.json').write_text(json.dumps({'event_image': rollback, 'starts': starts,
                                                   'commit': output(['git', 'rev-parse', 'HEAD'])}))
    (state / 'rollback.yaml').write_text('services:\n  event:\n    image: ' + rollback + '\n')
    run([sys.executable, 'backend/scripts/database_backup.py'])
    run([sys.executable, 'backend/scripts/database_backup.py', '--verify-latest'])
    run(COMPOSE + ['build', 'event'])
    # Import modules without starting another API or changing native event data.
    run(COMPOSE + ['run', '--rm', '--no-deps', 'event', 'python', '-c',
                  'import main; from backend.shared.free_events import normalize_openagenda; print("PASS free-event startup preflight")'])
    run(COMPOSE + ['up', '-d', '--no-deps', '--no-build', '--wait', '--wait-timeout', '180', 'event'])
    for name, start in starts.items():
        if output(['docker', 'inspect', '-f', '{{.State.StartedAt}}', name]) != start:
            raise RuntimeError('An unrelated service changed start time; investigate')
    print('PASS event API healthy; unrelated services unchanged. Rollback: ' + str(state), flush=True)


if __name__ == '__main__':
    main()
