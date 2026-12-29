#!/bin/bash
set -eo pipefail
cd "$(dirname "$0")/.."
if /usr/sbin/lsof -nP -iTCP:3366 -sTCP:LISTEN >/dev/null 2>&1; then
  echo "3366 端口已使用。如已启动，请使用原终端的管理口令，在 Chrome 访问 http://127.0.0.1:3366/admin/inbox"
  exit 1
fi
if [[ "$(node -v 2>/dev/null || true)" != v24.* ]] && [[ -s "${NVM_DIR:-$HOME/.nvm}/nvm.sh" ]]; then
  . "${NVM_DIR:-$HOME/.nvm}/nvm.sh" --no-use
  nvm use 24 --silent
fi
echo "正在准备本机同步，只在本机监听。请保留本窗口。"
exec npm run wecom:local -- "${1:-default}"
