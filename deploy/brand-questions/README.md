# Shared brand questions

`/admin/brand-brain-information` appears directly after Overview in admin navigation. Its
`question-bank` subpage (also reached by the old `/admin/brand-questions`
redirect) lists the shared
95 questions by section, supports search, and lets a platform owner edit question
text and guidance. The query and mutation constrain keys to `SHARED_BRAND95_%`;
Nazari's `NAZARI_BRAIN_202612_%` records cannot be changed through this editor.
Tenant questionnaires read these same database records through the intake API.

`migrate.sql` is a one-time production data migration, not an initial schema
migration. It requires the existing 95-question Nazari session, copies only its
15 sections and 95 question definitions, and creates a new empty DRAFT session
for every other existing brand. All older sessions and answers are retained.
It also sets the database default for new session question keys to the shared
bank. The backend reloads newly inserted sessions to honor that default on the
first request. Do not run seeds or initial TypeORM migrations over production.

The migration locks questionnaire tables briefly and verifies all existing
question, section, session, and answer rows are unchanged before committing.
It refuses to run again if the shared bank already exists. Nazari continues
using its original session and question IDs, including its 95 saved answers.

Validation:

- `check-migration.sql`: dedicated staging database only; exact copied content,
  original-row preservation, separate answers, defaults and copy isolation.
- `check-new-session.cjs`: real ORM/service first access, rolled back in staging.
- `check-live.cjs`: read-only API comparison for every brand and admin HTML count.
- `browser-sessions.cjs` and `browser-smoke.cjs`: short-lived private test sessions
  for Nazari, Kondor, Vantori owners and an administrator. Delete the temporary
  session JSON files after browser verification; never log their contents.

Backups: `/opt/backup/brand-questions-20261230/`, plus image tags
`bextudio-unified-web:before-brand-questions-20261230` and
`bextudio-unified-backend:before-brand-questions-20261230`.
After owners start answering the new bank, do not restore the entire old
database or delete the new sessions. Fix forward or reconcile new answers first.
