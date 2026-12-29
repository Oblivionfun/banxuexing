#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
umask 077
mode="${1:-sample}"
remote=0
case "$mode" in
  local|worker)
    room='' teacher=''
    profile="${2:-default}"
    [[ "$profile" =~ ^[A-Za-z0-9_-]{1,36}$ ]] || { echo '资料库代号只能用数字、英文字母、下划线和短横线。'; exit 2; }
    if [[ "${BXX_AUTO_REMOTE:-0}" == 1 ]]; then remote=1; fi
    ;;
  sample) room='伴学星示例群'; teacher='示例老师' ;;
  window)
    read -r -p '唯一测试群的完整群名（不含人数）  ' room
    read -r -p '指定老师的完整群昵称  ' teacher
    [[ -n "$room" && -n "$teacher" ]] || exit 1 ;;
  *) echo '用法 run.sh local|worker [资料库代号] 或 run.sh sample|window'; exit 2 ;;
esac
[[ "$(uname -s)" == Darwin && "$(node -p 'process.versions.node.split(".")[0]')" == 24 ]] || {
  echo '请在 Mac 上使用 Node 24'; exit 1;
}
python3 -I -c 'import sys; assert sys.version_info >= (3, 9)'
python="$(command -v python3)"
node="$(node -p 'process.execPath')"
url=http://127.0.0.1:3366

# worker 与网页各用独立的运行环境。锁随进程退出自动释放，登录项和手动启动不会重复读取。
start_worker() {
  exec env -i PATH=/usr/bin:/bin HOME="$HOME" NODE_ENV=production HOSTNAME=127.0.0.1 SITE_URL="$url" \
    DATA_DIR="$store" BXX_OCR_MODE=local BXX_OCR_BIN="$bin/read-frame.sh" BXX_OCR_PYTHON="$python" \
    BXX_AUTO_REMOTE="$remote" SSH_AUTH_SOCK="${SSH_AUTH_SOCK:-}" ADMIN_PASSCODE="$(openssl rand -hex 12)" \
    SHARE_TOKEN="$(openssl rand -hex 24)" SESSION_SECRET="$(openssl rand -hex 32)" \
    "$python" -I -c '
import fcntl, os, sys
fd = os.open(os.path.join(os.environ["DATA_DIR"], ".worker.lock"), os.O_CREAT | os.O_WRONLY | os.O_NOFOLLOW, 0o600)
try:
    fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
except BlockingIOError:
    print("此资料库已有自动同步进程，沿用其投递设置。")
    sys.exit(0)
os.set_inheritable(fd, True)
os.execv(sys.argv[1], sys.argv[1:])
' "$node" --conditions=react-server --import tsx scripts/group-demo/worker.ts
}

if [[ "$mode" == local || "$mode" == worker ]]; then
  store="$HOME/Library/Application Support/伴学星/单群同步/$profile"
  bin="$store/bin"
  mkdir -p "$bin"
  chmod 700 "$store" "$bin"
  # 每版对应一个可辨认的文件名。重启沿用原二进制，保留旧版以便回滚。
  reader_name=$("$python" -I -B scripts/group-demo/run_visible.py --name)
  if [[ ! -x "$bin/$reader_name" ]]; then
    (
      build_dir="$(mktemp -d "$bin/build.XXXXXXXX")"
      trap 'rm -rf "$build_dir"' EXIT
      xcrun swiftc -O scripts/group-demo/visible-text.swift -o "$build_dir/$reader_name"
      codesign --verify --strict "$build_dir/$reader_name"
      mv -n "$build_dir/$reader_name" "$bin/$reader_name"
    )
  fi
  for source in read-frame.sh draft_messages.py visible-text.swift run_visible.py; do
    if ! cmp -s "scripts/group-demo/$source" "$bin/$source"; then
      cp "scripts/group-demo/$source" "$bin/$source.$$"
      mv -f "$bin/$source.$$" "$bin/$source"
    fi
  done
  chmod +x "$bin/read-frame.sh"
  echo "本机资料库  $profile"
  echo "本次读取器  $bin/$reader_name"
  if [[ "$mode" == worker ]]; then start_worker; fi
fi

if [[ ! -f .next/standalone/server.js || ! -f .next/BUILD_ID ]] ||
  [[ -n "$(find app components lib drizzle package.json next.config.ts -newer .next/BUILD_ID -print -quit)" ]]; then
  npm run build
fi
work="$(mktemp -d "${TMPDIR:-/tmp}/bxx-ocr.XXXXXXXX")"
worker_pid='' app_pid=''
cleanup() {
  for pid in "$app_pid" "$worker_pid"; do
    if [[ -n "$pid" ]]; then
      kill -TERM "$pid" 2>/dev/null || true
      wait "$pid" 2>/dev/null || true
    fi
  done
  rm -rf "$work"
}
trap cleanup EXIT
trap 'exit 130' INT TERM HUP
mkdir -p "$work/app"
rsync -a --exclude='.env*' --exclude='/data/' --exclude='/test-results/' .next/standalone/ "$work/app/"
cp -a .next/static "$work/app/.next/static"
mkdir -p "$work/app/public"
cp -a public/covers "$work/app/public/"
cp scripts/group-demo/read-frame.sh "$work/"
chmod +x "$work/read-frame.sh"
xcrun swiftc -O scripts/group-demo/vision.swift -o "$work/vision"
trusted=0
if [[ "$mode" == local ]]; then
  ln -s "$bin/draft_messages.py" "$work/draft_messages.py"
  ln -s "$bin/run_visible.py" "$work/run_visible.py"
  status=$("$python" -I -B "$bin/run_visible.py" --check) || status=""
  if [[ "$status" = *'"running":true'* ]]; then echo "企业微信正在运行。"; else echo "请先登录企业微信。"; fi
  if [[ "$status" = *'"trusted":true'* ]]; then
    trusted=1
    echo "已允许辅助功能。"
  else
    echo "暂未允许辅助功能，自动读取会等待授权；仍可在 Chrome 中共享客户群窗口。"
  fi
  if [[ "${BXX_DISABLE_WORKER:-0}" != 1 ]]; then
    start_worker &
    worker_pid=$!
  fi
else
  cp scripts/group-demo/draft_messages.py "$work/"
  store="$work/store"
fi
code="$(openssl rand -hex 6)"
if [[ "$mode" == local ]]; then echo "本机自动同步  $url/admin/inbox"
else echo "待确认箱  $url/admin/inbox"; fi
echo "本次管理口令  $code"
if [[ "$mode" == local ]]; then
  if [[ -n "$worker_pid" ]]; then echo '关闭网页不影响后台同步。'
  else echo '本次仅启动网页，后台采集由独立进程负责。'; fi
  echo '按 Control+C 停止本次启动的服务。'
else
  echo '保持终端打开。按 Control+C 结束，示例资料仅本次有效。'
fi
env -i PATH=/usr/bin:/bin HOME="$work" TMPDIR="$work" HOSTNAME=127.0.0.1 PORT=3366 NODE_ENV=production \
  DATA_DIR="$store" NEXT_TELEMETRY_DISABLED=1 BXX_AUTO_REMOTE="$remote" SITE_URL="$url" ADMIN_PASSCODE="$code" SESSION_SECRET="$(openssl rand -hex 32)" \
  SHARE_TOKEN="$(openssl rand -hex 24)" BXX_OCR_BIN="$work/read-frame.sh" BXX_OCR_MODE="$mode" BXX_AX_AVAILABLE="$trusted" \
  BXX_READER_NAME="${reader_name:-}" BXX_OCR_PYTHON="$python" BXX_OCR_ROOM="$room" BXX_OCR_SENDER="$teacher" \
  "$node" "$work/app/server.js" &
app_pid=$!
wait "$app_pid"
