#!/usr/bin/env bash
# 首次部署和服务器内发布共用同一份打包清单。
set -euo pipefail
cd "$(dirname "$0")/.."
release="${1:?需要新的发布目录}"
[[ "$release" = /* && ! -e "$release" ]]

echo "==> 安装依赖并构建"
npm ci --prefer-offline --no-audit --no-fund --loglevel=error
NEXT_TELEMETRY_DISABLED=1 npm run build
npm run report:bundle
npm run wecom:bundle
if [[ -d .next/standalone/data || -d .next/standalone/test-results || -n "$(find .next/standalone -name '.env*' -print -quit)" ]]; then
  echo "构建目录包含运行数据，已停止切换版本" >&2
  exit 1
fi

echo "==> 组装独立运行包"
mkdir "$release"
cp -a .next/standalone/. "$release/"
cp -a .next/static "$release/.next/static"
cp -a public "$release/public"
mkdir -p "$release/drizzle"
cp -a drizzle/. "$release/drizzle/"
mkdir -p "$release/scripts" && cp scripts/backup.mjs "$release/scripts/"
cp .next/group-receive.cjs .next/update-report.cjs scripts/render-report.py scripts/report-requirements.txt "$release/scripts/"
cp scripts/openmaic/serve.sh "$release/scripts/serve-openmaic.sh"
