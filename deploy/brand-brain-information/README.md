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

Answer editing now prefills the saved answer, while new answers remain blank.
The server receives an explicit replacement request with question context.
After an APPLIED result confirms a nonempty answer for the current question,
the UI applies the returned answer texts and opens the next unanswered question
in questionnaire order, wrapping to earlier unanswered questions. It stays on
the saved answer if none remain. Unmatched, failed or pending processing keeps
the draft and current question. Answer displays and answered section cards use
a subtle green tint. Backup: `/opt/backup/answer-edit-next-20261230/`.
Unit tests cover edit prefill, confirmed advancement, failure/pending retention,
wraparound and completion. Read-only browser checks verify prefill and styling
on desktop and mobile without writing production answers.

Question-answer uploads now extract text into the editable draft before save.
The protected `/api/owner-notes/:brandId/extract` route checks brand edit access,
rate limits and upload limits, then reuses PDF/DOCX/text/image/audio extraction.
It does not create owner notes, store attachments or change saved answers.
Saving submits the reviewed text; generic owner-note uploads keep their existing
attachment/history behavior. Clear draft empties only the current question's
input and feedback, leaving its saved answer intact. Extraction locks draft
controls until completion and errors preserve the existing input.
Backup: `/opt/backup/brain-upload-draft-20261230/source-before.tar.gz` and image
`bextudio-unified-web:before-brain-upload-draft-20261230`. Rollback also removes
the new `Frontend/app/api/owner-notes/[brandId]/extract/route.ts` source file.
36 focused unit tests, TypeScript and targeted lint checks pass.
`upload-draft-smoke.cjs` exercises TXT extraction, editing and clearing on Nazari
and Kondor at 1440px and 390px, blocking all API writes except draft extraction.
Live verification passed on both tenants at both widths on 2026-12-30; saved answers were not changed.

Empty answers can now be submitted from the question editor, including after
clearing an existing answer. Blank/whitespace-only drafts use the existing
conflict-protected `/api/brain/answers` PATCH with `value: ""` and the original
answer as `expectedText`; no model is called. Generic empty owner-note commands
remain disabled. An empty answer stays on its current question and remains
unanswered for completion calculations. The Clear draft button alone still does
not save. Backup: `/opt/backup/brain-empty-save-20261230/`, image
`bextudio-unified-web:before-brain-empty-save-20261230`. 36 related tests,
TypeScript and targeted lint checks pass. `empty-save-smoke.cjs` saves only an
already-empty Kondor answer and checks Nazari's controls without writing.
Live checks passed on 2026-12-30 at 1440px and 390px: Kondor returned 200 for saving an already-empty answer; Nazari had empty-send enabled without any answer writes.

## Knowledge components and owner-note file drafts (2026-12-30)

Knowledge-workspace labels now use «مؤلفه» / component consistently, including
section counts, filters, numbered controls and previous/next navigation.
Question content, numbering and saved answers are unchanged.

Owner-note uploads now use the same protected, non-persisting extraction
endpoint as question-answer uploads. Extracted text appends to the current
editable draft. Submission sends the reviewed text rather than reattaching
and reprocessing the original upload. Previously saved attachments remain
accessible and are retained when editing historical notes. Upload, send and
editing controls are locked during extraction; failures and over-limit text
preserve the existing draft.

Backup: `/opt/backup/brain-components-owner-extract-20261230/source-before.tar.gz`.
Rollback image: `bextudio-unified-web:before-brain-components-owner-extract-20261230`.
Only the frontend is rebuilt/recreated; no migrations or database writes.
49 related unit tests, targeted lint and TypeScript checks passed.
`owner-extract-smoke.cjs` uses private short-lived browser sessions to verify
labels and real TXT extraction on mobile/desktop without submitting notes.

Live verification passed on Nazari, Kondor and Vantori at 390px and 1440px:
component labels, real TXT extraction appended to an existing draft, editable
result, and no note/answer mutations. Mobile layout was visually inspected.
The deployed frontend is healthy; temporary verification sessions were removed.
