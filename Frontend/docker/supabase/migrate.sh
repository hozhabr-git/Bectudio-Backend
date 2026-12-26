#!/bin/sh
set -eu

export PGPASSWORD="${POSTGRES_PASSWORD}"
export PGHOST=db
export PGPORT="${POSTGRES_PORT:-5432}"
export PGUSER=postgres
export PGDATABASE=postgres

psql_exec() {
  psql -v ON_ERROR_STOP=1 "$@"
}

echo "Waiting for Postgres, Auth, and Storage schemas"
ready=0
i=0
while [ "$i" -lt 60 ]; do
  if psql_exec -c "select 1" >/dev/null 2>&1 \
    && psql_exec -tA -c "select to_regclass('auth.users') is not null" | grep -q t \
    && psql_exec -tA -c "select to_regclass('storage.buckets') is not null" | grep -q t
  then
    ready=1
    break
  fi
  i=$((i + 1))
  sleep 2
done

if [ "$ready" -ne 1 ]; then
  echo "Database schemas were not ready in time" >&2
  exit 1
fi

psql_exec <<'SQL'
create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations (
  version text primary key,
  name text not null,
  applied_at timestamptz not null default now()
);
SQL

for file in $(find /migrations -maxdepth 1 -type f -name '[0-9]*.sql' | sort); do
  base=$(basename "$file")
  version=${base%%_*}
  case "$version" in
    *[!0-9]*)
      echo "Refusing migration with a non-numeric version: $base" >&2
      exit 1
      ;;
  esac

  applied=$(psql_exec -tA -c "select 1 from supabase_migrations.schema_migrations where version = '${version}'")
  if [ "$applied" = "1" ]; then
    echo "skip $base"
    continue
  fi

  echo "apply $base"
  psql_exec -f "$file"
  psql_exec -c "insert into supabase_migrations.schema_migrations (version, name) values ('${version}', '${base}')"
done

echo "apply seeds"
psql_exec -f /seeds/plans.sql
psql_exec -f /seeds/agents.sql
psql_exec -f /seeds/questions_sections.sql
psql_exec -f /seeds/questions.sql

if [ "${SEED_QA_ADMIN:-false}" = "true" ]; then
  echo "apply QA admin seed"
  psql_exec -f /seeds/admin.sql
fi

psql_exec -c "NOTIFY pgrst, 'reload schema';"
echo "Migrations complete"
