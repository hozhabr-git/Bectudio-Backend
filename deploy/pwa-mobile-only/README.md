# Mobile-only install button

The shared root layout supplies the install banner below the existing `md`
breakpoint (768px). Desktop copies were removed from AppNavbar and AuthShell,
covering authenticated pages, login, registration, join and admin login.
The manifest, service worker, install event capture and prompt behavior are
unchanged. The phone-specific tenant installation report remains under
investigation; this release only changes button placement.

Server backups created before modifying sources:
- `/opt/backup/pwa-mobile-only-20261230/source-before.tar.gz` (AppNavbar)
- `/opt/backup/pwa-mobile-only-20261230/auth-before.tar.gz` (AuthShell and tests)
- `bextudio-unified-web:before-pwa-mobile-only-20261230` (previous image)

Only the unified frontend is rebuilt and recreated. No database changes.
Local lint, TypeScript and the 10 existing PWA tests pass.

Read-only browser verification uses private short-lived sessions from
`deploy/brand-questions/browser-sessions.cjs` and checks authenticated pages at
390, 767, 768 and 1440px plus login at 390 and 1440px:

```sh
NODE_PATH=Frontend/node_modules node deploy/pwa-mobile-only/browser-smoke.cjs
```

Remove the temporary session file after verification. This checks responsive
visibility, not installation on a physical Android or iOS device.

Live verification passed on 2026-12-30 for app, Nazari, Kondor and Vantori
(24 visibility checks across authenticated and login pages). The frontend
container is healthy. Temporary verification tokens were removed.
