# Admin Brand Brain Information

Overview is the first admin navigation item, followed by
`/admin/brand-brain-information`. It lists
brands with server-side search and pagination (24 per page). Each brand links to
`/admin/brand-brain-information/:brandId`, with questions/answers and attachment
management tabs. Character, logo/icon, product, pattern, scale, reference and
document categories use the existing Brain attachment records and MinIO files.

The shared question editor is at `/admin/brand-brain-information/question-bank`.
The old `/admin/brand-questions` URL redirects there. Question wording remains
restricted to the shared bank; Nazari retains its original question IDs.

All pages require platform-owner access before querying data. The detail page
reads the same intake API as the owner view, including unanswered questions.
Answer edits use the existing PATCH endpoint with `expectedText` conflict
protection. Attachment edits use existing ownership guards and revision checks,
and preserve linked question IDs. No question/answer copies or schema migration
are required. Data changes occur only on explicit save/delete actions, except
that the existing intake API initializes a questionnaire for a brand without one.

Deployment backup: `/opt/backup/brand-brain-information-20261230/` contains the
previous source archive, database dump and pg_restore catalog, and the deployed
source archive/build log. Previous frontend image:
`bextudio-unified-web:before-brand-brain-information-20261230`.
Only the frontend is rebuilt/restarted. Never restore an old database wholesale
after owners have submitted new information; this release has no DB migration.

Validation:
- `Frontend/tests/unit/brand-brain-information.test.tsx`: answer filters, scoped
  edits, conflict handling and correct attachment brand.
- `Frontend/tests/unit/admin-brain-access.test.ts`: authorization before reads.
- Existing question-bank and attachment tests, including revision/link retention.
- `check-live.cjs`: run in backend container after deployment; read-only checks of
  each brand's questions, answers, attachment access, and admin detail render.
- Authenticated Chrome smoke checks desktop/mobile navigation and tab controls
  without saving production answers or creating/removing attachments.

Verified on 2026-12-30: 13 brand pages, 95 questions per brand, all 95 existing
answer texts matched the database; no answers changed during verification.
Admin attachment access passed for all brands. Chrome checks passed at 1440px
and 390px, including category tabs, search, compatibility redirect, and no
horizontal overflow. Non-admin access and cross-brand attachment reads were
denied. No production answer or attachment mutations were submitted by tests.

Questionnaire sections are displayed as responsive, keyboard-accessible tabs.
Each tab shows its question count; search and the unanswered filter span every
section and activate a section with matching results. Mounted hidden panels
preserve unsaved drafts when switching section tabs. `section-tabs-smoke.cjs`
checks all 15 sections / 95 questions and draft retention at desktop and mobile
widths without saving any production data. The source and image backup for this
UI change is `/opt/backup/brain-section-tabs-20261230/` and image tag
`bextudio-unified-web:before-brain-section-tabs-20261230`.

Brand Owner Notes is the third per-brand tab, after Attachments & Assets. It
shows any existing legacy owner-note field and reuses the owner's note editor
and history API. The old admin owner-note URL redirects to the brand list.
Overview is now the first admin navigation item, followed by Brain Information.
Admin DSCard colors inherit the active theme's card, border and text tokens.
Answer state refreshes after note commands; pending direct answer edits retain
their original conflict-detection baseline. UI deployment backup:
`/opt/backup/admin-owner-notes-tab-20261230/`.
`owner-notes-smoke.cjs` checks note loading, navigation order and computed
light/dark backgrounds/text at desktop and mobile widths without submitting data.
