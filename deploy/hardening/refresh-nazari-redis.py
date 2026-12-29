#!/usr/bin/env python3
"""Derive Nazari's Redis URL from its existing password without displaying it."""
import json
import os
from pathlib import Path
import subprocess
from urllib.parse import quote

container = json.loads(subprocess.check_output([
    'docker', 'inspect', 'bextudio-nazari-nazari-web-1']))[0]
environment = dict(item.split('=', 1) for item in container['Config']['Env'])
password = environment.get('REDIS_PASSWORD')
if not password:
    raise SystemExit('Existing REDIS_PASSWORD is missing; no configuration changed.')
destination = Path('/opt/bextudio-nazari/deploy/nazari/runtime.env')
fd = os.open(destination, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
os.fchmod(fd, 0o600)
with os.fdopen(fd, 'w') as stream:
    stream.write('REDIS_URL=redis://:' + quote(password, safe='') + '@redis:6379/0\n')
print('Nazari Redis runtime file written with mode 0600; no credentials printed.')
