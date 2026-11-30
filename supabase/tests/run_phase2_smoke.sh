#!/usr/bin/env bash
# Runs the Phase 0 + Phase 2 migrations against a THROWAWAY local Postgres (not Supabase)
# and executes supabase/tests/phase2_workspaces_smoke.sql.
# Usage: PGHOST=/tmp/pg PGPORT=54329 PGUSER=postgres ./supabase/tests/run_phase2_smoke.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
DB="phase2_smoke_$$"
createdb "$DB"
trap 'dropdb --if-exists "$DB"' EXIT
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f supabase/tests/local_stub_supabase.sql
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f supabase/migrations/20261119200000_phase0_foundation.sql
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f supabase/migrations/20261130120000_phase2_workspaces_invites.sql
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f supabase/tests/phase2_workspaces_smoke.sql
