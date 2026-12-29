#!/usr/bin/env bash
# Aplica todas las migraciones desde cero y corre las pruebas de integridad.
# Uso: PGHOST=... PGPORT=... PGUSER=postgres supabase/tests/run.sh
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
DB="${TEST_DB:-finanzas_test}"

# Dos vueltas: con los permisos que Supabase daba solo a cada tabla (proyectos
# viejos, como el de produccion) y sin ellos (proyectos nuevos).
for PERMISOS in automaticos explicitos; do
  echo "== Permisos $PERMISOS =="
  psql -v ON_ERROR_STOP=1 -q -d postgres -c "drop database if exists $DB" -c "create database $DB"
  psql -v ON_ERROR_STOP=1 -q -d "$DB" -f "$DIR/00_stub_auth.sql"
  if [ "$PERMISOS" = explicitos ]; then
    psql -v ON_ERROR_STOP=1 -q -d "$DB" \
      -c "alter default privileges in schema public revoke all on tables from anon, authenticated"
  fi

  for f in "$DIR"/../migrations/*.sql; do
    echo "Migración: $(basename "$f")"
    psql -v ON_ERROR_STOP=1 -q -o /dev/null -d "$DB" -f "$f"
  done

  for f in "$DIR"/test_*.sql; do
    echo "Prueba: $(basename "$f")"
    psql -v ON_ERROR_STOP=1 -q -o /dev/null -d "$DB" -f "$f"
  done
done

echo "OK: migraciones y pruebas pasaron"
