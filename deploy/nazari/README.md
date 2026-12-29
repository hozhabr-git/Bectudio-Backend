# Nazari isolated production release

Host: `nazari.bextudio.com`. Release directory: `/opt/bextudio-nazari`.
The legacy application at `/opt/bextudio` continues serving other tenants.

## Services

- `nazari-web:3000`: Next.js, including voice, streaming chat and private media routes.
- `nazari-backend:4000`: NestJS API under `/api/v1`.
- `nazari-db:5432`: isolated PostgreSQL database for the current backend.
- Existing Supabase: legacy studio persistence and provider configuration. Only Nazari's
  owner, brand and entitlements were added; existing tenant rows were preserved.

Run Compose from the release directory:

```sh
docker compose --env-file /opt/bextudio/docker/.env -f deploy/nazari/compose.yml ps
docker compose --env-file /opt/bextudio/docker/.env -f deploy/nazari/compose.yml logs --tail=80 nazari-backend nazari-web
```

`deploy/nazari/.env`, `runtime.env` and `private/` contain secrets/private data and are ignored by Git.
Do not regenerate the secrets for an existing database or repeat the initial import.
The export/import scripts reject an already populated target deliberately.

`runtime.env` overrides the inherited Redis URL using the existing Redis password.
Create it with `python3 deploy/hardening/refresh-nazari-redis.py` on an existing
deployment before using the hardened Compose file. It is mode 0600. Changing a
password requires regenerating this file and recreating only `nazari-web`.

## Runtime safeguards

The Nazari Compose file caps memory, CPU and process counts, rotates each new
container's JSON logs at 10 MB with three files, and checks web/API health.
Web and backend containers drop Linux capabilities and forbid gaining privileges.
The health probes report dependency failures; they deliberately do not reboot
the host or blindly restart databases. Docker restart policies recover exited
containers. See `../hardening/README.md` for host configuration and rollback.

## Routing and verification

`nginx-production.conf` is an HTTP-context include mounted by the existing Nginx
container at `/etc/nginx/conf.d/default.conf`. Only Nazari's `/api/v1` routes go
to NestJS; its other `/api` routes remain on Next.js. Streaming buffering is off.
Keep the existing certificate and renewal service; the certificate includes Nazari.

After starting the new services, copy `smoke.cjs` into the web container and run
it with `NAZARI_SMOKE_PASSWORD` supplied securely through the environment.
Set `SMOKE_PUBLIC_ORIGIN=https://nazari.bextudio.com` for public verification;
set `SMOKE_CHAT=1` for one live, billable provider request. The script checks login,
95 saved answers, brain readiness, pages, voice configuration and private images.

## Provider verification (2026-12-28)

The public deployment and owner browser login were verified successfully. Public
smoke checks passed for all 95 answers, pages, private images, video byte ranges,
voice configuration and the six-character login form. HTTPS checks also passed
for app, Kondor, Ariachic and Autoplaza after cutover.

The legacy production environment supplies provider credentials; they are not
stored in this directory's tracked files. OpenRouter authentication returned 200.
Its configured `anthropic/claude-sonnet-5.5` model also returned a successful reply.
The direct OpenAI key returned `401 account_deactivated` in both the old running
application and the local/previous Bextudio environments. Brand Brain's direct
image features still need an active credential. On December 29, Nazari Brain
text chat was explicitly configured to use the working OpenRouter integration,
shared with its studios and voice configuration. Do not overwrite shared
credentials or switch providers silently to hide this error.

## Routing rollback

The pre-release Nginx include and legacy public-schema backup are in
`/opt/backup/nazari-release-20261228/`. To roll back routing, copy its `nginx.conf`
over `/opt/bextudio/docker/nginx/nginx.conf` without replacing the mounted inode,
run `docker exec bextudio-nginx-1 nginx -t`, then reload Nginx. Do not stop or
recreate the legacy stack, delete volumes, or restore its entire database over
live tenant data. The old application does not implement the new backend login.

Compare the host include's SHA-256 with the mounted file before reloading. The
original container held an obsolete file inode during this release; restarting
only `bextudio-nginx-1` refreshed that read-only bind mount. Re-test HTTPS for
existing tenants after any proxy restart.

Password-policy unit tests passed (3 backend tests and 15 frontend tests). The
additional frontend selection passed 74 tests, with 6 failures in the broader
`agent-runs.test.tsx` suite (request-scope mocks, prompt expectations and history
rendering). A passing production build and smoke checks are not a claim that the
entire repository test suite passes.
