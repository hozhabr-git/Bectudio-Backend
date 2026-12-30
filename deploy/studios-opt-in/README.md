# Explicit brand studio selection

All studios, including catalog agents, Campaign Studio, assigned skills and
service pages, now require `studio_visibility[key] === true`. Missing keys and
explicit false values hide the studio. Per-member restrictions still apply.
The shared visibility helper is used by navigation, home cards, catalog detail,
assigned-skill pages and studio execution. The Brand Brain itself is unchanged.

Enable studios from Admin → Studio and member access → select brand → Brand
studios. No database migration or bulk update is needed; saved selections remain
unchanged. The legacy central-admin deployment overlay uses the same default.

Backup: `/opt/backup/studios-opt-in-20261230/source-before.tar.gz` and
`bextudio-unified-web:before-studios-opt-in-20261230`. Only the unified frontend
is rebuilt. Restore source and image together to roll back.

Validation: 47 focused UI/access tests and three execution/access tests passed,
as did TypeScript and targeted lint. Two unrelated agent-runs tests (skill prompt
wording and chat-remount text count) fail with both the old and new visibility
helper; they were not altered as part of this behavior change.

`browser-smoke.cjs` uses private short-lived existing-user sessions to check
Zarifmosavar and Kondor navigation and all nine requested direct agent links.
It does not change settings or submit generation requests.

Live verification passed on desktop and mobile for Zarifmosavar and Kondor;
all nine requested Zarifmosavar direct routes return to Home. Zarifmosavar's
existing HTTPS certificate does not include that hostname. Its DNS was verified
to point to the SSH server before the read-only browser check allowed that
certificate mismatch. Certificate configuration was not changed in this release.
