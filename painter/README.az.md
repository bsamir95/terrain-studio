# Rural Craft — sadə xəritə fırçası

Bu prototipdə bir kanvas və hazır 32×32 native tile atlasları var. Piksel generasiyası, ayrıca World/Atlas rejimi, düyünlər və müstəqil preview yoxdur.

## İstifadə

- `npm start` — sadə xəritə redaktoru (localhost:4174); `PORT=4198 npm start` ilə portu dəyişmək olar.
- `npm run build:painter` — server tələb etməyən statik `dist/` qovluğu.
- `npm run start:legacy` — əvvəlki engine/rejimləri ayrıca saxlayır. Əvvəlki mənbə dəyişməyib.
- Birbaşa material seç, fırçanın enini 1–5 təyin et, kanvasda bas və sürüşdür. Silgi, geri/irəli al, zoom və istəyə görə xana şəbəkəsi. B: fırça; E: silgi; F və ya Shift+klik: əlaqəli sahəni doldur; I+klik və ya Alt+klik: küncün əsas materialını götür; G: xana şəbəkəsi. Doldurma uyğun olmayan sərhəddə bütövlükdə rədd edilir, qismən boyamır. Maksimum 66,049 məntiqi künc; böyük sahə mərhələli yoxlanır və bir əməliyyat kimi geri alınır.
- Aç/Saxla: logical material küncləri, seed və idxal edilmiş öz PNG tileset-ləri ilə round-trip layihə JSON-u.
- Space+sürüklə və ya orta siçan düyməsi: xəritədə gəz; təkər: kursorun ətrafında zoom; telefonda iki barmaqla gəz və miqyası dəyiş. Kanvas görünən sahə ölçüsündədir, böyük xəritənin tam rasteri redaktə zamanı yaradılmır.
- 8–128 xana ölçüləri əsas seçim; 256×256 böyük xəritə sınağı. 128×128 = 4096×4096 native piksel. 256×256 = 8192×8192 məntiqi xəritə; tam ölçülü redaktə kanvası ayrılmır. Köhnə v1 JSON eyni paket və piksel ID-ləri ilə açılır; böyük xəritə v2 kimi saxlanır.
- **İxrac**: PNG və ya Tiled ZIP seç. Maksimum 4096×4096 native PNG; daha böyük xəritədə görünən sahənin native PNG-si ixrac edilir, fayl adında və statusda mənşə koordinatı göstərilir. Zoom yalnız ekrandadır.
- **Tiled ZIP**: ZIP-i aç, Tiled-də `map.tmj` faylını seç; `tilesets/` qovluğundakı TSJ və PNG-ləri yanında saxla. Tam məntiqi xəritə, hazır atlas tile ID-ləri, gətirilmiş tile obyektlərinin ölçü və sırası saxlanır. Tiled ixracı oyun üçün məlumatdır; redaktə edilən Rural Craft mənbə layihəsini JSON ilə saxla. Tiled-dən Rural Craft-a geriyə idxal hələ yoxdur.
- Öz tilesetin: 8–128px ölçü, 2048×2048-dən böyük olmayan PNG; ölçü atlası tam bölməli, maksimum 256 tile/sheet. Maksimum 8 sheet. Seçilmiş tile native ölçüdə, şəffaflıqla, öz ölçüsünün şəbəkəsinə uyğun yerləşdirilir. Silgi stamp üzərində başlayırsa, bütöv drag yalnız yerləşdirilmiş stamp-ları silir; altdakı zəmin toxunulmaz qalır. Silgi boş zəmin üzərində başlayırsa, həmin drag yalnız zəmini silir. Metadata olmadığı üçün əl ilə stamp edilir; avtomatik tile generasiyası deyil.
- Başlanğıc Nümunə kənd — real atlaslardan çəkilmiş redaktə edilən material vəziyyəti. Yeni düyməsi boş xəritə yaradır.

## Dəst və məhdudiyyət

Rural Craft Terrain V2 pilotundan 14 əvvəlcədən hazırlanmış native atlas PNG-si olduğu kimi götürülüb; `assets/terrain.json` hər source TSJ-dən 16 künc maskası × 8 variantı çıxarır, seed/koordinatla deterministik seçir. Atlas PNG SHA256-ları həmin manifestdədir. Q40/Q42 görünüşü dəyişdirilməyib. Çay/quru zəmin, qum, torf, çınqıl, meşə, palçıq və ayrıca ot işıq variasiyaları var. Sonuncular fiziki kölgə deyil.

Göl/dəniz fırçası iç sudan dərinliyi, qıraq sudan dayazlığı, dəniz üçün GRASS ətrafındakı qumları vizual olaraq **hazır atlaslardan** seçir; istifadəçinin logical materialını dəyişmir. Uyğun atlası olmayan birləşmə üçün əvvəlcə bütün proposal yoxlanır; lazım olduqda yalnız qanuni hədəf küncləri boyanır, digər hədəflər saxlanılır və aydın xəbərdarlıq göstərilir. Qonşu materiallar gizli silinmir. İki material dəsti arasında otlu ara saxlanılır. Yalnız ot–torpaq–dərin çay ailəsinin 81 hazır künc kombinasiyası ayrıca üçmateriallı atlas kimi qoşulub; yol artıq çay sahilinə toxuna bilir. 324 tile, 4 variant, əvvəlki qarışıq və bütöv kənarları ilə piksel-dəqiq uyğunluq yoxlanıb. Digər üç və dörd materiallı kombinasiyalar dəstəklənmir.

Qaya relyefi/rampa, fiziki işıqlandırma, təsdiqlənmiş oyun collision və bütün materialların sərbəst qarışığı bu ilkin redaktora daxil deyil. İstəyə görə status sətrində dalğa işarəsi ilə su animasiyasının önizləməsini aç. Standart vəziyyət söndürülüb; yalnız aktivləşdirəndə animasiya şəkilləri yüklənir. Maksimum 512 görünən xana; uzaq zoom-da statik qalır, yaxınlaşdıranda yenidən işləyir. Fırça və digər redaktə zamanı hərəkət dayandırılır. Native PNG və Tiled ixracı statik oyuna hazır material xəritəsidir. Fərqli ölçülü idxal sprite-ləri native ölçüdə üst qat stamp kimi saxlanır; 32×32 terrain brush-dan ayrıdır.

## Test

`npm run test:painter` — bütün 14 Corner16 dəsti, deterministic selection, starter, göl, sea halo, uyğun olmayan keçid, logical neighbor qoruması, 81 triad maskası və road–river əlaqəsi, 150 random stroke, JSON roundtrip və stamp silgisində altdakı zəminin qorunması. `npm run build:painter` — statik çıxış. Əlavə sınaqlar: `node --test tests/premium-chunk-core.test.mjs tests/chunk-renderer.test.mjs tests/premium-fill.test.mjs tests/tiled-export.test.mjs`. Real Chromium üçün `scripts/check-premium-map-browser.mjs` və `scripts/check-premium-fill-browser.mjs` (Playwright/Chromium). Köhnə engine-in testləri ayrıca mövcuddur.
