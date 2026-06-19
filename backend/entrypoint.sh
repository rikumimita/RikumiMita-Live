#!/bin/sh
# Backend entrypoint: seeds /data/hermes from the bundled data-seed/ directory
# on first boot (when the mount is empty), then starts the FastAPI server.
set -e

SEED_DIR="/app/data-seed"
TARGET_DIR="${HERMES_DATA_DIR:-/data/hermes}"

if [ ! -d "$TARGET_DIR" ] || [ -z "$(ls -A "$TARGET_DIR" 2>/dev/null)" ]; then
    echo "[entrypoint] Seeding $TARGET_DIR from $SEED_DIR (first boot)"
    mkdir -p "$TARGET_DIR"
    cp -r "$SEED_DIR"/* "$TARGET_DIR"/ 2>/dev/null || true
    echo "[entrypoint] Seed complete. Skills + memories + default profile in place."
else
    echo "[entrypoint] $TARGET_DIR already populated — skipping seed (preserving user data)"
fi

# Hand off to the main command.
exec "$@"
