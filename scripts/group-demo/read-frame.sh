#!/bin/bash
set -euo pipefail
base="$(dirname "$0")"
"$base/vision" | "$BXX_OCR_PYTHON" -I -B "$base/draft_messages.py"
