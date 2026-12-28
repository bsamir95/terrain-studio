# Terrain Studio · 0.1 araşdırma pilotu

**Müstəqil xəritə tərtibatı interfeysi, birgə SpriteForge mühərriki.** Terrain Studio SpriteForge-un əvəzi deyil. Məqsəd geniş xəritə iş axınını sadələşdirmək və SpriteForge-un mövcud terrain funksiyalarını ayrıca istifadə etməkdir. Bu, MVP tədqiqatıdır, tam prodakşn xəritə redaktoru deyil.

## Başlatmaq

Node.js 24+, Git və npm tələb olunur. Python məcburi deyil. Layihə diskdəki SpriteForge layihələrini dəyişmir; in-memory SDK yalnız preview əməliyyatlarını çağırır.

```sh
npm run setup
npm start
```

Brauzerdə **http://127.0.0.1:4174/** açın. Server yalnız loopback interfeysində işləyir. Setup SpriteForge-un [ictimai mənbəyini](https://github.com/bsamir95/spriteforge) `.engine/` qovluğuna götürür, `engine-lock.json` içindəki dəqiq Git reviziyasını seçir və npm asılılıqlarını quraşdırır. Alternativ olaraq, həmin reviziyada və asılılıqları quraşdırılmış, runtime faylları dəyişdirilməmiş mövcud checkout istifadə edin:

```sh
SPRITEFORGE_CORE_PATH=/your/spriteforge npm start
```

PowerShell:

```powershell
$env:SPRITEFORGE_CORE_PATH = 'C:\your\spriteforge'
npm start
```

Dəqiq bağlılıq: `f31b749181bcdfc66d491d75567485b4673b9fed`. Başqa engine reviziyası və dəyişdirilmiş tracked runtime faylları səssiz istifadə edilmir. Engine kodu, SpriteForge DB, asılılıqlar və ekran şəkilləri bu repozitoriyaya kopyalanmır.

## İstifadə

1. Açılışda canlı çay, göl, cığır, körpü və qayalı relyefi olan mövcud world recipe render olunur. **Yeni xəritə** ilə 4–24 xana en/hündürlük və seed seçin.
2. Soldakı alətlərdən hündürlük, silgi, rampa və ya material seçin. Plan üzərində basıb sürüşdürün. Fırça radiusu və bitişik sahə doldurması dəstəklənir. Klaviatura: plan xanaları arasında ox düymələri, tətbiq üçün Enter/Space.
3. Cığır, çay, göl və körpü üçün plan xanalarının mərkəzlərindən nəzarət nöqtələri toplayıb **Nöqtələri tətbiq et** seçin. Göl 3–16, çay 2–16, cığır 2–32, körpü dəqiq 2 nöqtə qəbul edir. Enlər alətə görə məhduddur.
4. Hər əməliyyat faktiki SpriteForge validation/preview-dən keçir. Səhv əməliyyat bütünlüklə rədd edilir, əvvəlki plan və PNG qorunur. İş sahəsində son 30 qəbul edilmiş resept üçün Undo/Redo (Ctrl+Z/Ctrl+Shift+Z) var.
5. **JSON saxla** ilə redaktə üçün versiyalanmış resepti endirin, **PNG ixrac et** ilə təsdiqlənmiş native rasteri endirin. JSON faylını **Aç** vasitəsilə yenidən redaktə edin. Native 1×/2× və uyğunlaşdırma baxışları yalnız görüntünü dəyişir, ixrac pikselini yox.

## Müqavilələr

- `server.mjs`: kiçik HTTP adapter, yalnız lokal origin, 200KB JSON limiti və konkret preview əməliyyatları. Ümumi kod icrası, fayl yolları və arbitrary MCP tool çağırışları yoxdur.
- `engine.mjs`: SpriteForge SDK bağlayıcısı, dəqiq engine commit, in-memory DB. `terrain.world.example`, `terrain.world.preview`, `terrain.world.stroke`, `terrain.world.material_stroke` çağırılır. Yeni terrain renderer yazılmayıb.
- `public/`: ayrıca UI/UX. Plan rəngləri və vektor idarəetmə nöqtələri vizual diaqnostikadır; çıxış görüntüsü SpriteForge-un faktiki renderidir.
- `terrain-studio.map.v1`: `engine` commit, xəritə adı, canonical `recipe`. Pinned SpriteForge-un xam world resepti də açıla bilər. Import doğrulaması engine-dən keçir. `.spriteforge` layihə arxivinin tam importu bu mərhələdə yoxdur.

## Sərhədlər və növbəti mərhələlər

Bu pilot 32px xana, 4–24 xana/ox, həmçinin engine-in mövcud 0–3 yüksəklik, material və su/relief kəsişmə məhdudiyyətlərinə tabedir. Native PNG/JSON işləyir; yalnız qarışıq raster dünya, native multi-material tilemap deyil. Planın sadə xanalı təsviri faktiki şəkil deyil. İxracın PNG-si müstəqil redaktə xəritə laylarına ayrılmır. Materiallar hələ SpriteForge-un mövcud sərt rəng rampaları və təhlükəsiz dry-ground qaydalarından gəlir. Datadan asılı olmayan yekun bədii qiymətləndirmə hələ yoxdur.

Planlı inkişaf — yalnız lazımlı işi sınaqdan sonra:

1. **Material:** konfiqurasiya edilən material və sərhəd registry, style profile/palitra, fərqli torpaqlar və native texture importu; mevcut resept/PNG hash-larını qorumaq.
2. **Su:** geniş və dar çay, dərin/dayaz göl, qıvrım sahil və bataqlıq keçidləri; maska əsaslı hərəkət və oxunaqlı mövqe. Təbii sərhədlərin 1× sınağı.
3. **Relyef:** qayalıq, daha düzgün rampalar, çoxsəviyyəli təbii keçid; vizual və routing müqaviləsi.
4. **Səhnə:** müstəqil redaktə olunan laylar, SpriteForge asset/pack importu, anchor/kölgə/collision; əvvəlki qrafikaya toxunmadan. Animasiya və layihə history müqaviləsi.
5. **Miqyas:** dirty-chunk yenilənməsi, böyük xəritələr və lokal cache; real 64×64+ xəritə performans sınağı.
6. **İnteqrasiya:** native Tiled/Godot və açıq xəritə metadata ixracı; MonoGame real demo. Faktiki mühərrik testindən keçmədən dəstəklənmiş format kimi reklam edilməyəcək.

## Yoxlama

```sh
npm test
npm run test:browser
```

Playwright SpriteForge checkout-un dev asılılığından istifadə edir. Chromium quraşdırılmayıbsa, `CHROMIUM_EXECUTABLE` dəyişəni ilə mövcud yerli Chromium faylını göstərin (çalışan executable tələb olunur). Testlər actual pinned SDK, real HTTP adapter, çap olunmuş PNG və JSON baytları, brauzerin 1440px və 390px görünüşü ilə işləyir. `artifacts/` test nəticələri lokal olaraq qalır. Platformalararası installer və real mobil cihaz testi aparılmayıb.

## English quick start

Terrain Studio is a separate mapping workspace, not a copied renderer. Run `npm run setup` (Node 24, Git, npm), then `npm start`, and open the loopback URL. A compatible existing pinned SpriteForge checkout can be supplied in `SPRITEFORGE_CORE_PATH`. Current output is the rendered world PNG plus its editable recipe JSON, not a native multi-material tileset or scene export. The existing SpriteForge project database is never opened by this adapter.

## Material Atlas · milestone 0.2 (experimental)

Open **Material Atlas** in the header, or navigate to `/atlas`. The original
relief/world workspace remains unchanged. This route edits native pairwise
tilemaps directly on the rendered canvas, rather than the projected elevation
recipe. These are two separate workspaces; a native atlas cannot yet be applied
as a texture pack to the projected organic world renderer.

- Add fully opaque 32×32 grass, soil and water PNG bases. Add up to 3
  distinct alternatives per material, each with the same exact borders
  as its primary. Both opposing sides must also match. All sources and
  manually edited tiles combined may contain no more than 64 colors.
  "Kənar təmiri" explicitly uses SpriteForge's base border repair and reports
  changed pair-pixel counts; source PNG bytes stay untouched. Alt texture
  border incompatibilities are rejected rather than modified.
- Paint the actual native render with pointer/keyboard, radius or connected
  fill. The current safety rule requires one grass buffer cell (including
  diagonals) between soil and water. This is **two pairwise Blob47 sets**, not
  general three-terrain Wang synthesis. No direct soil–water crossing yet.
- The core's 47 canonical roles per pair are visible in the inspector.
  Select a role and paint its native 32×32 pixels, upload a replacement PNG,
  download it, or restore automatic generation. Only the selected canonical
  role's actual occurrences update together; alternative tile variants are
  independent. The inspector shows canonical and alternate occurrence
  counts. A border/seam violation rejects the whole edit, never silently
  repairs a role. Editable base inputs can also be painted; replacing a
  base explicitly confirms clearing its dependent authored roles and
  incompatible alternate textures (undoable).
- Seed controls boundary geometry and deterministic material variation
  selection via the pinned core. Optional material contact tint picks a
  source-palette darker soil contact or lighter water contact with NW light;
  this is not physical simulation. No source image generator, model, AI
  credential, or automatic palette recoloring is required.
- JSON format `terrain-studio.atlas.v1` contains the three base/alternate
  source PNG payloads, authored role replacement PNGs, grid, settings and
  exact engine commit. Map PNG export is the actual native validated raster,
  and pair source atlases can be exported from the inspector. 1× and 2×
  visual zooms use nearest/pixelated rendering; fit can downscale on small
  screens but never changes the native export. Width and height are 4–24
  cells. The app does not claim native engine map import/export in this pilot.

The adapter calls `tileset.preview` for each source family, verifies the
engine's actual 47-role generated/edited source atlas, then uses the same
`renderMap`, `maskAt` and `authoredTerrainChoice` with the selected seed.
There is no separate autotile algorithm. Pairwise tile composition copies
the resulting native pixels and checks every neighboring tile boundary,
rejecting any failed join. Native base and role PNG editing remains
non-destructive until review/apply. All portable source edits and the last
20 accepted snapshots are undoable. The independent original terrain pack
is **not** hardcoded into the application.

### Workflow references (ideas only, no copied art or implementations)
- [Aseprite tilemaps](https://aseprite.org/docs/tilemap/): indexed tile sources
  and re-usable tiles rather than flattening their editing relation.
- [Pyxel Edit features](https://pyxeledit.com/features.php): shared source
  editing with synchronized occurrences.
- [Tilesetter tiles and sources](https://www.tilesetter.org/docs/tiles_and_sources)
  and [generated tilesets](https://www.tilesetter.org/docs/generating_tilesets):
  separate base art, reusable border/corner roles and automatic generation.
  Full mixed Wang and edge-source compositing are **not** implemented here.

### Verification
Run `npm test` and `npm run test:atlas-browser` with the pinned checkout.
Independent unseen original test textures are in `tests/fixtures/`;
they cover all three source families, deterministic seed, exact source
role synchronization, rejected bad seams, explicit edge repair, native
brush and JSON replay. Real Chromium desktop/mobile acceptance also
tests actual PNG import/export, source-pencil editing, keyboard, undo/redo,
and full-source JSON reopen.
For separately supplied Q42 material pack files:
```sh
node scripts/check-companion-browser.mjs /path/to/native-source-directory
```
This optional test loads the three named primary files and three
`-alt-1`, `-alt-2`, `-alt-3` PNGs each through the browser's actual import
controls; it draws the 24×16 native sample by actual brush actions, exports
and reopens the portable document. The pack is never copied into the repo.

**Verified milestone (native atlas + navigation):** actual Node 24/pinned SDK
HTTP tests 12/12 passed. Chromium desktop 1440 tested six unseen PNG
imports, brush/keyboard/undo/redo, native pixel role edits and rejected
incompatible seams, exact native PNG, full-source JSON re-open. Chromium
mobile emulation 390 tested touch brush. The separate hand tool supports
desktop mouse drag and mobile CDP single-finger pan at native size with an
unchanged image fingerprint. Unsaved map and pixel drafts are guarded across
mode switching and browser reload; modifier/new-tab navigation does not
disable protection on the original tab. Independent Q42 twelve-PNG
companion import produced a 24×16 map with 94 roles, 840/0 pair seam checks and
728/0 composed neighbor joins; PNG and saved JSON replay matched exactly.
Its native art is a technical proof, not a finished terrain-quality claim:
grid stepping, repeated texture motifs, and flat water remain visible.

Reproduce the UX regression checks:
```sh
node scripts/check-navigation-guard.mjs
node scripts/check-pan-browser.mjs
```

## Bounded soil-bank shoreline · V2 research milestone

The explicit registry in `material-registry.mjs` defines canonical material
IDs, logical codes and supported pair graph. V1 documents and their output
remain unchanged; V2 adds the third validated Blob47 pair (water–soil), not
an unrestricted Wang junction system. Enable **Torpaq sahilini aktiv et**,
choose **Torpaq sahili** or **Ot sahili**, then select a water cell. The
operation converts the dry perimeter of its complete eight-connected water
body atomically, leaving water coverage and other map objects untouched.

V2 permits a grass-bordered river and a soil-bordered lake on the same map.
Every dry perimeter cell around a connected water component, including
diagonals, must use the same substrate. Soil-bed water must be fully inside
the map with one dry ring; an edge-reaching grass-bed logical water cell is supported
unchanged. Logical eight-neighbor membership does not prove visually
continuous water: Blob47 diagonal-only contacts can appear as disconnected
islands, and a border wet cell may not visually exit the map. V1/V2 atlas
outputs have not been silently changed to hide this limitation. Body coordinates and conflicting materials are reported when an
operation would introduce a mixed perimeter. If two nearby water bodies
share incompatible perimeter cells, the whole operation is rejected.
Do not change this safety rule to a claim of arbitrary three-way junctions.

The shared soil/grass mask includes soil-bed water, and the water/soil
renderer sees the same source soil tile at the dry border. The three pair
maps use SpriteForge's pinned native renderer and source-role rules; the
final composite verifies actual RGBA joins. The initial upgrade of a V1
document with grass-only shores reproduces its original PNG byte for byte.
Undo restores the prior V1 state; JSON V2 records the third pair's authored
roles and canonical source textures.

Verified: 19/19 deterministic HTTP/SDK tests; V1 fingerprint remains
`886022ba614e92131c522a8aea1be2b895d9460b17bca6f0065d9a72959b4a70`,
mixed and shared-perimeter rejection, convex/concave/diagonal water
components and edge guard. Actual browser companion-map test upgraded
V1 exactly, correctly rejected an edge-touch soil bed, used the existing
grass brush to move the lake one cell inward, then converted its shore
through the new whole-body brush. 141 roles, 0 source/map joins, exact PNG
and V2 JSON reopen. Both older 1440/390 browser acceptance suites pass again.
The broad one-cell ring is still tile-based, not a freeform natural sand
band. Continuous water and paths remain in the existing World workspace.

```sh
node scripts/check-shore-browser.mjs
# Or use the separately exported companion document:
node scripts/check-shore-browser.mjs /path/to/companion-editable.json
```


## World · native-pixel curve controls

This is the projected-raster workspace, distinct from Material Atlas.
Select a path or river and **Sərbəst xətt** to draw a freehand stroke.
An input-only deterministic Ramer–Douglas–Peucker simplifier makes native
integer control points (path ≤32; river ≤16); it does not replace the
SpriteForge renderer. Select **Piksel nöqtəsi**, click for explicit controls,
drag a point, or enter its native X/Y and individual path/river width in
the point inspector. The **Xana mərkəzi** option and keyboard grid input
remain available. Existing paths, rivers, lakes and bridges can be selected
and edited without recreating the entire map. Lakes take 3–16 outline
points; bridges take two endpoints and one width. Existing ramp endpoint
metadata is preserved; the core validates its geometry. Freehand replacement
is disabled for a ramp-connected path.

The logical plan now fits its viewport vertically as well as horizontally
so both opposite-edge controls are accessible. The plan is the editing
coordinate space, not the projected PNG (which includes transparent
elevation headroom). Drawing is previewed against the existing verified
core; an invalid feature is rejected without changing the last good render.
Pending feature drafts must be applied or canceled before saving/exporting;
mode switch, undo and reload guards cover unapplied drafts.

Browser QA: actual native freehand path, individual width 30, moving an
existing point, freehand river, precise lake, native PNG export and exact
JSON reopen. The actual core wet-pixel mask for the resulting 640×512 world
has exactly two four-connected components: river (20,469 wet pixels,
37 top and 35 bottom edge contacts), lake (12,057 wet pixels, no edge
contact). This verifies the demonstrated continuous river, not arbitrary
water geometry. The existing World example reproduces its original
fingerprint exactly; native atlas tests retain their independent semantics.
Custom Material Atlas textures are **not** applied to World rendering.
No arbitrary tilemap, layered art, or native engine integration claim.

```sh
node scripts/check-organic-world-browser.mjs
```

## World · runtime and routing export

The World toolbar now exposes **ZIP** export, using the pinned core's
existing `terrain.world.export` and `terrain.world.engine_export`.
Select a target and download the currently accepted render. Export does
not mark the editable project saved, alter its pixels or apply a pending
draft. Keep the separate editable source JSON as well.

- **Xəritə + keçid maskası**: projected `world.png`, world-pixel
  `routing-mask.png`, canonical recipe and metadata in `world.json`.
  The routing mask uses world coordinates (not padded image coordinates);
  elevation links separately enforce cliffs.
- **Godot / Phaser · sınaq**: standalone graph-step examples, PNG,
  routing mask and runtime graph. Godot opens the supplied
  `project.godot`; Phaser needs a local static HTTP server opened at
  the exported folder. Arrow keys move along graph anchors; B enters an
  available bridge route. This is not unrestricted free movement,
  a full game, or generic collision-shape generation.
- **Tiled · raster + yollar**: `world.tmj` has an image layer and
  route-object group; this is not a native editable tilemap.

Actual browser downloads tested on an edited mixed terrain. The four
rendered PNGs match the visible PNG bytes exactly; all routing masks
match the same world routing output. All three engine bundles have matching
graph metadata. Actual Godot 4.8 headless and Phaser 4 Canvas runtimes
each verified 806 legal graph steps, 123 blocked edges, one ramp link,
308 connected bridge steps, one blocked pixel and four bridge approach/exit
steps. Tiled file structure was validated; Tiled application runtime
was not tested. Exports retain core licensing for bundled runtime code.

```sh
# Requires actual Godot binary; CHROMIUM_EXECUTABLE may point to Chromium.
node scripts/check-world-export-browser.mjs
```

## Material Atlas · actual native tilemap export

**Tilemap ZIP** exports a true orthogonal 32px tile layer, separate from
the World projected-raster export. Its reusable pair atlases are the
actual pinned SpriteForge rendered atlases, not a flattened image split
into arbitrary crops. Every placement resolves the core's canonical
Blob47 role and chosen native variant; the exporter reconstructs the
whole map from the referenced atlas IDs and rejects any RGBA mismatch.
No new terrain rasterizer is introduced.

Contents:
- `terrain.tmj`: Tiled map with inline tilesets and a native tile layer.
  Pair GID ranges are distinct; per-tile pair, material, mask and native
  variant metadata are included. The local IDs remain canonical within
  each pair and deterministic for the same source/seed; global offsets can
  change when the atlas definition grows.
- `atlas-PAIR.png` and corresponding reusable `.tsj` definitions,
  plus the original normalized pair source PNGs.
- `terrain-map.json`: full resolved placements and pair atlas hashes.
- `terrain-source.json`: complete editable source, imported PNGs and
  overrides; reopens in Terrain Studio. `terrain.png`: exact preview.
- No automatic generic multi-pair Wang rules: author verified transitions
  in Terrain Studio. Tiled can manually place the actual tiles. No inferred
  collision, navigation, or unsupported cross-pair junction claims.

V1 deterministic exact re-export, original user-like Q42 custom V2
textures with all three pairs and four variant indices, 384 placements,
52 distinct used native GIDs, 768×512 output. Actual Phaser Canvas loaded
the emitted Tiled map through its tilemap loader, built the native tile
layer from the three atlases, and produced pixel-exact RGBA with every
GID matching. Tiled application and native Godot TileMapLayer importer
have not yet been tested; the exported Tiled JSON is inspectable and
usable as tilemap rather than World raster graph data.

```sh
node scripts/check-native-tilemap-browser.mjs /path/to/v2-editable.json
```

Focused mobile verification: `node scripts/check-world-mobile-touch.mjs`.
Five independent 390×844 Chromium emulated touch contexts each collected
four freehand native points and committed via actual CDP touch on Apply.
Target visibility was checked after scrolling settled; trusted
pointerdown/up, touchstart/end, click and exactly one render request were
recorded on all five. Earlier mixed/emulated gesture sequencing sometimes
suppressed the click; no application defect was reproduced in the bounded
consistent trial. Physical Android/iOS hardware remains untested.

## Material Atlas · bounded larger native maps

The Atlas workspace supports 4–64 cells per axis (up to 2048×2048 native
pixels). This expands the adapter only; the World relief workspace remains
4–24 cells/axis. No chunk-streaming or infinite maps are claimed. For
routine editing 48×48 or smaller is recommended; 64×64 is a tested bounded
maximum with visibly slower strokes. Fit gives an overview; choose native
1×/2× and **Sürüşdür** (hand/pan) to edit otherwise hidden areas.

The existing pinned core `renderMap` accepts a shared target and selected
cell indices. The adapter now renders each disjoint pair's cells directly
into one actual composite instead of allocating and blitting two or three
complete intermediate rasters. Pair atlas cache and deterministic
source/seed/mask/variant semantics remain unchanged. The rendered PNG bytes
for earlier documents are preserved. Large HTTP JSON responses support gzip
transport (not a different PNG format). Existing map, material and role
DOM controls are retained for warm map-only strokes. Large history entries
store editable recipes plus exact fingerprints instead of holding 20 large
rendered PNGs; undo/redo rerenders and rejects a mismatch atomically.

Benchmark with original Q42 V2 custom material source, eight warm strokes
per size on this cloud machine (not a hardware performance guarantee):

| Size | Previous p50 / p95 (ms, cap-only comparison) | Shared-target p50 / p95 |
| --- | --- | --- |
| 24 | 258 / 402 | 206 / 375 |
| 48 | 697 / 1262 | 332 / 549 |
| 64 | 1770 / 2339 | 328 / 879 |

Before transport compression, 64-cell preview JSON was about 6.94 MB;
actual browser compressed stroke transfers median 364 KB, max 399 KB.
Actual 1440 Chromium 64×64 V2 custom input: 40 mouse strokes across
the former 24/32 boundary, 4096 retained native cells, p50 1.806s and p95
2.252s for full interaction including 12 mouse events, server process
RSS at most 360 MB during stroke trials and 430 MB peak overall (browser
memory not included). Native desktop Pan 555/287px and actual CDP
mobile Pan 222px preserved pixels; 8064/0 seam joins; compact undo/redo
exact; 2048² PNG, complete source JSON and Tiled TMJ/TSJ 4096-cell exact
RGBA reconstruction and reopening. Existing World and native Atlas
tests continue to pass; no physical mobile hardware or chunk performance
claim.

```sh
node scripts/benchmark-atlas-capacity.mjs /path/to/v2-source.json
node scripts/check-atlas-capacity-browser.mjs /path/to/v2-source.json
```

## Mode and error visibility

The header distinguishes **World · relyef** (continuous paths, water and
projected raster) from **Material Atlas · tilemap** (native 32px brush,
validated role sources and tilemap export). Importing the other workspace's
JSON or a placement/export manifest gives a direct explanation of the
correct workspace/source file, without replacing the current accepted map.
Atlas status is one sticky, visible strip above the workspace. Seam,
texture size, palette, soil/grass-buffer, soil-bank edge and mixed-shore
errors give actionable Azerbaijani guidance; the original diagnostic is
retained in the status title for debugging. Success and busy state share
the same strip, not a stream of transient notifications.

Actual desktop 1440 and emulated touch 390 tests verified wrong-mode
JSON rejection, unchanged accepted PNG, actual grass-buffer and invalid
PNG edge rejection, sticky status visibility while scrolling the long
mobile workspace and no horizontal overflow. For large maps the new-map
dialog explicitly distinguishes routine 4–48 cells vs the 64-cell tested
bounded performance limit.

```sh
node scripts/check-mode-status-browser.mjs
```
