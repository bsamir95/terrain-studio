# TS04 — Rural Craft tileset inteqrasiyası (namizəd)

Baza: yerli Windows-dan doğrulanmış 8c676425b71bdad78167bc141aef5371037efc87 (public tracking/main nüsxəsi, live remote təsdiqi deyil). Branch work/ts04-atlas-integration; public push, main merge və Vercel yayımı edilməyib.

## İstifadəçi axını
- Xəritə redaktorunun mövcud əsas ekranı saxlanıb. Yeni açılışda 18 material düyməsi: zəmin, yol və meydan, su/sahil, işıq presetləri və əkin. URL query pack=legacy orijinal V3 nümunəsini açır.
- Smart brush: Corner16 və dörd konkret triad. 27 real atlas (23 pair, 4 triad), 4496 seçim yuvası — unikal dizayn sayı deyil. Native 32px Q42 PNG-lər dəyişdirilməyib. Koordinat+seed variant qaydası sabitdir. Uyğun olmayan material qovşağı dəyişmədən qalır; status xana və materialları göstərir. Göl/dəniz əvvəlki avtomatik dərinlik qaydası ilə, ayrıca **dayaz göl/bataqlıq suyu** isə çınqıl, palçıq, torf ilə konkret keçidlər üçündür.
- JSON köhnə V1/V2 ilə uyğunluq saxlayır. V3 faylı açıldıqda dəqiq əvvəlki atlas yüklənir. Yeni xəritə dialogunda paket seçilə bilər. Pack/fəsil dəyişəndə yeni renderer indeksi atomik qurulur, əvvəlki redaktə tarixçəsi sıfırlanır; əvvəlcə lazım gəlsə JSON saxla.
- Fəsil: yay daxil 5 seçim. Dörd digər fəsil 24 atlas dəstinə uyğundur. İri daş, rocky shore və onların xüsusi qovşağı üçün həmin fəsildə material yoxdur; uyğun olmayan xəritədə mövsüm dəyişikliyi bütövlükdə rədd edilir. Yay artı ilə gizli əvəz edilmə yoxdur. Dekor stamp-lar istifadəçinin seçdiyi PNG rəngində qalır; mövsümə görə avtomatik dəyişmir.
- Hazır detallar: 15 ayrı 32px sheet (ot, meşə kənarı, yol connector formaları, bataqlıq, daş keçid, mövsüm dekoru). İstifadəçi istədiyi sheet-i seçib əlavə edir; portativ JSON daxilində orijinal PNG saxlanır. Bunlar manual stamp-lardır, avtomatik bütün istiqamətli yol/retaining wall deyil. Öz PNG gətirmə yolu əvvəlki kimi saxlanıb.
- Əvvəlki 6 yay su animasiyası native, hash-uyğun vizual önizləmə olaraq qorunur. Digər fəsillərdə deaktivdir. Yeni istiqamətli, bataqlıq, şəlalə klipləri registry-də mənbə kimi mövcuddur, hələ canlı animasiya UI-si deyil. 512 görünən animasiya xanası və əvvəlki pause/resource limit qorunub.
- PNG ixrac: bütün xəritə 4096×4096 daxilində, böyük xəritədə görünən region. Tiled ZIP bütün məntiqi xəritəni və stamp-ları ixrac edir. Yeni registry-də GID sıra və boşluqlar dəyişmir; fəsildə təqdim olunmayan atlaslar Tiled ZIP-ə daxil edilmir. Tiled-in özündə universal multi-atlas smart brush iddia edilmir.

## Texniki mənbə
- painter/assets/ts04/terrain.json və original PNG/TSJ; 4496 sabit GID.
- registry.json / registry-proof.json mənbə auditidir, mövsüm/optional art girişlərini də göstərir. app-registry.json yüngül UI üçün; seçilmiş mövsümün şəkilləri tənbəl yüklənir, bütün 5 dəst aktiv renderer-də saxlanmır.
- Native stamp-lar JSON dataURI kimi əvvəlki portativ import formatından istifadə edir. Layihə limiti 8 sheet, maksimum 8192 stamp qorunub.
- Base V3-ün exact PNG, variant və save yolu qorunur. TS04 yeni pack ID rural-craft-ts04-registry-v1.
- tests/ts04-profile.test.mjs: paketin bütün atlas hash/GID-ləri, 18 material, konkret pair/triad, no mutation guard, incremental cache, fill/undo, JSON və mövsüm/Tiled yoxlamaları.

## Hələ tamamlanmayıb
Hündürlük artı üçün ayrıca native rectangular height-layer texniki modulu və Tiled parity yoxlanıb, amma Terrain Studio daxilində hündürlük fırçası, relief placement, overhang depth/occlusion və undo/runtime inteqrasiyası yoxdur. Mağara, rampa, pilləkən və şəlalənin renderer/depth işi ayrıca mərhələ tələb edir. Yeni directional su animasiyası, bütün mövsümlərdə TS03 rocky/flagstone və stamp-ların avtomatik mövsüm dəyişməsi tamamlanmayıb. App hazır xəritə çəkmək üçündür, generator deyil.
