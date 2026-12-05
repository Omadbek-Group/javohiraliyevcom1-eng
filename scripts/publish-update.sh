#!/usr/bin/env bash
# Publishes the web layer (dist) as a live update — phones pick it up on their next launches, no APK needed.
# Native (android/) changes still need a new APK. Usage: bash scripts/publish-update.sh
set -euo pipefail
cd "$(dirname "$0")/.."

REPO=https://github.com/Omadbek-Group/javohiraliyevcom1-eng.git
BASE=https://raw.githubusercontent.com/Omadbek-Group/javohiraliyevcom1-eng/updates
VERSION=$(date +%Y%m%d%H%M)
ZIP=bundle-$VERSION.zip

VITE_SERVER_URL=${VITE_SERVER_URL:-https://usta360-api.onrender.com} VITE_BUNDLE_VERSION=$VERSION npm run build

OUT=$(mktemp -d)
trap 'rm -rf "$OUT"' EXIT
if command -v zip >/dev/null; then (cd dist && zip -qr "$OUT/$ZIP" .)
else (cd dist && /c/Windows/System32/tar.exe -a -c -f "$(cygpath -w "$OUT/$ZIP")" *); fi
SUM=$(sha256sum "$OUT/$ZIP" | cut -d' ' -f1)
printf '{"version":"%s","url":"%s/%s","checksum":"%s"}\n' "$VERSION" "$BASE" "$ZIP" "$SUM" > "$OUT/latest.json"

# The branch only ever holds the latest bundle (force-pushed orphan), so the repo does not grow.
git -C "$OUT" init -q -b updates
git -C "$OUT" add .
git -C "$OUT" commit -qm "update $VERSION

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
git -C "$OUT" push -qf "$REPO" updates
echo "published $VERSION ($SUM)"
