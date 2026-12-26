#!/bin/sh
set -eu

# A Compose-generated certificate is trusted only inside this stack.
# Replace docker/certs with a public CA certificate and delete .self-signed.
if [ -f /certs/.self-signed ] && [ -f /certs/fullchain.pem ]; then
  export NODE_EXTRA_CA_CERTS=/certs/fullchain.pem
fi

# Must match the id baked into this image. A different value makes every
# navigation look like a version mismatch and reload forever.
if [ -f /app/next-deployment-id ]; then
  NEXT_DEPLOYMENT_ID=$(tr -d '\n' < /app/next-deployment-id)
  export NEXT_DEPLOYMENT_ID
fi

exec node --max-http-header-size=65536 server.js
