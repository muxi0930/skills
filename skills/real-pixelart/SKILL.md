---
name: real-pixelart
description: Restore pseudo-pixel-art images into consistent low-resolution pixel art using the Real-PixelArt Python implementation.
---

# Real PixelArt Skill

Use this skill when a user asks to normalize, repair, or pixelize AI-generated pseudo-pixel art, including batch sprite processing.

## Runtime

- Python 3.10+
- NumPy and Pillow (installed from the upstream project's declared dependencies)
- Upstream implementation: https://github.com/Bocchi-The-Glock/Real-PixelArt
- License: MIT; retain the upstream LICENSE and attribution when distributing upstream source.

## First-time setup

Run `bash scripts/install.sh`. It clones the upstream repository into `upstream/Real-PixelArt` and installs it in editable mode. The upstream source is fetched at setup time because this package does not vendor a snapshot of upstream source.

## Usage

Run `python scripts/real_pixelart_skill.py --help` to see the upstream Python CLI options. Then pass the original CLI arguments through the wrapper, for example:

```bash
python scripts/real_pixelart_skill.py -i input.png
python scripts/real_pixelart_skill.py -i input.png --colors 32 --scale 4 --debug
python scripts/real_pixelart_skill.py -i input.png --target-size 128x96
```

For batch work, invoke the wrapper once per image or use the upstream CLI's batch support if exposed by its current `--help` output. Do not invent unsupported flags.

## Supported behavior

Preserve the upstream Python implementation's supported automatic grid detection, FFT periodicity cues, edge-spacing candidate analysis, grid-origin search, native-pixel protection, center-priority robust sampling, alpha handling, color-count limiting, palette matching, fixed output dimensions, nearest-neighbor export scaling, and debug/report options where exposed by the Python CLI/API.

The Python implementation is the source of truth. Do not substitute the previous Aseprite Lua port or reimplement its algorithm unless explicitly requested.

## Explicitly excluded capability

Do not use, expose, document, or implement **local grid adjustment**. Do not offer per-region/per-local grid edits or local grid-line movement. The Python workflow should use the upstream global/automatic grid path or the supported fixed target-size path only. Fixed target size controls the output dimensions and is not local grid adjustment.

## Workflow

1. Inspect the input image dimensions and format.
2. Run the Python tool with conservative defaults first.
3. If the result is too coarse/fine, inspect `--help` and adjust only documented upstream options. Fixed output dimensions may be used when the user specifies a target resolution.
4. Keep original files unchanged; write outputs to a separate output path/directory when possible.
5. Verify output dimensions, alpha channel, and file readability. For sprite sheets, avoid splitting frames unless the user requests it.
6. Report the exact command and output path. State that grid confidence is heuristic; no algorithm can guarantee a perfect result for irregular or heavily blurred inputs.

## API guidance

The upstream README documents `pixelize(image, Config(...))` and `process_colors(...)`. Consult the installed upstream package's source and signatures before writing Python API integrations. Do not guess Config fields. `Config(no_semitransparent=True)` is a documented option; the corresponding CLI flag is `--no-semitransparent`.

## Attribution

This skill wraps the MIT-licensed Real-PixelArt project by Bocchi-The-Glock. Preserve upstream attribution and license notices. The wrapper and skill instructions are integration glue, not a claim of authorship of the upstream algorithm.
