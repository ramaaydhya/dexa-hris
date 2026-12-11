#!/bin/sh
set -e

echo "[api] Running Prisma migrations..."
./node_modules/.bin/prisma migrate deploy

if [ "${RUN_SEED:-true}" = "true" ]; then
  echo "[api] Running idempotent seed..."
  ./node_modules/.bin/tsx prisma/seed.ts
fi

echo "[api] Starting NestJS server..."
exec node dist/main.js
