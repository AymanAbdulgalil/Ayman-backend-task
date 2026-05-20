#!/bin/sh

set -e

echo "[entrypoint] Waiting for Postgres at ${DATABASE_URL} ..."

until sqlx database create --database-url "${DATABASE_URL}" 2>/dev/null || \
      sqlx migrate info  --database-url "${DATABASE_URL}" >/dev/null 2>&1; do
  echo "[entrypoint] Postgres not ready — retrying in 2s"
  sleep 2
done

echo "[entrypoint] Postgres is up. Running migrations..."
sqlx migrate run --database-url "${DATABASE_URL}"

echo "[entrypoint] Migrations done. Starting app..."
exec ./app