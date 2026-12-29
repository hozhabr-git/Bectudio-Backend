FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ARG NEXT_PUBLIC_BACKEND_URL=http://127.0.0.1:4000/api/v1
ARG NEXT_PUBLIC_TENANT_ROOT_DOMAIN=localhost
ARG NEXT_DEPLOYMENT_ID
ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL
ENV NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY
ENV NEXT_PUBLIC_BACKEND_URL=$NEXT_PUBLIC_BACKEND_URL
ENV NEXT_PUBLIC_TENANT_ROOT_DOMAIN=$NEXT_PUBLIC_TENANT_ROOT_DOMAIN
ENV NEXT_TELEMETRY_DISABLED=1
# Leave RAM for the live database and proxy when building on a small VPS.
ENV NODE_OPTIONS=--max-old-space-size=3072
# A new id on every image build. Next.js puts it on asset URLs and on each
# navigation. A tab still running the previous id reloads instead of mixing
# the two builds.
RUN set -eu; \
    id="${NEXT_DEPLOYMENT_ID:-}"; \
    if [ -z "$id" ]; then id="$(date -u +%Y%m%d%H%M%S)"; fi; \
    printf '%s' "$id" > /tmp/next-deployment-id; \
    NEXT_DEPLOYMENT_ID="$id" npm run build

FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV HOSTNAME=0.0.0.0
ENV PORT=3000
ENV NEXT_TELEMETRY_DISABLED=1
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates ffmpeg poppler-utils \
  && rm -rf /var/lib/apt/lists/* \
  && npm install -g @higgsfield/cli@1.1.24
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
COPY --from=build /tmp/next-deployment-id ./next-deployment-id
COPY --from=build /app/features/agents/runs/fonts/Vazirmatn-Bold.ttf ./features/agents/runs/fonts/Vazirmatn-Bold.ttf
COPY docker/app/entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh
EXPOSE 3000
ENTRYPOINT ["/entrypoint.sh"]
