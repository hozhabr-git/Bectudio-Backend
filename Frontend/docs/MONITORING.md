# Monitoring

The readiness endpoint is available at `/api/health`.

It returns HTTP 200 only when the required environment configuration is
present and the Supabase connectivity check succeeds. Otherwise it returns
HTTP 503 with non-sensitive boolean check states. The response is marked
`Cache-Control: no-store` so monitoring systems always receive fresh state.

Use application logs for diagnosis. The endpoint intentionally never returns
secret names, secret values, access tokens, or refresh tokens.
