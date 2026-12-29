# Production hardening and outage operations

Host: `185.194.188.197`. Nazari release: `/opt/bextudio-nazari`.
Other tenants and shared Supabase services: `/opt/bextudio`.

## Access and network

`sshd.conf` is installed as `/etc/ssh/sshd_config.d/00-bextudio-hardening.conf`.
Root SSH accepts existing public keys; password and keyboard-interactive login
are disabled. UFW denies incoming connections except TCP 22, 80 and 443.
`fail2ban.local` enables the SSH jail with five failures in ten minutes and a
one-hour UFW ban. Validate SSH changes with `sshd -t`, keep the existing session
open, and confirm a separate key login before closing it. Keep provider-console
access available.

Docker forwarding can bypass UFW's INPUT rules. Install `docker-ingress.sh` at
`/usr/local/sbin/bextudio-docker-ingress` and `docker-ingress.service` in
`/etc/systemd/system/`. Enable the unit; it starts after Docker, is restarted
with Docker, and permits new internet traffic to published HTTP/HTTPS ports
only. Established replies and traffic originating on private bridges continue.
Re-run it if the internet-facing interface changes. IPv6 rules are applied when
Docker has an IPv6 DOCKER-USER chain.

The Nazari Nginx include rejects unknown hosts and hidden-file paths, overwrites
forwarded client-IP headers, hides its version, and rate limits authentication
POSTs per source IP. A separate five-requests-per-second write budget with a
20-request burst covers POST/PUT/PATCH/DELETE. GET navigation and asset downloads
do not consume these budgets, and an established stream is not charged per chunk.
Retain ACME certificate renewal and verify every tenant after proxy changes.

`pin-nginx.py` records the tested image `nginx:1.30.9-alpine` in the legacy
Compose file after saving its previous configuration and image ID. Validate the
candidate with the current read-only mounts before recreating only `nginx`.
The upstream [Nginx security advisories](https://nginx.org/en/security_advisories.html)
list the fixes in this release.

## Container budgets and logs

`container-budgets.json` contains memory in MiB and CPU limits for each service.
`configure-containers.py` backs up configuration, validates Compose, persists
legacy service overrides and Docker log defaults, and applies resource limits
to running containers without restarting them. It preserves Compose-specific
YAML tags and vendor includes. It requires root on this production layout.

Legacy containers already running retain their original log driver options
until they are recreated. The daemon defaults also require a future Docker
reload/restart to take effect; explicit Compose logging settings apply when
each service is recreated. Do not restart the entire stack merely to activate
log rotation. Check disk use and roll services individually with backups.

Limits are safeguards against an individual runaway process, not reserved RAM
or a promise that simultaneous peak usage fits the host. Watch actual usage
before increasing concurrency or adding tenants.

Build cache had grown to approximately 60 GB of reclaimable data. To retain
recent build layers while freeing old unused cache, use
`docker builder prune --filter until=168h --keep-storage 20GB` and review its
confirmation. This targets build cache; do not substitute `docker system prune
--volumes`. Check `df -h /` before and after large builds.
The December 29 cleanup reclaimed 19.63 GB; disk use fell from approximately
83% during builds to 66% immediately after cleanup.

## Diagnose before rebooting

```sh
date -u
uptime
free -m
df -h /
docker stats --no-stream
docker ps --format '{{.Names}} {{.Status}}'
systemctl --failed
journalctl -k --since '-30 minutes' --no-pager
docker logs --since 20m --tail 200 bextudio-nazari-nazari-web-1
docker logs --since 20m --tail 200 bextudio-nazari-nazari-backend-1
curl --max-time 15 -fsS https://nazari.bextudio.com/api/health
curl --max-time 10 -fsS https://nazari.bextudio.com/api/v1/health
```

Record the exact failed URL, UTC time and browser error/reference code. Do not
include session cookies, tokens or passwords in incident notes. A chunk-load
failure in one browser is different from all clients losing server access.
Use the provider console and preserve its event/network graphs when SSH itself
is unavailable; a reboot alone does not establish a cause.

For a previous boot, use `journalctl -b -1 -k` and `journalctl -b -1 -e`.
Sysstat retains CPU/memory/load samples under `/var/log/sysstat/`.

## Rollback

The December 29 access, proxy and source backups are under
`/opt/backup/hardening-20261229/`, with container configuration backups in
`/opt/backup/container-hardening-*/`. Keep these directories mode 0700 because
configuration backups may contain credentials. The access rollback timer was
cancelled after successful new SSH authentication; do not enable it routinely.

For Nginx, copy the saved include over the mounted file **without replacing
its inode**, run `docker exec bextudio-nginx-1 nginx -t`, and reload only if valid.
For application rollback, use the saved image IDs with a temporary Compose
image override and `up -d --no-deps --no-build` for the affected app service.
Do not delete volumes or restore entire shared databases over live tenant data.

## Verification scope

Host controls, authentication rejection, dependency advisories, builds and
navigation are complementary checks. A clean package audit does not establish
that a host was never compromised or that every business authorization rule is
correct. Retain the package audit reports alongside deployment logs. OS/image
updates and legacy service recreation need the same staged validation as app
changes; avoid untested major database or ORM upgrades during incident recovery.

## December 29 application maintenance

Next.js was updated from 16.2.6 to 16.5.3, Sentry to 10.78.3, Sharp to 0.35.6,
and affected compatible transitive dependencies were refreshed. The API lockfile
was also updated within its existing major-version ranges. Production package
audits report zero high/critical findings, with five moderate frontend entries
through Sentry's glob/minimatch build dependencies and three moderate API entries
through TypeORM's glob/minimatch dependency. These are dependency-chain counts,
not distinct incident findings. npm proposes major Sentry/TypeORM upgrades for
the remaining entries; plan and validate those migrations separately.

The retained previous boot ended with a clean reboot. The available CPU/memory
samples did not show exhaustion, and no OOM/panic event was found. SSH password
guessing and automated HTTP probes were present, but that does not prove they
caused the outages or that authentication succeeded. Preserve provider events
and exact failure times if access drops again.
The host's unattended-security-update dry run found no eligible pending security
updates in its configured Ubuntu security origins. General OS updates remain
available; no host reboot was performed as part of this maintenance.

Navigation fixes cover recoverable chunk-load failures with a reload cooldown,
tenant-login redirects without illegal Server Component cookie mutation, bounded
session validation, and `/services` authentication matching. The named activity
database configuration now also identifies its shutdown connection correctly.
Tests passed after the owner-note work: 31 backend tests with isolated PostgreSQL
and focused frontend suites for notes, voice, authentication and navigation,
frontend/backend type checking, and lint on the
changed frontend code. See `../nazari/OWNER-NOTES.md` for the data replacement
and durable note workflow.
The repository graph update could not run because `graphify` is not installed.


A live reproduction also found that server-side `/auth/me` calls shared the web
container IP and could exhaust one authentication budget during ordinary
navigation. Nginx overwrites the public client-IP headers, Next forwards only a
validated edge IP, and Nest trusts only the two actual private Docker CIDRs.
React request-scoped caching deduplicates session reads within a render without
sharing users across requests. Explicit tests verify trusted and untrusted
proxy behavior. The API limits remain enabled.

Nazari authentication forms now explicitly use POST for native submission too,
so a pre-hydration submission does not encode credentials in the URL.

Page middleware now renews missing or expired access cookies before rendering
when a valid refresh token remains. In-flight renewals are coalesced, and both
the server render and browser receive the new session. Invalid tokens still
redirect to login. Cookies remain compatible with the existing browser Bearer
API client; migrating them to HttpOnly requires a separate server-proxy change.
