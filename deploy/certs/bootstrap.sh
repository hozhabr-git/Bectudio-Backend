#!/bin/sh
set -eu
if [ -f /certs/fullchain.pem ] && [ -f /certs/privkey.pem ]; then
  exit 0
fi
apk add --no-cache openssl
openssl req -x509 -nodes -days 30 -newkey rsa:2048 \
  -keyout /certs/privkey.pem \
  -out /certs/fullchain.pem \
  -subj "/CN=${TENANT_DOMAIN}" \
  -addext "subjectAltName=DNS:${TENANT_DOMAIN},DNS:*.${TENANT_DOMAIN}"
touch /certs/.self-signed
