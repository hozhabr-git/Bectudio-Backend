# Standalone sidebar brand name

The link above Integrated Brand Brain is retained but hidden by default for
all tenants. This replaces the previous Nazari-only exception.

Set `SHOW_SIDEBAR_BRAND_NAME=true` in the frontend runtime environment to restore
it; unset or `false` hides it. `configuration/server.ts` reads the setting and
the authenticated layout passes it to Sidebar. Local setup uses `.env.local`.
Production uses `/opt/bextudio-unified/web.env`; recreate `unified-web` after
changing its runtime environment. No frontend rebuild is needed just to toggle
the flag. The existing development-user navigation remains unchanged.

Backup: `/opt/backup/sidebar-brand-config-20261230/source-before.tar.gz` and
`bextudio-unified-web:before-sidebar-brand-config-20261230`.
22 sidebar tests, TypeScript and targeted lint checks pass. Browser verification
checks Nazari, Kondor, Vantori and Zarif Mosavar on desktop and mobile, without
changing brand records. No database or routing changes are involved.

Live verification passed on all four tenants at 1440px and 390px on 2026-12-30.
