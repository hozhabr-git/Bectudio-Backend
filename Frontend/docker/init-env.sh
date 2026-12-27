#!/bin/sh
set -eu

root=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
env_file="$root/docker/.env"
cert_dir="$root/docker/certs"

if [ -f "$env_file" ]; then
  echo "docker/.env already exists"
else
  umask 077
  jwt_secret=$(openssl rand -base64 48 | tr -d '\n')
  anon_key=$(node -e '
    const crypto = require("crypto");
    const secret = process.argv[1];
    const role = process.argv[2];
    const now = Math.floor(Date.now() / 1000);
    const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
    const body = Buffer.from(JSON.stringify({
      role,
      iss: "supabase",
      iat: now,
      exp: now + 60 * 60 * 24 * 365 * 10,
    })).toString("base64url");
    const data = header + "." + body;
    const signature = crypto.createHmac("sha256", secret).update(data).digest("base64url");
    process.stdout.write(data + "." + signature);
  ' "$jwt_secret" anon)
  service_key=$(node -e '
    const crypto = require("crypto");
    const secret = process.argv[1];
    const role = process.argv[2];
    const now = Math.floor(Date.now() / 1000);
    const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
    const body = Buffer.from(JSON.stringify({
      role,
      iss: "supabase",
      iat: now,
      exp: now + 60 * 60 * 24 * 365 * 10,
    })).toString("base64url");
    const data = header + "." + body;
    const signature = crypto.createHmac("sha256", secret).update(data).digest("base64url");
    process.stdout.write(data + "." + signature);
  ' "$jwt_secret" service_role)

  postgres_password=$(openssl rand -hex 24)
  dashboard_password=$(openssl rand -hex 18)
  secret_key_base=$(openssl rand -base64 48 | tr -d '\n')
  realtime_key=$(openssl rand -hex 8)
  vault_key=$(openssl rand -hex 16)
  meta_key=$(openssl rand -base64 24 | tr -d '\n')
  logflare_public=$(openssl rand -hex 24)
  logflare_private=$(openssl rand -hex 24)
  s3_access=$(openssl rand -hex 16)
  s3_secret=$(openssl rand -hex 32)
  minio_password=$(openssl rand -hex 24)
  redis_password=$(openssl rand -hex 24)
  encryption_key=$(openssl rand -base64 32 | tr -d '\n')

  cat > "$env_file" <<EOF
APP_DOMAIN=app.bextudio.com
SEED_QA_ADMIN=false

POSTGRES_PASSWORD=${postgres_password}
POSTGRES_HOST=db
POSTGRES_DB=postgres
POSTGRES_PORT=5432

JWT_SECRET=${jwt_secret}
ANON_KEY=${anon_key}
SERVICE_ROLE_KEY=${service_key}
SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SECRET_KEY=
JWT_KEYS=
JWT_JWKS=

DASHBOARD_USERNAME=supabase
DASHBOARD_PASSWORD=${dashboard_password}
SECRET_KEY_BASE=${secret_key_base}
REALTIME_DB_ENC_KEY=${realtime_key}
VAULT_ENC_KEY=${vault_key}
PG_META_CRYPTO_KEY=${meta_key}
LOGFLARE_PUBLIC_ACCESS_TOKEN=${logflare_public}
LOGFLARE_PRIVATE_ACCESS_TOKEN=${logflare_private}

S3_PROTOCOL_ACCESS_KEY_ID=${s3_access}
S3_PROTOCOL_ACCESS_KEY_SECRET=${s3_secret}

SUPABASE_PUBLIC_URL=https://app.bextudio.com
API_EXTERNAL_URL=https://app.bextudio.com/auth/v1
SITE_URL=https://app.bextudio.com
ADDITIONAL_REDIRECT_URLS=https://app.bextudio.com/callback,https://*.bextudio.com/callback
JWT_EXPIRY=3600
DISABLE_SIGNUP=false

MAILER_URLPATHS_CONFIRMATION=/auth/v1/verify
MAILER_URLPATHS_INVITE=/auth/v1/verify
MAILER_URLPATHS_RECOVERY=/auth/v1/verify
MAILER_URLPATHS_EMAIL_CHANGE=/auth/v1/verify
ENABLE_EMAIL_SIGNUP=true
ENABLE_EMAIL_AUTOCONFIRM=false
SMTP_ADMIN_EMAIL=admin@bextudio.com
SMTP_HOST=localhost
SMTP_PORT=2500
SMTP_USER=
SMTP_PASS=
SMTP_SENDER_NAME=Bextudio
ENABLE_ANONYMOUS_USERS=false
ENABLE_PHONE_SIGNUP=false
ENABLE_PHONE_AUTOCONFIRM=false

GLOBAL_S3_BUCKET=bextudio-objects
REGION=us-east-1
MINIO_ROOT_USER=bextudio-storage
MINIO_ROOT_PASSWORD=${minio_password}
STORAGE_TENANT_ID=bextudio

FUNCTIONS_VERIFY_JWT=false
PGRST_DB_SCHEMAS=public,graphql_public
PGRST_DB_MAX_ROWS=1000
PGRST_DB_EXTRA_SEARCH_PATH=public,extensions

POOLER_PROXY_PORT_TRANSACTION=6543
POOLER_DEFAULT_POOL_SIZE=20
POOLER_MAX_CLIENT_CONN=100
POOLER_TENANT_ID=bextudio
POOLER_DB_POOL_SIZE=5

STUDIO_DEFAULT_ORGANIZATION=Bextudio
STUDIO_DEFAULT_PROJECT=Bextudio
OPENAI_API_KEY=
IMGPROXY_AUTO_WEBP=true
API_GW_HTTP_PORT=8000
KONG_HTTP_PORT=8000
KONG_HTTPS_PORT=8443

REDIS_PASSWORD=${redis_password}
KEY_ENCRYPTION_KEY=${encryption_key}
KEY_ENCRYPTION_ACTIVE_KEY_ID=v1

NEXT_PUBLIC_SUPABASE_URL=https://app.bextudio.com
NEXT_PUBLIC_SUPABASE_ANON_KEY=${anon_key}
SUPABASE_SERVICE_ROLE_KEY=${service_key}
SUPABASE_JWKS_URL=https://app.bextudio.com/auth/v1/.well-known/jwks.json
APP_BASE_URL=https://app.bextudio.com
ADMIN_BASE_URL=https://app.bextudio.com/admin
REDIS_URL=redis://:${redis_password}@redis:6379

SEED_LOGIN_ACCOUNTS=qa-owner-01@bextudio.test|Bextudio-QA-01!2026,qa-admin@bextudio.test|Bextudio-Admin-QA!2026

OPENROUTER_API_KEY=
VOICE_PROVIDER=openrouter
VOICE_TTS_PROVIDER=openrouter
VOICE_STT_PROVIDER=openrouter
VOICE_TTS_MODEL=elevenlabs/eleven-flash-v2.5
VOICE_TTS_VOICE=sarah
VOICE_STT_MODEL=openai/gpt-transcribe
ELEVENLABS_API_KEY=
ELEVENLABS_VOICE_ID=OZ0L6eISlOejga3XjDFt
GROQ_API_KEY=
RESEND_API_KEY=
EMAIL_FROM=no-reply@bextudio.com
VIDEO_PROVIDER=higgsfield
IMAGE_PROVIDER=higgsfield
IMAGE_ASPECT_RATIO=1:1
IMAGE_RESOLUTION=2K
IMAGE_QUALITY=high
HIGGSFIELD_TRANSPORT=api
AI_MODEL_IMAGE=bytedance-seed/seedream-5-5
AI_MODEL_VIDEO=seedance_2_5
HIGGSFIELD_WORKSPACE_ID=
HF_CREDENTIALS=
EOF
  echo "Wrote docker/.env"
fi

# Older generated files predate the image-provider settings. Add safe defaults
# without replacing operator-supplied values or secrets.
append_env_default() {
  key=$1
  value=$2
  if ! grep -q "^${key}=" "$env_file"; then
    printf '%s=%s\n' "$key" "$value" >> "$env_file"
    echo "Added ${key} to docker/.env"
  fi
}

append_env_default IMAGE_PROVIDER higgsfield
append_env_default IMAGE_ASPECT_RATIO 1:1
append_env_default IMAGE_RESOLUTION 2K
append_env_default IMAGE_QUALITY high
append_env_default HIGGSFIELD_TRANSPORT api
append_env_default AI_MODEL_IMAGE bytedance-seed/seedream-5-5
append_env_default AI_MODEL_VIDEO seedance_2_5
append_env_default HIGGSFIELD_WORKSPACE_ID ""

# Reuse only provider configuration from the local development env when the
# Docker value is absent or blank. Database and application URLs are never
# copied, so production-only stack settings remain isolated in docker/.env.
if [ -f "$root/.env" ]; then
  node - "$root/.env" "$env_file" <<'NODE'
const fs = require("fs");

const sourcePath = process.argv[2];
const targetPath = process.argv[3];
const allowed = new Set([
  "OPENROUTER_API_KEY",
  "OPENAI_API_KEY",
  "VOICE_PROVIDER",
  "VOICE_TTS_PROVIDER",
  "VOICE_STT_PROVIDER",
  "VOICE_TTS_MODEL",
  "VOICE_TTS_VOICE",
  "VOICE_STT_MODEL",
  "ELEVENLABS_API_KEY",
  "ELEVENLABS_VOICE_ID",
  "ELEVENLABS_TTS_MODEL",
  "ELEVENLABS_STT_MODEL",
  "GROQ_API_KEY",
  "GROQ_STT_MODEL",
  "VIDEO_PROVIDER",
  "IMAGE_PROVIDER",
  "HIGGSFIELD_TRANSPORT",
  "AI_MODEL_IMAGE",
  "AI_MODEL_VIDEO",
  "HIGGSFIELD_WORKSPACE_ID",
  "HF_WORKSPACE_ID",
  "HF_CREDENTIALS",
  "HF_API_KEY_ID",
  "HF_API_KEY_SECRET",
]);

function parse(text) {
  const values = new Map();
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
    if (!match) continue;
    let value = match[2];
    if (
      value.length >= 2 &&
      ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'")))
    ) {
      value = value.slice(1, -1);
    }
    values.set(match[1], value);
  }
  return values;
}

const sourceText = fs.readFileSync(sourcePath, "utf8");
let targetText = fs.readFileSync(targetPath, "utf8");
const source = parse(sourceText);
const target = parse(targetText);

for (const key of allowed) {
  const value = source.get(key) ?? "";
  if (!value || (target.get(key) ?? "")) continue;
  const line = `${key}=${value}`;
  const expression = new RegExp(`^${key}=.*$`, "m");
  targetText = expression.test(targetText)
    ? targetText.replace(expression, line)
    : `${targetText.replace(/\s*$/, "")}\n${line}\n`;
  target.set(key, value);
  process.stdout.write(`Copied ${key} from .env to docker/.env\n`);
}

fs.writeFileSync(targetPath, targetText, { mode: 0o600 });
NODE
fi

mkdir -p "$cert_dir"
if [ ! -f "$cert_dir/fullchain.pem" ] || [ ! -f "$cert_dir/privkey.pem" ]; then
  openssl req -x509 -nodes -newkey rsa:2048 -days 825 \
    -keyout "$cert_dir/privkey.pem" \
    -out "$cert_dir/fullchain.pem" \
    -subj "/CN=app.bextudio.com" \
    -addext "subjectAltName=DNS:app.bextudio.com" \
    -addext "basicConstraints=critical,CA:TRUE" \
    >/dev/null 2>&1
  chmod 644 "$cert_dir/fullchain.pem"
  chmod 600 "$cert_dir/privkey.pem"
  touch "$cert_dir/.self-signed"
  echo "Wrote a temporary TLS certificate in docker/certs"
fi
