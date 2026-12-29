#!/usr/bin/env python3
"""Pin the tested Nginx security release in the existing production Compose."""
import datetime
from pathlib import Path
import shutil
import subprocess

image = 'nginx:1.30.9-alpine'
compose = Path('/opt/bextudio/docker-compose.yml')
original = compose.read_text()
lines = []
inside = False
changed = False
for line in original.splitlines(keepends=True):
    if line.startswith('  ') and not line.startswith('    ') and line.strip().endswith(':'):
        inside = line.strip() == 'nginx:'
    if inside and line.startswith('    image:'):
        line = f'    image: {image}\n'
        changed = True
    lines.append(line)
if not changed:
    raise SystemExit('Nginx image setting not found; no changes made.')
stamp = datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ')
backup = Path('/opt/backup') / ('nginx-image-' + stamp)
backup.mkdir(mode=0o700)
shutil.copy2(compose, backup / 'docker-compose.yml')
(backup / 'image-id').write_text(subprocess.check_output([
    'docker', 'inspect', '--format', '{{.Image}}', 'bextudio-nginx-1'], text=True))
compose.write_text(''.join(lines))
try:
    subprocess.run(['docker', 'compose', '--env-file', '/opt/bextudio/docker/.env',
                    '-f', str(compose), 'config', '-q'], check=True)
except subprocess.CalledProcessError:
    compose.write_text(original)
    raise
print('Nginx image pinned:', image, 'Backup:', backup)
