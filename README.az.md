# Terrain Studio

**2D pixel-art zəmin və xəritə tərtibatı üçün müstəqil redaktor.**

[English](README.md) · [Texniki təlimat](painter/README.az.md) · [World və Atlas arxiv sənədləri](docs/legacy-world-atlas.md)

Terrain Studio işlək, lakin hələ inkişaf mərhələsində olan xəritə redaktorudur. Hazırkı əsas iş sahəsi Rural Craft xəritə fırçasıdır: material seç, native tile xəritə çək, öz PNG obyektlərini gətir, redaktə olunan layihəni saxla və PNG/Tiled formatında ixrac et. Əsas redaktor API açarı və bulud hesabı tələb etmir.

![Terrain Studio V4 tətbiqinin real ekran şəkli, 24×18 başlanğıc xəritəsi](docs/screenshots/painter-desktop.png)

*Ekran şəkli faktiki proqramdan çəkilib, maket və ya AI şəkli deyil.*

## Hazır funksiyalar

| Bölmə | İmkanlar |
| --- | --- |
| Zəmin | 32×32 tile, 14 hazır Corner16 atlası, deterministik variasiyalar, ot, torpaq, meşə, çınqıl, palçıq, torf, çay, göl, qum və dəniz |
| Keçidlər | Dayaz/dərin göl və dəniz sərhədləri, ot–torpaq–dərin çay üçün 81 hazır künc kombinasiyası. Dəstəklənməyən kombinasiyalar rədd edilir. |
| Redaktə | Fırça, silgi, bitişik sahə doldurması, rəng/material götürmə, geri/irəli al, şəbəkə, zoom və pan |
| Şəxsi tile | Səkkizədək PNG sheet, 8–128px tile ölçüsü, şəffaf stamp yerləşdirməsi, altdakı zəmini pozmadan silmə |
| Böyük xəritə | Hər ox üzrə 8–128 xana, 256×256 eksperimental maksimum; yalnız görünən sahənin hissə-hissə renderi |
| Su | İstəyə görə aktivləşən native animasiya önizləməsi, redaktə vaxtı dayanır; saxlanılan və ixrac olunan nəticə statik qalır |
| İxrac | Redaktə olunan JSON, native PNG, faktiki tile ID-ləri və idxal obyektləri ilə Tiled TMJ/TSJ/PNG ZIP |

## Lokal işə salmaq

**Node.js 24+**, npm və Git lazımdır. Əsas fırça üçün əlavə npm runtime asılılığı və ayrıca engine quraşdırılması tələb olunmur.

~~~bash
git clone https://github.com/bsamir95/terrain-studio.git
cd terrain-studio
npm start
~~~

[http://127.0.0.1:4174/](http://127.0.0.1:4174/) ünvanını aç. PowerShell-də portu dəyişmək üçün:

~~~powershell
$env:PORT = '4198'
npm start
~~~

Statik yayımlama üçün `npm run build:painter` əmri `dist/` qovluğunu yaradır. HTML faylını birbaşa deyil, HTTP serveri vasitəsilə aç.

## İlk xəritə

1. Açılışda redaktə olunan nümunə xəritə göstərilir. **Yeni** ilə boş otlu xəritə yarat.
2. Material və fırça eni (1–5) seç, çək. Silgi və sahə doldurmasını istifadə et; qanunsuz keçid yaranarsa status bunu göstərir.
3. **Öz tilesetin** bölməsindən PNG atlas gətir, tile ölçüsü və tile seç, onu ayrıca stamp kimi yerləşdir.
4. **Saxla** ilə layihənin tam, redaktə edilən JSON mənbəsini saxla; **Aç** ilə geri gətir.
5. **İxrac** ilə native PNG və ya Tiled ZIP endir. PNG həddi 4096×4096; daha böyük xəritələrin görünən hissəsi native ölçüdə və mənşə koordinatı ilə ixrac edilir. Tiled ZIP bütün məntiqi xəritəni əhatə edir.

| Qısayol | İş |
| --- | --- |
| B / E / F | Fırça / silgi / doldurma |
| Shift + klik | Doldur |
| Alt + klik | Torpaq materialını götür |
| Space + sürüklə / orta siçan | Xəritədə gəz |
| Siçan təkəri | Kursor ətrafında zoom |
| G | Xana şəbəkəsi |
| Ctrl + Z / Ctrl + Y | Geri / irəli al |

Mobil emulyasiyada iki barmaqla pan və zoom dəstəklənir; fiziki mobil cihaz ayrıca yoxlanmayıb.

## Su və ixrac

Aşağı sağdakı dalğa düyməsi su animasiyasının önizləməsini açır. Başlanğıcda söndürülüb. Aktivləşdirildikdə maksimum 512 görünən xana animasiya olunur; redaktə zamanı dayanır.

![Su önizləməsi açıq olan real tətbiq](docs/screenshots/water-preview.png)

![PNG və Tiled ixrac seçimləri](docs/screenshots/export-dialog.png)

Tiled ZIP-i aç, `map.tmj` faylını Tiled-də aç və qonşu `tilesets/` qovluğunu saxla. Sonradan Terrain Studio-da redaktə üçün JSON mənbəsi ayrıca lazımdır.

## Testlər

~~~bash
npm run test:painter
node --test tests/premium-chunk-core.test.mjs tests/chunk-renderer.test.mjs tests/premium-fill.test.mjs tests/tiled-export.test.mjs tests/water-motion.test.mjs
npm run build:painter
~~~

V4 fokus testləri Windows-da Node.js 24 ilə təkrar yoxlanıb: 44/44 keçib. Git atributu Windows clone zamanı TSJ fayllarının dəqiq baytlarını qoruyur. Yuxarıdakı üç ekran şəkli V4-ün real Chrome sessiyasından (1440×900) götürülüb.

Əvvəlki World və Material Atlas rejimləri saxlanılıb. Onları `npm run setup` və `npm run start:legacy` ilə açmaq olar. Bu rejimlər `engine-lock.json`-dakı dəqiq [SpriteForge](https://github.com/bsamir95/spriteforge) SDK reviziyasına bağlıdır. Tam `npm test` və legacy brauzer testləri həmin engine və asılılıqları tələb edir. [Ətraflı arxiv sənədi](docs/legacy-world-atlas.md), [chunk-renderer](painter/CHUNK-RENDERER.az.md) və [water-motion](painter/WATER-MOTION.az.md) müqavilələri qorunur.

## Mövcud məhdudiyyətlər

- Hazır məhsul və ya oyun mühərriki deyil. Sadə redaktorda hündürlük, rampa, fiziki işıqlandırma, avtomatik collision/nav hələ yoxdur.
- Bütün üç və dörd materiallı kəsişmələr mümkün deyil. Sərbəst asset generasiyası yoxdur.
- Su animasiyası önizləmədir; PNG və Tiled ixracı statikdir. Tiled-dən Terrain Studio-ya geri import hələ yoxdur.
- 256 xana eksperimental maksimumdur; bütün kompüterlərdə eyni sürətə zəmanət verilmir.
- Repozitoriyada yalnız tətbiqin işləməsi üçün daxili başlanğıc atlasları var. Ayrı asset paketləri daxil edilməyib. Bu sənəd əlavə açıq mənbə və ya assetlərin yenidən yayılması lisenziyası vermir.

## Qovluqlar

- `painter/` — əsas redaktor, terrain resolver, viewport renderer, su önizləməsi və Tiled ixracı.
- `painter/assets/` — daxili başlanğıc atlasları və animasiya məlumatları.
- `public/`, `engine.mjs`, `native-atlas.mjs` — qorunan əvvəlki eksperimental rejimlər.
- `tests/`, `scripts/` — sınaqlar, brauzer yoxlamaları, build.

## TS04 atlas namizədi

Yeni native Rural Craft atlas dəsti, 18 material, konkret keçidlərlə smart brush, fəsillər və ayrıca hazır dekor sheet-ləri üçün [inteqrasiya və məhdudiyyətlər](docs/ts04/INTEGRATION.az.md). Mövcud V3 layihələri eyni əvvəlki atlasla açılır. Namizəd ayrıca branch-dədir.
