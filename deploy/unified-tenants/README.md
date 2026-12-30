# Unified tenants deployment

The 2026-12-30 release replaces separate shared/Nazari web applications with one Next.js frontend and one Nest backend for every `*.bextudio.com` tenant. Tenant identity, memberships, media prefixes, and existing feature visibility remain separate.

## Production layout

- Source and Compose: `/opt/bextudio-unified`.
- Containers: `bextudio-unified-unified-web-1` and `bextudio-unified-unified-backend-1`.
- Main database: existing `supabase-db`, database `postgres`. Legacy tables and IDs remain in place; newer Nazari tables and data are merged into this database.
- Audit database: existing Nazari PostgreSQL service, database `nazari_activity`; frontend audit volume is retained.
- Object storage: Supabase Storage API using MinIO, bucket `bextudio-objects` internally. Logical private buckets include `brand-world`, `owner-notes`, and `brain-canvases`.
- Public proxy: `/opt/bextudio/docker/nginx/nginx.conf`; both tenant upstream maps point to the unified services.
- Original source directories, database, Docker images and stopped app containers remain available.

## Backups

`/opt/backup/unified-tenants-20261230` is private to root. It contains original database dumps, source/configuration archive, filesystem storage with extended attributes, the original MinIO volume archive, activity database snapshots, and final `*-precutover.dump` backups made with the old application writers stopped. Dumps, SQL and environment snapshots contain secrets or private business data. Do not commit or publish them.

## Migration and validation

1. `migrate-storage.cjs` copies legacy filesystem storage to MinIO using the original object keys and metadata, refuses differing existing bytes, and verifies hashes after upload. The included Supabase storage Compose service must explicitly set `STORAGE_BACKEND: s3`; the included base config previously overrode the root setting.
2. Restore the shared database into `bextudio_unified_stage`, then run `migrate.py --database bextudio_unified_stage --output PRIVATE_PATH --apply`. The public schema merge is transactional; staging restore requires the service-role grants that `pg_restore --no-privileges` omits. Unrelated pg_cron/vault restoration is not used for application testing.
3. `import-media.cjs` imports tenant-private media and attachment bytes without removing originals. `import-metadata.py DATABASE` imports the tenant-scoped catalog. Preserve the deployed Nazari asset bytes when adding newer source assets.
4. `setup-candidate.py`, `setup-stage.py` and `compose.yml` prepare an isolated application candidate. Never print generated environment files. The frontend's optional server-only `SUPABASE_INTERNAL_URL` is used for staging; production keeps the existing public Supabase gateway URL.
5. `check-backend.cjs` verifies memberships and denied access; `check-frontend.cjs` verifies rendered tenant pages and media ranges; `check-writes.cjs` exercises registration, profile synchronization and MinIO upload/read/delete and refuses production databases. `browser-smoke.cjs` checks mobile home/brain rendering using short-lived sessions kept in private temporary files. `check-storage.cjs` verifies every storage API object against recorded length.
6. `cutover.py` is a one-time operator script with assertions for the original routing. It stops old app writers, makes fresh dumps, applies the reviewed merge, verifies counts and Nazari's 95 answers, recreates the candidate against production, runs read-only checks, validates Nginx, then changes routing. Do not rerun it after cutover or reuse it for routine deployments.

The unified Compose entrypoint intentionally does **not** run the backend's initial migrations against the hybrid database. Future schema changes must be reviewed and applied explicitly; do not enable initial migration replay against production.

## Identity and storage behavior

Existing Supabase profile IDs become backend user IDs. Legacy password hashes are supported and upgraded after successful login. Valid Nazari credentials take precedence for overlapping identities; an obsolete legacy auth link is detached when the independently valid Nazari account is merged. Active legacy auth links retain provider ban/deletion checks. Trusted profile/user triggers keep admin workflows coherent, and legacy password resets revoke both access-token versions and refresh tokens. New user tables are not accessible to anonymous/authenticated PostgREST roles.

All brands use the same components. Media catalog queries and download authorization select the active tenant, with private object paths prefixed by its brand ID. The old Nazari media URL remains a restricted compatibility endpoint. Other tenants do not inherit Nazari's private files. Existing entitlement and visibility settings remain effective.

PWA manifests, service workers and install UI are served from each tenant's own origin. Supported browsers show their native installation confirmation. iOS still requires its browser-managed Add to Home Screen flow; a website cannot silently install a PWA.

The root layout captures `beforeinstallprompt` before hydration. Mobile, login,
and navbar buttons share its single-use event, including after client navigation.
`deploy/shared-pwa/smoke.cjs` verifies the retained event and clicks the mobile
button on each supplied hostname, asserting that Chrome's native prompt is called.
This uses desktop Chrome with mobile emulation; installation on a particular
phone also depends on its existing installations and browser prompt policy.

DNS and Nginx routing cover tenant subdomains, but the current HTTPS certificate
uses explicit hostnames. New brands need their hostname added to the
`bextudio-tenants` certificate before PWA installation can work. Preserve every
existing hostname when expanding it; the existing renewal script renews this
lineage. PWA follow-up backups are in `/opt/backup/pwa-prompt-20261230/`.

## Recovery

Before public routing changes, `cutover.py` restores original Nginx routing and restarts the original application containers if validation fails. It retains additive schema changes and backups.

After public cutover, **do not blindly restore a database dump or route Nazari back to its old database**: new writes live in the unified database. First stop affected writes and reconcile new data, or deploy a repaired unified image. A whole-database restore is disaster recovery with an explicit data reconciliation plan. Likewise, do not switch Storage back to its old filesystem backend without copying objects written to MinIO since the switch.
