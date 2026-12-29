#!/bin/bash
# 默认在用户的应用支持目录内保留独立识别稿，绝不覆盖原件或已有识别稿。
set -euo pipefail
umask 077
usage() {
  echo '用法：scripts/study-ocr.sh [-o 新文件.txt] 笔记.pdf [照片.jpg 图.png ...]' >&2
  echo '仅限 macOS。本机离线识别，手写与公式需对照原件逐页校对。' >&2
}
if [[ "${1:-}" == --help || "${1:-}" == -h ]]; then usage; exit 0; fi
if [[ "$(uname -s)" != Darwin ]]; then echo '需要 macOS 和 Xcode Command Line Tools。' >&2; exit 2; fi
out=''
if [[ "${1:-}" == -o ]]; then
  [[ $# -ge 3 && -n "$2" ]] || { usage; exit 2; }
  out="$2"
  shift 2
fi
[[ $# -gt 0 ]] || { usage; exit 2; }
work="$(mktemp -d "${TMPDIR:-/tmp}/bxx-study-ocr.XXXXXXXX")"
trap 'rm -rf -- "$work"' EXIT
xcrun swiftc "$(dirname "$0")/study-ocr.swift" -o "$work/recognize"
if [[ -z "$out" ]]; then
  root="$HOME/Library/Application Support/伴学星/识别稿"
  mkdir -p "$root"
  out="$root/笔记-$(date +%Y%m%d-%H%M%S)-${work##*.}.txt"
fi
"$work/recognize" "$out" "$@"
printf '%s\n' "$out"
