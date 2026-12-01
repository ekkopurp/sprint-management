#!/usr/bin/env bash
# Runs the Phase 0 + 2 + 3 + 4 migrations against a THROWAWAY local Postgres (not Supabase)
# and executes supabase/tests/phase4_board_smoke.sql.
# Usage: PGHOST=/tmp/pg PGPORT=54329 PGUSER=postgres ./supabase/tests/run_phase4_smoke.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
DB="phase4_smoke_$$"
createdb "$DB"
trap 'dropdb --if-exists "$DB"' EXIT
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f supabase/tests/local_stub_supabase.sql
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f supabase/migrations/20261119200000_phase0_foundation.sql
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f supabase/migrations/20261130120000_phase2_workspaces_invites.sql
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f supabase/migrations/20261201120000_phase3_backlog.sql
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f supabase/migrations/20261202120000_phase4_sprint_board.sql
# Re-run Phase 4 once more: the migration must be safe to repeat.
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f supabase/migrations/20261202120000_phase4_sprint_board.sql
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f supabase/tests/phase4_board_smoke.sql
