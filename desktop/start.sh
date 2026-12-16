#!/usr/bin/env bash
# Rank Tracker Desktop — تشغيل على Linux / macOS
set -euo pipefail
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "محتاج Node.js 20+ — نزّله من https://nodejs.org"
  exit 1
fi
exec node app/main.js "$@"
