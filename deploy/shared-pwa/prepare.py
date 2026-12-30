"""Add the existing PWA to a shared Supabase frontend source snapshot.

Usage: python3 deploy/shared-pwa/prepare.py /path/to/shared-source
Deploy only files in shared-pwa-manifest.json; do not replace the frontend.
"""

import json
from pathlib import Path
import shutil
import sys

source = Path(__file__).resolve().parents[2] / "Frontend"
target = Path(sys.argv[1]).resolve()
files = [
    "app/manifest.ts",
    "app/pwa-icon/[size]/route.ts",
    "components/app/PwaInstallButton.tsx",
    "public/sw.js",
]

layout_path = target / "app/layout.tsx"
layout = layout_path.read_text()
if "data-pwa-install-banner" not in layout:
    anchor = 'import { StaleDeploymentGuard }'
    assert anchor in layout, "Expected shared root layout import"
    layout = layout.replace(anchor, 'import { PwaInstallButton } from "@/components/app/PwaInstallButton";\n\n' + anchor, 1)
    anchor = '  description: "Bextudio Platform MVP foundation",'
    assert anchor in layout, "Expected metadata description"
    layout = layout.replace(anchor, anchor + '''
  applicationName: "bextudio",
  manifest: "/manifest.webmanifest",
  icons: { apple: [{ url: "/pwa-icon/180", sizes: "180x180", type: "image/png" }] },
  appleWebApp: { capable: true, statusBarStyle: "default", title: "bextudio" },''', 1)
    anchor = "        <StaleDeploymentGuard />"
    assert anchor in layout, "Expected shared root body"
    layout = layout.replace(anchor, anchor + '''
        <header
          data-pwa-install-banner
          className="relative z-40 flex w-full justify-center border-b border-primary/15 bg-background/90 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-xl"
        >
          <PwaInstallButton />
        </header>''', 1)

dockerfile_path = target / "docker/app/Dockerfile"
dockerfile = dockerfile_path.read_text()
if "COPY --from=build /app/public ./public" not in dockerfile:
    anchor = "COPY --from=build /app/.next/static ./.next/static"
    assert anchor in dockerfile, "Expected standalone Docker image"
    dockerfile = dockerfile.replace(anchor, anchor + "\nCOPY --from=build /app/public ./public", 1)

for name in files:
    destination = target / name
    destination.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(source / name, destination)
layout_path.write_text(layout)
dockerfile_path.write_text(dockerfile)
files += ["app/layout.tsx", "docker/app/Dockerfile"]
(target / "shared-pwa-manifest.json").write_text(json.dumps(files, indent=2) + "\n")
print(f"Prepared {len(files)} PWA files in {target}")
