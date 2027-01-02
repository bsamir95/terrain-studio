# Terrain Studio

**2D pixel-art xəritələri hazırlamaq üçün müstəqil redaktor.**

[English](README.md) · [TS04 inteqrasiya qeydləri](docs/ts04/INTEGRATION.az.md) · [Texniki təlimat](painter/README.az.md)

Terrain Studio inkişaf mərhələsində olan işlək xəritə redaktorudur. Material seç, native tile-larla xəritə çək, hazır dekorlardan istifadə et və ya öz PNG atlasını gətir, redaktə olunan layihəni saxla, PNG/Tiled formatında ixrac et. Rural Craft iş sahəsi vahid 32×32 piksel şəbəkəsi və Q42 palitrasına əsaslanır. API açarı və bulud hesabı tələb edilmir.

![TS04 xəritə redaktorunun real görünüşü, material palitrası və keçidlər](docs/screenshots/ts04-feature-ui.png)

*Bu, real Chromium tətbiqindən ekran görüntüsüdür; maket və ya yaradılmış şəkil deyil.*

## TS04-də işlək funksiyalar

| Bölmə | Hazır imkanlar |
| --- | --- |
| Zəmin | 18 çəkilə bilən material; 27 hazırlanmış atlas (23 Corner16, 4 konkret üçmateriallı atlas); 4 496 tile seçim yuvası. Bu, unikal dizayn sayı deyil. Deterministik native variasiyalar. |
| Materiallar | Ot, meşə torpağı, palçıq, torf, torpaq yol, çınqıl, daş döşəmələr, quru və suvarılmış əkin torpağı, çay, dayaz çay, göl, dayaz bataqlıq suyu, qum, dəniz, günəşli və kölgəli ot. |
| Ağıllı fırça | Torpaq–daş meydan, əkin–suvarılmış torpaq, çınqıl–dayaz göl və ot–torpaq–çay üçün real keçidlər. Dəstəklənməyən keçid xəritə məlumatını pozmur və izahlı xəbərdarlıq göstərir. |
| Redaktə | Fırça, silgi, bitişik sahənin doldurulması, material götürmə, geri/irəli al, şəbəkə, yaxınlaşdırma və xəritədə gəzmə. |
| Fəsillər | Yay, yaz, payız, az qar, çox qar. Seçilmiş fəsil atlası ehtiyac olduqda yüklənir; üç yeni qayalı sahil/iri daş atlasının digər fəsilləri hələ yoxdur. Uyğunsuz xəritədə fəsil bütövlükdə dəyişmir. |
| Dekor | Ot, meşə kənarı, yol formaları, bataqlıq bitkiləri, keçid daşları və fəsil detalları üçün 15 hazır 32px atlas; müstəqil yerləşdirilən və redaktə olunan tile-lar. |
| Öz artwork-un | Layihə başına səkkizədək PNG atlas (hazır atlaslar daxil), 8–128px native tile; alt zəmini dəyişdirmədən dekor yerləşdirmə və silmə. |
| Böyük xəritə | Hər ox üzrə 8–128 xana tövsiyə olunur; 256×256 eksperimental maksimumdur. Görünən sahə hissələrə bölünür, dəyişən yerlər yenilənir. |
| Su | Altı uyğun yay su animasiyası ailəsi; redaktə zamanı dayanır, statik ixracı dəyişmir. |
| İxrac | Redaktə olunan JSON, native PNG, sabit atlas GID-ləri və obyekt ardıcıllığı ilə Tiled TMJ/TSJ/PNG ZIP. |
| Uyğunluq | Əvvəlki V3 layihəsi avtomatik öz orijinal atlası ilə açılır. Əvvəlki redaktorun PNG-si və bütün Tiled ZIP-i bayt səviyyəsində eynidir. |

### Fəsillər və dekor

![Çox qar fəsli aktiv olan real Terrain Studio xəritəsi](docs/screenshots/season-winter-heavy-ui.png)

![Hazır bataqlıq dekoru yerləşdirilmiş real xəritə və tile seçimi](docs/screenshots/builtin-stamped-ui.png)

Fəsil dəyişərkən uyğun torpaq artwork-u dəyişir, məntiqi xəritə və toxum eyni qalır. Artıq yerləşdirilmiş dekorlar seçildiyi PNG rəngində qalır; avtomatik mövsüm rənglənməsi yoxdur. Hazır detal atlasları əl ilə yerləşdirilən tile-lardır, universal yol və ya meşə divarı generatoru deyil.

## Lokal işə salmaq

**Node.js 24 və ya daha yeni versiya**, npm və Git lazımdır. Aktiv xəritə redaktoru əlavə npm runtime asılılıqları və legacy engine quraşdırılması tələb etmir.

Bu TS04 branch-ini endirmək üçün:

~~~bash
git clone --branch work/ts04-atlas-integration https://github.com/bsamir95/terrain-studio.git
cd terrain-studio
npm start
~~~

[http://127.0.0.1:4174/](http://127.0.0.1:4174/) ünvanını aç. Windows PowerShell-də portu dəyişmək üçün:

~~~powershell
$env:PORT = '4198'
npm start
~~~

Statik build:

~~~bash
npm run build:painter
~~~

Yaranan **dist/** qovluğunu HTTP serveri ilə aç. HTML faylını birbaşa fayl sistemindən açma.

## İlk xəritəni yarat

1. Nümunə xəritəni aç və ya **Yeni** düyməsi ilə boş sahə yarat. Yeni Rural Craft və əvvəlki V3 profilindən birini seç.
2. Materialı və fırça enini (1–5) seç, xəritəni çək. Silgi və sahə doldurmasını istifadə et. Rədd edilən keçid mövcud xəritə məlumatını pozmur.
3. **Fəsil** seçimi ilə uyğun torpaq artwork-unu dəyiş. Profil/fəsil dəyişəndə redaktə tarixçəsi sıfırlandığından əvvəlcə JSON-u saxla.
4. **Hazır detallar** bölməsindən atlas əlavə et və ya **Öz tilesetin** vasitəsilə PNG atlas gətir. Ayrı tile-ları seçib yerləşdir.
5. **Saxla** ilə redaktə olunan JSON-u, **Aç** ilə həmin layihəni geri gətir; **İxrac** ilə PNG və ya Tiled ZIP endir.

Native PNG həddi 4096×4096-dır. Böyük xəritələrdə koordinatları göstərilən görünən hissə ixrac edilir; Tiled ZIP bütün məntiqi xəritəni əhatə edir. ZIP-i aç, **map.tmj** faylını Tiled-də aç və qonşu **tilesets/** qovluğunu saxla. Sonradan Terrain Studio-da redaktə üçün JSON ayrıca lazımdır.

| Qısayol | İş |
| --- | --- |
| B / E / F | Fırça / silgi / doldurma |
| Shift + klik | Doldur |
| Alt + klik | Alt materialı götür |
| Space + sürüklə / orta siçan | Xəritədə gəz |
| Siçan təkəri | Kursor ətrafında yaxınlaşdır |
| G | Xana şəbəkəsi |
| Ctrl + Z / Ctrl + Y | Geri / irəli al |

Mobil emulyasiyada iki barmaqla pan və zoom dəstəklənir. Fiziki mobil cihaz ayrıca sınaqdan keçirilməyib.

## Su önizləməsi

Aşağı sağdakı dalğa düyməsi altı uyğun yay su animasiyası ailəsini aktivləşdirir. Resurslar yalnız istək olduqda yüklənir, maksimum 512 görünən xana animasiya olunur, redaktə vaxtı dayanır. Dəstəklənməyən fəsillərdə düymə deaktivdir. PNG və Tiled ixracı statik qalır.

[Əvvəlki real su önizləməsi](docs/screenshots/water-preview.png) · [İxrac seçimləri](docs/screenshots/export-dialog.png)

## Sınaq nəticələri

| Yoxlama | Müşahidə edilmiş nəticə |
| --- | --- |
| Tam pinned Node.js test dəsti | **73/73 uğurlu**, 0 xəta |
| Müstəqil real Chromium GUI sınağı | **25/25 ssenari + 5/5 fəsil nəzarəti təsdiqi**, 0 HTTP/səhifə xətası |
| Native Tiled yoxlaması | **12 real Tiled rasteri** ixrac PNG-si ilə piksel-dəqiq eyni; 7 532 Wang qonşu keçidi yoxlanıb |
| Performans | **33 brauzer performans yoxlaması** uğurlu. Sınaq edilən 8192×8192 məntiqi xəritədə daş döşəmə fırçası p95/maks. 16.7/16.8 ms, bataqlıq fırçası 16.8/50.1 ms. Nəticə konkret cihaz və ssenariyə aiddir. |
| Fəsil keçidinin optimallaşdırılması | 15 əvvəl / 15 sonra real brauzer sınağında uzun əməliyyatların sayı **22-dən 5-ə**, ümumi müddəti 2 144-dən 312 ms-ə, ən uzunu 166-dan 80 ms-ə düşüb. Piksel nəticəsi eyni qalıb. Bu, yaxşılaşmadır; bütün hallarda sıfır donma və ya yüksək FPS zəmanəti deyil. |
| Statik build | Uğurlu |

Nəticələr avtomatlaşdırılmış funksional və performans sübutlarıdır; real insan sınağı deyil. Ekran şəkilləri faktiki tətbiqdən çəkilib.

Fokus testləri:

~~~bash
npm run test:painter
node --test tests/ts04-profile.test.mjs tests/premium-chunk-core.test.mjs tests/chunk-renderer.test.mjs tests/premium-fill.test.mjs tests/tiled-export.test.mjs tests/water-motion.test.mjs
npm run build:painter
~~~

Tam test dəsti **engine-lock.json**-da göstərilən dəqiq [SpriteForge](https://github.com/bsamir95/spriteforge) SDK reviziyasından istifadə edir. Bu asılılığı hazırlamaq və yoxlamaq üçün **npm run setup**, sonra **npm test** işlət. Əvvəlki World və Material Atlas rejimləri **npm run start:legacy** ilə açılır. [Arxiv sənədi](docs/legacy-world-atlas.md), [chunk-renderer](painter/CHUNK-RENDERER.az.md) və [water-motion](painter/WATER-MOTION.az.md) müqavilələri qorunur.

## Mövcud məhdudiyyətlər

- Terrain Studio inkişaf mərhələsində olan xəritə redaktorudur; oyun mühərriki və ya AI asset generatoru deyil.
- Sərbəst üç və dörd materiallı kəsişmələr dəstəklənmir. Fırça yalnız hazırlanmış, yoxlanmış keçidlərdən istifadə edir.
- Ayrıca native düzbucaqlı hündürlük qatı modulu Tiled ilə sınaqdan keçib, amma **canlı relyef fırçası**, dərinlik/örtülmə redaktəsi, yamaclar, mağara və şəlalə yerləşdirilməsi aktiv redaktora qoşulmayıb.
- Genişləndirilmiş 24 istiqamətli/bataqlıq/şəlalə mənbəli animasiya qeydi registry-dədir; hazırkı redaktorda yalnız əvvəlki altı yay su ailəsinin önizləməsi aktivdir.
- TS03 qayalı sahil və iri daşın digər fəsilləri hələ hazır deyil; dekor fəsilləri əl ilə seçilir.
- Avtomatik collision/nav və Tiled-dən redaktora geri import yoxdur. JSON redaktə olunan əsas mənbədir.
- 256 xana eksperimental maksimumdur; brauzer nəticələri hər kompüterdə eyni sürəti təmin etmir.
- Repozitoriya redaktorun işləməsi üçün istifadə olunan və növbəti mərhələyə hazırlanmış atlas/registry mənbələrini ehtiva edir. Müstəqil companion asset paketləri burada ayrıca lisenziyalı məhsullar kimi təqdim edilmir. Bu README əlavə açıq mənbə və ya asset yayım lisenziyası vermir.

## Qovluqlar

- **painter/** — aktiv redaktor, terrain registry/resolver, viewport renderer, su önizləməsi və Tiled ixracı.
- **painter/assets/ts04/** — native atlas registry, fəsil artwork-u və əlavə detal mənbələri.
- **painter/assets/** — əvvəlki V3 atlası və su önizləməsi, uyğunluq üçün qorunur.
- **public/**, **engine.mjs**, **native-atlas.mjs** — qorunan əvvəlki eksperimental rejimlər.
- **tests/**, **scripts/** — sınaqlar və build.
- **docs/** — inteqrasiya təlimatları və real ekran şəkilləri.
