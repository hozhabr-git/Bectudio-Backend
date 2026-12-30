# Shared tenant PWA

The shared Supabase application at `/opt/bextudio` serves `app.bextudio.com`
and the legacy tenant domains. Nazari has its own existing PWA deployment.
`prepare.py` adds the existing PWA component, manifest, icon route and service
worker to a snapshot of the shared source. It adds the button to the root
layout on mobile and desktop, including unauthenticated pages, and ensures
the standalone Docker image contains `public/` (including `sw.js`).

Run `python3 deploy/shared-pwa/prepare.py /path/to/shared-source-snapshot`.
Deploy only the six files in `shared-pwa-manifest.json`. The shared application
already has the component's UI dependencies and English/Persian translation
keys from the central-admin compatibility release. Do not copy the whole
Nest-backed frontend into the shared Supabase application.

Manifest URLs are relative to the current origin: `/home` launches the same
tenant, and `/` is its scope and identity. Browser storage and installation
identities are isolated by origin. Authenticated application responses are
not cached by the worker; it only precaches public PWA metadata and icons.

The button invokes the browser's native install prompt when the browser
provides `beforeinstallprompt`. Browsers still control install eligibility
and require user confirmation. On iOS it displays Share → Add to Home Screen
instructions. It does not download an APK or silently install an application.

## Verification

The existing frontend PWA suite covers manifest/icon dimensions, native
prompt invocation, fallback instructions and installed status (8 tests).
The production Docker build includes TypeScript validation.

Run the public browser check from the repository root:

```sh
NODE_PATH=Frontend/node_modules node deploy/shared-pwa/smoke.cjs
```

Optional arguments select hosts. `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` selects
an installed Chromium binary; `PWA_SCREENSHOT` saves a mobile screenshot of
the first host. The check verifies the button, same-origin manifest, actual
PNG dimensions, active service worker, browser installability and JavaScript
errors on app, Kondor, Ariachic, Autoplaza and Nazari. Mobile emulation is not
a physical-device installation test.

Published as deployment `20261230062612`. All five hosts passed the public
mobile-browser checks, with zero installability errors and a real
`beforeinstallprompt` event observed on each. All PWA endpoints returned 200,
and `/home` retained the same host when redirecting an unauthenticated visitor
to login. The central mobile login screenshot was inspected. All six deployed
source files matched the prepared release. Shared web and Nazari web/backend
remained healthy with zero restarts and no OOM. Graphify was unavailable.

## December 30 release rollback

Server backup: `/opt/backup/shared-pwa-20261230/`.
Image: `bextudio-web:before-shared-pwa-20261230`.
The backup includes `source-before.tar.gz`, the release archive, file manifest,
build log and checksums for authentication, middleware and Compose files.
Only `web` is rebuilt and recreated. No database or routing changes are needed.

To roll back, restore the original root layout and Dockerfile from the source
archive, remove the four added files listed in the manifest, restore the
previous image tag as `bextudio-web`, and recreate only `web` with `--no-deps`.
Do not restore databases or stop the shared stack.
