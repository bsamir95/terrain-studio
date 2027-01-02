/**
 * Portable finite Tiled map export, with exact source atlas IDs and imported stamp order.
 * UI contract: settleEndedStroke(); const files=await buildTiledFiles(state,engine,manifest);
 * download(new Blob([encodeStoreZip(files)], {type:'application/zip'}), 'rural-craft-tiled.zip');
 * Keep the existing editable project JSON save; Tiled export is game data, not a source-project roundtrip.
 * Caller should disable the action during export and surface errors; do not mutate state until export completes.
 * Paths: map.tmj + sibling tilesets/*.tsj + original PNGs. ZIP store mode (no compression), 96 MiB limit.
 * Format reference: https://doc.mapeditor.org/en/stable/reference/json-map-format/
 * Corner order reference: https://doc.mapeditor.org/en/stable/reference/tmx-map-format/
 * Tiled application itself is not installed/tested. Node GID/Wang/CRC checks and independent Pillow byte proof:
 * TILED_TEST_ARTIFACTS=/tmp/tiled-check node --test tests/tiled-export.test.mjs
 * python tests/verify-tiled-native.py /tmp/tiled-check
 */
import {TILE,MAX_MAP,LEGACY_PACK_ID,cellColors} from './core.mjs';
const enc=new TextEncoder(),MAX_BYTES=96*1024*1024;
const pngSig=[137,80,78,71,13,10,26,10];
const json=value=>enc.encode(JSON.stringify(value,null,2)+'\n');
const validId=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(id);
const asBytes=value=>value instanceof Uint8Array?value:new Uint8Array(value);
function pngSize(value){const b=asBytes(value);if(b.length<33||!pngSig.every((n,i)=>b[i]===n)||String.fromCharCode(...b.slice(12,16))!=='IHDR')throw Error('PNG imzası və başlığı düzgün deyil.');const d=new DataView(b.buffer,b.byteOffset,b.byteLength);const width=d.getUint32(16),height=d.getUint32(20);if(width<1||height<1||d.getUint32(8)!==13)throw Error('PNG ölçüsü yanlışdır.');return {width,height};}
async function defaultAsset(path){const res=await fetch(path);if(!res.ok)throw Error('Atlas oxunmadı: '+path);return new Uint8Array(await res.arrayBuffer());}
function defaultImported(sheet){const u=sheet.url;if(typeof u!=='string'||!u.startsWith('data:image/png;base64,'))throw Error('Yalnız layihədəki PNG tileset dəstəklənir.');return Uint8Array.from(atob(u.slice(22)),c=>c.charCodeAt(0));}
// Decorative Wang UI swatches (not raster palette and not changes to atlas pixels).
const swatches=['#83a85a','#a77b54','#7e8b91','#6299c0'];
function wangSet(a,count){
 const pair=Array.isArray(a.masks),names=pair?[a.a,a.b]:a.materials;
 if(!Array.isArray(names)||names.length!==(pair?2:3)||new Set(names).size!==names.length)throw Error('Wang materialları yanlışdır.');
 const combinations=pair?a.masks.map((tiles,mask)=>({tiles,colors:[0,1,2,3].map(bit=>(mask>>bit)&1)})):Object.entries(a.keys??{}).map(([k,tiles])=>({tiles,colors:[...k].map(Number)}));
 if(combinations.length!==(pair?16:81))throw Error('Wang maskları natamamdır.');
 const codes=new Set(),wangtiles=[],tileIds=new Set(),represent=Array(names.length).fill(-1);
 for(const {tiles,colors} of combinations){if(colors.length!==4||colors.some(c=>!Number.isInteger(c)||c<0||c>=names.length)||codes.has(colors.join(''))||!Array.isArray(tiles)||!tiles.length)throw Error('Wang kombinasiyası yanlışdır.');codes.add(colors.join(''));
  // Core corner order: TL,TR,BR,BL. Tiled: top,TR,right,BR,bottom,BL,left,TL.
  const [tl,tr,br,bl]=colors.map(n=>n+1);
  for(const tileid of tiles){if(!Number.isInteger(tileid)||tileid<0||tileid>=count||tileIds.has(tileid))throw Error('Wang tile ID yanlışdır.');tileIds.add(tileid);wangtiles.push({tileid,wangid:[0,tr,0,br,0,bl,0,tl]});}
  if(colors.every(c=>c===colors[0]))represent[colors[0]]=tiles[0];
 }
 return {name:names.join(' / '),type:'corner',tile:-1,colors:names.map((name,i)=>({name,color:swatches[i],tile:represent[i],probability:1})),wangtiles:wangtiles.sort((a,b)=>a.tileid-b.tileid)};
}
function tsj({name,image,size,width,height,wangsets=[]}){return {type:'tileset',version:'1.10',tiledversion:'1.10.2',name,tilewidth:size,tileheight:size,tilecount:width/size*(height/size),columns:width/size,image,imagewidth:width,imageheight:height,margin:0,spacing:0,objectalignment:'bottomleft',...(wangsets.length?{wangsets}:{})};}
export async function buildTiledFiles(state,engine,manifest,{readAsset=defaultAsset,readImported=defaultImported,maxBytes=MAX_BYTES}={}){
 if(!Number.isInteger(state?.w)||!Number.isInteger(state?.h)||state.w<8||state.h<8||state.w>MAX_MAP||state.h>MAX_MAP||state.vertices?.length!==(state.w+1)*(state.h+1))throw Error('Xəritə ölçüsü yanlışdır.');
 if((state.packId??LEGACY_PACK_ID)!==(engine.packId??LEGACY_PACK_ID)||(manifest.packId??LEGACY_PACK_ID)!==(engine.packId??LEGACY_PACK_ID))throw Error('Tileset paketi uyğun deyil.');
 if(manifest.tileSize!==TILE||!Number.isSafeInteger(maxBytes)||maxBytes<1||maxBytes>MAX_BYTES)throw Error('İxrac həddi yanlışdır.');
 const files=new Map(),sets=[],atlasGids=new Map(),stampGids=new Map();let total=0,firstgid=1;
 const add=(name,b)=>{const bytes=asBytes(b);if(files.has(name)||total+bytes.length>maxBytes)throw Error('Tiled paketi yaddaş həddini keçir.');total+=bytes.length;files.set(name,bytes);};
 function tileset(stem,bytes,descriptor){const {tilecount}=descriptor;if(!Number.isSafeInteger(tilecount)||tilecount<1||firstgid+tilecount>=0x10000000)throw Error('Tile sayı yanlışdır.');add('tilesets/'+stem+'.png',bytes);add('tilesets/'+stem+'.tsj',json(descriptor));sets.push({firstgid,source:'tilesets/'+stem+'.tsj'});const result={firstgid,tilecount};firstgid+=tilecount;return result;}
 const atlases=[...manifest.atlases,...(manifest.triads??[])];
 // New authored bundles pin GIDs, including interleaved triads. Legacy order remains exact.
 const fixed=atlases.some(a=>a.firstgid!==undefined);
 if(fixed){if(atlases.some(a=>!Number.isInteger(a.firstgid)||a.firstgid<1))throw Error('Atlas GID registry natamamdır.');atlases.sort((a,b)=>a.firstgid-b.firstgid);}
 for(const [i,a] of atlases.entries()){
  if(fixed&&a.firstgid!==firstgid)throw Error('Atlas GID registry uyğun deyil.');
  if(manifest.unavailableAtlasIds?.includes(a.id)){if(!fixed||!Number.isInteger(a.tileCount)||a.tileCount<1)throw Error('Mövsüm GID registry uyğun deyil.');firstgid+=a.tileCount;continue;}
  if(!validId(a.id)||atlasGids.has(a.id)||!engine.byId.has(a.id)||typeof a.image!=='string')throw Error('Atlas ID yanlışdır.');
  const bytes=asBytes(await readAsset(a.image)),{width,height}=pngSize(bytes);if(width%TILE||height%TILE||width/TILE!==a.columns||(a.tileCount!==undefined&&a.tileCount!==width/TILE*(height/TILE)))throw Error('Atlas raster ölçüsü yanlışdır.');
  const stem='terrain-'+String(i+1).padStart(2,'0')+'-'+a.id,wangsets=[wangSet(a,width/TILE*(height/TILE))];
  atlasGids.set(a.id,tileset(stem,bytes,tsj({name:a.id,image:stem+'.png',size:TILE,width,height,wangsets})));
 }
 // Only PNGs explicitly imported into this project, no host/local file scan or unrelated artwork.
 for(const [i,imp] of (state.imports??[]).entries()){
  if(!validId(imp.id)||stampGids.has(imp.id)||!Number.isInteger(imp.size)||imp.size<8||imp.size>128)throw Error('Gətirilən tileset yanlışdır.');
  const bytes=asBytes(await readImported(imp)),{width,height}=pngSize(bytes);
  if(width!==imp.width||height!==imp.height||width>2048||height>2048||width%imp.size||height%imp.size||width/imp.size*(height/imp.size)>256)throw Error('Gətirilən PNG ölçüsü yanlışdır.');
  const stem='import-'+String(i+1).padStart(2,'0'),descriptor=tsj({name:String(imp.name??stem).slice(0,100),image:stem+'.png',size:imp.size,width,height});
  stampGids.set(imp.id,{...tileset(stem,bytes,descriptor),size:imp.size});
 }
 const data=new Array(state.w*state.h);
 const localGid=(entry,t)=>{if(!entry||!Number.isInteger(t)||t<0||t>=entry.tilecount)throw Error('Tile ID uyğun deyil.');return entry.firstgid+t;};
 for(let y=0;y<state.h;y++)for(let x=0;x<state.w;x++){const q=engine.resolve(cellColors(state,x,y),x,y,state.seed);if(!q)throw Error('Uyğun olmayan tile.');data[y*state.w+x]=localGid(atlasGids.get(q.atlas),q.tile);}
 const objects=(state.stamps??[]).map((s,i)=>{const entry=stampGids.get(s.sheet),gid=localGid(entry,s.tile),size=entry.size;if(!Number.isInteger(s.x)||!Number.isInteger(s.y)||s.x<0||s.y<0||s.x+size>state.w*TILE||s.y+size>state.h*TILE)throw Error('Tile obyekti xəritə xaricindədir.');return {id:i+1,name:'',type:'',gid,x:s.x,y:s.y+size,width:size,height:size,rotation:0,visible:true};});
 const map={type:'map',version:'1.10',tiledversion:'1.10.2',orientation:'orthogonal',renderorder:'right-down',infinite:false,width:state.w,height:state.h,tilewidth:TILE,tileheight:TILE,nextlayerid:3,nextobjectid:objects.length+1,
  layers:[{id:1,name:'Terrain',type:'tilelayer',x:0,y:0,width:state.w,height:state.h,visible:true,opacity:1,data},{id:2,name:'Imported tiles',type:'objectgroup',draworder:'index',x:0,y:0,visible:true,opacity:1,objects}],tilesets:sets,properties:[{name:'ruralCraftPack',type:'string',value:engine.packId??LEGACY_PACK_ID},{name:'ruralCraftSeed',type:'string',value:String(state.seed)},...(state.season?[{name:'ruralCraftSeason',type:'string',value:state.season}]:[])]};
 add('map.tmj',json(map));return files;
}
const CRC_TABLE=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let b=0;b<8;b++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
export function crc32(bytes){let crc=0xffffffff;for(const b of bytes)crc=CRC_TABLE[(crc^b)&255]^(crc>>>8);return (crc^0xffffffff)>>>0;}
// Store-only ZIP (portable, no dependency or compression copies); all generated paths ASCII-safe.
export function encodeStoreZip(files,{maxBytes=MAX_BYTES}={}){
 if(!Number.isSafeInteger(maxBytes)||maxBytes<1||maxBytes>MAX_BYTES||!(files instanceof Map)||files.size<1||files.size>65535)throw Error('ZIP həddi yanlışdır.');
 const entries=[];let offset=0,centralSize=0;
 for(const [name,value] of files){if(typeof name!=='string'||!/^([a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.[a-zA-Z0-9]+$/.test(name))throw Error('ZIP yolu yanlışdır.');const n=enc.encode(name),bytes=asBytes(value);if(n.length>65535||bytes.length>=0xffffffff)throw Error('ZIP faylı çox böyükdür.');entries.push({name:n,bytes,crc:crc32(bytes),offset});offset+=30+n.length+bytes.length;centralSize+=46+n.length;if(offset+centralSize+22>maxBytes)throw Error('ZIP yaddaş həddini keçir.');}
 const out=new Uint8Array(offset+centralSize+22),v=new DataView(out.buffer),u16=(o,n)=>v.setUint16(o,n,true),u32=(o,n)=>v.setUint32(o,n,true);
 let central=offset;
 for(const e of entries){const p=e.offset,n=e.name.length,l=e.bytes.length;
  u32(p,0x04034b50);u16(p+4,20);u16(p+6,0x800);u16(p+12,33);u32(p+14,e.crc);u32(p+18,l);u32(p+22,l);u16(p+26,n);out.set(e.name,p+30);out.set(e.bytes,p+30+n);
  u32(central,0x02014b50);u16(central+4,20);u16(central+6,20);u16(central+8,0x800);u16(central+14,33);u32(central+16,e.crc);u32(central+20,l);u32(central+24,l);u16(central+28,n);u32(central+42,p);out.set(e.name,central+46);central+=46+n;
 }
 u32(central,0x06054b50);u16(central+8,entries.length);u16(central+10,entries.length);u32(central+12,centralSize);u32(central+16,offset);return out;
}
