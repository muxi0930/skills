#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEST="$ROOT/upstream/Real-PixelArt"

if [ ! -d "$DEST/.git" ]; then
  mkdir -p "$ROOT/upstream"
  git clone --depth 1 https://github.com/Bocchi-The-Glock/Real-PixelArt.git "$DEST"
else
  git -C "$DEST" pull --ff-only
fi

python3 -c 'import sys; assert sys.version_info >= (3, 10), "Python 3.10+ is required"'
python3 -m pip install -e "$DEST"
echo "Real-PixelArt Python runtime installed at: $DEST"
