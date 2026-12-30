---
name: sculta
description: Use Sculta for parametric 3D modeling, CAD assemblies, mesh inspection, UV layout and texturing, and live model previews. Create and validate watertight parts, render PNG views, draw SVG blueprints, or export GLB, STEP, 3MF, STL, OBJ and Blender files.
---

# Sculta — Headless 3D Modeling Skill

Sculta is a headless Rust modeling engine that evaluates `Sculta-Pipe` scripts without a GPU. This guide targets [Sculta 0.6.0](https://github.com/wrong-nebula/sculta/releases/tag/v0.6.0) and includes the [0.5.1 modeling and rendering features](https://github.com/wrong-nebula/sculta/releases/tag/v0.5.1). Check the active interface before choosing flags or loading assets.

## Automatic live preview and step reporting

Choose preview behavior from the requested task and deliverable before starting a service:

- **Create or modify 3D geometry:** start the bundled model preview once **before the first geometry edit**, unless the user opts out or requests a headless run. Report inspections and fixes within that active modeling task as well.
- **UV-only work** (inspect, compare, unwrap, arrange, or export UVs): **do not start the model preview service or open a 3D viewer by default**. Export and display the actual two-dimensional UV layout directly (PNG and/or SVG). Creating an intermediate mesh or changing UV coordinates alone does not make this a geometry-editing task.
- **UV-to-model correspondence:** keep the two-dimensional UV layout as the primary deliverable. Add static model views with matching part names, colors or IDs and orientation labels when needed. Start an interactive model preview only if the user requests it or interactive inspection is necessary to answer the task; a standalone 3D model view does not replace the UV layout.
- **Explanation, static rendering/export, or headless execution only:** no live model preview is required. If a task also includes geometry edits, use the geometry-editing rule unless the user requests otherwise.

When live preview is not needed, skip preview registration and viewer step reporting; call the Sculta CLI, API or MCP directly, retain the applicable strict validation and scene-export requirements, and report progress and results in chat. Do not launch a service merely to satisfy the step-reporting workflow, or stop/reconfigure an existing service belonging to another task.

**The numbered workflow below applies only when live model preview is enabled.** Use the bundled scripts directly. They require Node.js 20+ and include the Three.js viewer. Resolve `scripts` relative to this SKILL.md if the skill moves.

1. Register the working files, even if they do not exist yet. Use real absolute paths in the examples below. Add more quoted paths to register multiple models together. Watch a complete `.sculta` source for normal CLI work, or the intermediate `.glb` for generators, stdin and MCP.
   ```sh
   node "$HOME/.agents/skills/sculta/scripts/preview.mjs" "/work/body.sculta" "/work/wheel.glb"
   ```
   The command starts or reuses the local service and opens the browser. Share its printed URL early. When GUI launch is unavailable or needs separate approval, use `--no-open` and provide the link or use an available browser tool. Leave the viewer running for review. To change the file set, run the launcher again with the new list. Stop on request with `node "$HOME/.agents/skills/sculta/scripts/preview.mjs" --stop`.
2. **Announce each meaningful step when starting it**, including before inspecting, editing, or fixing a specific model. Pass its exact registered path and a short, concrete description in the user's language. This switches the viewer immediately, even before any file changes. Keep the label factual and concise.
   ```sh
   node "$HOME/.agents/skills/sculta/scripts/run.mjs" "/work/body.sculta" "修正前轮拱曲面"
   ```
3. **CLI** — run Sculta through the same script to automatically announce and complete a check. Add the subcommand (`eval`, `lint`, `render`, `draw`) and the usual arguments including the real input path. It supplies `--strict --scene --json`, relays Sculta's JSON stdout and exit status, and reports success, warnings, or failure. Use the same invocation from generators. Use a temporary output when final assets must remain untouched.
   ```sh
   node "$HOME/.agents/skills/sculta/scripts/run.mjs" "/work/body.sculta" "检查前轮拱几何" eval "/work/body.sculta"
   node "$HOME/.agents/skills/sculta/scripts/run.mjs" "/work/wheel.glb" "检查并导出轮毂" eval "/work/wheel.sculta" --out "/work/wheel.glb"
   ```
4. **MCP or external tools** — announce the step as above. Export the whole scene to the watched GLB at meaningful milestones with `scene: true`. After the operation, repeat the announcement with one final argument: `--passed` only for a confirmed strict check of that revision, `--done` for an ordinary completed step, or `--failed "brief cause"` for an error. Use the same path and label. Never infer successful validation from a file change.
5. The viewer updates steps instantly, polls file changes every 1.5 seconds, compiles saved sources with strict mode in the source directory, and shows the displayed scene's triangle count including instances. Use the bottom display selector or keys 1–5 for original materials, matte white, visible wireframe, white with wireframe, or X-ray wireframe (线框透视). X-ray mode shows back edges and internal parts through the outer shell. Switching modes preserves the camera and mesh statistics. Live model updates keep the selected display mode. Click a part in any mode or open the initially collapsed triangle ranking and select a row. The lower-left detail shows the part, group, triangle count, share of scene triangles, and totals for repeated meshes. Use 隐藏其他 at bottom right to view just the selected part in any display mode. Pick another ranking row to switch parts, or click 显示全部 to restore the model. Click empty space or press Escape to clear selection and restore all parts. Keep validation and requested deliverables independent of preview availability. A plain `sculta` call outside this workflow cannot report modeling intent.
6. For a GLB with embedded animations, open **动画** and click a clip to play it once. Check multiple clips or use **全选**, then click **同步播放** to start them together. Pause, resume, and replay apply to the group. Each clip holds its last pose when it ends. **恢复初始姿态** resets the model and keeps the checkboxes selected. Models without animations hide this menu.
7. Toggle **暗房** for a dark backdrop and controls with the same model lighting and exposure. The browser remembers the setting across reloads.

## Cross-engine goal planner

For a standalone CAD operation, use Sculta directly or define a Sculta product. For cross-engine work, request named outputs through `achieve`; a render can consume the Sculta mesh directly. [Goal planner guide](https://github.com/wrong-nebula/sculta/blob/main/examples/goal-planner/README.md)

## 1. Choose Your Interface

### Option A — MCP Server (preferred for iterative modeling)
Both native and npm installations provide `sculta-mcp`. Use `--root` to limit file access to a project directory. For an npm launch, replace `/work` with the absolute project path.
```json
{
  "mcpServers": {
    "sculta": {
      "command": "npx",
      "args": ["-y", "-p", "sculta-3d", "sculta-mcp", "--root", "/work"]
    }
  }
}
```
The server exposes four tools. Use `--log <path>` for an optional JSONL session journal.
- `eval` — Run transactional `Sculta-Pipe` code (`strict: true` auto-rolls back any non-manifold result) and return a delta-first spatial diff (`WT`, `NM`, `g`, `vol`, `bbox`, `size`, tags; collapses unchanged healthy parts on >2-part edits and reports `sync:` staleness when prior renders/exports are outdated). Pass `out: ["preview.png", "scene.glb"]` (plus `scene`, `size`, `view`) to build, render, and export in **1 turn**.
- `inspect` — Read scene invariants, inspect one part (`part: "name"`), run lint and pairwise contact checks (`lint: true`), or load an advanced topic (`topic: "limits"`).
- `tx` — Instant copy-on-write state control: `checkpoint`, `rollback`, `undo`, `reset`.
- `export` — Export to `.glb`, `.step`, `.3mf`, `.stl`, `.obj`, `.svg`, `.png`, or `.blend` (via local Blender bridge). Use `paths: [...]` for batching and `scene: true` for assemblies. For PNGs, `eval` and `export` accept `view` (angles below), `mode` (`shaded`, `section`, `wire`, `scale`) and `inline: false` to omit the image from the response when saving to disk.

### Option B — CLI (single-shot Unix pipes)
Run `sculta --version` and `sculta --help` to identify the active CLI. The global npm package provides both `sculta` and `sculta-3d` and shows `(WASM)` in the help banner. In npm 0.6.0, `--draw` requires SVG and the CLI rejects `--turntable`, `--max-faces` and `--max-import-bytes`. Check native CLI help before using PDF blueprints, turntables or configurable budgets.
```bash
sculta spec                                       # Core language reference and topic index
sculta spec --topic deform                        # Query a topic before using it
sculta spec --gbnf                                # Print GBNF grammar for constrained decoding
sculta lint --json script.sculta                   # Deterministic Layer A lint + contact graph

# Multi-part export/render: ALWAYS pass --scene to include ALL named parts!
# (Omitting --scene exports ONLY the last-modified part.)
# --out: .glb, .blend, .obj, .3mf, .stl, or .step
# --render: --view quad|front|back|right|left|top|iso
sculta eval --strict --critique --scene \
  --out scene.glb \
  --render preview.png \
  --draw blueprint.svg <<'EOF'
...Sculta-Pipe script...
EOF
```

### Option C — Node.js API (WASM assets)

The npm 0.6.0 CLI and MCP preload literal paths for `load()`, `import()`, `load_scene()`, `load_solid()` and `include()`. Their preloaders skip CSV, JSON, height maps, material textures and fonts referenced by other operators. Register those bytes with `insertAsset` before `eval` and use the same key in the script. This example uses the global npm installation on macOS and a small in-memory CSV grid.

```sh
SCULTA_MODULE="$(npm root -g)/sculta-3d/lib/index.mjs" node --input-type=module <<'JS'
const { loadSculta } = await import(process.env.SCULTA_MODULE);
const session = (await loadSculta()).createSession();
session.insertAsset("grid.csv", Buffer.from("1,2\n3,4"));
const result = session.eval('terrain = heightfield(load_csv("grid.csv"))', { strict: true });
const glb = session.exportSceneBytes("glb");
console.log(result.text, glb.byteLength);
session.free();
JS
```

For a project dependency, import `loadSculta` from `"sculta-3d"`. To load a file, replace the example buffer with bytes from `node:fs/promises`'s `readFile`. The same pattern works with `load_json("grid.json", key="grid")`, `text3d("A", font="a.ttf")` and texture keys in `mat()`. For live preview, write the bytes to the registered GLB and follow the external-tool reporting steps.

---

## 2. Choose a Modeling Workflow

- **Dimensioned CAD parts** — Batch the geometry into 1–2 parametric `eval` calls. Check `WT=ok NM=0 B=0`, dimensions, volume and required clearances against the specification.
- **Open-ended, detailed props** — Read the `patterns` topic first. Shape the silhouette with contoured profiles, split functional parts by material and group, and instance repeated details. Inspect a four-view PNG with `sculta eval --strict --critique --profile visual --scene --render preview.png --view quad --size 1024 model.sculta` (use the wrapper during live preview). Refine proportions, contacts and surface details in targeted passes, typically 2–3. A watertight mesh can still have the wrong silhouette.

For `lint` or `eval --critique`, choose `--profile general` (default), `mechanical`, `print` or `visual`. The visual profile retains the contact graph but can suppress `PART_INTERSECTION` for small embedded details. Check fit with the appropriate engineering profile and explicit clearances. Read `lint.findings` and `lint.contacts` from `eval --json --critique` to avoid a duplicate lint pass. Standalone `lint --json` returns `findings` and `contacts` at the top level. The npm MCP `inspect` tool accepts `lint: true` without a profile selector.

### Shared modeling rules

1. **Reuse parameters and geometry.** Define shared parameters as scalars (which persist across MCP `eval` calls), reuse geometry with `def name(p1, p2=default) = expr` macros and `[expr for i in range(n)]` comprehensions, and prefix temporary cutters/helpers with `_` (`_tmp = ...`) so they stay local and never pollute `scene.parts` or `scene: true` exports.
2. **Set coordinates (Z-up) and unit upfront.** Numbers default to meters; for mm/in parts, start with `units("mm")` (or `sculta eval --unit mm`) so `.3mf`/`.step` open at the right size (`.glb` scales to metres; `.stl`/`.obj` keep model units). Primitives center at `(0, 0, 0)` unless placed with `at=(x,y,z)` or `z0=Z` (`z0=` overrides Z if both are given).
3. **Skip routine checkpoints.** `eval` with `strict: true` (default) already auto-rolls back on any error or watertightness failure (`WT!=ok`, `NM>0`). Only call `tx(action="checkpoint", tag="...")` before genuinely risky or exploratory edits you may want to discard even if they succeed.
4. **Verify each diff and check the final assembly.** Check `WT=ok NM=0`, `bbox`/`size`, `vol`, `genus`, and geometric queries (`clearance(a, b)`, `section(part, z)`) directly in the `eval` output. For a final still preview, use `export({ path: "preview.png", scene: true })` (MCP) or `sculta eval --scene --render preview.png ...` (CLI) — **never boolean-merge (`add`) separate scene parts just to export or preview them together**; `--scene` / `scene: true` exports all named parts with their materials intact.
5. **Clean up & export.** Remove unwanted parts with `del("name")`, then export with `--scene` (CLI) or `scene: true` (MCP) for multi-part assemblies (`.glb`, `.blend`, `.obj`, `.3mf`, `.stl`, `.step`, `.png`, `.svg`). Without `--scene` / `scene: true`, only the last-modified part exports.

---

## 3. Sculta-Pipe Language Reference

- **Syntax:** `name = expr | op | op` supports multiline pipelines. A leading or trailing `+` also continues an expression across lines. Assign edits back to a part, e.g. `plate = plate | cut(tool)`. A standalone mesh becomes `result` only when there are no named parts. Assign mesh lists or use `part = union([...])`.
- **Comments** start with `#` and run to the end of the line. Use `//` for floor division. Block comments (`/* */`) are unsupported.
- **Parametric helpers:**
  - Persistent scalars across MCP `eval` calls (`m = 2.0`, `h = 8.0`; rolled back by `tx`).
  - Macros: `def name(p1, p2=default) = expr`
  - Use `range(stop)`, `range(start, stop)` or `range(start, stop, step)`. Filter with `[i for i in range(8) if i % 2 == 0 and i < 6]`, iterate over lists or unpack pairs with `[x for (x,z) in pairs]`. Slice with `xs[1:3]`.
  - Use comparisons (`< <= > >= == !=`), `and`, `or` and `not`. A conditional evaluates only its chosen branch, e.g. `sum(xs) / len(xs) if len(xs) > 0 else 0`.
  - A list of meshes acts as its boolean union wherever a mesh is expected: `[cyl(0.1, 1, at=(i, 0, 0)) for i in range(5)] | flat()`, `union([a, b, c])`, `plate | cut(_holes)` with `_holes` a list of different cutters.
  - With three placements in `inst(_part, at=..., scale=...)`, use `scale=[(1,2,3)]` for one shared XYZ scale or `scale=[(1,1,1),(2,2,2),(3,3,3)]` for three different sizes. A flat triple of unequal numbers is ambiguous.
  - Local mesh helpers: `_tmp = ...` stays local to the script and is excluded from `scene.parts` and `scene: true` exports.
  - Delete named part: `del("name")`.
- `len(xs)` counts list items or Unicode scalar values in a string. `sum(xs)` adds a list of numbers, with `sum([])` equal to zero.
- **Math:** `+ - * / % sqrt sin cos tan asin acos atan atan2 abs pi floor ceil round min max clamp pow rand(i, seed=0)`; `%` is floored as in Python (`-1 % 3` is `2`) and `rand` is a seeded hash in `[0, 1)` of whole numbers (loop index, literal seed), so `at=[(i % 3, floor(i / 3), 0) for i in range(12)]` is a grid and `at=[(rand(i, 1), rand(i, 2), 0) for i in range(n)]` a repeatable scatter.
- **Common primitive kwargs:** `at=(x,y,z)` or `at=[(x,y,z), ...]` (batch), `z0=Z`, `rot=(rx,ry,rz)`.

### Primitives
| Primitive | Notes |
|---|---|
| `box(sx, sy, sz, at=, z0=)` | Axis-aligned box |
| `cyl(r, h, segs=32, axis=x\|y\|z, at=, z0=)` | Cylinder (`axis=x`, `y`, or `z` unquoted, default `z`; `segs=6` gives hex vertices at `k*60°`) |
| `cone(r0, r1, h)` | Frustum / cone |
| `sphere(r, segs=32, rings=)` | UV sphere (`rings` = latitude bands, default `max(segs/2, 12)`; set both low for a faceted ball) |
| `ellipsoid(rx, ry, rz)`, `capsule(r, h)` | Three radii for an ellipsoid. Capsule `h` is the cylindrical length, so total height is `h + 2*r`. |
| `icosphere(r, subdiv=1)` | Icosphere: near-equal triangles with no poles, `20 * 4^subdiv` faces (subdiv 0..5; the shape Blender calls Ico Sphere) |
| `torus(R, r, segs=32, rings=)` | Major radius `R` and tube radius `r` must satisfy `0 < r < R`. Use `segs` around the ring and `rings` around the tube (default `max(segs/2, 12)`). Try `segs=6, rings=4` for a low-poly ring. |
| `pipe(ro, ri, h)` | Hollow cylindrical tube (`segs=32`, 3..128) |
| `gear(teeth, module=1.0, h=1.0, pressure_angle=20, bore=0)` | Involute spur gear (tooth 0 on `+X`, center distance `m*(z1+z2)/2`, gear 2 rotated `180/z2` degrees for even `z2` or zero for odd `z2`). Rotate `cyl(bore, h)` with the 32-sided bore for a flush fit, or allow clearance. |
| `gear(12, module=1, helix=15)`, `gear(32, module=1, h=3, internal=true, rim=2)` | Helical gear and internal ring gear. The spur-gear spacing rule above applies to external spur pairs. |
| `bevel_gear(16, m=1, cone=45, face_width=3)`, `worm(m=1, starts=1, length=8)` | Specify bevel gear face width with `face_width`. Use `starts` for the worm's thread count. |
| `fillet2d([(x,y,r), ...], segs=4)` | Give each corner its own radius. Use `closed=false` for an open polyline or `profile \| fillet2d(r)` for a shared radius. |
| `extrude2d(profile, d0, d1, holes=, plane="xy")` | Extrude along Z (XY), Y (`"xz"`, front/back caps) or X (`"yz"`, left/right caps). The two distances are coordinates on the extrusion axis. |
| `revolve([(r,z), ...], segs=32)` | Lathe profile around Z. Open profiles close to `r=0`. For a ring, repeat the first point at the end. `segs` 3..128, so `segs=5` is five-sided. |
| `loft([(z, [(x,y), ...]), ...], segs=24)` | Multi-section smooth loft (`segs` 8..128; warns if clamped) |
| `thread(r0, r1, pitch, turns)` | Watertight helical screw thread |
| `arc_tube(center=(x,y,z), rx=, rz=, start=-90, end=90, r=0.08)` | Curved handle / arc sweep |
| `tube([(x,y,z), ...], r=0.08)` | Polyline pipe sweep |
| `sheet([[(x,y,z), ...], ...], t=0.02)` | Thickened surface through a grid of points (cloth, canopy, curved panel) |
| `nurbs_surface(grid, t=0.1)`, `conform(rect2d(1,1), sphere(2))` | Use a 3D control grid for a NURBS surface. Pass a 2D profile and target mesh to `conform()` for a surface-following patch. |
| `heightfield([[1,2],[3,4]])` | Use a numeric grid, `load_csv()`, `load_json()` or an ESRI ASCII `.asc` asset. See Option C for WASM file access. |
| `text3d("TEXT", height=0.3, depth=0.08)` | Watertight 3D extruded vector text |
| `load("path.glb\|obj\|stl")` | Import existing `.glb`, `.obj`, or `.stl` mesh (or uploaded asset key in `sculta-server`) |

### Operations & Selectors
- **Booleans:** `add(b, at=)`, `cut(b, at=)`, `intersect(b)` — `at=[...]` runs fast batch CSG.
- **Shape construction:** `hull([a,b])` builds a convex hull. `merge([a,b])` combines disjoint shells in one mesh without Boolean fusion. Use `union([a,b])` for overlapping solids. `part | offset(0.1)` displaces vertices along normals.
- **Features:**
  - `bevel(edges, w, segs=1)` — semantic selectors: `vertical`, `top_rim`, `bottom_rim`, `outer_rim`, `sharp`, `all` (never guess integer edge indices).
  - `shell(t, open_top=true)` — hollow solid with wall thickness `t`.
  - `subsurf(levels=1, crease=false)` — Catmull-Clark subdivision (`crease=true` preserves sharp rims).
  - `extrude(faces, d)` requires a nonzero distance. Use positive `d` to extend a face or negative `d` to cut a pocket.
  - `inset(faces, amt, depth=0)` and `extrude` accept selectors such as `top`, `bottom`, `sides` and `all`.
  - `mirror(x|y|z)` | `pattern_linear(n, step=(dx,dy,dz))` / `array(n, step=)` | `pattern_radial(n, r=, axis=z)` / `radial(n, r=, axis=z)` | `decimate(ratio=0.5, faces=)` (QEM LOD reduction preserving watertightness)
- **Transforms & Relational Placement:**
  - `move(x, y, z)` | `rot(rx, ry, rz)` (degrees) | `scale(sx, sy, sz)`
  - `on(base)` (rests cleanly on top of `base`) | `align(x|y|z, min|center|max, val)` | `align_z0(z)`
- **Materials, State & Spatial Queries:**
  - `mat("name", color=(r,g,b[,a]), metallic=0.0, roughness=0.5, alpha=1.0, emissive=(r,g,b), emissive_strength=1.0, transmission=0.0, ior=1.5, double_sided=false, faces=)` | `color(r,g,b[,a], alpha=)`
    - For textured GLB output, assign UVs and use `mat("tile", texture="tile.png", emissive_texture="glow.png")`. Register the images first in WASM (Option C).
    - `mat("wood")` creates a default grey material. Repeat the original arguments to reuse its appearance. Sculta warns if both definitions remain on scene faces.
    - Two definitions under one name keep that name on export (valid glTF, but Blender renames the second `name.001`). For a colour palette, pass or build a distinct name per colour: `def book(c, n) = box(1,1,1) | mat("book_" + n, color=c)` — `+` joins strings and numbers (`"tile_" + i` → `tile_0`).
    - Colors are display **sRGB** (`0..1`) and automatically converted to linear RGB in glTF `.glb` export (matching Sculta's PNG preview).
    - Use `alpha=0.25` (or `opacity=0.25` / 4-tuple `color=(1,1,1,0.25)`) for translucent steam/smoke/tinted glass (`alphaMode: "BLEND"` in `.glb`), `transmission=0.85, ior=1.33` for refractive water/glass (`KHR_materials_transmission`), and `emissive=(1.0, 0.78, 0.45), emissive_strength=2.0` for glowing lamps/shoji/screens.
  - `del("name")` — remove a named part from the scene.
  - `section(part, z)` — returns 2D cross-section loop count & area at plane `Z`.
  - `clearance(a, b)` — returns exact minimum 3D distance between parts `a` and `b`.
- **Advanced Topics (load via `sculta spec --topic <name>` or MCP `inspect({ topic })`):**
  - `patterns` covers contoured bodies, functional assemblies, curved details and visual refinement. MCP also exposes `sculta://spec/patterns`.
  - `deform` covers `solidify()`, bending, twisting, tapering, curve and lattice warps, noise and smooth Booleans. For a lean anchored at the minimum Z plane, use `part | deform("shear", axis=z, dir=x, factor=0.25)`. Use either `factor` or `angle`.
    - For raised lettering, ribs or grooves, use `detail | map_surface(target, mode="wrap", axis=z, subdivs=2)`. Choose `"project"` for directional projection or `"radial"` for radial projection. In wrap mode, `span=0` preserves arc length. A small negative `offset` embeds the detail for `add()` or `cut()`.
  - `curves` covers `fillet2d()`, `extrude2d()`, `bezier([...])`, `nurbs([...])` and `sweep(profile2d, path3d, scale_end=, twist=)`.
  - `uv` (alias `normals`) covers `smooth(angle=35)`, `flat()`, `unwrap()`, `tangents()`, `vcolor()` and `decimate()`. For box projection use `box_uv(scale=1)`. For custom mappings on a centered unit box, try `uv(fn=(p,n) -> (p[0]+0.5,p[1]+0.5))` for XY projection or `vcolor(fn=p -> (p[2]+0.5,0.3,0.2))` for a height gradient. Inspect GLB `TEXCOORD_0` and `COLOR_0` respectively.
  - `remesh` covers `repair()`, `remesh(voxel_size=)`, `bisect(normal=, offset=)` and `load()`.
  - `scene` covers parent nodes (`part | group("roof/panels")`), `pivot("base")` and copies sharing one mesh (`inst(_tile, at=[(0,0,0),(2,0,0)], group="roof/panels")`). Export all copies with `--scene` / `scene: true`.
    - Add `camera()`, `light()` or `sun()` as scene statements for glTF nodes. For assembly constraints, use `assert clearance(a,b) >= 0.5, "gap"` or the motion checks `swing_clear()` and `slide_clear()`. A failed assertion rolls back the edit.
  - `stdlib` provides industrial design macros for fastener holes, inserts, hinges and more. Copy the needed `def` into the script before calling it.
  - `limits` lists the active budgets. In 0.6.0, allow up to 512 items per list, range or placement batch, 8,192 comprehension steps and 2,048 macro calls per eval, 16 nested macro calls and 200,000 faces per part or prototype. `array()` and `radial()` allow 256 copies (64 overlapping unions). Use `inst()` for repeated geometry and split large placement lists.

**Required advanced-topic lookup:** Before first using an advanced topic in a modeling task, query `sculta spec --topic <name>` or MCP `inspect({ topic: "<name>" })`. Reuse that result within the task. Topic summaries omit some supported operators, including `box_uv`. For unlisted arguments, check a small example against the active engine before applying it to the full scene.

**Choose operations by modeling intent:** Use these as starting points when they fit the geometry.

| Modeling need | Operations to consider first | Reference before use |
|---|---|---|
| Contoured panels and cases | `fillet2d()` with per-corner radii, then `extrude2d(..., plane="xz")` or `plane="yz"` | `curves` topic |
| Embossing or engraving on a curved body | `map_surface()` with a detail mesh | `deform` topic |
| Curved pipes, cables, or parts following a curve | `bezier()` / `nurbs()` paths with `tube()` / `sweep()` | `curves` topic |
| Springs or general helical tubes | A parametric helical path with `tube()` / `sweep()`; distinguish these from screw-thread solids | `curves` topic |
| Screw or bolt threads | `thread()` | Existing bolt recipe |
| Gears and meshing assemblies | `gear()` | Existing gear recipe |
| Circular repeated arrangements | `pattern_radial()` / `radial()` | Existing operator reference |
| Bending, twisting, tapering, shearing, or warping along a path | `deform()` | `deform` topic |
| UV projection, unwrapping, tangents, normals, or mesh simplification | `box_uv()`, `uv()`, `unwrap()`, `tangents()`, `smooth()`, `decimate()` | `uv` topic |
| Remeshing or planar cuts | `remesh()` / `bisect()` | `remesh` topic |
| Hierarchical groups or shared-mesh instances | `group()` / `inst()` | `scene` topic |

---

## 4. Verified Recipes

### Meshing Spur Gears (Single-Call Parametric Assembly)
```sculta
units("mm")
m = 2.0
z1 = 12
z2 = 24
h = 8.0
cd = m * (z1 + z2) / 2

def ring(n, r, z=0) = [(r * cos(2 * pi * i / n), r * sin(2 * pi * i / n), z) for i in range(n)]

_hole = cyl(2.5, h + 4)
pinion = gear(z1, module=m, h=h, bore=3, z0=0)
  | mat("steel", color=(0.62, 0.68, 0.76), metallic=0.9, roughness=0.25)
wheel = gear(z2, module=m, h=h, bore=4, z0=0)
  | cut(_hole, at=ring(6, 13, h / 2))
  | rot(0, 0, 180 / z2)
  | move(cd, 0, 0)
  | mat("brass", color=(0.82, 0.66, 0.28), metallic=0.88, roughness=0.28)
```
Then render/export both gears together in one call — MCP: `export({ paths: ["gears.png", "gears.glb"], scene: true })`, or CLI: `sculta eval --scene --out gears.glb --render gears.png gears.sculta`. `_hole` stays local and does not appear in the exported scene.

### Brushed-Steel 5-Hole Mounting Flange
```sculta
flange = box(4, 2, 0.4)
  | mat("brushed_steel", color=(0.55, 0.68, 0.85), metallic=0.9, roughness=0.25)
  | cut(cyl(0.5, 1.0))
  | cut(cyl(0.25, 1.0), at=[(-1.4,-0.5,0), (-1.4,0.5,0), (1.4,-0.5,0), (1.4,0.5,0)])
section(flange, 0.0)
```

### Beveled Hollow Enclosure
```sculta
enclosure = box(3.0, 2.0, 1.0, z0=0)
  | bevel(vertical, 0.2, segs=3)
  | shell(0.15, open_top=true)
  | mat("anodized_teal", color=(0.18, 0.56, 0.60), metallic=0.7, roughness=0.35)
```

### Helical Threaded Hex Bolt
```sculta
_head = cyl(0.7, 0.4, segs=6, z0=0)
_shank = thread(0.32, 0.42, 0.16, 6) | align_z0(0.38)
bolt = _head | add(_shank)
  | mat("titanium", color=(0.74, 0.78, 0.84), metallic=0.92, roughness=0.22)
```

### Ceramic Mug (Shell + Arc Handle)
```sculta
_body = cyl(0.5, 1.0, segs=32, z0=0) | shell(0.08, open_top=true)
_handle = arc_tube(center=(0.48, 0, 0.5), rx=0.26, rz=0.28, start=-85, end=85, r=0.065)
mug = _body | add(_handle)
  | mat("terracotta", color=(0.72, 0.36, 0.24), metallic=0.0, roughness=0.72)
```

### Control Panel with a Wrapped Knob Indicator
```sculta
units("mm")
_outline = fillet2d([(-28,0,2),(28,0,2),(28,36,6),(-28,36,6)], segs=6)
panel = extrude2d(_outline, 0, 3, plane="xz")
  | mat("aluminium", color=(0.65,0.68,0.72), metallic=0.8, roughness=0.35)

_dial = cyl(12, 10, segs=64, z0=0)
_mark = box(1.2, 7, 0.4) | map_surface(_dial, mode="wrap", axis=z, angle=90, offset=-0.1, subdivs=2)
def mount(p) = p | rot(90,0,0) | move(0,0,18)
knob = mount(_dial) | mat("rubber", color=(0.12,0.14,0.17), roughness=0.8)
indicator = mount(_mark) | mat("paint", color=(1,0.52,0.08))
```
Wrap the indicator before rotating the knob. Its 0.1 mm overlap is intentional for this visual asset. With `--critique --profile visual --scene --json`, check the knob–indicator contact in `lint.contacts` even when `lint.clean` is true. Reopen the exported assembly with `load_scene("panel.glb")` to preserve the three parts. Loading them as one mesh with `load()` fails strict validation because the shells overlap.

---

## 5. Troubleshooting & Best Practices

- **Upgrading older assets to 0.6.0** — Automatic UV layouts can change. Compare the new UVs with the original before reusing a painted or baked texture. Reproject or rebake against the new layout if needed. For `hull()` and `imprint()`, verify geometry before accepting changed output snapshots. Match diagnostics by code when available, since message wording changed.
- **Through-cuts:** Always make cutting cylinders/boxes taller than the target solid (e.g., cut a `0.4`-thick plate with a `1.0`-tall cylinder) to avoid grazing coplanar ambiguity.
- **Overlapping joins:** When joining two solids with `add()` (like a bolt head + thread or mug body + handle), overlap them slightly (`0.02` units) rather than kissing at an exact zero-thickness plane.
- **Bevel order:** Apply `bevel(vertical, w)` *before* `shell(t)` when hollowing an enclosure so inner and outer walls stay clean and uniform.
- **Batch multi-hole cuts:** Pass a coordinate list (or comprehension `[... for i in range(n)]`) to `cut(cyl(r, h), at=...)` instead of chaining separate `cut()` calls — it is faster and produces cleaner topology.
- **Keep scenes clean:** Prefix intermediate meshes with `_` (`_cut`, `_body`) so only final parts enter `scene.parts`, or remove stale parts with `del("name")`.
- **3D-print readiness:** Decide `render-only` vs. `print` upfront—for printable parts, start with `units("mm")`, use higher segment counts (`segs=64`) on measured bores/cylinders, and model functional mating faces/holes before aesthetic bevels.
- **Open surfaces:** A single-sided `sheet(grid, t=0, open=true)` has boundary edges. For a solid, give it positive thickness or pipe it through `solidify(t)` in the same expression. For an explicitly requested open surface, run `--no-strict` outside the strict wrapper and preview the exported GLB. The CLI can still report `ok: false` and `WT=BAD`. Check the export, label it non-watertight and never report a strict pass.
- **Strict verification:** Deliver solids only after passing `--strict` (`WT=ok NM=0`). Strict mode also rejects Booleans that required shifting the tool (`SCULTA_BOOLEAN_APPROXIMATE`). If you accepted a shift in permissive mode, undo the operation or restore a clean checkpoint before resuming strict work.
