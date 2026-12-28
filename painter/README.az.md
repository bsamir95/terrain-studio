# Rural Craft — sadə xəritə fırçası

Bu prototipdə bir kanvas və hazır 32×32 native tile atlasları var. Piksel generasiyası, ayrıca World/Atlas rejimi, düyünlər və müstəqil preview yoxdur.

## İstifadə

- `npm start` — sadə xəritə redaktoru (localhost:4174); `PORT=4198 npm start` ilə portu dəyişmək olar.
- `npm run build:painter` — server tələb etməyən statik `dist/` qovluğu.
- `npm run start:legacy` — əvvəlki engine/rejimləri ayrıca saxlayır. Əvvəlki mənbə dəyişməyib.
- Birbaşa material seç, fırçanın enini 1–5 təyin et, kanvasda bas və sürüşdür. Silgi, geri/irəli al, zoom və istəyə görə xana şəbəkəsi.
- Aç/Saxla: logical material küncləri, seed və idxal edilmiş öz PNG tileset-ləri ilə round-trip layihə JSON-u.
- PNG ixrac: native xəritə ölçüsü, zoom yalnız ekran üçündür.
- Öz tilesetin: 8–128px ölçü, 2048×2048-dən böyük olmayan PNG; ölçü atlası tam bölməli, maksimum 256 tile/sheet. Maksimum 8 sheet. Seçilmiş tile native ölçüdə, şəffaflıqla, öz ölçüsünün şəbəkəsinə uyğun yerləşdirilir. Silgi stamp üzərində başlayırsa, bütöv drag yalnız yerləşdirilmiş stamp-ları silir; altdakı zəmin toxunulmaz qalır. Silgi boş zəmin üzərində başlayırsa, həmin drag yalnız zəmini silir. Metadata olmadığı üçün əl ilə stamp edilir; avtomatik tile generasiyası deyil.
- Başlanğıc Nümunə kənd — real atlaslardan çəkilmiş redaktə edilən material vəziyyəti. Yeni düyməsi boş xəritə yaradır.

## Dəst və məhdudiyyət

Rural Craft Terrain V2 pilotundan 14 əvvəlcədən hazırlanmış native atlas PNG-si olduğu kimi götürülüb; `assets/terrain.json` hər source TSJ-dən 16 künc maskası × 8 variantı çıxarır, seed/koordinatla deterministik seçir. Atlas PNG SHA256-ları həmin manifestdədir. Q40/Q42 görünüşü dəyişdirilməyib. Çay/quru zəmin, qum, torf, çınqıl, meşə, palçıq və ayrıca ot işıq variasiyaları var. Sonuncular fiziki kölgə deyil.

Göl/dəniz fırçası iç sudan dərinliyi, qıraq sudan dayazlığı, dəniz üçün GRASS ətrafındakı qumları vizual olaraq **hazır atlaslardan** seçir; istifadəçinin logical materialını dəyişmir. Uyğun atlası olmayan birləşmə üçün əvvəlcə bütün proposal yoxlanır; lazım olduqda yalnız qanuni hədəf küncləri boyanır, digər hədəflər saxlanılır və aydın xəbərdarlıq göstərilir. Qonşu materiallar gizli silinmir. İki material dəsti arasında otlu ara saxlanılır. Yalnız ot–torpaq–dərin çay ailəsinin 81 hazır künc kombinasiyası ayrıca üçmateriallı atlas kimi qoşulub; yol artıq çay sahilinə toxuna bilir. 324 tile, 4 variant, əvvəlki qarışıq və bütöv kənarları ilə piksel-dəqiq uyğunluq yoxlanıb. Digər üç və dörd materiallı kombinasiyalar dəstəklənmir.

Qaya relyefi/rampa, fiziki işıqlandırma, təsdiqlənmiş oyun collision və bütün materialların sərbəst qarışığı bu ilkin redaktora daxil deyil. Hazır ayrı animasiya paketi saxlanıb, bu ilk statik redaktorda hələ animasiya yoxdur. Fərqli ölçülü idxal sprite-ləri native ölçüdə üst qat stamp kimi saxlanır; 32×32 terrain brush-dan ayrıdır.

## Test

`npm run test:painter` — bütün 14 Corner16 dəsti, deterministic selection, starter, göl, sea halo, uyğun olmayan keçid, logical neighbor qoruması, 81 triad maskası və road–river əlaqəsi, 150 random stroke, JSON roundtrip və stamp silgisində altdakı zəminin qorunması. `npm run build:painter` — statik çıxış. Köhnə engine-in testləri ayrıca mövcuddur.
