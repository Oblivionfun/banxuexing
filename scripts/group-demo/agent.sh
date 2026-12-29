#!/bin/bash
# 登录项只负责启动采集进程，不启动网站、不写入口令或 SSH 凭据。
set -euo pipefail
cd "$(dirname "$0")/../.."
umask 077
action="${1:-status}"
profile="${2:-default}"
[[ "$(uname -s)" == Darwin && "$profile" =~ ^[A-Za-z0-9_-]{1,36}$ ]] || {
  echo '请在 Mac 上运行，资料库代号只能用数字、英文字母、下划线和短横线。'; exit 2;
}
domain="gui/$(id -u)"
label="com.banxuexing.wecom.$profile"
job="$domain/$label"
plist="$HOME/Library/LaunchAgents/$label.plist"
loaded() { launchctl print "$job" >/dev/null 2>&1; }
stop() {
  launchctl disable "$job"
  if loaded; then launchctl bootout "$job"; fi
}
case "$action" in
  install)
    [[ "$(node -p 'process.versions.node.split(".")[0]')" == 24 && -d node_modules/tsx ]] || {
      echo '请先安装 Node 24 并在项目目录运行 npm ci。'; exit 2;
    }
    python3 -I -c 'import sys; assert sys.version_info >= (3, 9)'
    xcrun --find swiftc >/dev/null
    mkdir -p "$(dirname "$plist")"
    if loaded; then stop; fi
    python3 -I - "$plist" "$label" "$profile" "$(node -p 'process.execPath')" <<'PY'
import os, plistlib, sys, tempfile
plist, label, profile, node = sys.argv[1:]
root = os.getcwd()
path = os.pathsep.join((os.path.dirname(node), os.path.dirname(sys.executable), "/usr/bin", "/bin", "/usr/sbin", "/sbin"))
remote = "1" if os.environ.get("BXX_AUTO_REMOTE") == "1" else "0"
job = {
    "Label": label,
    "ProgramArguments": ["/bin/bash", os.path.join(root, "scripts/group-demo/run.sh"), "worker", profile],
    "WorkingDirectory": root,
    "EnvironmentVariables": {"PATH": path, "BXX_AUTO_REMOTE": remote},
    "RunAtLoad": True,
    "KeepAlive": True,
    "ThrottleInterval": 30,
}
with tempfile.NamedTemporaryFile(dir=os.path.dirname(plist), delete=False) as f:
    plistlib.dump(job, f)
os.replace(f.name, plist)
print("投递模式已保存。", "自动同步至线上。" if remote == "1" else "仅本机。")
PY
    ;;
  status)
    if ! [[ -f "$plist" ]]; then echo "未安装此资料库的登录项。"
    elif loaded; then echo "已加载。实际采集和投递状态请查看本机同步页。"
    else echo "已安装，当前未加载。"; fi
    exit 0 ;;
  start|stop|uninstall)
    [[ -f "$plist" ]] || { echo '未安装此资料库的登录项。'; exit 1; }
    if [[ "$action" != start ]]; then
      stop
      if [[ "$action" == uninstall ]]; then
        rm -f -- "$plist"
        launchctl enable "$job"
        echo '已移除登录项，保留资料库。'
      else echo '已停用登录项，使用 start 恢复。'; fi
      exit 0
    fi
    ;;
  *) echo '用法 bash scripts/group-demo/agent.sh install|status|stop|start|uninstall [资料库代号]'; exit 2 ;;
esac
launchctl enable "$job"
if ! loaded; then launchctl bootstrap "$domain" "$plist"; fi
echo "已加载 $profile 的登录项，关闭终端后仍会运行。"
