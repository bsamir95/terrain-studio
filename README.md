# Terrain Studio

**A focused 2D pixel-art map authoring workspace.**

[Azərbaycanca](README.az.md) · [TS04 integration notes](docs/ts04/INTEGRATION.az.md) · [Painter technical guide](painter/README.az.md)

Terrain Studio is a working map editor in development, built for creating original tile-based environments. Choose native terrain, draw a map, place decorations or import your own PNG tiles, save an editable project, and export PNG or Tiled data. The active Rural Craft workspace uses a consistent 32×32 pixel grid and Q42 palette. No API key or cloud account is required.

![Actual TS04 map editor showing terrain transitions and the material palette](docs/screenshots/ts04-feature-ui.png)

*Actual Chromium application capture, not a mockup or generated image. The interface currently uses Azerbaijani labels.*

## What works in TS04

| Area | Current capabilities |
| --- | --- |
| Terrain | 18 paintable materials; 27 authored atlases (23 Corner16 pairs and 4 explicit triads); 4,496 selectable tile slots, not 4,496 unique designs. Deterministic native variants. |
| Materials | Grass, forest floor, mud, peat, soil paths, gravel, cobblestone, flagstone, farm soil and watered soil, river, shallow river, lake, shallow wetland water, sand, sea, sunny and shaded grass. |
| Smart brush | Genuine authored road–plaza, farm–watered soil, gravel–shallow lake and grass–soil–river transitions. Unsupported joins leave affected vertices unchanged and show an explanation. |
| Editing | Brush, eraser, connected-area fill, eyedropper, undo/redo, grid, native zoom and panning. |
| Seasons | Summer, spring, autumn, light snow and heavy snow. The selected seasonal atlas is loaded on demand; three newer rocky shore/flagstone atlas IDs have no alternate seasons yet. Unsupported seasonal maps are rejected atomically. |
| Decoration | 15 built-in 32px sheets for grass, woodland edges, path shapes, wetland plants, stepping stones and seasonal accents; separate editable manual stamps. |
| Own artwork | Import up to eight PNG sheets per project (including built-in additions), native 8–128px tiles; place or remove stamps without destroying underlying terrain. |
| Large maps | 8–128 cells per axis for routine use; 256×256 experimental maximum. Bounded viewport chunks and dirty-region updates. |
| Water | Optional six-family native summer animation preview; paused during editing; static export preserved. |
| Export | Editable JSON, native PNG, finite orthogonal Tiled TMJ/TSJ/PNG ZIP with stable atlas GIDs and ordered objects. |
| Compatibility | Legacy V3 projects automatically reopen with their original atlas. Verified old PNG and whole Tiled ZIP are byte-identical to the previous editor. |

### Seasons and decoration

![Actual heavy-snow seasonal map in Terrain Studio](docs/screenshots/season-winter-heavy-ui.png)

![Actual map with placed built-in wetland decoration and its tile selector](docs/screenshots/builtin-stamped-ui.png)

The season changes supported ground artwork without changing the map's logical vertices or seed. Already placed decorations retain their chosen PNG artwork; they do not automatically recolor. The built-in detail sheets are manually placed tiles, not a universal path or forest-wall generator.

## Run locally

Requirements: **Node.js 24 or newer**, npm and Git. The active painter has no external npm runtime dependencies and does not require the legacy engine setup.

To check out this TS04 branch:

~~~bash
git clone --branch work/ts04-atlas-integration https://github.com/bsamir95/terrain-studio.git
cd terrain-studio
npm start
~~~

Open [http://127.0.0.1:4174/](http://127.0.0.1:4174/). To use another port on Windows PowerShell:

~~~powershell
$env:PORT = '4198'
npm start
~~~

For a static build:

~~~bash
npm run build:painter
~~~

Serve the generated **dist/** directory through HTTP. Do not open its HTML directly from the filesystem.

## Create your first map

1. Open the editable starter map, or select **Yeni** (New) to create an empty map. Choose the new Rural Craft profile or the previous V3 profile.
2. Choose a material, adjust brush width from 1–5 and draw. Use the eraser or area fill when needed. A rejected transition leaves the affected map data unchanged.
3. Choose **Fəsil** (Season) to change supported terrain artwork. Save JSON before switching profiles or seasons, as the editing history resets.
4. Open **Hazır detallar** (Built-in details) to add a prepared sheet, or **Öz tilesetin** (Your tileset) to import your own PNG atlas. Select individual tiles and place them independently.
5. Use **Saxla** (Save) for editable JSON, **Aç** (Open) to reopen it, and **İxrac** (Export) for PNG or Tiled ZIP.

Native PNG export is capped at 4096×4096; larger maps export a native visible region with origin coordinates. Tiled ZIP exports the entire logical map. Unpack the ZIP, open **map.tmj** in Tiled and retain its adjacent **tilesets/** directory. Keep JSON separately for subsequent Terrain Studio editing.

| Shortcut | Action |
| --- | --- |
| B / E / F | Brush / eraser / fill |
| Shift + click | Fill |
| Alt + click | Pick underlying material |
| Space + drag / middle mouse | Pan |
| Mouse wheel | Zoom around the cursor |
| G | Toggle grid |
| Ctrl + Z / Ctrl + Y | Undo / redo |

Two-finger pan/zoom is supported in the painter's touch emulation; physical mobile devices have not been independently validated.

## Water preview

The wave button at the bottom-right enables the six supported summer water animation families. Assets load on request; motion is capped at 512 visible cells and pauses while editing. Unsupported seasons disable the control. PNG and Tiled export remain static.

[Earlier real water-preview screenshot](docs/screenshots/water-preview.png) · [Export chooser](docs/screenshots/export-dialog.png)

## Verification

| Verification | Observed result |
| --- | --- |
| Full pinned Node.js test suite | **73/73 passed**, 0 failures |
| Independent real Chromium GUI acceptance | **25/25 scenarios + 5/5 seasonal-control assertions**, no HTTP or page errors |
| Native Tiled validation | **12 real Tiled rasterizations** matched exported PNG pixels exactly; 7,532 checked Wang neighbors |
| Performance | **33 browser performance checks** passed. On the tested 8192×8192 logical-map canvas, cobblestone brush p95/max was 16.7/16.8 ms; wetland p95/max 16.8/50.1 ms. Results are device- and scenario-specific. |
| Seasonal switch optimization | 15 before / 15 after real-browser trials: long tasks fell from **22 to 5**; total long-task duration 2,144 to 312 ms, worst 166 to 80 ms. Rendered pixels remained exact. This is an improvement, not a guarantee of zero pauses or uniformly high FPS. |
| Static build | Passed |

These results are automated functional and performance evidence, not a human usability study. The screenshots show actual application output.

Focused painter tests:

~~~bash
npm run test:painter
node --test tests/ts04-profile.test.mjs tests/premium-chunk-core.test.mjs tests/chunk-renderer.test.mjs tests/premium-fill.test.mjs tests/tiled-export.test.mjs tests/water-motion.test.mjs
npm run build:painter
~~~

The full suite uses the pinned [SpriteForge](https://github.com/bsamir95/spriteforge) SDK recorded in **engine-lock.json**. Run **npm run setup** followed by **npm test** to prepare and test that dependency. The historical World and Material Atlas workspaces remain available through **npm run start:legacy**. See [legacy technical notes](docs/legacy-world-atlas.md), [chunk renderer](painter/CHUNK-RENDERER.az.md), and [water-motion contract](painter/WATER-MOTION.az.md).

## Current boundaries

- Terrain Studio is a map editor in development, not a game engine or an AI asset generator.
- Arbitrary three- and four-material combinations are not supported. The brush uses only authored, verified transitions.
- A separate native rectangular height-layer module has been tested against Tiled; the **live relief brush**, depth/occlusion editing, slopes, caves and waterfall placement are not integrated into the active painter.
- The extended 24 directional/wetland/waterfall-source animation records remain asset registry groundwork; only the six existing summer water preview families are active in the editor.
- Non-summer TS03 rocky-shore and flagstone atlas art is not available yet; decoration seasons are manual.
- Automatic collision and navigation are not implemented. Tiled-to-editor import is not implemented; JSON is the editable source.
- The experimental 256-cell limit and browser measurements do not guarantee the same experience on every computer.
- The source-visible repository includes the runtime atlas data and registry assets used or staged by the editor. Standalone companion asset packages are not bundled as separately licensed products here. This README grants no additional source-code or asset redistribution license.

## Project structure

- **painter/** — active editor, registry-backed terrain resolver, viewport renderer, water preview and Tiled export.
- **painter/assets/ts04/** — native authored atlas registry, seasonal artwork and optional detail assets.
- **painter/assets/** — previous V3 atlas and water preview data, preserved for backward compatibility.
- **public/**, **engine.mjs**, **native-atlas.mjs** — preserved experimental legacy workspaces.
- **tests/**, **scripts/** — verification and build utilities.
- **docs/** — integration guides and actual screenshots.
