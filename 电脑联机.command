#!/bin/bash
set -e
cd "$(dirname "$0")"
for runtime in "$(command -v node || true)" /opt/homebrew/bin/node /usr/local/bin/node "$HOME"/.nvm/versions/node/v*/bin/node; do
  if [[ -x "$runtime" ]] && "$runtime" -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 18 ? 0 : 1)'; then
    exec "$runtime" tools/lan-desktop.cjs
  fi
done
echo '请先安装 Node.js 18 或更高版本，再打开电脑联机。'
exit 1
