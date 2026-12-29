#!/usr/bin/env python3
"""Apply live resource budgets and persist legacy Compose logging/limits.

Run on the production host as root. Does not recreate containers or touch data.
Backs up each configuration once per invocation before editing it. The Nazari
Compose file is maintained separately in deploy/nazari/compose.yml.
"""
import datetime
import json
from pathlib import Path
import re
import shutil
import subprocess

budgets = json.loads(Path(__file__).with_name('container-budgets.json').read_text())
stamp = datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ')
backup = Path('/opt/backup') / ('container-hardening-' + stamp)
backup.mkdir(mode=0o700)
legacy = Path('/opt/bextudio/docker-compose.yml')
original = legacy.read_text()
# Preserve Compose's !override/!reset tags, extensions, comments and env
# interpolation. A generic YAML serializer can silently destroy those tags.
source = re.sub(r'^    # BEGIN BEXTUDIO LIMITS\n.*?^    # END BEXTUDIO LIMITS\n',
                '', original, flags=re.MULTILINE | re.DOTALL)
lines = []
inside_services = False
found = set()
for line in source.splitlines(keepends=True):
    if re.match(r'^\S[^:]*:', line):
        inside_services = line.startswith('services:')
    lines.append(line)
    match = re.match(r'^  ([a-zA-Z0-9_-]+):\s*$', line) if inside_services else None
    if not match or match[1] not in budgets['bextudio']:
        continue
    service = match[1]
    found.add(service)
    memory, cpus = budgets['bextudio'][service]
    lines.append(f'''    # BEGIN BEXTUDIO LIMITS
    mem_limit: {memory}m
    memswap_limit: {memory * 2}m
    cpus: {cpus}
    pids_limit: 512
    logging:
      driver: json-file
      options:
        max-size: "10m"
        max-file: "3"
    # END BEXTUDIO LIMITS
''')
# The root Compose includes the Supabase services from another file. Add
# overrides for services supplied by that include without editing vendor files.
missing = set(budgets['bextudio']) - found
if missing:
    extra = ''
    for service in sorted(missing):
        memory, cpus = budgets['bextudio'][service]
        extra += f'''  {service}:
    # BEGIN BEXTUDIO LIMITS
    mem_limit: {memory}m
    memswap_limit: {memory * 2}m
    cpus: {cpus}
    pids_limit: 512
    logging:
      driver: json-file
      options:
        max-size: "10m"
        max-file: "3"
    # END BEXTUDIO LIMITS
'''
    combined = ''.join(lines)
    combined = combined.replace('services:\n', 'services:\n' + extra, 1)
    lines = [combined]
shutil.copy2(legacy, backup / legacy.name)
legacy.write_text(''.join(lines))
try:
    subprocess.run(['docker', 'compose', '--env-file', '/opt/bextudio/docker/.env',
                    '-f', str(legacy), 'config', '-q'], check=True)
except subprocess.CalledProcessError:
    legacy.write_text(original)
    raise
daemon = Path('/etc/docker/daemon.json')
daemon_config = json.loads(daemon.read_text()) if daemon.exists() else {}
if daemon.exists():
    shutil.copy2(daemon, backup / 'daemon.json')
daemon_config.update({'log-driver': 'json-file', 'log-opts': {'max-size': '10m', 'max-file': '3'}})
daemon.write_text(json.dumps(daemon_config, indent=2) + '\n')
subprocess.run(['dockerd', '--validate', '--config-file', str(daemon)], check=True)
containers = subprocess.check_output(['docker', 'ps', '-q'], text=True).split()
metadata = json.loads(subprocess.check_output(['docker', 'inspect', *containers]))
for container in metadata:
    labels = container['Config'].get('Labels') or {}
    project = labels.get('com.docker.compose.project')
    service = labels.get('com.docker.compose.service')
    budget = budgets.get(project, {}).get(service)
    if not budget:
        continue
    memory, cpus = budget
    subprocess.run(['docker', 'update', '--memory', f'{memory}m', '--memory-swap',
                    f'{memory * 2}m', '--cpus', str(cpus), '--pids-limit', '512',
                    container['Id']], check=True, stdout=subprocess.DEVNULL)
    print(f'{project}/{service}: {memory} MiB, {cpus} CPUs, 512 PIDs')
print('Backups:', backup)
print('Log rotation applies to newly created containers; existing legacy containers were not restarted.')
