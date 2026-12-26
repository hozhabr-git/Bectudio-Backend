#!/bin/sh
set -eu

root=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
domain=app.bextudio.com

docker run --rm \
  -v bextudio_certbot-webroot:/var/www/certbot \
  -v "$root/docker/letsencrypt:/etc/letsencrypt" \
  certbot/certbot renew --webroot -w /var/www/certbot

install -m 644 "$root/docker/letsencrypt/live/$domain/fullchain.pem" "$root/docker/certs/fullchain.pem"
install -m 600 "$root/docker/letsencrypt/live/$domain/privkey.pem" "$root/docker/certs/privkey.pem"
rm -f "$root/docker/certs/.self-signed"
docker exec bextudio-nginx-1 nginx -s reload