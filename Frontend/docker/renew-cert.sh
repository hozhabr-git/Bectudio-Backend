#!/bin/sh
set -eu

root=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
# SAN certificate includes the existing tenants and nazari.bextudio.com.
# Override only when deploying a stack with another certificate lineage.
domain=${BEXTUDIO_CERT_NAME:-bextudio-tenants}

docker run --rm \
  -v bextudio_certbot-webroot:/var/www/certbot \
  -v "$root/docker/letsencrypt:/etc/letsencrypt" \
  certbot/certbot renew --cert-name "$domain" --webroot -w /var/www/certbot

install -m 644 "$root/docker/letsencrypt/live/$domain/fullchain.pem" "$root/docker/certs/fullchain.pem"
install -m 600 "$root/docker/letsencrypt/live/$domain/privkey.pem" "$root/docker/certs/privkey.pem"
rm -f "$root/docker/certs/.self-signed"
docker exec bextudio-nginx-1 nginx -t
docker exec bextudio-nginx-1 nginx -s reload
