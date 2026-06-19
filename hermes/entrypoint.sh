#!/bin/sh
# Hermes Agent entrypoint: seeds /data/hermes from the bundled data-seed/ on
# first boot (when the mount is empty), then starts the Hermes Agent server.
set -e

SEED_DIR="/app/data-seed"
TARGET_DIR="${HERMES_DATA_DIR:-/data/hermes}"

if [ ! -d "$TARGET_DIR" ] || [ -z "$(ls -A "$TARGET_DIR" 2>/dev/null)" ]; then
    echo "[hermes-entrypoint] Seeding $TARGET_DIR from $SEED_DIR (first boot)"
    mkdir -p "$TARGET_DIR"
    cp -r "$SEED_DIR"/* "$TARGET_DIR"/ 2>/dev/null || true
    echo "[hermes-entrypoint] Seed complete. Skills + memories + default profile in place."
else
    echo "[hermes-entrypoint] $TARGET_DIR already populated — skipping seed (preserving user data)"
fi

exec "$@"
