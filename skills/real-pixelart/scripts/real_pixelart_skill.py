#!/usr/bin/env python3
"""Thin launcher for the upstream Real-PixelArt Python CLI.

The upstream Python CLI is intentionally kept as the algorithm implementation.
This launcher only locates it and blocks options that would re-enable local-grid
adjustment if a future upstream version exposes such switches.
"""
from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
UPSTREAM = ROOT / "upstream" / "Real-PixelArt"
ENTRY = UPSTREAM / "realpixelart.py"

BLOCKED_TOKENS = (
    "local-grid",
    "local_grid",
    "local-grid-adjust",
    "local_grid_adjust",
    "region-grid",
    "region_grid",
    "adaptive-grid",
    "adaptive_grid",
)


def main() -> int:
    if not ENTRY.is_file():
        print(
            "Real-PixelArt is not installed. Run: bash scripts/install.sh",
            file=sys.stderr,
        )
        return 2

    args = sys.argv[1:]
    blocked = [arg for arg in args if any(token in arg.lower() for token in BLOCKED_TOKENS)]
    if blocked:
        print(
            "Local grid adjustment is intentionally disabled in this skill. "
            f"Rejected option(s): {', '.join(blocked)}",
            file=sys.stderr,
        )
        return 2

    env = os.environ.copy()
    env["PYTHONUNBUFFERED"] = "1"
    cmd = [sys.executable, str(ENTRY), *args]
    return subprocess.run(cmd, cwd=UPSTREAM, env=env, check=False).returncode


if __name__ == "__main__":
    raise SystemExit(main())
