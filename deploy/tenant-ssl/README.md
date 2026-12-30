# Shared tenant TLS certificate

On 2026-12-30, added `zarifmosavar.bextudio.com` to the existing
`bextudio-tenants` Let's Encrypt certificate on `185.194.188.197`.
All 14 previous certificate names were retained. Nginx already routes tenant
hostnames through the shared frontend; no application or database changes were
needed. DNS and public HTTP ACME challenge access were checked before issuance.

The active certificate covers 15 hostnames and expires 2027-03-30.
Certificate material stays on the server, outside Git:
- Certbot lineage: `/opt/bextudio/docker/letsencrypt/live/bextudio-tenants/`
- Nginx certificate directory: `/opt/bextudio/docker/certs/`
- Existing activation/renewal script: `/opt/bextudio/docker/renew-cert.sh`
- Enabled daily timer: `bextudio-cert-renew.timer`

Backup before issuance: `/opt/backup/zarifmosavar-ssl-20261230/certificates-before.tar.gz`.
Issuance, activation and renewal-test logs are in that same protected directory.
The existing script copied the issued certificate and reloaded Nginx after a
successful configuration check. Public TLS verification passed for all 15
hostnames, and Zarif Mosavar's HTTPS page loaded successfully.

New tenant hostnames must be added to this SAN certificate before onboarding is
complete. The Nginx wildcard server name alone does not provide wildcard TLS
coverage. Keep all existing SAN names when expanding the certificate.
The Certbot renewal dry run also completed successfully after activation.
