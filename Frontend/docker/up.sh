#!/bin/sh
set -eu

root=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
cd "$root"
sh "$root/docker/init-env.sh"
exec docker compose --env-file "$root/docker/.env" up -d --build "$@"
