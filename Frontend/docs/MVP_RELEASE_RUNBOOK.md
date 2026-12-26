# MVP Release Runbook

## 1. Validate the application

```powershell
npm ci
npm run verify
npm run test:smoke
```

The smoke suite requires Chromium. In CI it is installed with
`npx playwright install --with-deps chromium`. For a local custom browser,
set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`.

## 2. Prepare Supabase

Apply migrations in order through
`20261010124500_brand_pattern_assets.sql`, then run these seeds
in order:

1. `supabase/seeds/plans.sql`
2. `supabase/seeds/agents.sql`
3. `supabase/seeds/questions_sections.sql`
4. `supabase/seeds/questions.sql`

Reload the schema cache with `NOTIFY pgrst, 'reload schema';`.

## 3. Deploy

Push the validated `main` branch. Vercel's Git integration runs the Next.js
build with Node 22 as pinned by `package.json`.
Confirm `/api/health` returns the expected readiness state and that protected
routes redirect unauthenticated users to the correct login page.

## 4. Monitor

Use `/api/health` for readiness checks and review application logs for failed
Supabase, email, OpenAI, or OpenRouter operations. Never expose secret values in
health responses or client-side logs.
