# Real PixelArt Skill package

A Skill wrapper for the upstream Real-PixelArt Python implementation.

## Install

Unzip this folder, then run:

```bash
bash scripts/install.sh
```

This requires network access on first setup to clone the upstream MIT-licensed project. Python 3.10+ is required.

## Run

```bash
python scripts/real_pixelart_skill.py --help
python scripts/real_pixelart_skill.py -i input.png
python scripts/real_pixelart_skill.py -i input.png --colors 32 --scale 4 --debug
python scripts/real_pixelart_skill.py -i input.png --target-size 128x96
```

Local grid adjustment is excluded. See `SKILL.md` for agent workflow and constraints.
