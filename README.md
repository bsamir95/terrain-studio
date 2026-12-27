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
