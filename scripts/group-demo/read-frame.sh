#!/bin/bash
set -euo pipefail
base="$(dirname "$0")"
if [[ "${BXX_READ_SOURCE:-window}" = text ]]; then
  "$BXX_OCR_PYTHON" -I -B "$base/run_visible.py" | "$BXX_OCR_PYTHON" -I -B "$base/draft_messages.py" || {
    status=("${PIPESTATUS[@]}")
    if ((status[0] != 0)); then exit "${status[0]}"; fi
    exit 1
  }
else
  "$base/vision" | "$BXX_OCR_PYTHON" -I -B "$base/draft_messages.py"
fi
