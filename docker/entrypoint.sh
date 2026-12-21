#!/bin/sh
set -eu
node ./node_modules/typeorm/cli.js migration:run -d dist/database/data-source.js
if [ "$#" -gt 0 ]; then
  exec "$@"
fi
exec node dist/main.js
