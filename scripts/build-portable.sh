#!/usr/bin/env bash
# Build from the same npm pack archive tested and published by CI.
set -euo pipefail
archive=${1:?Pass the path to the npm pack .tgz}
output="$PWD/CrazyWords2Go.zip"
staging=$(mktemp -d)
trap 'rm -rf "$staging"' EXIT
destination="$staging/CrazyWords2Go"
mkdir -p "$destination/app"
cp "$(dirname -- "$0")"/../portable/* "$destination/"
cp "$(dirname -- "$0")/install-raspberry-pi.sh" "$destination/"
for cmd in "$destination"/*.cmd; do
  awk '{sub(/\r$/, ""); printf "%s\r\n", $0}' "$cmd" > "$staging/batch"
  mv "$staging/batch" "$cmd"
done
chmod +x "$destination/start.sh"
tar -xzf "$archive" -C "$destination/app" --strip-components=1
(cd "$staging" && zip -qr CrazyWords2Go.zip CrazyWords2Go)
mv "$staging/CrazyWords2Go.zip" "$output"
echo "$output"
