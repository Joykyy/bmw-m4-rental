#!/usr/bin/env bash
# Runs migrations, seed and RLS tests against a throwaway PostgreSQL database.
# Usage: PGHOST=/tmp PGPORT=5499 PGUSER=postgres tests/db/run.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=m4_test_$$
createdb "$DB"
trap 'dropdb --if-exists "$DB"' EXIT
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f tests/db/supabase-stub.sql
for f in supabase/migrations/*.sql; do psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$f"; done
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/seed.sql
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f tests/db/rls.test.sql
