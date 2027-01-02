/** Fixed atlas corner engine. It only selects prepared tile IDs, never draws terrain pixels. */
export const TILE=32;
// Logical limits are separate from rendering/export limits. Large maps must opt in.
export const LEGACY_MAX_MAP=64, PRIMARY_MAX_MAP=128, MAX_MAP=256;
export const PNG_MAX_DIMENSION=4096, PNG_MAX_PIXELS=4096**2;
export const LEGACY_PACK_ID='rural-craft-v3';
const validPackId=id=>typeof id==='string'&&/^[a-z0-9][a-z0-9.-]{0,63}$/.test(id);
export function pngExportInfo(p){
 const width=p.w*TILE,height=p.h*TILE,pixels=width*height;
 return {width,height,pixels,bytes:pixels*4,allowed:Number.isInteger(p.w)&&Number.isInteger(p.h)&&p.w>=8&&p.h>=8&&width<=PNG_MAX_DIMENSION&&height<=PNG_MAX_DIMENSION&&pixels<=PNG_MAX_PIXELS};
}
export const MATERIALS=[
 {id:'grass',name:'Ot',group:'Zəmin',atlas:'soil',mask:0},
 {id:'soil',name:'Torpaq yol',group:'Zəmin',atlas:'soil',mask:15},
 {id:'gravel',name:'Çınqıl',group:'Zəmin',atlas:'gravel',mask:15},
 {id:'forest',name:'Meşə torpağı',group:'Zəmin',atlas:'forest',mask:15},
 {id:'mud',name:'Palçıq',group:'Zəmin',atlas:'mud',mask:15},
 {id:'peat',name:'Torf',group:'Zəmin',atlas:'peat',mask:15},
 {id:'river',name:'Çay',group:'Su və sahil',atlas:'river',mask:15},
 {id:'river-shallow',name:'Dayaz çay',group:'Su və sahil',atlas:'river-shallow',mask:15},
 {id:'lake',name:'Göl',group:'Su və sahil',atlas:'lake-depth',mask:15},
 {id:'sand',name:'Qum',group:'Su və sahil',atlas:'sand',mask:15},
 {id:'sea',name:'Dəniz',group:'Su və sahil',atlas:'sea-depth',mask:15},
 {id:'shade',name:'Kölgəli ot',group:'İşıq variasiyası',atlas:'shade',mask:15},
 {id:'sun',name:'Günəşli ot',group:'İşıq variasiyası',atlas:'sun',mask:15},
];
const IDS=new Set(MATERIALS.map(m=>m.id));
const idsFor=engine=>engine?.materialIds??IDS;
const codesFor=engine=>engine?.logicalCode??legacyLogicalCode;
export const key=(a,b)=>[a,b].sort().join('|');
export function makeResolver(manifest) {
 const packId=manifest.packId??LEGACY_PACK_ID;
 if(!validPackId(packId))throw Error('Tileset paketinin ID-si yanlışdır.');
 const byId=new Map(),pairs=new Map(),pure=new Map(),triads=manifest.triads??[];
 const validName=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9-]{0,63}$/.test(x);
 for(const a of manifest.atlases){
  if(!validName(a.id)||!validName(a.a)||!validName(a.b)||a.a===a.b||byId.has(a.id)||pairs.has(key(a.a,a.b))||!Number.isInteger(a.columns)||a.columns<1||!Array.isArray(a.masks)||a.masks.length!==16||!a.masks.every(v=>Array.isArray(v)&&v.length&&v.every(n=>Number.isInteger(n)&&n>=0)))throw Error('Natamam və ya təkrar atlas');
  byId.set(a.id,a);pairs.set(key(a.a,a.b),a);
  if(!pure.has(a.a))pure.set(a.a,{atlas:a,mask:0});
  if(!pure.has(a.b))pure.set(a.b,{atlas:a,mask:15});
 }
 for(const t of triads){if(!validName(t.id)||byId.has(t.id)||!Array.isArray(t.materials)||t.materials.length!==3||new Set(t.materials).size!==3||!t.materials.every(validName)||!Number.isInteger(t.columns)||t.columns<1||Object.keys(t.keys??{}).length!==81||Object.entries(t.keys).some(([k,v])=>!/^[012]{4}$/.test(k)||!Array.isArray(v)||!v.length||v.some(n=>!Number.isInteger(n)||n<0)))throw Error('Natamam üçmateriallı atlas');byId.set(t.id,t);}
 const variant=(x,y,seed)=>{let n=Math.imul(x+1,1597334677)^Math.imul(y+1,3812015801)^seed;n=Math.imul(n^(n>>>16),2246822507);return (n^(n>>>13))>>>0;};
 // Eligibility and variant lists depend only on the ordered corner colors;
 // world coordinates/seed only select a variant. Bound cache size for custom atlases.
 const descriptors=new Map();
 function descriptor(colors){
  const raw=colors.join('|');
  if(descriptors.has(raw))return descriptors.get(raw);
  const s=[...new Set(colors)];let p,mask,r=null;
  if(s.length===1){p=pure.get(s[0]);if(p){mask=p.mask;p=p.atlas;r={atlas:p.id,mask,variants:p.masks[mask]};}}
  else if(s.length===2&&pairs.has(key(...s))){p=pairs.get(key(...s));mask=colors.reduce((n,c,i)=>n+(c===p.b?1<<i:0),0);r={atlas:p.id,mask,variants:p.masks[mask]};}
  else {const t=triads.find(t=>s.every(c=>t.materials.includes(c)));if(t){const k=colors.map(c=>t.materials.indexOf(c)).join(''),variants=t.keys[k];if(variants?.length)r={atlas:t.id,mask:k,variants};}}
  if(descriptors.size>=4096)descriptors.clear();
  descriptors.set(raw,r);return r;
 }
 const resolve=(colors,x,y,seed)=>{const d=descriptor(colors);return d?{atlas:d.atlas,mask:d.mask,tile:d.variants[variant(x,y,seed)%d.variants.length]}:null;};
 const materials=manifest.materials??MATERIALS;
 if(!Array.isArray(materials)||!materials.length||materials.length>96||materials.some(m=>!validName(m.id)||typeof m.name!=='string'||typeof m.group!=='string'||!byId.get(m.atlas)?.masks?.[m.mask]?.length)||new Set(materials.map(m=>m.id)).size!==materials.length||!materials.some(m=>m.id==='grass'))throw Error('Material kataloqu uyğun deyil.');
 const materialIds=new Set(materials.map(m=>m.id)),logicalCode=new Map(materials.map((m,i)=>[m.id,i+1]));
 const physicalIds=[...new Set([...materialIds,...pure.keys(),...triads.flatMap(t=>t.materials)])];
 if(physicalIds.length>256)throw Error('Fiziki material həddi aşılıb.');
 return {resolve,byId,packId,materials,materialIds,logicalCode,physicalIds,supports:colors=>!!descriptor(colors)};
}
export function blank(w=24,h=18,seed=2048,{maxSize=LEGACY_MAX_MAP,packId=LEGACY_PACK_ID}={}){
 if(!Number.isInteger(maxSize)||maxSize<8||maxSize>MAX_MAP)throw Error('Xəritə həddi yanlışdır.');
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<8||h<8||w>maxSize||h>maxSize)throw Error('Xəritə ölçüsü 8–'+maxSize+' xana olmalıdır.');
 if(!Number.isSafeInteger(seed))throw Error('Xəritə toxumu yanlışdır.');
 if(!validPackId(packId))throw Error('Tileset paketinin ID-si yanlışdır.');
 return {w,h,seed,packId,vertices:Array((w+1)*(h+1)).fill('grass'),stamps:[],imports:[]};
}
export const clone=p=>({...p,vertices:p.vertices.slice(),stamps:p.stamps.map(s=>({...s})),imports:p.imports.map(i=>({...i}))});
const index=(p,x,y)=>y*(p.w+1)+x;
const inVertex=(p,x,y)=>x>=0&&y>=0&&x<=p.w&&y<=p.h;
export function physicalAt(p,x,y){
 const v=p.vertices[index(p,x,y)];
 // Hidden shelf derived only from the logical water brush, not destructive changes.
 if(v==='lake'||v==='sea'){
  let deep=true;
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if(inVertex(p,x+dx,y+dy)&&p.vertices[index(p,x+dx,y+dy)]!==v)deep=false;
  return v+(deep?'-deep':'-shallow');
 }
 if(v==='grass'){
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if(inVertex(p,x+dx,y+dy)&&p.vertices[index(p,x+dx,y+dy)]==='sea')return 'sand';
 }
 return v;
}
export const cellColors=(p,x,y)=>[physicalAt(p,x,y),physicalAt(p,x+1,y),physicalAt(p,x+1,y+1),physicalAt(p,x,y+1)];
function assertPack(p,engine){
 if((p.packId??LEGACY_PACK_ID)!==(engine.packId??LEGACY_PACK_ID))throw Error('Xəritənin tileset paketi hazırda yüklənməyib.');
}
export function buildCells(p,engine){
 assertPack(p,engine);
 const out=[]; for(let y=0;y<p.h;y++)for(let x=0;x<p.w;x++){const q=engine.resolve(cellColors(p,x,y),x,y,p.seed);if(!q)throw Error('Bu material keçidi hazır atlasda yoxdur.');out.push(q);}return out;
}
/** Conservative exact dependency halo for logical vertices, deterministic row order. */
export function dirtyCellIndices(p,points){
 const seen=new Set();
 for(const [x,y] of points)if(Number.isInteger(x)&&Number.isInteger(y)&&inVertex(p,x,y))
  for(let dy=-2;dy<=1;dy++)for(let dx=-2;dx<=1;dx++){
   const a=x+dx,b=y+dy;if(a>=0&&b>=0&&a<p.w&&b<p.h)seen.add(b*p.w+a);
  }
 return [...seen].sort((a,b)=>a-b);
}
function validNear(p,points,engine,fail=null){
 // A modified vertex affects neighboring physical water depth and shores.
 // Cache physical materials only for the current proposal: the next rollback or
 // accepted edit must not reuse stale derived values.
 const physical=new Map();
 function at(x,y){
  const i=index(p,x,y);
  if(!physical.has(i))physical.set(i,physicalAt(p,x,y));
  return physical.get(i);
 }
 for(const n of dirtyCellIndices(p,points)){
  const x=n%p.w,y=Math.floor(n/p.w);
  const colors=[at(x,y),at(x+1,y),at(x+1,y+1),at(x,y+1)];if(!(engine.supports?engine.supports(colors):engine.resolve(colors,x,y,p.seed))){if(fail)fail({x,y,colors:[...new Set(colors)]});return false;}
 }
 return true;
}
// Keep the public string vertex representation compatible with V1. Only the
// derived render index is compact, never serialized or mixed into undo state.
const LEGACY_PHYSICAL_IDS=[...IDS,'lake-deep','lake-shallow','sea-deep','sea-shallow'];
export function createCellCache(p,engine,{defer=false}={}){
 const w=p.w,h=p.h,physical=new Uint8Array((w+1)*(h+1)),cells=new Uint16Array(w*h);
 const PHYSICAL_IDS=engine.physicalIds??LEGACY_PHYSICAL_IDS,PHYSICAL_CODE=new Map(PHYSICAL_IDS.map((v,i)=>[v,i]));
 const pool=[],codes=new Map();let seed=p.seed,ready=false;
 function checkDimensions(){
  assertPack(p,engine);
  if(p.w!==w||p.h!==h||p.vertices.length!==physical.length)throw Error('Xəritə ölçüsü dəyişib; indeks yenidən qurulmalıdır.');
 }
 function physicalCodeAt(x,y){
  const code=PHYSICAL_CODE.get(physicalAt(p,x,y));
  if(code===undefined)throw Error('Naməlum fiziki material');
  physical[index(p,x,y)]=code;
 }
 function at(x,y){return PHYSICAL_IDS[physical[index(p,x,y)]];}
 function reindex(n){
  const x=n%w,y=Math.floor(n/w);
  const q=engine.resolve([at(x,y),at(x+1,y),at(x+1,y+1),at(x,y+1)],x,y,p.seed);
  if(!q)throw Error('Bu material keçidi hazır atlasda yoxdur.');
  const k=JSON.stringify([q.atlas,q.mask,q.tile]);
  let code=codes.get(k);
  if(code===undefined){
   code=pool.length;
   if(code>65535)throw Error('Tile indeksinin həddi aşılıb.');
   codes.set(k,code);pool.push(Object.freeze(q));
  }
  cells[n]=code;
 }
 function rebuild(){
  checkDimensions();ready=false;seed=p.seed;codes.clear();pool.length=0;
  for(let b=0;b<=h;b++)for(let a=0;a<=w;a++)physicalCodeAt(a,b);
  for(let n=0;n<cells.length;n++)reindex(n);ready=true;
 }
 async function rebuildAsync({batchSize=2048,yieldTask=async()=>{}}={}){
  if(!Number.isInteger(batchSize)||batchSize<1||batchSize>4096)throw Error('İndeks partiyası yanlışdır.');
  checkDimensions();ready=false;seed=p.seed;codes.clear();pool.length=0;
  for(let n=0;n<physical.length;n++){physicalCodeAt(n%(w+1),Math.floor(n/(w+1)));if((n+1)%batchSize===0)await yieldTask();}
  for(let n=0;n<cells.length;n++){reindex(n);if((n+1)%batchSize===0)await yieldTask();}
  ready=true;
 }
 function update(points){
  checkDimensions();
  if(!ready)throw Error('Xəritə indeksi hazır deyil.');
  if(!Array.isArray(points))points=Array.from(points);
  if(seed!==p.seed){rebuild();return Array.from({length:cells.length},(_,n)=>n);}
  const affected=new Set();
  for(const [x,y] of points)if(Number.isInteger(x)&&Number.isInteger(y)&&inVertex(p,x,y))
   for(let b=Math.max(0,y-1);b<=Math.min(h,y+1);b++)
    for(let a=Math.max(0,x-1);a<=Math.min(w,x+1);a++)affected.add(index(p,a,b));
  for(const n of affected)physicalCodeAt(n%(w+1),Math.floor(n/(w+1)));
  const dirty=dirtyCellIndices(p,points);
  for(const n of dirty)reindex(n);
  return dirty;
 }
 function cellAt(n){return ready&&Number.isInteger(n)&&n>=0&&n<cells.length?pool[cells[n]]:undefined;}
 if(!defer)rebuild();
 return {
  w,h,update,rebuild,rebuildAsync,at:cellAt,
  get ready(){return ready;},
  get:(x,y)=>Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&y>=0&&x<w&&y<h?cellAt(y*w+x):undefined,
  get stats(){return {typedBytes:physical.byteLength+cells.byteLength,descriptors:pool.length,cells:cells.length,physicalVertices:physical.length};},
 };
}
export function brushPoints(p,x,y,width){
 const out=[],r=(width-1)/2;
 // even widths use consistent positive half-cell shift, exact cardinal span.
 const o=width%2?0:0.5;for(let b=Math.ceil(y+o-r);b<=Math.floor(y+o+r);b++)for(let a=Math.ceil(x+o-r);a<=Math.floor(x+o+r);a++)if(inVertex(p,a,b)&&Math.hypot(a-x-o,b-y-o)<=r+0.5)out.push([a,b]);
 return out;
}
export function paint(p,points,m,engine){
 assertPack(p,engine);
 if(!idsFor(engine).has(m))throw Error('Naməlum material');
 let changed=0,blocked=0,touched=[],changes=[],blockedAt=null;
 const unique=new Set();
 const edits=points.filter(([x,y])=>{
  if(!Number.isInteger(x)||!Number.isInteger(y)||!inVertex(p,x,y))return false;
  const n=index(p,x,y);if(unique.has(n)||p.vertices[n]===m)return false;
  unique.add(n);return true;
 });
 if(!edits.length)return {changed,blocked,touched,changes};
 const old=edits.map(([x,y])=>p.vertices[index(p,x,y)]);
 function accept(i){
  const [x,y]=edits[i];changed++;touched.push(edits[i]);changes.push({index:index(p,x,y),before:old[i],after:m});
 }
 edits.forEach(([x,y])=>p.vertices[index(p,x,y)]=m);
 if(validNear(p,edits,engine)){
  edits.forEach((_,i)=>accept(i));
  return {changed,blocked,touched,changes};
 }
 // Roll back the rejected proposal; then try individual vertices in stable order.
 edits.forEach(([x,y],i)=>p.vertices[index(p,x,y)]=old[i]);
 edits.forEach(([x,y],i)=>{const n=index(p,x,y);p.vertices[n]=m;if(validNear(p,[[x,y]],engine,e=>{blockedAt??=e;}))accept(i);else{p.vertices[n]=old[i];blocked++;}});
 return {changed,blocked,touched,changes,...(blockedAt?{blockedAt}:{})};
}
/** Merge repeated per-segment changes into one undoable stroke. */
export function mergeTerrainDeltas(...deltas){
 const net=new Map();
 for(const changes of deltas)for(const c of changes){
  const prior=net.get(c.index);
  if(prior&&prior.after!==c.before)throw Error('Xəritə tarixçəsi uyğun gəlmir.');
  net.set(c.index,{index:c.index,before:prior?prior.before:c.before,after:c.after});
 }
 return [...net.values()].filter(c=>c.before!==c.after);
}
/** Apply one stroke forward/backward atomically. Reject stale/malformed history. */
export function applyTerrainDelta(p,changes,direction,engine){
 if(engine)assertPack(p,engine);
 if(direction!=='undo'&&direction!=='redo')throw Error('Tarixçə istiqaməti yanlışdır.');
 const undo=direction==='undo',seen=new Set(),touched=[];
 for(const c of changes){
  if(!Number.isInteger(c.index)||c.index<0||c.index>=p.vertices.length||seen.has(c.index)||!idsFor(engine).has(c.before)||!idsFor(engine).has(c.after)||p.vertices[c.index]!==(undo?c.after:c.before))throw Error('Xəritə tarixçəsi uyğun gəlmir.');
  seen.add(c.index);touched.push([c.index%(p.w+1),Math.floor(c.index/(p.w+1))]);
 }
 for(const c of changes)p.vertices[c.index]=undo?c.before:c.after;
 if(engine&&!validNear(p,touched,engine)){
  for(const c of changes)p.vertices[c.index]=undo?c.after:c.before;
  throw Error('Tarixçə material keçidini pozur.');
 }
 return touched;
}
/** Connected logical-area fill, planned on a snapshot, yielding between bounded batches. */
export const MAX_FILL_VERTICES=(MAX_MAP+1)**2;
const legacyLogicalCode=new Map(MATERIALS.map((m,i)=>[m.id,i+1]));
function vertexFingerprint(vertices,engine){
 const logicalCode=codesFor(engine);
 let a=2166136261,b=0x9e3779b9;
 for(let i=0;i<vertices.length;i++){
  const c=logicalCode.get(vertices[i])??0;
  a=Math.imul(a^c,16777619);b=Math.imul(b^(c+i),2246822519);
 }
 return [a>>>0,b>>>0];
}
const sameFingerprint=(a,b)=>a[0]===b[0]&&a[1]===b[1];
export async function planFloodFill(p,x,y,to,engine,{maxVertices=MAX_FILL_VERTICES,batchSize=2048,yieldTask=async()=>{}}={}){
 assertPack(p,engine);
 if(!idsFor(engine).has(to)||!Number.isInteger(x)||!Number.isInteger(y)||!inVertex(p,x,y))throw Error('Doldurma materialı və ya nöqtəsi yanlışdır.');
 if(!Number.isInteger(maxVertices)||maxVertices<1||maxVertices>MAX_FILL_VERTICES||!Number.isInteger(batchSize)||batchSize<1||batchSize>4096)throw Error('Doldurma həddi yanlışdır.');
 const w=p.w,h=p.h,seed=p.seed,packId=p.packId??LEGACY_PACK_ID,stride=w+1,source=p.vertices.slice(),from=source[index(p,x,y)];
 if(w>MAX_MAP||h>MAX_MAP||source.length!==stride*(h+1))throw Error('Xəritə ölçüsü yanlışdır.');
 if(from===to)return {status:'unchanged'};
 const next={...p,vertices:source.slice()},visited=new Uint8Array(source.length),queue=new Uint32Array(Math.min(maxVertices,source.length));
 let head=0,tail=0,overflow=false;
 function visit(n){
  if(visited[n]||source[n]!==from)return;
  visited[n]=1;
  if(tail===queue.length){overflow=true;return;}
  queue[tail++]=n;next.vertices[n]=to;
 }
 visit(index(p,x,y));
 while(head<tail&&!overflow){
  const n=queue[head++],a=n%stride,b=Math.floor(n/stride);
  if(a>0)visit(n-1);if(a<w)visit(n+1);if(b>0)visit(n-stride);if(b<h)visit(n+stride);
  if(head%batchSize===0)await yieldTask();
 }
 if(overflow)return {status:'limit',limit:maxVertices};
 const dirty=new Uint8Array(w*h);
 for(let i=0;i<tail;i++){
  const n=queue[i],x=n%stride,y=Math.floor(n/stride);
  for(let dy=-2;dy<=1;dy++)for(let dx=-2;dx<=1;dx++){
   const a=x+dx,b=y+dy;if(a>=0&&b>=0&&a<w&&b<h)dirty[b*w+a]=1;
  }
  if((i+1)%batchSize===0)await yieldTask();
 }
 for(let i=0;i<dirty.length;i++){
  if(dirty[i]){
   const a=i%w,b=Math.floor(i/w),colors=cellColors(next,a,b);
   if(!(engine.supports?engine.supports(colors):engine.resolve(colors,a,b,seed)))return {status:'blocked'};
  }
  if((i+1)%batchSize===0)await yieldTask();
 }
 const delta={w,h,seed,packId,indices:queue.slice(0,tail),from,to,before:vertexFingerprint(source,engine),after:vertexFingerprint(next.vertices,engine)};
 return {status:'ready',delta,source};
}
/** Apply a validated fill atomically. Exact initial snapshot check, compact history thereafter. */
export function applyFloodFill(p,delta,direction,{source,engine}={}){
 if(engine)assertPack(p,engine);
 if(direction!=='undo'&&direction!=='redo')throw Error('Tarixçə istiqaməti yanlışdır.');
 if(!delta||p.w!==delta.w||p.h!==delta.h||p.seed!==delta.seed||(p.packId??LEGACY_PACK_ID)!==delta.packId||!(delta.indices instanceof Uint32Array)||!idsFor(engine).has(delta.from)||!idsFor(engine).has(delta.to))throw Error('Doldurma tarixçəsi uyğun gəlmir.');
 const undo=direction==='undo',from=undo?delta.to:delta.from,to=undo?delta.from:delta.to,expected=undo?delta.after:delta.before,result=undo?delta.before:delta.after;
 if(source&&(source.length!==p.vertices.length||source.some((v,i)=>v!==p.vertices[i])))throw Error('Doldurma zamanı xəritə dəyişib.');
 if(!sameFingerprint(vertexFingerprint(p.vertices,engine),expected))throw Error('Doldurma tarixçəsi uyğun gəlmir.');
 const seen=new Uint8Array(p.vertices.length);
 for(const n of delta.indices){
  if(n>=p.vertices.length||seen[n]||p.vertices[n]!==from)throw Error('Doldurma tarixçəsi uyğun gəlmir.');
  seen[n]=1;
 }
 for(const n of delta.indices)p.vertices[n]=to;
 if(!sameFingerprint(vertexFingerprint(p.vertices,engine),result)){
  for(const n of delta.indices)p.vertices[n]=from;
  throw Error('Doldurma tarixçəsi uyğun gəlmir.');
 }
 return delta.indices.length;
}
export function pointsBetween(a,b){
 const dx=b[0]-a[0],dy=b[1]-a[1],n=Math.max(Math.abs(dx),Math.abs(dy));if(!n)return [b];
 return Array.from({length:n+1},(_,i)=>[Math.round(a[0]+i*dx/n),Math.round(a[1]+i*dy/n)]);
}
export function starter(engine){
 const p=blank(24,18,67111,{packId:engine.packId??LEGACY_PACK_ID});
 function region(m,test){const points=[];for(let y=0;y<=p.h;y++)for(let x=0;x<=p.w;x++)if(test(x,y))points.push([x,y]);paint(p,points,m,engine);}
 const cx=y=>5+1.45*Math.sin(y*.48)+y*.15;
 region('river',(x,y)=>Math.abs(x-cx(y))<1.65);
 region('lake',(x,y)=>((x-18.4)/4.5)**2+((y-12.7)/3.6)**2<1);
 region('soil',(x,y)=>(y<8&&Math.abs(x-(14.8+Math.sin(y*.55)*1.9))<1)||(x>=Math.ceil(cx(7)+1.65)&&x<=14&&Math.abs(y-7.6)<1));
 region('forest',(x,y)=>((x-2)/2.5)**2+((y-14.5)/3.6)**2<1);
 return p;
}
/** Stamps and terrain are distinct erase targets. Pick once at pointerdown. */
export function stampHitIndex(p,px,py){
 return p.stamps.findLastIndex(s=>{const a=p.imports.find(i=>i.id===s.sheet);return a&&px>=s.x&&px<s.x+a.size&&py>=s.y&&py<s.y+a.size;});
}
export function beginEraseTarget(p,px,py){return stampHitIndex(p,px,py)>=0?'stamp':'terrain';}
export function eraseStampSegment(p,a,b,includeStart=true,onErase=null){
 // Min supported stamp is 8px; interpolate so a fast drag cannot skip its full width.
 // Never calls terrain paint, including when the stamp has already been erased.
 const steps=Math.ceil(Math.hypot(b.px-a.px,b.py-a.py)/4);let changed=0;
 // A click has exactly one sample; subsequent move skips its already processed start.
 for(let k=includeStart?0:1;k<=steps;k++){const f=steps?k/steps:0,x=a.px+(b.px-a.px)*f,y=a.py+(b.py-a.py)*f,i=stampHitIndex(p,x,y);if(i>=0){const stamp=p.stamps[i];if(onErase)onErase(stamp,p.imports.find(imp=>imp.id===stamp.sheet));p.stamps.splice(i,1);changed++;}}
 return changed;
}
export function importProject(data,engine,{maxSize=LEGACY_MAX_MAP}={}){
 if(!data||!['rural-craft-painter.v1','rural-craft-painter.v2'].includes(data.schema))throw Error('Bu xəritə formatı dəstəklənmir.');
 // V1's authored size domain is unchanged. V2 represents the opt-in large map.
 if(!Number.isInteger(data.w)||!Number.isInteger(data.h)||!Number.isSafeInteger(data.seed))throw Error('Xəritə ölçüsü və toxumu yanlışdır.');
 const legacy=data.schema==='rural-craft-painter.v1';
 if(!Number.isInteger(maxSize)||maxSize<8||maxSize>MAX_MAP)throw Error('Xəritə həddi yanlışdır.');
 const limit=legacy?Math.min(LEGACY_MAX_MAP,maxSize):maxSize;
 const packId=data.packId??LEGACY_PACK_ID;
 if((legacy&&packId!==LEGACY_PACK_ID)||!validPackId(packId))throw Error('Xəritənin tileset paketi yanlışdır.');
 if((engine.packId??LEGACY_PACK_ID)!==packId)throw Error('Xəritənin tileset paketi hazırda yüklənməyib.');
 const p=blank(data.w,data.h,data.seed,{maxSize:limit,packId});
 if(data.season!==undefined){if(!['summer','spring','autumn','winter-light','winter-heavy'].includes(data.season)||(packId===LEGACY_PACK_ID&&data.season!=='summer')||(data.season!=='summer'&&engine.season!==data.season))throw Error('Mövsüm atlası uyğun deyil.');if(data.season!=='summer')p.season=data.season;}
 if(!Number.isSafeInteger(data.seed)||!Array.isArray(data.vertices)||data.vertices.length!==p.vertices.length||!data.vertices.every(v=>idsFor(engine).has(v)))throw Error('Xəritə material məlumatı yanlışdır.');
 p.vertices=data.vertices.slice();
 if(!Array.isArray(data.imports)||data.imports.length>8||!Array.isArray(data.stamps)||data.stamps.length>8192)throw Error('İdxal məlumatı yanlışdır.');
 const used=new Set();
 p.imports=data.imports.map(i=>{
  if(!i||typeof i.id!=='string'||used.has(i.id)||typeof i.name!=='string'||!Number.isInteger(i.size)||i.size<8||i.size>128||!Number.isInteger(i.width)||!Number.isInteger(i.height)||i.width<1||i.height<1||i.width>2048||i.height>2048||i.width%i.size||i.height%i.size||i.width*i.height/i.size**2>256||typeof i.url!=='string'||!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(i.url)||i.url.length>12e6)throw Error('PNG tileset məlumatı yanlışdır.');
  used.add(i.id);return {id:i.id,name:i.name.slice(0,100),size:i.size,width:i.width,height:i.height,url:i.url};
 });
 p.stamps=data.stamps.map(s=>{
  const i=p.imports.find(i=>i.id===s.sheet);
  if(!i||!Number.isInteger(s.tile)||s.tile<0||s.tile>=i.width*i.height/i.size**2||!Number.isInteger(s.x)||!Number.isInteger(s.y)||s.x<0||s.y<0||s.x+i.size>p.w*TILE||s.y+i.size>p.h*TILE)throw Error('Yerləşdirilmiş tile məlumatı yanlışdır.');
  return {sheet:s.sheet,tile:s.tile,x:s.x,y:s.y};
 });
 buildCells(p,engine);return p;
}
export function serialize(p){
 const {packId=LEGACY_PACK_ID,...data}=p;
 if(!validPackId(packId))throw Error('Xəritənin tileset paketi yanlışdır.');
 const modern=p.w>LEGACY_MAX_MAP||p.h>LEGACY_MAX_MAP||packId!==LEGACY_PACK_ID;
 return JSON.stringify(modern?{schema:'rural-craft-painter.v2',packId,...data}:{schema:'rural-craft-painter.v1',...data},null,2);
}
