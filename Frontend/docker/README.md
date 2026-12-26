# Docker stack

This Compose project serves Bextudio at `https://app.bextudio.com`.

- **nginx** terminates TLS and routes the site to the Next.js app.
- **Supabase** (Postgres, Auth, REST, Realtime, Storage) runs on the same Docker network. The browser reaches it through `https://app.bextudio.com/auth/v1`, `/rest/v1`, `/storage/v1`, and `/realtime/v1`.
- **MinIO** is the Storage backend. Images, video, and other generated files stay in the `bextudio-objects` bucket. MinIO is not public; the app keeps using Supabase signed URLs.
- **Redis** is available inside the network. `/api/health` pings it when `REDIS_URL` is set.

Studio is on `127.0.0.1:54323`. Postgres is on `127.0.0.1:5432`. The MinIO console is on `127.0.0.1:9001`.

## Start

Point DNS for `app.bextudio.com` at this host, then:

```sh
sh docker/up.sh
```

The first run writes `docker/.env` and a temporary self-signed certificate. Replace `docker/certs/fullchain.pem` and `docker/certs/privkey.pem` with a public certificate for `app.bextudio.com`, delete `docker/certs/.self-signed`, and start again.

Do not run `npm run supabase:start` while this stack is up. Both use the same Supabase container names.

## Provider keys

Add OpenRouter, Resend, Higgsfield, and OpenAI values to `docker/.env`, then recreate the app container:

```sh
docker compose --env-file docker/.env up -d --build web
```

`SEED_QA_ADMIN=true` loads the local QA admin from `supabase/seeds/admin.sql`. Leave it false on the public host.

## Logs

```sh
docker compose --env-file docker/.env logs -f nginx web migrate
```
