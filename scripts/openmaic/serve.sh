#!/bin/bash
# 由站点用户和站点定时任务启动。Web 发布、重启不应打断正在生成的课堂。
set -euo pipefail
umask 077
base=/opt/banxuexing/openmaic
[[ "$(id -un)" == banxuexing ]] || exit 1
cd "$base/current"
[[ -f server.js && -f "$base/enabled" ]] || exit 0
"$base/pg/start.sh"
exec /usr/bin/flock -n -F "$base/data/serve.lock" /usr/bin/env -i \
  PATH=/opt/banxuexing/node/bin:/usr/bin:/bin HOME="$base/data" TMPDIR="$base/data/tmp" \
  HOSTNAME=127.0.0.1 PORT=3320 NODE_ENV=production TZ=Asia/Shanghai \
  /opt/banxuexing/node/bin/node --max-old-space-size=1088 \
  --env-file="$base/pg/database.env" --env-file="$base/config/service.env" \
  --env-file="$base/config/model.env" server.js
