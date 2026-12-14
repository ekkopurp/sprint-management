#!/usr/bin/env bash
# Runs migrations against a throwaway local Postgres and checks Super Admin rules.
set -euo pipefail
cd "$(dirname "$0")/../.."
DB="super_admin_smoke_$$"
createdb "$DB"
trap 'dropdb --if-exists "$DB"' EXIT
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f supabase/tests/local_stub_supabase.sql
for migration in supabase/migrations/*.sql; do
  # Avatar storage needs Supabase's storage schema, which this stub does not provide.
  if [[ "$migration" == *"profile_avatars.sql" ]]; then
    continue
  fi
  psql -v ON_ERROR_STOP=1 -q -d "$DB" -f "$migration"
done
# The Super Admin migration must be safe to repeat.
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f supabase/migrations/20261214140000_super_admin.sql
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f supabase/tests/super_admin_smoke.sql
