import {TILE,LEGACY_PACK_ID,MAX_MAP,blank,clone,starter,createCellCache,paint,brushPoints,pointsBetween,importProject,serialize,pngExportInfo,applyTerrainDelta,planFloodFill,applyFloodFill,beginEraseTarget,eraseStampSegment} from './core.mjs';
import {createChunkRenderer} from './chunk-renderer.mjs';
import {buildTiledFiles,encodeStoreZip} from './tiled-export.mjs';
import {createWaterMotion} from './water-motion.mjs';
import {TS04_PACK_ID,profiles,packProfile,seasonalProfile,seasons} from './pack-profiles.mjs';
const $=id=>document.getElementById(id);
const canvas=$('map'),viewport=$('viewport');
async function loadImage(src){const im=new Image();im.src=src;await im.decode();return im;}
const profileCache=new Map();let compactRegistry=null;
async function getRegistry(){
 if(!compactRegistry)compactRegistry=await fetch('./assets/ts04/app-registry.json').then(r=>{if(!r.ok)throw Error('Mövzu registry yüklənmədi');return r.json();});
 return compactRegistry;
}
async function loadProfile(id,season='summer'){
 if(!profiles[id]||!Object.hasOwn(seasons,season)||(id===LEGACY_PACK_ID&&season!=='summer'))throw Error('Bu xəritənin tileset paketi və ya fəsli hazırda dəstəklənmir.');
 const k=id+':'+season;
 if(!profileCache.has(k))profileCache.set(k,(async()=>{
  const raw=await fetch('./'+profiles[id].manifest).then(r=>{if(!r.ok)throw Error('Atlas yüklənmədi');return r.json();});
  const base=packProfile(raw,id),p=season==='summer'?{...base,season}:seasonalProfile(base,await getRegistry(),season);
  const images=new Map(await Promise.all([...p.manifest.atlases,...(p.manifest.triads??[])].filter(a=>!p.manifest.unavailableAtlasIds?.includes(a.id)).map(async a=>[a.id,await loadImage(a.image)])));
  return {...p,images};
 })().catch(err=>{profileCache.delete(k);throw err;}));
 return profileCache.get(k);
}
const requested=new URLSearchParams(location.search).get('pack')==='legacy'?LEGACY_PACK_ID:TS04_PACK_ID;
let activeProfile=await loadProfile(requested),{manifest,engine,images}=activeProfile;
let MATERIALS=engine.materials;
let state=starter(engine),undoStack=[],redoStack=[],material=window.innerWidth<=660?'soil':'river',tool='paint',brushSize=2,zoom=1,grid=false,stampChoice=null,sheetImages=new Map(),stroke=null,dirty=false;
const zoomLevels=[0.25,0.375,0.45,0.5,0.75,1,1.5,2,3,4];
const viewportLimit=MAX_MAP; // 256 is a bounded pilot, not a full-map raster.
let cellCache=createCellCache(state,engine),cameraDirty=false,fillBusy=false,exportBusy=false,pickNext=false,resizePending=false;
// During season preparation only the offscreen chunk builder sees the proposed profile.
let stagedSeason=null;
const worldWidth=()=>state.w*TILE,worldHeight=()=>state.h*TILE;
const renderer=createChunkRenderer({
 canvas,resolveCell:(_p,x,y)=>(stagedSeason?.cache??cellCache).get(x,y),
 drawTile:(c,q,x,y,w,h)=>drawTile(c,q.atlas,q.tile,x,y,w,h,stagedSeason?.profile??activeProfile),
 drawStamp:(c,s,p)=>{
  const imp=p.imports.find(i=>i.id===s.sheet),im=imp&&sheetImages.get(imp.url);if(!imp||!im)return;
  const cols=imp.width/imp.size;c.imageSmoothingEnabled=false;c.drawImage(im,(s.tile%cols)*imp.size,Math.floor(s.tile/cols)*imp.size,imp.size,imp.size,s.x,s.y,imp.size,imp.size);
 },
});
renderer.setState(state);
// Optional visual preview only. No motion assets or timers until user opts in.
let waterEnabled=false,waterLoading=false,waterTimer=0,waterNeedsStatic=false,waterLimited=false;
const waterButton=$('water-motion');
function cancelWaterTimer(){if(waterTimer){clearTimeout(waterTimer);waterTimer=0;}}
function waterBusy(){return stroke||pan||gesture||fillBusy||exportBusy||cameraDirty||document.hidden;}
function restoreStaticWater(){
 if(!waterEnabled||!waterNeedsStatic)return;
 waterNeedsStatic=false;
 const result=renderer.advanceWaterMotion(null);
 if(result.pending){renderer.render();renderer.advanceWaterMotion(null);cameraDirty=false;}
}
function pauseWater(defer=false){
 if(!waterEnabled)return;cancelWaterTimer();waterNeedsStatic=true;
 if(!defer)restoreStaticWater();
}
function scheduleWater(){
 if(!waterEnabled||waterTimer||waterBusy())return;
 waterTimer=setTimeout(()=>{
  waterTimer=0;if(!waterEnabled||waterBusy())return;
  restoreStaticWater();
  const result=renderer.advanceWaterMotion(performance.now());
  if(result.pending){scheduleWater();return;}
  if(result.limited!==waterLimited){
   waterLimited=result.limited;waterButton.title=waterLimited?'Su önizləməsi üçün yaxınlaşdır (maksimum 512 görünən xana)':'Su animasiyası önizləməsini söndür';
  }
  // Static fallback and waterless views have no recurring idle timer.
  if(!result.limited&&renderer.getStats().motion.visibleAnimatedCells)scheduleWater();
 },120);
}
async function toggleWater(){
 if(waterLoading||activeProfile.season!=='summer')return;settleEndedStroke();if(stroke||fillBusy||exportBusy)return;
 if(waterEnabled){
  cancelWaterTimer();waterEnabled=false;waterNeedsStatic=false;waterLimited=false;
  renderer.setWaterMotion(null).render();waterButton.setAttribute('aria-pressed','false');waterButton.title='Su animasiyasını göstər';
  status('Su önizləməsi söndürüldü.');return;
 }
 const motionProfile=activeProfile;waterLoading=true;waterButton.disabled=true;status('Su önizləməsi hazırlanır…');
 try{
  const motionManifest=await fetch('./assets/water-motion/manifest.json').then(r=>{if(!r.ok)throw Error('Su manifesti yüklənmədi.');return r.json();});
  const selector=createWaterMotion(motionManifest),motionImages=new Map();let decoded=0;
  for(const a of motionManifest.atlases){
   if(manifest.atlases.find(b=>b.id===a.atlas)?.sha256!==a.baseSha256)throw Error('Su animasiyası bu tileset paketinə uyğun deyil.');
   const im=await loadImage('./'+a.image);
   if(im.width!==a.columns*TILE||im.height!==a.tileCount/a.columns*TILE)throw Error('Su animasiyasının raster ölçüsü yanlışdır.');
   decoded+=im.width*im.height*4;if(decoded>32*1024**2)throw Error('Su önizləməsi yaddaş həddini keçir.');
   motionImages.set(a.atlas,im);
  }
  // Never enable a cold renderer in the middle of a brush gesture.
  while(stroke||pan||gesture||fillBusy||exportBusy)await new Promise(r=>setTimeout(r,100));
  if(activeProfile!==motionProfile||activeProfile.season!=='summer')return;
  renderer.setWaterMotion({selector,maxCells:512,drawFrame:(c,f,x,y,w,h)=>{
   const im=motionImages.get(f.atlas);c.imageSmoothingEnabled=false;c.drawImage(im,f.tile%f.columns*TILE,Math.floor(f.tile/f.columns)*TILE,TILE,TILE,x,y,w,h);
  }}).render();
  cameraDirty=false;waterEnabled=true;waterButton.setAttribute('aria-pressed','true');waterButton.title='Su animasiyası önizləməsini söndür';
  status('Su önizləməsi aktivdir. PNG və Tiled ixracı dəyişmir.');scheduleWater();
 }catch(ex){renderer.setWaterMotion(null).render();waterEnabled=false;waterButton.setAttribute('aria-pressed','false');status(ex.message||'Su önizləməsi mümkün olmadı.',true);}
 finally{waterLoading=false;waterButton.disabled=activeProfile.season!=='summer';}
}
waterButton.onclick=()=>void toggleWater();
document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseWater(true);else scheduleWater();});

const describe=()=>fillBusy?'Doldurulur…':pickNext?'Material götür':tool==='erase'?'Silgi':tool==='fill'?'Doldur':stampChoice?'Tile yerləşdir':(MATERIALS.find(m=>m.id===material)?.name??material);
function status(note='',warning=false){const el=$('status'),message=note||describe()+(window.innerWidth<=660?' · 2 barmaqla gəz':' · Space: gəz · Alt: material seç');if(el.textContent!==message)el.textContent=message;el.classList.toggle('warn',warning);}
function refreshHistory(){const u=$('undo'),r=$('redo');u.disabled=fillBusy||exportBusy||!undoStack.length;r.disabled=fillBusy||exportBusy||!redoStack.length;}
function drawTile(c,atlas,tid,x,y,w=32,h=32,profile=activeProfile){const a=profile.engine.byId.get(atlas),im=profile.images.get(atlas);c.imageSmoothingEnabled=false;c.drawImage(im,(tid%a.columns)*TILE,Math.floor(tid/a.columns)*TILE,TILE,TILE,x,y,w,h);}
function refreshMapMetadata(){
 $('dimensions').textContent=state.w+' × '+state.h+' · '+TILE+'px';refreshHistory();
 $('pack-label').textContent=engine.packId===LEGACY_PACK_ID?'V3 · 32px':'TS04 · 32px';
 $('pack-label').title=profiles[engine.packId].name;
 const full=pngExportInfo(state).allowed;
 $('export-native').textContent=full?'PNG · bütün xəritə':'PNG · görünən sahə';
 $('export-note').textContent=full?'Native PNG və ya Tiled xəritəsi. JSON redaktə edilə bilən mənbədir.':'4096px-dən böyük xəritədə PNG görünən sahəni verir. Tiled ZIP bütün xəritəni, JSON isə redaktə edilən mənbəni saxlayır.';
}
function availableSize(){
 const style=getComputedStyle(viewport);
 return {w:Math.max(1,viewport.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight)),h:Math.max(1,viewport.clientHeight-parseFloat(style.paddingTop)-parseFloat(style.paddingBottom))};
}
let cssW=1,cssH=1,viewX=0,viewY=0;
function minimumZoom(){
 if(state.w<=64&&state.h<=64)return zoomLevels[0];
 const {w,h}=availableSize();
 // Avoid repeatedly evicting visible chunks when a large map is zoomed out.
 return zoomLevels.find(z=>z>=0.5&&Math.min(Math.ceil(state.w/16),Math.ceil(w/(512*z))+1)*Math.min(Math.ceil(state.h/16),Math.ceil(h/(512*z))+1)<=32)??4;
}
function clampZoom(z){return Math.max(minimumZoom(),Math.min(4,z));}
function hideCursor(){latestCursor=null;cursorKey='';$('cursor').style.display='none';}
function updateGrid(){
 const step=TILE*zoom,g=$('grid-overlay');
 g.style.backgroundSize=step+'px '+step+'px';
 g.style.backgroundPosition=((-viewX*zoom)%step)+'px '+((-viewY*zoom)%step)+'px';
 $('zoom-value').textContent=Math.round(zoom*100)+'%';
}
function resizeCanvas(){
 const {w,h}=availableSize();
 cssW=Math.min(w,worldWidth()*zoom);cssH=Math.min(h,worldHeight()*zoom);
 // Bound physical viewport storage even with high-DPI displays.
 const dpr=Math.min(window.devicePixelRatio||1,2,Math.sqrt((64*1024**2-8192)/(cssW*cssH*4)),8191/cssW,8191/cssH);
 renderer.resize(cssW,cssH,dpr);
 pointerRect=null;updateGrid();
}
function setCamera(x,y){
 viewX=Math.max(0,Math.min(Math.max(0,worldWidth()-cssW/zoom),x));
 viewY=Math.max(0,Math.min(Math.max(0,worldHeight()-cssH/zoom),y));
 renderer.setView({x:viewX,y:viewY,zoom});cameraDirty=true;pointerRect=null;updateGrid();
}
function fitInitial(){
 const {w,h}=availableSize(),max=Math.min(w/worldWidth(),h/worldHeight(),1);
 zoom=clampZoom(zoomLevels.findLast(z=>z<=max)??zoomLevels[0]);resizeCanvas();
 setCamera((worldWidth()-cssW/zoom)/2,(worldHeight()-cssH/zoom)/2);
 renderer.render();cameraDirty=false;hideCursor();refreshMapMetadata();scheduleWater();
}
function zoomAround(next,clientX,clientY,anchor=null){
 if(fillBusy)return;
 next=clampZoom(next);
 if(stroke&&!stroke.ended)return;
 pauseWater();const old=canvas.getBoundingClientRect();
 clientX??=old.left+old.width/2;clientY??=old.top+old.height/2;
 const point=anchor??renderer.screenToWorld(clientX-old.left,clientY-old.top);
 zoom=next;resizeCanvas();const rect=canvas.getBoundingClientRect();
 setCamera(point.x-(clientX-rect.left)/zoom,point.y-(clientY-rect.top)/zoom);
 hideCursor();requestFrame();
}
function stepZoom(direction,clientX,clientY){
 const next=direction>0?(zoomLevels.find(z=>z>zoom+1e-6)??4):(zoomLevels.findLast(z=>z<zoom-1e-6)??zoomLevels[0]);
 zoomAround(next,clientX,clientY);
}
function resizeViewport(){
 if(fillBusy){resizePending=true;return;}
 pauseWater();const center=renderer.screenToWorld(cssW/2,cssH/2);zoom=clampZoom(zoom);resizeCanvas();
 setCamera(center.x-cssW/(2*zoom),center.y-cssH/(2*zoom));hideCursor();requestFrame();
}
function palette(){
 const div=$('palette');div.replaceChildren();
 for(const g of [...new Set(MATERIALS.map(x=>x.group))]){
  const section=document.createElement('section'),header=document.createElement('h2');header.className='group-title';header.textContent=g;section.append(header);
  const items=document.createElement('div');items.className='group-grid';section.append(items);
  for(const m of MATERIALS.filter(m=>m.group===g)){
   const b=document.createElement('button');b.className='material';b.dataset.material=m.id;b.setAttribute('aria-label',m.name);b.setAttribute('aria-pressed','false');
   const c=document.createElement('canvas');c.width=64;c.height=32;const x=c.getContext('2d');const a=engine.byId.get(m.atlas);
   if(!images.has(m.atlas)){b.disabled=true;b.title='Bu səthin seçilmiş fəsli hələ yoxdur. Yay seç.';const span=document.createElement('span');span.textContent=m.name+' · yay';b.append(c,span);items.append(b);continue;}
   const shore=m.id==='lake'?'lake-bank':m.id==='sea'?'sea-bank':m.id==='river'||m.id==='river-shallow'?m.atlas:null;
   if(shore&&engine.byId.has(shore)){const b=engine.byId.get(shore);drawTile(x,shore,b.masks[6][2%b.masks[6].length],0,0);drawTile(x,m.atlas,a.masks[m.mask][5%a.masks[m.mask].length],32,0);}
   else {drawTile(x,m.atlas,a.masks[m.mask][2%a.masks[m.mask].length],0,0);drawTile(x,m.atlas,a.masks[m.mask][5%a.masks[m.mask].length],32,0);}
   if(m.note)b.title=m.note;
   const span=document.createElement('span');span.textContent=m.name;b.append(c,span);b.onclick=()=>{material=m.id;stampChoice=null;setTool(tool==='fill'?'fill':'paint');refreshSelection();status();};items.append(b);
  }
  div.append(section);
 }
 refreshSelection();
}
function refreshSelection(){
 for(const b of document.querySelectorAll('[data-material]')){const selected=!stampChoice&&b.dataset.material===material;b.classList.toggle('active',selected);b.setAttribute('aria-pressed',String(selected));}
 for(const b of document.querySelectorAll('[data-stamp]')){const selected=stampChoice&&String(stampChoice.tile)===b.dataset.stamp&&stampChoice.sheet===$('sheet-select').value;b.classList.toggle('active',!!selected);b.setAttribute('aria-pressed',String(!!selected));}
}
function setTool(t){
 tool=t;pickNext=false;
 for(const id of ['paint','erase','fill']){
  $(id).classList.toggle('selected',t===id);$(id).setAttribute('aria-pressed',String(t===id));
 }
 if(t==='fill'){stampChoice=null;refreshSelection();}
 hideCursor();status();
}
function pushHistory(entry){undoStack.push(entry);if(undoStack.length>50)undoStack.shift();redoStack=[];dirty=true;}
function pushSnapshot(before){pushHistory({kind:'snapshot',value:before});}
function clearStampSelection(){stampChoice=null;refreshSelection();}
function restore(p,{fit=false}={}){
 pauseWater();const different=p.w!==state.w||p.h!==state.h;
 state=p;cellCache=createCellCache(state,engine);renderer.setState(state);
 stampChoice=null;refreshImportList();refreshSelection();
 if(different||fit)fitInitial();else{resizeCanvas();setCamera(viewX,viewY);renderer.render();cameraDirty=false;refreshMapMetadata();}
 status();scheduleWater();
}
async function applyHistory(entry,direction){
 pauseWater();
 if(entry.kind==='terrain'){
  const touched=applyTerrainDelta(state,entry.changes,direction,engine);
  renderer.invalidateCells(cellCache.update(touched)).render();
  clearStampSelection();refreshHistory();return entry;
 }
 if(entry.kind==='fill'){
  setFillBusy(true);status('Doldurma tarixçəsi bərpa edilir…');
  try{await applyFillCommit(entry.delta,direction);clearStampSelection();return entry;}
  finally{setFillBusy(false);}
 }
 if(entry.kind==='stamps'){
  state.stamps=(direction==='undo'?entry.before:entry.after).map(s=>({...s}));
  renderer.invalidateStamps().render();clearStampSelection();refreshHistory();return entry;
 }
 const inverse={kind:'snapshot',value:clone(state)};restore(entry.value);return inverse;
}
async function undo(){
 settleEndedStroke();if(fillBusy||exportBusy||stroke||!undoStack.length)return;
 const entry=undoStack.pop();try{redoStack.push(await applyHistory(entry,'undo'));dirty=true;status('Son hərəkət geri alındı.');}catch(ex){undoStack.push(entry);status(ex.message||'Tarixçə bərpa edilə bilmədi.',true);}refreshHistory();scheduleWater();
}
async function redo(){
 settleEndedStroke();if(fillBusy||exportBusy||stroke||!redoStack.length)return;
 const entry=redoStack.pop();try{undoStack.push(await applyHistory(entry,'redo'));dirty=true;status('Hərəkət bərpa edildi.');}catch(ex){redoStack.push(entry);status(ex.message||'Tarixçə bərpa edilə bilmədi.',true);}refreshHistory();scheduleWater();
}
let pointerRect=null,latestCursor=null,frameId=0,cursorKey='',spaceHeld=false,pan=null,gesture=null,touchFill=null;
const touches=new Map();
window.addEventListener('scroll',()=>{pointerRect=null;cursorKey='';},true);
function pointer(e){
 const r=pointerRect??=canvas.getBoundingClientRect(),p=renderer.screenToWorld(e.clientX-r.left,e.clientY-r.top);
 const px=Math.max(0,Math.min(worldWidth()-.001,p.x)),py=Math.max(0,Math.min(worldHeight()-.001,p.y));
 return {px,py,x:Math.round(px/TILE),y:Math.round(py/TILE)};
}
function showCursor(pos){
 if(pan||gesture||spaceHeld){hideCursor();return;}
 const imp=stampChoice&&state.imports.find(i=>i.id===stampChoice.sheet);
 const n=imp&&tool!=='erase'?imp.size:tool==='fill'||pickNext?TILE:brushSize*TILE,scale=zoom;
 const center=imp&&tool!=='erase'?[(Math.floor(pos.px/n)+0.5)*n,(Math.floor(pos.py/n)+0.5)*n]:[(pos.x+(tool==='fill'||pickNext||brushSize%2?0:0.5))*TILE,(pos.y+(tool==='fill'||pickNext||brushSize%2?0:0.5))*TILE];
 const key=[center[0],center[1],n,scale,viewX,viewY,!!imp&&tool!=='erase',Math.floor(pos.px/TILE),Math.floor(pos.py/TILE)].join(':');if(key===cursorKey)return;cursorKey=key;
 const p=renderer.worldToScreen(center[0]-n/2,center[1]-n/2);
 const el=$('cursor');el.style.width=n*scale+'px';el.style.height=n*scale+'px';el.style.left=p.x+'px';el.style.top=p.y+'px';el.style.borderRadius=imp&&tool!=='erase'||tool==='fill'||pickNext?'1px':'50%';el.style.display='block';
 $('coordinates').textContent=Math.min(state.w-1,Math.floor(pos.px/TILE))+', '+Math.min(state.h-1,Math.floor(pos.py/TILE));
}
function pickMaterial(pos){
 material=state.vertices[pos.y*(state.w+1)+pos.x];stampChoice=null;setTool('paint');refreshSelection();
 status('Seçildi: '+(MATERIALS.find(m=>m.id===material)?.name??material));
}
const yieldFill=()=>new Promise(r=>setTimeout(r,0));
async function applyFillCommit(delta,direction,source){
 if(delta.indices.length<=4096){
  applyFloodFill(state,delta,direction,{source,engine});
  const points=Array.from(delta.indices,n=>[n%(state.w+1),Math.floor(n/(state.w+1))]);
  renderer.invalidateCells(cellCache.update(points)).render();
 }else{
  // Prepare the next derived cache without replacing the visible world or
  // allocating a world canvas. Input remains responsive during preparation.
  const current=state,next={...current,vertices:current.vertices.slice()};
  applyFloodFill(next,delta,direction,{source,engine});
  const prepared=createCellCache(next,engine,{defer:true});
  await prepared.rebuildAsync({yieldTask:yieldFill});
  if(state!==current)throw Error('Doldurma zamanı xəritə dəyişib.');
  const previous=cellCache;state=next;cellCache=prepared;cameraDirty=false;renderer.setState(state);
  try{await renderer.prepareVisible({yieldTask:yieldFill});renderer.render();}
  catch(ex){state=current;cellCache=previous;renderer.setState(state).render();throw ex;}
 }
 cameraDirty=false;
}
function refreshBusyActions(){
 for(const id of ['new-map','load-json','save-json','export-png','import-png'])$(id).disabled=fillBusy||exportBusy;
 $('season-select').disabled=fillBusy||exportBusy||engine.packId===LEGACY_PACK_ID;$('builtin-add').disabled=fillBusy||exportBusy;
 refreshHistory();
}
function setFillBusy(value){
 fillBusy=value;refreshBusyActions();if(value)pauseWater();else{if(resizePending){resizePending=false;resizeViewport();}scheduleWater();}
}
async function fillAt(pos){
 if(fillBusy||exportBusy||stroke)return;
 setFillBusy(true);status('Sahə yoxlanır və doldurulur…');const target=material,current=state;
 // Yield before planning so progress paints; subsequent batches yield to input/render.
 try{
  await new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)));
  const result=await planFloodFill(current,pos.x,pos.y,target,engine,{yieldTask:yieldFill});
  if(state!==current)throw Error('Doldurma zamanı xəritə dəyişib.');
  if(result.status==='ready'){
   await applyFillCommit(result.delta,'redo',result.source);
   pushHistory({kind:'fill',delta:result.delta});status('Sahə dolduruldu: '+result.delta.indices.length+' nöqtə.');
  }else if(result.status==='blocked')status('Hazır material keçidi yoxdur. Sahə dəyişdirilmədi.',true);
  else if(result.status==='limit')status('Sahə '+result.limit+' nöqtə həddindən böyükdür. Kiçik hissələrə böl.',true);
  else status('Sahə artıq bu materialdadır.');
 }catch(ex){status(ex.message||'Sahə doldurula bilmədi.',true);}
 finally{setFillBusy(false);}
}
function stampAt(px,py,choice,changes){
 const s=choice,imp=state.imports.find(i=>i.id===s?.sheet);if(!imp)return false;
 const x=Math.floor(px/imp.size)*imp.size,y=Math.floor(py/imp.size)*imp.size;
 if(x+imp.size>worldWidth()||y+imp.size>worldHeight())return false;
 const old=state.stamps.findIndex(a=>a.x===x&&a.y===y&&a.sheet===s.sheet);
 if(old>=0&&state.stamps[old].tile===s.tile)return false;
 if(old<0&&state.stamps.length>=8192){stroke.blocked++;return false;}
 if(old>=0){const [stamp]=state.stamps.splice(old,1);changes.push({stamp,added:false});}
 const stamp={sheet:s.sheet,tile:s.tile,x,y};state.stamps.push(stamp);changes.push({stamp,added:true});return true;
}
function strokeStep(pos,batch){
 const last=stroke.last??pos;
 if(stroke.mode==='stamp-paint'){
  const imp=state.imports.find(i=>i.id===stroke.choice.sheet),steps=Math.max(1,Math.ceil(Math.hypot(pos.px-last.px,pos.py-last.py)/(imp.size/2)));
  for(let k=0;k<=steps;k++)if(stampAt(last.px+(pos.px-last.px)*k/steps,last.py+(pos.py-last.py)*k/steps,stroke.choice,batch.stamps)){stroke.changed=true;}
 }else if(stroke.mode==='stamp-erase'){
  if(eraseStampSegment(state,last,pos,!stroke.last,stamp=>batch.stamps.push({stamp,added:false}))){stroke.changed=true;}
 }else{
  const points=pointsBetween([last.x,last.y],[pos.x,pos.y]),unique=new Map();
  for(const [x,y] of points)for(const q of brushPoints(state,x,y,stroke.width))unique.set(q[1]*(state.w+1)+q[0],q);
  const result=paint(state,[...unique.values()],stroke.mode==='terrain-erase'?'grass':stroke.material,engine);
  if(result.changed){
   stroke.changed=true;
   for(const c of result.changes){const prior=stroke.delta.get(c.index);stroke.delta.set(c.index,{...c,before:prior?.before??c.before});}
   for(const q of result.touched)batch.points.set(q[1]*(state.w+1)+q[0],q);
  }stroke.blocked+=result.blocked;stroke.blockedAt??=result.blockedAt;
 }
 stroke.last=pos;
}
function blockedMessage(at){return at?(activeProfile.season==='summer'?'Keçid yoxdur: ':'Bu fəsildə keçid yoxdur: ')+at.colors.map(id=>MATERIALS.find(m=>m.id===id)?.name??id).join(' / ')+' · xana '+(at.x+1)+','+(at.y+1)+'. Uyğunsuz hissə dəyişmədi.':'Bu materialların hazır birləşməsi yoxdur. Uyğunsuz hissə dəyişmədi.';}
function strokeStatus(){if(stroke.blocked)status(stroke.mode.startsWith('stamp')?'Maksimum 8192 tile yerləşdirilə bilər.':blockedMessage(stroke.blockedAt),true);else status(stroke.mode==='stamp-erase'?'Tile silinir…':stroke.mode==='terrain-erase'?'Sahə silinir…':'Çəkilir…');}
function drainStroke(flush=false){
 if(!stroke)return;
 restoreStaticWater();const batch={points:new Map(),stamps:[]},start=performance.now();
 while(stroke.queue.length&&(flush||performance.now()-start<6))strokeStep(stroke.queue.shift(),batch);
 if(batch.points.size)renderer.invalidateCells(cellCache.update([...batch.points.values()]));
 if(batch.stamps.length)renderer.invalidateStampChanges(batch.stamps);
 if(batch.points.size||batch.stamps.length||cameraDirty){renderer.render();cameraDirty=false;}strokeStatus();
}
function requestFrame(){if(!frameId)frameId=requestAnimationFrame(()=>{
 frameId=0;pointerRect=null;
 if(latestCursor){showCursor(latestCursor);latestCursor=null;}
 drainStroke();
 if(cameraDirty&&!fillBusy){renderer.render();cameraDirty=false;}
 if(stroke?.queue.length)requestFrame();else if(stroke?.ended)finalizeStroke();else scheduleWater();
});}
function queueSample(p){
 const last=stroke.queue.at(-1)??stroke.last;
 // Preserve event order, including repeated terrain attempts near blocked edges.
 if(last&&stroke.mode.startsWith('stamp')&&last.px===p.px&&last.py===p.py)return;
 stroke.queue.push(p);
}
function finalizeStroke(){
 if(!stroke||stroke.queue.length)return;
 if(stroke.changed){
  if(stroke.mode.startsWith('stamp'))pushHistory({kind:'stamps',before:stroke.beforeStamps,after:state.stamps.map(s=>({...s}))});
  else{const changes=[...stroke.delta.values()].filter(c=>c.before!==c.after);if(changes.length)pushHistory({kind:'terrain',changes});}
 }
 const blocked=stroke.blocked,mode=stroke.mode,blockedAt=stroke.blockedAt;stroke=null;refreshHistory();
 status(blocked?(mode.startsWith('stamp')?'Maksimum 8192 tile yerləşdirilə bilər.':blockedMessage(blockedAt)):'',!!blocked);scheduleWater();
}
function finishStroke(e){
 if(!stroke||stroke.ended||e&&e.pointerId!==stroke.pointerId)return;
 stroke.ended=true;drainStroke();
 if(stroke.queue.length)requestFrame();else finalizeStroke();
}
function settleEndedStroke(){if(stroke?.ended){drainStroke(true);finalizeStroke();}}
function cancelForGesture(){
 if(!stroke)return;
 if(stroke.mode.startsWith('stamp')){state.stamps=stroke.beforeStamps;renderer.invalidateStamps();}
 else{
  const changes=[...stroke.delta.values()].filter(c=>c.before!==c.after);
  const touched=applyTerrainDelta(state,changes,'undo',engine);renderer.invalidateCells(cellCache.update(touched));
 }
 stroke=null;cameraDirty=true;refreshHistory();
}
function touchPair(){
 const [a,b]=[...touches.values()];
 return a&&b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))}:null;
}
function startGesture(){
 touchFill=null;pauseWater();cancelForGesture();hideCursor();
 const p=touchPair(),r=canvas.getBoundingClientRect();
 gesture={distance:p.d,zoom,anchor:renderer.screenToWorld(p.x-r.left,p.y-r.top)};
 canvas.classList.add('panning');requestFrame();
}
canvas.addEventListener('pointerdown',e=>{
 if(e.pointerType==='touch'){
  touches.set(e.pointerId,{x:e.clientX,y:e.clientY});canvas.setPointerCapture(e.pointerId);
  if(touches.size===2){e.preventDefault();startGesture();return;}
  if(gesture){e.preventDefault();return;}
 }
 if(e.button!==0&&e.button!==1)return;
 settleEndedStroke();if(stroke)return;e.preventDefault();canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);pointerRect=null;
 if(fillBusy||exportBusy)return;
 if(spaceHeld||e.button===1){pauseWater();pan={pointerId:e.pointerId,x:e.clientX,y:e.clientY};hideCursor();canvas.classList.add('panning');return;}
 const p=pointer(e);if(e.altKey||pickNext){pickMaterial(p);return;}
 if(tool==='fill'||e.shiftKey&&!stampChoice&&tool==='paint'){if(e.pointerType==='touch')touchFill={pointerId:e.pointerId,pos:p,x:e.clientX,y:e.clientY};else void fillAt(p);return;}
 pauseWater(true);const mode=tool==='erase'?(beginEraseTarget(state,p.px,p.py)==='stamp'?'stamp-erase':'terrain-erase'):(stampChoice?'stamp-paint':'terrain-paint');
 stroke={changed:false,blocked:0,pointerId:e.pointerId,last:null,queue:[p],mode,choice:stampChoice?{...stampChoice}:null,material,width:brushSize,delta:new Map(),beforeStamps:mode.startsWith('stamp')?state.stamps.map(s=>({...s})):null};
 latestCursor=p;requestFrame();
});
canvas.addEventListener('pointermove',e=>{
 if(e.pointerType==='touch'&&touches.has(e.pointerId))touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(touchFill?.pointerId===e.pointerId&&Math.hypot(e.clientX-touchFill.x,e.clientY-touchFill.y)>12)touchFill=null;
 if(gesture){
  const p=touchPair();if(p)zoomAround(gesture.zoom*p.d/gesture.distance,p.x,p.y,gesture.anchor);
  return;
 }
 if(pan&&pan.pointerId===e.pointerId){
  const dx=e.clientX-pan.x,dy=e.clientY-pan.y;pan.x=e.clientX;pan.y=e.clientY;
  setCamera(viewX-dx/zoom,viewY-dy/zoom);requestFrame();return;
 }
 const p=pointer(e);latestCursor=p;
 if(stroke&&!stroke.ended&&stroke.pointerId===e.pointerId){
  const samples=e.getCoalescedEvents?.()??[];for(const sample of samples)queueSample(pointer(sample));
  const tail=samples.at?.(-1);if(!tail||tail.clientX!==e.clientX||tail.clientY!==e.clientY)queueSample(p);
 }requestFrame();
});
function releasePointer(e){
 if(e.pointerType==='touch'||touches.has(e.pointerId))touches.delete(e.pointerId);
 if(touchFill?.pointerId===e.pointerId){const pos=touchFill.pos;touchFill=null;if(e.type==='pointerup'&&!gesture)void fillAt(pos);return;}
 if(gesture){if(!touches.size){gesture=null;canvas.classList.remove('panning');scheduleWater();}return;}
 if(pan?.pointerId===e.pointerId){pan=null;canvas.classList.toggle('panning',spaceHeld);scheduleWater();return;}
 finishStroke(e);
}
canvas.addEventListener('pointerup',releasePointer);canvas.addEventListener('pointercancel',releasePointer);canvas.addEventListener('lostpointercapture',releasePointer);
canvas.addEventListener('pointerleave',()=>{if(!stroke)hideCursor();});
canvas.addEventListener('wheel',e=>{if(stroke&&!stroke.ended)return;e.preventDefault();settleEndedStroke();stepZoom(e.deltaY<0?1:-1,e.clientX,e.clientY);},{passive:false});
window.addEventListener('blur',()=>{spaceHeld=false;pan=null;canvas.classList.remove('panning');});
$('paint').onclick=()=>setTool('paint');$('erase').onclick=()=>setTool('erase');$('fill').onclick=()=>setTool('fill');$('undo').onclick=undo;$('redo').onclick=redo;
$('brush-size').oninput=e=>{brushSize=Number(e.target.value);$('brush-value').textContent=brushSize;};
$('zoom-in').onclick=()=>{settleEndedStroke();stepZoom(1);};$('zoom-out').onclick=()=>{settleEndedStroke();stepZoom(-1);};
$('toggle-grid').onclick=()=>{grid=!grid;$('grid-overlay').style.display=grid?'block':'none';$('toggle-grid').setAttribute('aria-pressed',String(grid));};
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);}
function exportPng(){
 settleEndedStroke();if(stroke||fillBusy||exportBusy)return;
 pauseWater();try{
  const full=pngExportInfo(state).allowed,x=Math.max(0,Math.floor(viewX)),y=Math.max(0,Math.floor(viewY));
  const width=Math.min(4096,worldWidth()-x,Math.max(1,Math.ceil(viewX+cssW/zoom)-x)),height=Math.min(4096,worldHeight()-y,Math.max(1,Math.ceil(viewY+cssH/zoom)-y));
  const out=full?renderer.exportFull():renderer.exportRegion({x,y,width,height});
  out.toBlob(b=>{const w=out.width,h=out.height;out.width=0;out.height=0;if(b){download(b,full?'rural-craft-map.png':'rural-craft-region-'+x+'-'+y+'.png');status(full?'Native PNG ixrac edildi.':'Sahə ('+x+', '+y+') · '+w+'×'+h+'px ixrac edildi. Bütün xəritə JSON formatındadır.');}else status('PNG ixracı alınmadı.',true);},'image/png');
 }catch(ex){status(ex.message||'PNG ixracı alınmadı.',true);}finally{scheduleWater();}
}
async function exportTiled(){
 settleEndedStroke();if(stroke||fillBusy||exportBusy)return;
 exportBusy=true;refreshBusyActions();pauseWater();status('Tiled paketi hazırlanır…');
 try{
  const snapshot=clone(state);
  await new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)));
  const files=await buildTiledFiles(snapshot,engine,manifest);
  const zip=encodeStoreZip(files);
  download(new Blob([zip],{type:'application/zip'}),'rural-craft-tiled.zip');
  status('Bütün xəritə Tiled ZIP kimi ixrac edildi. ZIP-i aç və map.tmj faylını Tiled-də seç.');
 }catch(ex){status(ex.message||'Tiled ixracı alınmadı.',true);}
 finally{exportBusy=false;refreshBusyActions();scheduleWater();}
}
$('export-png').onclick=()=>{settleEndedStroke();if(!stroke&&!fillBusy&&!exportBusy){refreshMapMetadata();$('export-dialog').returnValue='';$('export-dialog').showModal();}};
$('export-dialog').addEventListener('close',()=>{const choice=$('export-dialog').returnValue;if(choice==='png')exportPng();else if(choice==='tiled')void exportTiled();});
$('save-json').onclick=()=>{settleEndedStroke();if(stroke||fillBusy||exportBusy)return;download(new Blob([serialize(state)],{type:'application/json'}),'rural-craft-map.json');dirty=false;status('Layihə saxlanıldı.');};
$('load-json').onclick=()=>{settleEndedStroke();$('json-file').click();};
function activateProfile(next){
 if(next.id===engine.packId&&next.season===activeProfile.season)return false;
 cancelWaterTimer();waterEnabled=false;waterNeedsStatic=false;waterLimited=false;
 renderer.setWaterMotion(null);waterButton.setAttribute('aria-pressed','false');
 activeProfile=next;({manifest,engine,images}=next);MATERIALS=engine.materials;
 for(const k of profileCache.keys())if(!k.endsWith(':summer')&&k!==next.id+':'+next.season)profileCache.delete(k);
 $('season-select').value=next.season;$('season-select').disabled=next.id===LEGACY_PACK_ID;waterButton.disabled=next.season!=='summer';
 if(next.season!=='summer')waterButton.title='Su animasiyası yalnız yay atlasına uyğundur.';
 if(!engine.materialIds.has(material)||!images.has(MATERIALS.find(m=>m.id===material)?.atlas))material='grass';
 undoStack=[];redoStack=[];stampChoice=null;palette();void refreshBuiltins();return true;
}
$('json-file').onchange=async e=>{
 const f=e.target.files[0];e.target.value='';if(!f||fillBusy||exportBusy||stroke)return;
 exportBusy=true;refreshBusyActions();pauseWater();
 try{
  if(f.size>96e6)throw Error('Layihə faylı çox böyükdür.');
  const data=JSON.parse(await f.text()),packId=data.packId??LEGACY_PACK_ID;
  const next=await loadProfile(packId,data.season??'summer'),p=importProject(data,next.engine,{maxSize:viewportLimit}),loaded=new Map();
  for(const i of p.imports){const im=await loadImage(i.url);if(im.width!==i.width||im.height!==i.height)throw Error('PNG ölçüsü uyğun deyil.');loaded.set(i.url,im);}
  for(const [id,im] of loaded)sheetImages.set(id,im);
  if(!activateProfile(next))pushSnapshot(clone(state));
  restore(p,{fit:true});$('map-name').textContent='Açılmış xəritə';dirty=false;status('Layihə açıldı.');
 }catch(ex){status(ex.message||'Layihə açıla bilmədi.',true);}
 finally{exportBusy=false;refreshBusyActions();scheduleWater();}
};
$('season-select').addEventListener('change',async()=>{
 const season=$('season-select').value;if(season===activeProfile.season)return;
 settleEndedStroke();if(stroke||pan||gesture||fillBusy||exportBusy){$('season-select').value=activeProfile.season;return;}
 // Use the existing preparation lock: it also defers viewport resize/zoom.
 setFillBusy(true);status('Fəsil hazırlanır…');
 try{
  const next=await loadProfile(engine.packId,season);
  const p=clone(state);if(season==='summer')delete p.season;else p.season=season;
  const prepared=createCellCache(p,next.engine,{defer:true}); // verify every cell before atomic swap
  await prepared.rebuildAsync({yieldTask:yieldFill});
  const x=viewX,y=viewY;
  // Warm the selected season's native visible chunks without touching the
  // displayed canvas or replacing the editor's active map/profile/history.
  // Keep the same bounded LRU: old offscreen chunks can be safely rebuilt.
  stagedSeason={profile:next,cache:prepared};
  try{
   renderer.setState(p);cameraDirty=false;
   await renderer.prepareVisible({batchChunks:1,yieldTask:yieldFill});
  }catch(ex){stagedSeason=null;renderer.setState(state).render();throw ex;}
  activateProfile(next);state=p;cellCache=prepared;stagedSeason=null;
  resizeCanvas();setCamera(x,y);renderer.render();cameraDirty=false;dirty=true;refreshMapMetadata();status('Fəsil dəyişdi. Tile dekorları öz rəngində qalır; redaktə tarixçəsi yeni fəsil üçün sıfırlandı.');
 }catch(ex){$('season-select').value=activeProfile.season;status('Bu xəritədə seçilən fəslə uyğun olmayan keçid var. Əvvəlki fəsil və xəritə dəyişmədi.',true);}
 finally{stagedSeason=null;setFillBusy(false);}
});
$('new-map').onclick=()=>{settleEndedStroke();if(stroke||fillBusy||exportBusy)return;$('new-dialog').returnValue='';$('new-pack').value=engine.packId;$('new-dialog').showModal();};
$('new-dialog').addEventListener('close',async()=>{
 if($('new-dialog').returnValue!=='create')return;
 exportBusy=true;refreshBusyActions();pauseWater();
 try{
  const next=await loadProfile($('new-pack').value,'summer'),p=blank(Number($('new-width').value),Number($('new-height').value),2048,{maxSize:viewportLimit,packId:next.id});
  if(!activateProfile(next))pushSnapshot(clone(state));
  restore(p,{fit:true});$('map-name').textContent='Yeni xəritə';status('Boş xəritə hazırdır.');
 }catch(ex){status(ex.message||'Yeni xəritə açıla bilmədi.',true);}
 finally{exportBusy=false;refreshBusyActions();scheduleWater();}
});
const detailLabels={
 'flagstone-path-narrow':'Dar daş cığır', 'flagstone-path-wide':'Enli daş cığır', 'flagstone-path-tapers':'Yol en keçidləri', 'flagstone-stepping':'Addım daşları', 'flagstone-stepping-contact':'Addım daşları · kölgə',
 'forest-edge-overlays':'Meşə kənarı', 'tall-grass-stamps':'Hündür və biçilmiş otlar', 'wetland-reeds-sedges':'Bataqlıq bitkiləri', 'rocky-shore-ford-stones':'Dayaz keçid daşları',
 'grass-decor-stamps':'Ot detalları', 'spring-accents':'Yaz çiçəkləri', 'autumn-accents':'Payız yarpaqları', 'winter-light-snowbank':'Az qar kənarı', 'grass-snowbank-light':'Az qar', 'grass-snowbank-heavy':'Çox qar'
};
async function refreshBuiltins(){
 const details=$('builtin-panel');details.hidden=engine.packId===LEGACY_PACK_ID;if(details.hidden)return;
 const r=await getRegistry(),selected=$('builtin-select').value;$('builtin-select').replaceChildren();
 for(const s of r.optional){if(!detailLabels[s.id])continue;const o=document.createElement('option');o.value=s.id;o.textContent=detailLabels[s.id];$('builtin-select').append(o);}
 if([...$('builtin-select').options].some(o=>o.value===selected))$('builtin-select').value=selected;
}
$('builtin-add').onclick=async()=>{
 settleEndedStroke();if(stroke||fillBusy||exportBusy||engine.packId===LEGACY_PACK_ID)return;
 const id=$('builtin-select').value;
 exportBusy=true;refreshBusyActions();pauseWater();
 try{
  const r=await getRegistry(),entry=r.optional.find(s=>s.id===id);
  if(!entry||!detailLabels[id])throw Error('Hazır detal yoxdur.');
  const sheetId='builtin-'+id,old=state.imports.find(s=>s.id===sheetId);
  if(old){$('import-panel').open=true;refreshImportList(sheetId);status('Detal seçildi.');return;}
  if(state.imports.length>=8)throw Error('Bir layihədə ən çox 8 tileset.');
  const blob=await fetch('./assets/ts04/'+entry.image).then(r=>{if(!r.ok)throw Error('Detal yüklənmədi.');return r.blob();});
  const url=await new Promise((resolve,reject)=>{const rdr=new FileReader();rdr.onload=()=>resolve(rdr.result);rdr.onerror=reject;rdr.readAsDataURL(blob);}),im=await loadImage(url);
  const cols=im.width/32,rows=im.height/32;if(im.width%32||im.height%32||cols!==entry.columns||cols*rows!==entry.tileCount)throw Error('Detal ölçüsü uyğun deyil.');
  pushSnapshot(clone(state));state.imports.push({id:sheetId,name:detailLabels[id],size:32,width:im.width,height:im.height,url});sheetImages.set(url,im);
  $('import-panel').open=true;refreshImportList(sheetId);stampChoice={sheet:sheetId,tile:0};setTool('paint');refreshSelection();renderer.invalidateStamps().render();status('Hazır detal əlavə edildi. Tile seç və xəritədə yerləşdir.');
 }catch(ex){status(ex.message||'Hazır detal əlavə olunmadı.',true);}
 finally{exportBusy=false;refreshBusyActions();scheduleWater();}
};
$('import-png').onclick=()=>{settleEndedStroke();$('png-file').click();};
$('png-file').onchange=async e=>{
 const f=e.target.files[0];e.target.value='';if(!f)return;
 try{
  const size=Number($('tile-size').value);
  if(!Number.isInteger(size)||size<8||size>128)throw Error('Tile ölçüsü 8–128 piksel olmalıdır.');
  if(f.size>8e6||f.type!=='image/png')throw Error('8 MB-dan kiçik PNG seç.');
  const signature=new Uint8Array(await f.slice(0,8).arrayBuffer());if(![137,80,78,71,13,10,26,10].every((v,i)=>signature[i]===v))throw Error('PNG faylının imzası uyğun deyil.');
  if(state.imports.length>=8)throw Error('Bir layihədə ən çox 8 tileset.');
  const url=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(f);}),im=await loadImage(url);
  if(im.width>2048||im.height>2048||im.width%size||im.height%size||im.width*im.height/size**2>256)throw Error('PNG ölçüsü tile ölçüsünə tam bölünməli və 256 tile-dan çox olmamalıdır.');
  pauseWater();pushSnapshot(clone(state));const id='sheet-'+crypto.randomUUID();state.imports.push({id,name:f.name.slice(0,100),size,width:im.width,height:im.height,url});sheetImages.set(url,im);stampChoice={sheet:id,tile:0};refreshImportList(id);setTool('paint');refreshSelection();renderer.invalidateStamps().render();refreshMapMetadata();status('Tileset gətirildi. Tile-ı seçib xəritəyə yerləşdir.');scheduleWater();
 }catch(ex){status(ex.message||'PNG açıla bilmədi.',true);}
};
function refreshImportList(preferred=$('sheet-select').value){
 const select=$('sheet-select');select.replaceChildren();$('stamp-list').replaceChildren();
 for(const i of state.imports){const o=document.createElement('option');o.value=i.id;o.textContent=i.name;select.append(o);}
 if(state.imports.some(i=>i.id===preferred))select.value=preferred;
 if(!select.value)return;
 const imp=state.imports.find(i=>i.id===select.value),im=sheetImages.get(imp.url);if(!im)return;
 const cols=imp.width/imp.size,count=imp.width*imp.height/imp.size**2;
 for(let i=0;i<count;i++){const b=document.createElement('button');b.className='stamp-button';b.dataset.stamp=i;b.setAttribute('aria-label','Tile '+(i+1));b.setAttribute('aria-pressed','false');const c=document.createElement('canvas');c.width=imp.size;c.height=imp.size;c.getContext('2d').drawImage(im,(i%cols)*imp.size,Math.floor(i/cols)*imp.size,imp.size,imp.size,0,0,imp.size,imp.size);b.append(c);b.onclick=()=>{stampChoice={sheet:imp.id,tile:i};setTool('paint');refreshSelection();status('Tile '+(i+1)+' · Əl ilə yerləşdir');};$('stamp-list').append(b);}
 refreshSelection();
}
$('sheet-select').onchange=()=>{stampChoice=null;refreshImportList();};
document.addEventListener('keydown',e=>{
 if(e.target.closest('input,select,textarea,dialog'))return;
 const ctrl=e.ctrlKey||e.metaKey;
 if(ctrl&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?redo():undo();}
 else if(ctrl&&e.key.toLowerCase()==='y'){e.preventDefault();redo();}
 else if(ctrl&&e.key.toLowerCase()==='s'){e.preventDefault();$('save-json').click();}
 else if(!ctrl&&e.key.toLowerCase()==='b')setTool('paint');
 else if(!ctrl&&e.key.toLowerCase()==='e')setTool('erase');
 else if(!ctrl&&e.key.toLowerCase()==='f')setTool('fill');
 else if(!ctrl&&e.key.toLowerCase()==='i'){pickNext=true;hideCursor();status('Material götür · Xəritədə seç.');}
 else if(!ctrl&&e.key.toLowerCase()==='g')$('toggle-grid').click();
 else if(e.code==='Space'){e.preventDefault();spaceHeld=true;hideCursor();canvas.classList.add('panning');}
});
document.addEventListener('keyup',e=>{if(e.code==='Space'){spaceHeld=false;if(!pan&&!gesture)canvas.classList.remove('panning');}});
$('season-select').value=activeProfile.season;$('season-select').disabled=engine.packId===LEGACY_PACK_ID;palette();fitInitial();status();void refreshBuiltins();
new ResizeObserver(()=>resizeViewport()).observe(viewport);
