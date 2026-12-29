# Central admin UI compatibility release

`app.bextudio.com` runs `/opt/bextudio` (`bextudio-web-1`), separately from the
Nazari Nest-backed deployment. Its original admin layout had no navigation
sidebar or language controls. Copying the entire local frontend would replace
the central Supabase authentication and data operations with incompatible Nest
calls.

`prepare.py` ports the local admin presentation onto a snapshot of the central
source. It generates an explicit `central-admin-ui-manifest.json`; deploy only
those files. It adds the sidebar, an accessible mobile drawer, localized
overview and navigation, independent admin language selection, locally hosted
Helvetica/IRANSans, and the local skills-panel arrangement. Fonts and styling
are scoped to the admin area. The mobile back bar wraps and leaves room for the
navigation trigger.

Compatibility adaptations:

- Sign-out continues to use the central Supabase server action.
- Add Member has its own navigation destination and uses the existing central
  brand query and account-creation form/action.
- Brand/member management, access keys, permissions, activity storage and skill
  import actions keep their central implementations.
- Canvas uploads and owner-command history require the newer Nest backend and
  are not exposed as broken links on the central admin. This release does not
  migrate those features or their databases.
- Customer layouts, authentication configuration, tenant routing and Nazari
  source are not included in the release.

Preparation on December 29, 2026 used
`/tmp/bextudio-central-admin-ui-20261229`. The existing authentication,
access-key and VIP-skill suites passed (22 tests). TypeScript and targeted lint
passed. Every sidebar destination was checked against an existing page.
Graphify was unavailable in the local environment.

Server rollback directory: `/opt/backup/central-admin-ui-20261229/`.
The original existing files are in `source-before.tar.gz` and
`source-before-mobile-header.tar.gz`; `new-files.json` lists newly added files.
The final manifest contains 19 presentation files and 11 font files. The previous application image is tagged
`bextudio-web:before-admin-ui-20261229`. Only the central `web` service is rebuilt
and recreated. Restore the image together with the original source if rolling
back; do not restore or overwrite databases for this UI release.

Authenticated browser verification needs an existing administrator session. The
configured seed email has no profile in the production database; the check did
not create an account, reset a password or elevate a user's role.

Published successfully with deployment ID `20261229134322`. The Docker build,
production TypeScript validation and container health checks passed. The central
admin, member and skill routes retain login protection; the login UI loaded
without JavaScript, stylesheet, font or request errors. All three admin
stylesheets, fifteen font assets (including legacy root fonts) and five admin
JavaScript chunks returned successfully from the public host. All thirty
deployed files matched the validated snapshot. Checksums also confirmed the
original central authentication, brand actions, skill actions, root layout and
customer stylesheet were preserved.

The central frontend and Nazari frontend/backend are healthy with zero restarts
and no OOM. Nazari's login form rendered successfully in a fresh browser context.
A cross-origin `networkidle` wait timed out during an earlier smoke check; the
fresh-context document/form check and HTTP redirect check both passed. The
protected admin layout still awaits a signed-in visual check; no authenticated
desktop/mobile screenshots are claimed for this release.

## Studios and member access connection

The follow-up release adds the local studio manager to the central admin at
`/admin/agent-access` and promotes its link to the main navigation. Nazari is
selected initially. Connected brands use their live backend's catalog,
assignments, visibility settings, members and overrides. Legacy brands retain
their existing member controls and explicitly identify the absence of a studio
connection. Backend failures do not fall back to the legacy mirror.

The compatibility source lives in `overlay/`, including its tests. `prepare.py`
applies it after the presentation changes. `connect-studios.py /opt/bextudio`
adds the server-only `CENTRAL_STUDIO_BACKEND_URL` Compose setting. It must point
to the `/api/v1` root of the isolated backend. Do not copy these Supabase
adapters into the local Nest frontend.

The backend exposes only four central-session endpoints under
`/api/v1/central-admin/studio-access`: brand listing, workspace reading,
studio visibility updates, and member overrides. Each call verifies the
Supabase session with the configured auth service and independently requires
an authoritative `PLATFORM_OWNER` profile. The native backend authentication
remains unchanged on every other controller. Roles in user metadata or caller
headers are not accepted. The trusted service URL/key are supplied to the
backend through Compose; keys are never sent to the browser. Changes are
recorded in the backend activity log with their central actor identity.

Visibility is read by the Nazari application on its next page request or
refresh. A tab already open on a brand page may need a refresh to see an admin
change. No brand settings or question/answer data are replaced during deploy.

Validation: 19 real-PostgreSQL API tests, 9 central-authorization tests and 30
frontend tests passed, including visibility toggles, rejected saves, member
overrides, role checks and brand isolation. TypeScript and targeted frontend
lint passed. The PostgreSQL test suite uses only the isolated `nexus_test`
database. Graphify remains unavailable.

Rollback directory: `/opt/backup/central-studio-access-20261229/`.
It contains source archives, file manifests, a pre-deploy settings/data
fingerprint, and build logs. Rollback image tags are
`bextudio-web:before-central-studios-20261229` and
`bextudio-nazari-nazari-backend:before-central-studios-20261229`.
Restore the matching source/Compose files and images, remove newly added files
listed in the backup, and recreate only those two services. No database restore
or schema migration is required for this release.

Published as central deployment `20261229140715`. Both production builds
passed. The deployed studio manager's six public JavaScript chunks returned
200, and all ten changed central files match the validated snapshot. The
internal Supabase gateway listens on port 8000 (its image's exposed-port
metadata is not the listener configuration); the connection now uses that
port and successfully reads platform-owner profiles. Invalid sessions and
unauthenticated requests are denied.

Post-deploy browser checks confirmed Nazari owner login, home rendering and
refresh, hidden inactive service links, and central admin login protection.
The brand-owner session cannot access either admin API. Central web, Nazari
web and Nazari backend are healthy with no restarts or OOM. Nazari's visibility,
member overrides and all 95 saved answers match the pre-deploy fingerprint.
The signed-in central admin visual check still requires an existing platform
administrator session; no account was created, reset or elevated to perform it.
