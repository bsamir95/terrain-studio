# Könüllü su animasiyası (inteqrasiya edilməyib)
6 V2 müəllif atlasının ilkin 128 tile hissəsi statik V4 atlasları ilə RGBA səviyyəsində eynidir. Hər animasiya səkkiz kadrdır; çay 120ms, göl 170ms, dəniz 150ms. Üçmateriallı atlas üçün uyğun kadr yoxdur; statik saxlanılır.

Bu modul render-only seçicidir. App və chunk renderer dəyişdirilməyib; import/PNG/JSON/export static baza olaraq qalır. İnteqrasiya zamanı:
1. Default söndürülmüş olsun. Yalnız açıldıqda manifest və PNG-ləri yüklə (yalnız 6 atlas). Decode və yaddaş limitlərini UX ölç; pozulma olarsa default statik saxla.
2. Render-only hook-u terrain-dən sonra və stamp overlay-dən əvvəl işə sal. Alternativ: çunk renderer daxilində statik cache-i dəyişdirmədən seçilən görünən cell-in animasiya tile-ını eyni native rect-ə çək və yalnız həmin rect-də z-order üzrə stamp-ı təkrar çək. PNG export callback-ı dəyişdirmə.
3. Mövcud görünüşün tile descriptor cache-indən yalnız görünən, animasiyalı namizədlər al; planVisibleUpdates([{x,y,tile:{atlas,tile}},...], previousMs, nextMs) çağır. 512 namizəddən artıq olduqda heç bir qismən yeniləmə etmə: static render-ə qayıt; animasiya toggle aktiv qalsa da böyük fit görünüşündə pause göstər. Fırça işləyərkən animation pause uyğun ola bilər. setView/pan/zoom/material brush zamanı normal render, visible snapshot yenilənməsi; əvvəlki snapshot üzrə stale update etmə. Aktivləşdirmə və deaktivləşdirmə üçün əvvəlki/növbəti vaxt null = static. Frame tile sheet sütunları 16; native 32x32.
4. Canvas pixel alignment eyni olmalı; export static olmasına ayrıca test lazımdır. Yalnız phase dəyişəndə repaint; RAF ilə hər frame redraw etmə, interval və phase sərhədini planla.
5. 512 limit hələ browser ölçməsinə əsaslanmır, konservativ ilkin ceiling-dir. Tam viewport integration (brush + animated stamps + fit) benchmark olmadan production toggle açılmamalıdır.

Hazır V2 TSJ/PNG mənbələri dəyişdirilmədən daxil edilib. Ümumi su axını simulyasiyası deyil; lokal su parıltıları.
