#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
EXT_DIR="$ROOT_DIR/extension"
DIST_DIR="$ROOT_DIR/dist"

VERSION="$(node -p "require('$EXT_DIR/manifest.json').version")"
OUTPUT="$DIST_DIR/bugsnap-local-v${VERSION}.zip"

# Verify required icons exist before packaging
for size in 16 48 128; do
  if [ ! -f "$EXT_DIR/icons/icon-${size}.png" ]; then
    echo "Error: Missing extension/icons/icon-${size}.png. Run 'node scripts/generate-assets.mjs' first." >&2
    exit 1
  fi
done

mkdir -p "$DIST_DIR"
rm -f "$OUTPUT"

(
  cd "$EXT_DIR"
  zip -r "$OUTPUT" . \
    -x "*.DS_Store" \
    -x "Thumbs.db" \
    -x "*.map" \
    -x "icons/icon.svg"
)

echo "Packaged Chrome Web Store ZIP: $OUTPUT ($(du -h "$OUTPUT" | cut -f1))"
