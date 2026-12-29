"""Configure the central server to use the isolated Nazari studio-access API.

Run against the central source, not the local Nest frontend:
    python3 connect-studios.py /opt/bextudio
No secrets are written by this script.
"""
from pathlib import Path
import sys

path = Path(sys.argv[1]) / "docker-compose.yml"
source = path.read_text()
setting = "      CENTRAL_STUDIO_BACKEND_URL: http://nazari-backend:4000/api/v1\n"
anchor = "      ADMIN_BASE_URL: https://app.bextudio.com/admin\n"
if setting not in source:
    if source.count(anchor) != 1 or "CENTRAL_STUDIO_BACKEND_URL:" in source:
        raise SystemExit("Unexpected central Compose configuration; inspect before changing it.")
    path.write_text(source.replace(anchor, anchor + setting))
print("Central studio backend connection configured.")
