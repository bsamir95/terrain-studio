// Project-type checks are UI guidance only; the pinned engine still validates
// every imported document before replacing the current map.
export function projectImportIssue(d,workspace){
 const schema=d?.schema
 if(workspace==='atlas'&&(schema==='terrain-studio.map.v1'||Array.isArray(d?.elevation?.heights)))return 'Bu World (relyef + əyri su/cığır) layihəsidir. “World · relyef” bölməsinə keçib JSON açın. Cari Material Atlas xəritəsi qorundu.'
 if(workspace==='world'&&typeof schema==='string'&&schema.startsWith('terrain-studio.atlas.'))return 'Bu Material Atlas (32px tilemap) layihəsidir. “Material Atlas · tilemap” bölməsinə keçib JSON açın. Cari World xəritəsi qorundu.'
 if(schema==='terrain-studio.tilemap.v1'||d?.type==='map')return 'Bu oyun mühərriki üçün tilemap ixracıdır. Terrain Studio-da ZIP-dəki terrain-source.json faylını Material Atlas bölməsində açın; ixracın placement manifesti redaktə resepti deyil.'
 return null
}
export function atlasError(message){
 const m=String(message)
 if(/grass buffer/i.test(m))return 'Su ilə torpaq arasında diaqonal daxil olmaqla bir xana ot saxlayın. Torpaq sahili üçün əvvəl “Torpaq sahilini aktiv et”, sonra bütöv sahil fırçasını seçin.'
 if(/mixed water perimeter|mixed substrate|share.*perimeter/i.test(m)){const c=m.match(/\(\d+,\d+\)/g)??[];return (c.length>=3?'Hövzə '+c[0]+', ot '+c[1]+', torpaq '+c[2]+'. ':'')+'Bir su hövzəsinin bütün sahili eyni material olmalıdır. “Ot sahili” və ya “Torpaq sahili” seçib su xanasına klikləyin; bütün sahil bir dəfəyə dəyişir.'}
 if(/touches the map edge/i.test(m)){const c=m.match(/\(\d+,\d+\)/g)??[];return (c.length>=2?'Hövzə '+c[0]+', kənar '+c[1]+'. ':'')+'Torpaq sahilli su xəritənin kənarına toxunmamalıdır. Su xanasını içəri çəkin və bir xana quru sahil saxlayın, ya da ot sahili seçin.'}
 if(/edges differ|incompatible edges/i.test(m))return 'PNG-nin qarşı-qarşıya kənarları uyğun gəlmir. Native kənarları düzəldin, ya da əvvəl “Kənar təmiri (opt-in)” və “Yoxla və tətbiq et” seçin, sonra PNG-ni yenidən əlavə edin.'
 if(/seam|unsatisfied joins|role or atlas/i.test(m))return 'Material keçidinin kənar/künc pikselləri uyğun gəlmir. Rolun sərhəd piksellərini dəyişmədən içini redaktə edin və ya avtomatik rolu bərpa edin. Əvvəlki xəritə qorundu.'
 if(/32×32|32x32|PNG size|opaque PNG|must be fully opaque/i.test(m))return 'Mənbə dəqiq 32×32 native, tam örtülü (şəffaf olmayan) PNG olmalıdır. Ölçünü və şəffaflığı yoxlayın.'
 if(/palette exceeds|outside.*palette/i.test(m))return 'Mənbələrin vahid palitrası ən çox 64 rəng olmalıdır. PNG palitrasını yoxlayın; heç bir rəng avtomatik dəyişdirilmir.'
 if(/unknown.*role|duplicate role/i.test(m))return 'Bu kənar/künc rolu mövcud deyil və ya təkrarlanıb. Uyğun canonical rolu seçin.'
 if(/grid must be/i.test(m))return 'Material Atlas xəritəsi hər ox üzrə 4–64 xana olmalıdır.'
 if(/document or engine version/i.test(m))return 'Bu fayl uyğun Material Atlas redaktə resepti deyil və ya mühərrik versiyası fərqlidir. terrain-source.json və uyğun versiyanı yoxlayın.'
 return m
}
