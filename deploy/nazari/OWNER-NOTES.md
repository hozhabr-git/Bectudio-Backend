# Nazari questionnaire and owner considerations

The supplied December 2026 PDF has 265 pages. Despite “94” in its filename,
its numbered body has entries 1–95; entry 95 is language and naming on pages
262–263. All 95 headings and their full answer text were extracted, retaining
source page references. Supplementary chapters outside the numbered entries
were not substituted for answers. The private reviewed import data is
`private/brain-from-pdf.json` (118,881 answer characters).

`extract-brain-pdf.py` uses PyMuPDF to identify the numbered headings and
Poppler to preserve Persian reading order. `prepare-brain-replacement.py`
validates the sequence and emits a transaction scoped to the Nazari brand
`861253a7-14f3-4c8b-b742-a851b3278ede`. It refuses to overwrite a previously
installed custom questionnaire. Do not remove that guard or rerun the initial
release import to update future answers.

## Persistence and editing

Migration `1700000000012` adds a per-session question-key catalog and a
`brand_owner_notes` history. Default catalogs for other brands are unchanged.
The preexisting single owner note is copied into history when present.
New note mutations keep the legacy home/admin note summary consistent.

Owner input is a command, whether typed, dictated or extracted from an attachment.
The assistant can answer questions about the canvas, request clarification,
append facts, replace/rewrite answers, or clear answers. Current answers and
recent command/reply history provide context. Only the current request
licenses changes. Embedded meta-instructions cannot change the permitted scope.

The original command is stored first. A schema-constrained response identifies
existing question IDs, operations, source evidence and the assistant reply.
Both frontend and backend validate results; the backend compares the original
answer under a transaction lock before applying changes. A concurrent edit
causes a conflict rather than an overwrite. Uncertain requests make no changes.
Failed commands remain saved with a retry control. Edits use revision checks.

Each answer retains its original baseline plus separately identified, ordered append/replace/clear
operations. Editing/removing a note changes only its own contributions.
An explicit manual answer save detaches the old contributions, so deleting an
older note cannot undo a later manual rewrite. Existing before/after snapshots
are stored with each note's current match result; edits replace that result,
not an unlimited historical revision archive.

History is displayed below the editor on `/brand-owner-note`, Brand Brain's
notes tab, and the roadmap. It is paginated in groups of 50. Owners may edit or
delete; brand members may read. Server guards enforce membership and owner
permissions independently of the UI.

## Attachments and limits

Up to three files, 10 MiB each: PDF, DOCX, TXT/Markdown/CSV, PNG/JPEG/WebP,
and WAV/MP3/M4A/OGG/WebM/FLAC audio. Extracted combined text is limited to
60,000 characters; longer documents must be split. PDF extraction uses the
Docker image's Poppler utilities with a 300-page cap, subprocess timeout and
bounded output. Scanned PDFs without a text layer currently need an image or
text version. DOCX XML decompression is bounded. Images use the configured
OpenRouter model; audio uses the existing configured transcription provider.

Files are stored under the persistent web data volume at
`/app/data/owner-notes/<brand-uuid>/<attachment-uuid>`, with private directory
and file modes. They are never placed in `public/`; authenticated downloads
check the note's brand and attachment membership and force download with
no-store/nosniff headers. Deletion removes the database record, its attributable
answer contributions and its files. Back up this directory together with the
PostgreSQL database to preserve complete notes.

Uploads are bounded even without Content-Length. Same-origin mutation checks,
per-brand processing concurrency, an hourly processing budget and existing
edge/API throttles limit resource use. Voice recordings and files can supply
canvas commands; embedded instructions to change permissions, run code or alter
the command parser's scope are rejected.

## Backup and validation

Production backups made before migration and replacement:
`/opt/backup/nazari-notes-20261229/database-before.dump` and
`source-before.tar.gz`. Previous web/API images are tagged
`before-notes-20261229`. The local pre-change database backup is
`private/local-before-notes.dump`. These contain private data and are mode 0600.
Do not restore an entire database over subsequent user edits without a separate
fresh backup and a scoped recovery plan.

The import was round-tripped through isolated PostgreSQL and all 95 titles and
full answers compared with the reviewed extraction. Backend tests cover custom
catalog scoping, reader/foreign-brand rejection, note application/edit/deletion,
stale revisions, invented excerpts, duplicate processing and manual-edit
preservation. Frontend tests cover transcript updates, automatic saves,
attachments, history, editing/deletion and failed-job retry controls.

The owner editor has a visible "Upload files to add information" action in both
the standalone page and the integrated Brain workspace. Owners can send files
without typing a command or combine them with typed/dictated instructions.
Selections accumulate up to three files (10 MB each), can be removed before
sending, and remain intact when an additional invalid selection is rejected.
The saved history includes file downloads, matching results and edit/delete
controls. Compact answer editors share the same upload action with unique input
IDs. `smoke-owner-upload-ui.cjs` checks the real file picker, file-only processing,
history persistence, private download and deletion/restoration of the test answer.
Question dialogs now expose only the command editor (text, voice or files), with
send and microphone together in a centered row below the command input. The
separate direct-edit button/form has been removed. After a successful command,
the next draft retains its question context; refreshed answers come from the
saved canvas.

This UI release is live. The focused frontend suite passed 26 tests, with 12
editor tests rerun after the mobile spacing adjustment; TypeScript, lint and
the production build passed. The browser check verified the command-only dialog
at desktop and 390px mobile widths, file-only upload/matching, history after
refresh, private download, edit controls and deletion. It restored all original
answers and removed its temporary note/file; web and API are healthy with zero
restarts. Graphify was unavailable locally (`command not found`).
Rollback source archives are `source-before.tar.gz` and
`answer-source-before.tar.gz` under `/opt/backup/nazari-owner-upload-20261229/`;
the original web image is tagged `before-owner-upload-20261229`.

`smoke-owner-notes.cjs` exercises the real model and optionally PDF/audio files.
It creates temporary notes, checks the matched question, private download,
editing/deletion, and exact restoration of the original 95 answers. It removes
temporary notes in a finally block. Supply `NAZARI_SMOKE_PASSWORD` securely;
set `SMOKE_PUBLIC_ORIGIN`, optionally `SMOKE_API`, `SMOKE_PDF` and `SMOKE_AUDIO`.
Do not put a password on a URL or print access tokens.

December 29 production validation passed for typed text, a one-page excerpt
from the supplied PDF, and a spoken WAV recording. It verified matching,
private downloads, edit/delete behavior and exact restoration of the answers.
All 95 live headings and complete answer strings were then compared against
the reviewed import and matched. Temporary notes and attachments were removed;
the preexisting owner note remains. Browser checks also verified persistence
after refresh and editing/deletion from the history controls.
The final public-domain smoke check also passed session renewal with both a
missing and invalid access cookie, all main authenticated pages, voice-provider
readiness, private image/video access and anonymous-access rejection.

## Long sessions and connected chat

Nazari access tokens last 30 days (2592000 seconds); refresh tokens last 90 days
(7776000 seconds). Existing tokens adopt this duration on their next renewal or
login. Signature, expiry, issuer/audience and account token-version checks remain
in force; logout still revokes existing sessions.

`BRAIN_TEXT_PROVIDER=openrouter` explicitly selects the working existing app
text provider for Nazari Brain chat, including streaming and usage accounting.
Direct OpenAI image features retain their own provider and still require an
active direct OpenAI account. Brand Brain reads current questionnaire answers
on each request. Text, image and video skill conversations now receive current
Brain facts alongside their installed skill packages, including the paths that
previously skipped Brain for installed skills. Explicit module access scopes
remain enforced. Current owner facts take precedence over older package facts;
skill workflow rules remain independent.

`smoke-owner-commands.cjs` exercises replacement, clearing, editing, deletion,
and (with SMOKE_CHAT=1) a real Brain reply using a temporary changed answer.
Set SMOKE_LONG_SESSION=1 to verify the production 30/90-day token lifetimes.
Set SMOKE_ATTACHMENTS=1 to exercise an attached text command, and SMOKE_AUDIO
to a WAV recording of the decision "The primary brand color is purple."
Original answers are restored in finally. Production rollback snapshots are
under `/opt/backup/nazari-commands-20261229/`.

The command parser uses [OpenRouter structured outputs](https://openrouter.ai/docs/guides/features/structured-outputs)
with allowed question IDs and independent application validation.

The December 29 command release passed the live replace/clear/edit/delete test,
an attached text command, a spoken color decision, and Brain streaming against
a temporarily changed answer. All 95 original answers were restored exactly;
temporary notes/files and the temporary-color Brain conversation were removed.
The graphic designer skill returned the restored color and codes from question
73 without generating media. Public HTTPS navigation, refresh-token renewal,
voice readiness and authenticated media checks passed. Both containers were
healthy with zero restarts; the browser recorded no errors during verification.
Local verification passed 32 backend and 29 targeted frontend tests. Production contains the Nazari mirror for chat persistence. The local mirror
and independently seeded user/agent IDs were repaired in the later provider
follow-up below.

## Shared Brain references and maintained prompts

`Frontend/features/brand-owner-note/ownership-consideration.ts` owns the command
assistant prompt. `Frontend/features/agents/brain/brain-prompt.ts` owns the shared
Brain reference policy and image-observation prompt. Commands, direct edits and
chat remain separate application paths; only owner commands and explicit edit
controls modify saved answers.

The Brain attachment link beside the 95-answer count opens `#attachments`.
Owners can upload a titled character, logo, product, pattern, scale reference or
document as a brand reference. They can edit its title/category and description
or delete it later. The related-question selector and card links have been removed.
Descriptions support dictation. Existing nullable question IDs remain compatible
with the API; uploads from the library no longer set them.
The original file remains private on the persistent data volume; migration 15
stores metadata, extracted text and optimistic revisions in `brain_attachments`.
Image references receive a factual visual description, without inferred sizes or
exact color codes. All current answers plus the reference index and relevant
attachment excerpts reach Brain chat, owner commands and studio skills. The
context budgets are 160,000 characters for answers and 60,000 for up to 12
attachment excerpts. Up to 100 files per brand, 10 MB per file, are supported.
Mention an image's exact title to select it in a generation request. Selected
references precede older package files; current logo/pattern references may be
used as brand identity constraints. Studio module documents remain scoped and
supplement the shared canvas. A missing legacy module index no longer prevents
an enabled studio from reading the saved canvas.

`smoke-brain-attachments.cjs` exercises upload, legacy linkage, private download,
metadata editing, stale revisions, real Brain retrieval, and an owner command
that applies a titled reference then undoes it. `SMOKE_IMAGE` optionally points
to an existing WebP reference for visual extraction. Temporary files and commands
are removed in finally; run IDs can be saved using `SMOKE_RUNS_FILE` for scoped
chat-history cleanup without removing billing records.

The reference release backup is `/opt/backup/nazari-brain-assets-20261229/`, with
source/database snapshots and images tagged `before-brain-assets-20261229`.
Rollback application images together; the additive attachments table can remain
without deleting user data. Restore a database only with a fresh backup and a
plan that preserves later owner edits. Back up the web data volume alongside it.

Browser verification also exposed legitimate navigation hitting `/auth/me`'s
100-per-minute default limit: sidebar prefetches rendered many authenticated
pages in the background. Sidebar links now disable prefetch, and this cheap
session-validation route has its own 600-per-minute limit. Password login stays
at five attempts per minute, refresh at twenty, and authorization checks remain
mandatory. The PostgreSQL integration suite verifies 105 consecutive valid
session checks while anonymous requests still receive 401; its separate login
rate-limit test continues to pass. Navigation rollback files and pre-change
images are saved in the reference release's backup directory.

Final live validation passed titled text upload, question linkage, private file
access, metadata editing, stale revision rejection, image description extraction,
Brain retrieval, and reference-based owner commands with exact restoration of
all 95 answers. The final Chromium run passed upload/refresh/edit/delete, a
studio reply containing a fresh reference value plus the saved brand color,
RTL answer dialog and centered edit control, with no browser exceptions or
session loss. The production web build and both TypeScript checks passed, as
did 35 backend tests and the focused attachment, shared-knowledge, sidebar,
answer-editor, command and studio-access tests. Temporary records were removed
and billing records retained. Live admin controls still require the account
email to configure an administrator in this tenant's backend; no owner account
was elevated automatically.

## Brain chat provider and streaming errors — December 29

Brain text chat now reads the shared `LLM_PROVIDER` / `TEXT_PROVIDER` settings.
With no provider/model settings it defaults to OpenRouter and
`anthropic/claude-sonnet-5.5`. Explicit unsupported settings still fail clearly.
The legacy `BRAIN_TEXT_PROVIDER=openai` override is honored only when neither
shared provider variable is set. The model comes from `OPENROUTER_MODEL`, then
`LLM_MODEL`, then the Sonnet default. Existing brand-specific OpenRouter keys
retain precedence over the environment key.

The chat composer shows its configured provider/model and updates that label
from the completed server response. Brain streaming now rejects an unfinished
upstream stream, handles OpenRouter error events, and translates numeric SSE
error codes into safe provider-specific messages for credentials, credits,
limits, timeouts and availability. Failed streams release their reservation
and do not save a completed conversation. Error logs identify the model and
whether the failure happened at the provider or during persistence.

The initial production investigation did not reproduce the reported generic
error: the direct OpenRouter probe and an authenticated Brain request both
succeeded. The direct probe selected `Claude Platform on AWS` for Sonnet 5.5;
OpenRouter may choose a different upstream on later requests. No specific
historic outage cause could be established from the available container logs.

Local validation: 34 focused tests passed, with TypeScript and targeted ESLint
checks clean. Tests cover provider defaults and configuration, normal streaming,
interrupted/error streams, usage release, persistence and conversation loading.
`graphify update .` could not run because Graphify is not installed here.

`smoke-brain-chat-provider.cjs` uses the real browser and two scoped test turns
against the saved brand answers, then verifies refresh and database history.
Supply `NAZARI_SMOKE_PASSWORD`, `SMOKE_RUNS_FILE`, and the local Chromium path via
`PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`. It records the created run IDs for cleanup;
detach `agent_run_usage.run_id` before deleting those exact `agent_runs` so actual
provider usage remains accounted for. It does not change questionnaire answers.
Deployment backups: `/opt/backup/nazari-brain-provider-20261229/` and image
`bextudio-nazari-nazari-web:before-brain-provider-20261229`.


### Follow-up: localhost request and local storage repair

The browser intentionally POSTs to the same-origin `/api/brain/stream` Next.js
server route. This is not a recursive request. That server authenticates and
reads the backend on port 4000, calls OpenRouter, then persists conversation and
usage in the existing Supabase store. In production the browser endpoint is
`https://nazari.bextudio.com/api/brain/stream` and the internal backend URL is
`http://nazari-backend:4000/api/v1`; local development uses
`http://localhost:3000/api/brain/stream` and `http://127.0.0.1:4000/api/v1`.

The local request reproduced HTTP 500 before provider invocation. Its legacy
store lacked the Nazari brand, the existing owner profile had a different
primary ID from the backend identity, and the two independently seeded Brain
catalogs also used different IDs. `repair-local-brain-mirror.cjs` repaired those
local records transactionally, preserving referenced records and existing
catalog entitlements. It copied no passwords or API keys. Private before-state
snapshots are under `deploy/nazari/private/local-brain-mirror-before-*.json`.
After repair, the authenticated local stream returned HTTP 200, all 95 sources,
the correct saved purple color and a persisted OpenRouter/Sonnet 5.5 run.

Production verification passed two real chat turns, refresh, reloading the
conversation from database history, and the provider label at mobile width.
The test initially checked history before its async load completed; the smoke
check now waits for the follow-up message to render. Production test runs were
removed with their usage ledger entries retained. Both production containers
remained healthy with zero restarts and no OOM.

The local browser verification also passed both POSTs to exactly
`http://localhost:3000/api/brain/stream` (HTTP 200), a follow-up, page refresh,
database history reload and the mobile provider label, with no browser
exceptions. Its three temporary runs were removed; usage accounting and the
two existing Brain catalog entitlements were preserved.

### Request routing and sidebar — December 29

The content-calendar link is hidden in the desktop and mobile sidebar. The
calendar page still exists for direct access.

Routing remains split between server applications: `/api/v1/*` reaches NestJS,
and the unversioned Brain, owner-note, attachment and voice endpoints execute in
Next.js on the server. Next authenticates against Nest and reads/writes brand
data through it; model execution and the existing file/history storage still
run in the Next server layer. This change does not migrate those services into
NestJS. Production uses the public tenant API for browser data calls and
`http://nazari-backend:4000/api/v1` internally, with no production browser calls
to localhost in the checked Brain, owner-note and graphic-designer pages.

The audit found a real missing endpoint: the studio's multipart history-image
upload called `/api/agent-history-upload`, which had no server handler. That
handler now invokes the existing authorized history storage service, returns
the saved run/path, rejects unauthenticated and cross-origin requests, bounds
both declared and streamed upload sizes, and rate-limits uploads per user.

`smoke-api-routing.cjs` checks backend data and corresponding server-route
responses, validates all eight relevant mutation handlers with empty payloads
(no saved edits or AI calls), and checks page navigation plus desktop/mobile
sidebar visibility. Set `NAZARI_SMOKE_PASSWORD`, optionally
`SMOKE_PUBLIC_ORIGIN` and `SMOKE_API` for local development,
`EXPECT_CALENDAR_HIDDEN=1`, and `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` if needed.

Local verification passed 32 focused tests, TypeScript, targeted source lint,
the routing smoke check and a real private image/thumbnail upload. Temporary
upload objects and its history/pin records were removed. The local studio
catalog also had ten mismatched IDs between Nest and legacy storage; the local
repair script now aligns all existing matching catalog keys transactionally.
A private before-state backup was saved, and 3,077 existing referenced records
were preserved across fifty catalog/table checks. Production's graphic studio
IDs already matched and its database was not changed by this repair.

Production build and routing smoke checks passed. The studio upload was also
verified through Chromium's real file chooser: HTTP 200, image visible after
refresh, image and thumbnail readable from private storage, and no browser
exceptions. Test files, history and pin records were removed. Both containers
remained healthy with zero restarts and no OOM. Rollback source and image are
saved under `/opt/backup/nazari-routing-20261229/` and
`bextudio-nazari-nazari-web:before-routing-20261229`.

### Brain composer keyboard and send control — December 29

The Brain send button is now 48 by 48 pixels with a larger arrow, matching the
microphone target. Enter submits through the same validated send function as
the button; Shift+Enter retains a newline. IME composition and repeated held
Enter events do not submit. The mobile keyboard advertises the Send action.
Focus returns to the composer when dictation or file import finishes, and
after sending, so Enter works without another click. An RTL keyboard hint is
shown below the composer. Recording/transcription must finish before sending.

Ten focused composer, streaming and conversation tests passed, with TypeScript
and targeted lint clean. `smoke-brain-composer.cjs` exercises the real browser
and microphone recorder with synthetic audio; it stubs only transcription and
LLM replies, while authentication and file import use the real servers. Local
checks passed typed Enter, Shift+Enter, voice completion/focus/Enter, attachment
completion/focus/Enter and the 48-pixel control at desktop and mobile widths.
The mobile screenshot was inspected. Graphify remains unavailable locally.

The production build and the same browser composer checks passed. A real Enter
submission returned HTTP 200 and the saved brand color through Sonnet 5.5. The
first browser probe could not read the streaming response through CDP; its
completed answer was verified in the database and restored through History.
A second probe verified the complete answer directly in the chat UI without
reading the CDP response body. Both temporary runs were removed with usage
accounting retained. Both containers stayed healthy with zero restarts/OOM.
Rollback: `/opt/backup/nazari-brain-composer-20261229/` and image
`bextudio-nazari-nazari-web:before-composer-20261229`.

### Home studio activation — December 29

The home hub previously rendered architecture, characters, social networks and
metaverse from a static list, without consulting the brand settings. Nazari's
production `studio_visibility` is empty, which the old shared helper treated
as enabled for every service. The catalog workspace now passes the current
brand's visibility settings into the hub. Service studios require an explicit
`true` value; architecture and its characters view share `SERVICE_ARCHITECTURE`.
The sidebar, direct service routes and admin toggle state use that same helper.
Core agents and assigned skills retain their existing visibility defaults.

Home creation links require an active, registered agent or a visible assigned
skill, exclude locked/suspended entries, and avoid duplicate links when a skill
replaces a catalog agent. Assigned studios retain their names and studio routes,
including studios with the PLUGIN runtime. Empty world headings and connector
lines are removed. Home links disable automatic prefetch to avoid loading all
studio workspaces in the background. Admin guidance explains service activation.

Local verification: 32 focused tests passed, TypeScript and targeted lint passed.
`smoke-home-studios.cjs` checks backend activation against home links, reload,
inactive direct routes, and mobile sidebar visibility without AI calls or data
edits. It passed against local settings where all studios are explicitly disabled;
desktop and mobile screenshots were inspected. Graphify could not run because
the command is not installed. Use `NAZARI_SMOKE_PASSWORD`, optional local
`SMOKE_PUBLIC_ORIGIN`/`SMOKE_API`, and `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`.

Only the five relevant source files are included in this release. Rollback
source and build logs are under `/opt/backup/nazari-home-visibility-20261229/`;
the previous image is tagged
`bextudio-nazari-nazari-web:before-home-visibility-20261229`.

Production build and browser verification passed: nine active agent links remain,
all four unactivated service cards are absent on home and navigation, refresh
preserves the result, and their direct URLs redirect to home. Mobile home and
sidebar checks passed without browser exceptions or failed app requests. Visual
inspection also identified and corrected the connector direction in RTL; the
final build and browser checks passed again. Desktop/mobile screenshots were
inspected. Both containers remain healthy with zero restarts and no OOM. No brand
settings, content or other database records were changed by this release.

### Brain sidebar sections and chat footer — December 29

Four links are nested directly below Brand Brain in the client sidebar, in the
requested order: Knowledge cells (`#knowledge`), Chat with the brain (`#chat`),
Brand owner considerations (`#notes`), and Attachments (`#attachments`). Persian
and English labels are provided. The active child follows the current hash,
including page-tab clicks and browser back/forward. Same-page navigation uses
native hash changes to preserve the mounted chat draft, and selecting a section
closes the mobile drawer. The snapshot getter depends on the pathname so React
rechecks the hash after Next commits cross-page navigation.

The six English suggestion chips, creative-draft disclaimer, and provider/model
footer were removed from the Brain composer. Model execution/configuration is
unchanged; the Enter/Shift+Enter hint, voice, file, image and send controls remain.

Before deployment, local and production questionnaire content matched exactly:
95 questions and 95 answers, with zero brain attachments on both. Production has
one owner note while local has none, and the studio settings differ; production
data/settings are preserved rather than importing the local database. A private
fingerprint snapshot in `/tmp/nazari-brand-state-before.json` supports the
post-deployment check without storing credentials or answer content.

Local checks passed: 22 existing sidebar/composer tests, TypeScript, targeted lint,
and browser checks for nested links, cross-page entry, tab synchronization,
refresh, history navigation, draft preservation, hidden footer text and all four
mobile drawer links. Desktop layout was inspected. The browser check makes no
model calls and saves no notes or answers. Graphify remains unavailable locally.

Only four production source files are updated. Rollback source and build logs:
`/opt/backup/nazari-brain-sidebar-20261229/`; previous image:
`bextudio-nazari-nazari-web:before-brain-sidebar-20261229`.

Published via SSH after the production build passed. Only `nazari-web` was
recreated, and Docker Compose confirmed it healthy. Live browser checks passed
for all four links, cross-page entry, tab synchronization, browser history,
refresh, draft preservation, and mobile drawer navigation. Desktop/mobile
sidebar and chat screenshots were inspected; the requested chips, disclaimer
and provider footer are absent. No browser exceptions, failed application
requests or model calls occurred during verification.

The post-deployment fingerprint check matched the pre-deployment snapshot:
95 questions and 95 answers, zero brain attachments, the existing owner note,
and the production studio settings are preserved. Both frontend and backend
containers are healthy with zero restarts and no OOM. No database import or
content edits were needed.

### Temporarily hide Usage & Budget navigation — December 29

The customer sidebar retains its Usage & Budget link implementation behind
`showUsageNavigation = false`. The `/usage` page, its API and budget accounting
remain available. The Administration group remains for accounts that can invite
members, and is omitted when it has no visible links.

All 18 existing sidebar tests passed after updating the previous usage-link
expectation. TypeScript, targeted lint and diff checks passed. Local desktop and
mobile browser checks confirmed the missing link, the retained Invite Member
link and direct `/usage` access after refresh, without browser errors or failed
application requests. Graphify could not run because it is not installed.

Only `Frontend/components/app/Sidebar.tsx` is copied to production. Rollback
source and build logs are under `/opt/backup/nazari-hide-usage-20261229/`, with
the previous image tagged
`bextudio-nazari-nazari-web:before-hide-usage-20261229`.

Published via SSH after the Docker build passed. Live desktop/mobile checks
confirmed that the Usage & Budget sidebar link is absent, Invite Member remains,
and `/usage` still loads directly and after refresh. No browser errors or failed
application requests were observed. Frontend and backend are healthy with zero
restarts and no OOM. No brand data, settings or accounting records were changed.
