/** Registry-backed painter profiles. Existing project IDs route to the exact old assets. */
import {LEGACY_PACK_ID,makeResolver,MATERIALS} from './core.mjs';
export const TS04_PACK_ID='rural-craft-ts04-registry-v1';
export const profiles=Object.freeze({
 [LEGACY_PACK_ID]:{manifest:'assets/terrain.json',name:'Rural Craft V3 · əvvəlki'},
 [TS04_PACK_ID]:{manifest:'assets/ts04/terrain.json',name:'Rural Craft · yeni atlas',base:'assets/ts04/'}
});
const materialDefinitions=[
 ...MATERIALS.map(m=>({...m})),
 {id:'cobblestone',name:'Daş döşəmə',group:'Yollar və meydanlar'},
 {id:'flagstone',name:'İri daş döşəmə',group:'Yollar və meydanlar'},
 {id:'tilled-soil',name:'Şumlanmış torpaq',group:'Əkin sahəsi'},
 {id:'watered-soil',name:'Suvarılmış torpaq',group:'Əkin sahəsi',note:'Şumlanmış torpaq üzərində istifadə et.'},
 {id:'lake-shallow',name:'Dayaz göl / bataqlıq suyu',group:'Su və sahil'},
];
const pathGroups={'soil':'Yollar və meydanlar','gravel':'Yollar və meydanlar','shade':'İşıq variasiyası','sun':'İşıq variasiyası'};
/** Expose only actual atlas-backed material entries, keep aliases for old water brush. */
export function materialCatalogue(manifest){
 const pairs=manifest.atlases;
 return materialDefinitions.flatMap(m=>{
  const actual=m.id==='lake'?'lake-deep':m.id==='sea'?'sea-deep':m.id;
  const preferred=m.atlas&&pairs.find(a=>a.id===m.atlas);
  const a=preferred??pairs.find(a=>a.a===actual||a.b===actual);
  if(!a)return [];
  return [{...m,group:pathGroups[m.id]??m.group,atlas:a.id,mask:a.b===actual?15:0}];
 });
}
export function normalizeManifest(raw,id){
 if(!profiles[id])throw Error('Bu xəritənin tileset paketi hazırda dəstəklənmir.');
 if((raw.packId??LEGACY_PACK_ID)!==id)throw Error('Tileset paketi uyğun deyil.');
 if(id===LEGACY_PACK_ID)return raw;
 const base=profiles[id].base;
 const image=a=>({...a,image:base+a.image});
 return {...raw,materials:materialCatalogue(raw),atlases:raw.atlases.map(image),triads:(raw.triads??[]).map(image)};
}
export function packProfile(raw,id){const manifest=normalizeManifest(raw,id);return {manifest,engine:makeResolver(manifest),id};}
export const seasons=Object.freeze({'summer':'Yay','spring':'Yaz','autumn':'Payız','winter-light':'Az qar','winter-heavy':'Çox qar'});
export function seasonalProfile(base,registry,season){
 if(season==='summer')return {...base,season};
 if(base.id!==TS04_PACK_ID||!Object.hasOwn(seasons,season))throw Error('Bu paketdə mövsüm yoxdur.');
 const selected=registry?.seasons?.[season];
 if(!selected)throw Error('Mövsüm atlası yoxdur.');
 const unavailable=new Set(selected.unsupportedAtlasIds);
 const update=a=>{
  const entry=selected.atlasImages[a.id];
  if(unavailable.has(a.id)){if(entry)throw Error('Mövsüm registry ziddiyyəti');return a;}
  if(!entry)throw Error('Mövsüm atlası çatışmır: '+a.id);
  return {...a,image:profiles[base.id].base+entry.image,sha256:entry.sha256};
 };
 const manifest={...base.manifest,season,unavailableAtlasIds:[...unavailable],atlases:base.manifest.atlases.map(update),triads:base.manifest.triads.map(update)};
 const original=base.engine;
 const resolve=(colors,x,y,seed)=>{const q=original.resolve(colors,x,y,seed);return q&&!unavailable.has(q.atlas)?q:null;};
 return {...base,manifest,engine:{...original,resolve,supports:colors=>!!resolve(colors,0,0,0),season},season};
}
