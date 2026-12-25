#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
umask 077
mode="${1:-sample}"
case "$mode" in
  sample) room='伴学星示例群'; teacher='示例老师' ;;
  window)
    read -r -p '唯一测试群的完整群名（不含人数）  ' room
    read -r -p '指定老师的完整群昵称  ' teacher
    [[ -n "$room" && -n "$teacher" ]] || exit 1 ;;
  *) echo '用法 npm run wecom:demo -- sample 或 window'; exit 2 ;;
esac
[[ "$(uname -s)" == Darwin && "$(node -p 'process.versions.node.split(".")[0]')" == 24 ]] || {
  echo '请在 Mac 上使用 Node 24'; exit 1;
}
python3 -I -c 'import sys; assert sys.version_info >= (3, 9)'
[[ -f .next/standalone/server.js ]] || npm run build
work="$(mktemp -d "${TMPDIR:-/tmp}/bxx-ocr.XXXXXXXX")"
trap 'rm -rf "$work"' EXIT
cp -a .next/standalone "$work/app"
cp -a .next/static "$work/app/.next/static"
mkdir -p "$work/app/public"
cp -a public/covers "$work/app/public/"
cp scripts/group-demo/{read-frame.sh,draft_messages.py} "$work/"
chmod +x "$work/read-frame.sh"
xcrun swiftc -O scripts/group-demo/vision.swift -o "$work/vision"
code="$(openssl rand -hex 4)"
url=http://127.0.0.1:3366
echo "待确认箱  $url/admin/inbox"
echo "本次管理口令  $code"
echo '保持终端打开。按 Control+C 结束，示例资料仅本次有效。'
env -i PATH=/usr/bin:/bin HOME="$work" TMPDIR="$work" HOSTNAME=127.0.0.1 PORT=3366 NODE_ENV=production \
  DATA_DIR="$work/store" SITE_URL="$url" ADMIN_PASSCODE="$code" SESSION_SECRET="$(openssl rand -hex 32)" \
  SHARE_TOKEN="$(openssl rand -hex 24)" BXX_OCR_BIN="$work/read-frame.sh" BXX_OCR_MODE="$mode" \
  BXX_OCR_PYTHON="$(command -v python3)" BXX_OCR_ROOM="$room" BXX_OCR_SENDER="$teacher" \
  "$(node -p 'process.execPath')" "$work/app/server.js"
