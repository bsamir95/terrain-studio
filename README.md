# Terrain Studio

**A focused 2D pixel-art terrain and map authoring workspace.**

[Azərbaycanca](README.az.md) · [Painter technical guide](painter/README.az.md) · [Legacy World and Atlas documentation](docs/legacy-world-atlas.md)

Terrain Studio is an early, working map editor, not a finished game engine or an AI image generator. The current main workspace is the Rural Craft painter: choose materials, paint a native tile map, import and place your own sprites, save an editable project, and export PNG or Tiled data. It works locally without API keys or a cloud account.

![Actual Terrain Studio V4 editor at 1440×900, showing the built-in 24×18 starter map](docs/screenshots/painter-desktop.png)

*Actual application capture, not a design mockup. The interface currently uses Azerbaijani labels.*

## What works today

| Area | Current capabilities |
| --- | --- |
| Terrain | 32×32 tiles; 14 prepared Corner16 atlases, deterministic variants, grass, soil, forest, gravel, mud, peat, river, lake, sand and sea materials |
| Transitions | Deep/shallow lake and sea boundaries, genuine 81-key grass–soil–deep-river combinations. Unsupported material combinations are rejected, not silently repaired. |
| Editing | Brush, eraser, connected-area fill, eyedropper, undo/redo, grid, native zoom and panning |
| Own artwork | Import up to eight PNG sheets; 8–128px tiles; place transparent stamps in native size and erase without destroying underlying terrain |
| Large maps | 8–128 cells per axis for routine use; 256×256 experimental maximum; bounded viewport chunks and dirty-region updates |
| Water | Optional lazy native water animation preview, paused while editing. Static maps and exported pixels are unchanged. |
| Export | Editable JSON project, native PNG, finite orthogonal Tiled TMJ/TSJ/PNG ZIP with exact tile IDs and imported objects |

## Run locally

Requirements: **Node.js 24 or newer**, npm and Git. The default painter has no external npm runtime dependencies and needs no engine setup.

~~~bash
git clone https://github.com/bsamir95/terrain-studio.git
cd terrain-studio
npm start
~~~

Open [http://127.0.0.1:4174/](http://127.0.0.1:4174/). For another port on PowerShell:

~~~powershell
$env:PORT = '4198'
npm start
~~~

For a static deployment, run `npm run build:painter`; the build is written to `dist/`. Serve that directory over HTTP, rather than opening its HTML directly.

## First map

1. The editor opens a real editable starter map. Click **Yeni** (New) for an empty grass map.
2. Choose a material and paint. Adjust brush size from 1–5. Use the eraser or connected-area fill; invalid terrain combinations are reported without a partial fill.
3. Open **Öz tilesetin** (Your tileset) to import a PNG grid. Select the proper tile size, choose a tile and place it as a separate stamp.
4. Use **Saxla** (Save) for the editable JSON source; **Aç** (Open) reloads it, including imported sheets.
5. Choose **İxrac** (Export) for the native PNG or Tiled ZIP. A PNG is capped at 4096×4096; on larger maps the visible area's native PNG includes its origin in the filename/status. The Tiled ZIP contains the entire logical map.

| Shortcut | Action |
| --- | --- |
| B / E / F | Brush / eraser / fill |
| Shift + click | Fill |
| Alt + click | Pick underlying material |
| Space + drag / middle mouse | Pan |
| Mouse wheel | Zoom around the cursor |
| G | Toggle grid |
| Ctrl + Z / Ctrl + Y | Undo / redo |

On touch screens, two-finger pan/zoom is supported in the painter. The UI is currently Azerbaijani; this README is an English guide.

## Water preview and export

Use the wave button at the bottom-right of the canvas to enable the water preview. It is off initially; assets load only when requested. Motion is bounded to 512 visible cells and pauses while editing.

![Actual application with optional water preview active](docs/screenshots/water-preview.png)

![Actual PNG and Tiled export chooser](docs/screenshots/export-dialog.png)

For Tiled, unpack the ZIP, open `map.tmj` and retain its adjacent `tilesets/` directory. Keep the editor's JSON separately as the editable project source.

## Development and verification

~~~bash
npm run test:painter
node --test tests/premium-chunk-core.test.mjs tests/chunk-renderer.test.mjs tests/premium-fill.test.mjs tests/tiled-export.test.mjs tests/water-motion.test.mjs
npm run build:painter
~~~

The V4 milestone passed the focused 44-test suite again on Windows with Node.js 24. The TSJ line-ending attribute protects exact byte hashes when cloning on Windows. Screenshots above were captured from the running V4 application in Chrome at 1440×900. They are not AI-generated images.

The historical World and Material Atlas workspaces are still available through `npm run setup` followed by `npm run start:legacy`. They use the pinned [SpriteForge](https://github.com/bsamir95/spriteforge) SDK from `engine-lock.json`. The full `npm test` and legacy browser tests need that checkout and its dependencies; see the [legacy technical notes](docs/legacy-world-atlas.md). Dedicated [chunk-renderer](painter/CHUNK-RENDERER.az.md) and [water-motion](painter/WATER-MOTION.az.md) notes record their exact contracts.

## Boundaries

- This is an unfinished authoring tool. The painter does not yet author elevation, slopes, physical lighting, automatic collision or navigation.
- Not all three- or four-material junctions are supported. It does not generate arbitrary assets or tilesets.
- Water animation is a preview; native PNG and Tiled export are static. Tiled-to-editor round-trip is not implemented.
- 256-cell maps are an experimental bound, not a guarantee of interactive performance on every computer. Physical mobile devices have not been independently tested.
- Only the built-in starter atlas data needed by the app ships in this repository. Separate asset packs are not included. The repository is source-visible; no new open-source or asset redistribution license is granted by this README.

## Project structure

- `painter/` — active editor, terrain resolver, viewport renderer, water preview and Tiled export.
- `painter/assets/` — runtime starter atlases and motion data.
- `public/`, `engine.mjs`, `native-atlas.mjs` — preserved experimental legacy workspaces.
- `tests/`, `scripts/` — deterministic tests, browser checks and build utilities.

## TS04 atlas candidate (unpublished)

See [TS04 integration and verified scope (AZ)](docs/ts04/INTEGRATION.az.md). The default painter loads the new native Rural Craft profile; old V3 projects retain their original assets. No engine rewrite or public deployment was made.
