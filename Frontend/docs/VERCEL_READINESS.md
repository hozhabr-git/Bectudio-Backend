# Vercel Readiness

## Required environment variables

Configure these values in the Vercel project for Production and the intended
Preview environments. Secret values must be added through Vercel's environment
settings and must never be committed to Git:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `KEY_ENCRYPTION_KEY` (or `KEY_ENCRYPTION_KEYS` for key rotation)
- `APP_BASE_URL`
- `ADMIN_BASE_URL`
- `DATABASE_URL` when database tooling runs outside the local Supabase API

Supabase is local. Do not set these to a `supabase.co` project.

For the Docker stack, use these exact non-secret values:

- `NEXT_PUBLIC_SUPABASE_URL=https://app.bextudio.com`
- `APP_BASE_URL=https://app.bextudio.com`
- `ADMIN_BASE_URL=https://app.bextudio.com/admin`
- Supabase Site URL: `https://app.bextudio.com`
- Supabase redirect URL: `https://app.bextudio.com/callback`
- Google OAuth callback URL:
  `https://app.bextudio.com/auth/v1/callback`

Local CLI development uses `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321`
and callback `http://127.0.0.1:54321/auth/v1/callback`.

Copy `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` from
`npm run supabase:status` or `docker/.env`. A legacy JWT key whose project ref
does not match that URL is rejected.

## Build and deploy checks

- Vercel detects Next.js and runs the framework build.
- `package.json` pins the Functions runtime to Node 22.
- `vercel.json` pins server-side Functions to Frankfurt (`fra1`).
- GitHub CI must pass before merging to `main`.
- Production must use `app.bextudio.com` as its canonical domain.
- `/api/health` must report the expected readiness state without exposing
  secret values.

Preview deployments need preview-safe Supabase auth redirect URLs. Do not point
untrusted preview branches at production service-role credentials.
