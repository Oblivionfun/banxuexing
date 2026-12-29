#!/bin/bash
# 后台任务只发结构化条目，不向网页暴露 SSH、令牌或写课权限。
set -euo pipefail
exec /usr/bin/ssh -T -o BatchMode=yes -o StrictHostKeyChecking=yes -o UpdateHostKeys=no \
  -o ConnectTimeout=8 -o ConnectionAttempts=1 -o ControlPath=none -o ClearAllForwardings=yes \
  -o ForwardAgent=no -o ForwardX11=no -o PermitLocalCommand=no root@38.244.5.238 \
  'cd /opt/banxuexing/current && exec sudo -n -u banxuexing env DATA_DIR=/opt/banxuexing/data /opt/banxuexing/node/bin/node scripts/group-receive.cjs'
