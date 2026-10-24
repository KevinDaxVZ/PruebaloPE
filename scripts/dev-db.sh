#!/usr/bin/env bash
# PostgreSQL local sin Docker ni sudo: un cluster propio en ~/.local/share/tienda-pg
#   scripts/dev-db.sh start | stop | status
set -euo pipefail
PG=$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)
D="$HOME/.local/share/tienda-pg"

case "${1:-start}" in
  start)
    if [ ! -d "$D" ]; then
      "$PG/initdb" -D "$D" -U postgres --auth=trust -E UTF8 --locale=C.UTF-8 >/dev/null
      FRESH=1
    fi
    "$PG/pg_ctl" -D "$D" -o "-p 5432 -k $D -c listen_addresses=localhost" -l "$D/server.log" -w start
    if [ "${FRESH:-0}" = 1 ]; then
      psql -h localhost -U postgres -c "CREATE ROLE tienda LOGIN PASSWORD 'tienda';" -c "CREATE DATABASE tienda OWNER tienda;"
    fi
    ;;
  stop) "$PG/pg_ctl" -D "$D" stop ;;
  status) "$PG/pg_ctl" -D "$D" status ;;
esac
