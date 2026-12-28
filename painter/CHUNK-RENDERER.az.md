# Böyük xəritə üçün görünən sahə rendereri

`chunk-renderer.mjs` ayrıca Canvas 2D moduludur. Xəritə modeli, fırça və interfeys ona daxil deyil. Bir xana 32 native piksel, bir keş bloku 16×16 xana (512×512, maksimum 1 MiB RGBA). Görünən kətan ekranın ölçüsünə (DPR daxil) bağlıdır, xəritənin ölçüsünə yox. 32 MiB nominal RGBA LRU keşi var, yaxın 1 bloklu sərhəddən ən çox iki blok boş yer olduqda qabaqcadan hazırlanır. Brauzerin daxili GPU yaddaşı bu nominal hesabdan daha böyük ola bilər.

## Birləşdirmə müqaviləsi

```js
const renderer = createChunkRenderer({
  canvas,
  resolveCell: (state, x, y) => engine.resolve(cellColors(state,x,y),x,y,state.seed),
  drawTile: (ctx,q,x,y,w,h) => drawTile(ctx,q.atlas,q.tile,x,y,w,h),
  drawStamp: (ctx,stamp,state) => drawOneStamp(ctx,stamp,state),
  // Lazım olarsa stampBounds: (stamp,state)=>({x,y,width,height}).
});
renderer.setState(state).resize(viewportWidth,viewportHeight,devicePixelRatio).fit().render();
// paint nəticəsindən yalnız dəyişən təpələri ötür.
renderer.invalidateVertices(result.touched).render();
// Stamp, PNG və ya onların ardıcıllığı dəyişirsə:
renderer.invalidateStamps().render();
// Yeni state obyekti yaradıldıqda (undo/redo/import) keş təmizlənir.
renderer.setState(nextState).render();
```

`resolveCell` yerli dünya xana koordinatını alır, `drawTile` isə blok daxilində native piksel koordinatını; tile tam 32×32 sahəni örtməlidir. `drawStamp` dünya native piksel koordinatları ilə işləyir. Stamp-lar bloklar üzrə məkan indeksi ilə seçilir, ilkin massiv sırası qorunur, hər blokun çıxış sərhədinə kəsilir. Stamp dəyişikliklərindən sonra indeks `invalidateStamps()` ilə açıq şəkildə yenilənməlidir.

`setView({x,y,zoom})`: x/y dünya pikseli ilə görünən sahənin yuxarı sol nöqtəsidir; zoom CSS piksel/native piksel nisbətidir. `panBy(dx,dy)`, `zoomAt(zoom,x,y)` CSS pikseli; `screenToWorld` və `worldToScreen` qarşılıqlı çevirmədir. `resize(w,h,dpr)` CSS ölçüləri və DPR alır. `fit({maxZoom,padding,minZoom})` mərkəzləşdirir. UI qrid və kursoru eyni çevirmə ilə çəkməlidir. Eyni kamera və dəyişiklik yoxdursa `render()` yenidən tile çəkmir. Keşdəki çirkli bloklar yalnız dəyişən native xanalarını yenidən çəkir; keşdə olmayan blok lazım olduqda tam hazırlanır. Stamp qatı həmişə blok sərhədinə kəsilərək təmiz zəmin üzərində yenidən kompozit edilir. Fractional zoom-da ən yaxın qonşu və ortaq yuvarlaqlaşdırılmış blok sərhədləri istifadə olunur; 1×/2× tam piksel mövqelərində dəqiq raster ekvivalentliyi sınaqdan keçirilib.

`exportRegion({x,y,width,height})` dünya native piksellərində ayrıca canvas qaytarır. Region xəritənin daxilində olmalı, maksimum 4096×4096 və 64 MiB nominal RGBA olmalıdır. `exportFull()` eyni qaydanı tətbiq edir; böyük xəritədə region ixracından istifadə edilməlidir. Bu limit PNG sıxılma vaxtında brauzerin müvəqqəti yaddaşını ölçmür. İxrac görünən canvas-ı dəyişdirmir, keşdən asılı deyil. `getStats()` nominal raster yaddaşını və iş sayğaclarını verir.

## Yoxlama

- `node --test tests/chunk-renderer.test.mjs`: 6 test, 6 uğurlu.
- `PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs CHROMIUM_EXECUTABLE=/path/to/chromium node scripts/check-chunk-renderer-browser.mjs`: real atlas, kölgəli və üst-üstə stamp-lar, chunk sərhədi, 1× və 2× görünüş, göl dəyişiklikləri, stamp silinməsi, kəsilmiş və tam native ixrac müqayisəsi. 2,820,453 piksel RGBA ekvivalentliyi; 4 blok sərhədində təpə dəyişikliyi 1024 əvəzinə yalnız 16 tile çəkimi ilə eyni nəticəni verdi (64 dəfə az tile işi; FPS iddiası deyil); 256×256 məntiqi xəritədə 800×600 viewport 1,920,000 B; başlanğıc keş 6,291,456 B, pansız tam xəritə rasteri yaradılmadı; 20 pan sonrası 33,554,432 B və 38 eviction; nəhəng PNG rədd edilir.

Bu modulun testləri inteqrasiya edilmiş fırça UX və brauzer FPS göstəricisi deyil. Tətbiqə qoşulduqdan sonra bütöv sistem ayrıca yoxlanmalıdır. Xüsusilə bütün dünya çox aşağı zoom-da görünərsə ilk soyuq baxış çox blok tələb edir; sonrakı lokal düzəlişlər yalnız dirty blokları yeniləyir.

## Sıx import edilmiş stamp-ların inkremental yenilənməsi

Stamp çəkmə/silmə əvvəl bütün stamp index-i atır və hər dəfə bütün görünən chunk-ları yenidən çəkirdi. İndi ordered mutation-lar (`{stamp,added}`) orijinal stamp object reference ilə `invalidateStampChanges`-ə ötürülür; 64 native px spatial bucket index-də yalnız konkret node əlavə/silinir. Replacement əvvəlki node-u silib yenisini sona əlavə etməyi qoruyur. Yeni və köhnə bounds-ın native sahəsi, fractional zoom üçün ehtiyat margin ilə, toxunulan chunk daxilində birlikdə qeyd olunur. Render eyni bütün terrain chunk canvas-ını həmin device-pixel rectangle clip altında çəkir və yalnız clip sahəsinə toxunan stamp-ları əvvəlki stacking sırası ilə çəkir. Əlavə raster cache yoxdur. Yükləmə, undo/redo, gesture cancellation və import hələ `invalidateStamps()` ilə uyğun tam yenilənmə aparır.

256×256 map, 1440×900 headless Chromium, 50% zoom, 100 real pointer move; 8px synthetic transparent tile, 8192 görünən stamp stress:

- Replacement RAF p95 50.1→16.7ms, maximum 183.4→33.3ms, long task 31→0.
- Erase RAF p95 50.0→16.8ms, maximum 66.7→16.8ms, long task 36→0.
- Bütün 1024/4096/8192 dense/dispersed ssenarilərdə hər 100-event drag 61 stamp dəyişdi/sildi, bir undo ilə exact JSON bərpa, terrain vertices dəyişmədi.
- Müstəqil native raster browser oracle: 24 viewport/export checks, 13,711,996 exact pixels (fractional zoom, DPR 1/1.25/2, alpha overlaps, cross-chunk, off-screen and pan).
- 4096 dense replacement run-da bir 92ms long task qaldı; tam freeze-free və konkret istifadəçi cihazı FPS iddiası deyil. Browser pacing və CPU yükü təsir edir. Nəticə bir laboratoriya baseline/candidate run müqayisəsidir.

Təkrar: `node scripts/check-stamp-dirty-browser.mjs` və `node scripts/check-dense-stamps-browser.mjs [painter path] [report JSON path]`. Playwright/Chromium tələb olunur, `PLAYWRIGHT_MODULE` və `CHROMIUM_EXECUTABLE` override dəstəklənir. Ayrı timing slot-da aparılmalıdır.
