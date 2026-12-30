#!/usr/bin/env bash
set -eo pipefail
cd "$(dirname -- "$0")"

if ! node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 22 ? 0 : 1)' 2>/dev/null; then
  if ! command -v fnm >/dev/null; then
    echo 'Node.js 22+ is required. Install fnm, reopen your terminal and run this script again.' >&2
    echo 'curl -fsSL https://fnm.vercel.app/install | bash' >&2
    exit 1
  fi
  activation=$(fnm env --shell bash)
  eval "$activation"
  if ! fnm use 24 2>/dev/null; then
    fnm install 24
    fnm use 24
  fi
fi

exec node server.js "$@"
