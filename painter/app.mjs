import {TILE,MATERIALS,makeResolver,blank,clone,starter,buildCells,paint,brushPoints,pointsBetween,importProject,serialize,cellColors,beginEraseTarget,eraseStampSegment} from './core.mjs';
const $=id=>document.getElementById(id);
const canvas=$('map'),ctx=canvas.getContext('2d',{alpha:false});
const manifest=await fetch('./assets/terrain.json').then(r=>{if(!r.ok)throw Error('Atlas yüklənmədi');return r.json();});
const engine=makeResolver(manifest);
async function loadImage(src){const im=new Image();im.src=src;await im.decode();return im;}
const images=new Map(await Promise.all([...manifest.atlases,...(manifest.triads??[])].map(async a=>[a.id,await loadImage(a.image)])));
let state=starter(engine),undoStack=[],redoStack=[],material=window.innerWidth<=660?'soil':'river',tool='paint',brushSize=2,zoom=1,grid=false,stampChoice=null,sheetImages=new Map(),stroke=null,dirty=false;
const zoomLevels=[0.25,0.375,0.45,0.5,0.75,1,1.5,2,3,4];
const describe=()=>tool==='erase'?'Silgi':stampChoice?'Tile yerləşdir':MATERIALS.find(m=>m.id===material).name;
function status(note='',warning=false){const el=$('status'),message=note||describe()+' · Xəritədə çək';if(el.textContent!==message)el.textContent=message;el.classList.toggle('warn',warning);}
function refreshHistory(){const u=$('undo'),r=$('redo');u.disabled=!undoStack.length;r.disabled=!redoStack.length;}
function markRect(cells,x,y,w,h){for(let b=Math.max(0,Math.floor(y/TILE));b<=Math.min(state.h-1,Math.ceil((y+h)/TILE)-1);b++)for(let a=Math.max(0,Math.floor(x/TILE));a<=Math.min(state.w-1,Math.ceil((x+w)/TILE)-1);a++)cells.add(b*state.w+a);}
function markTerrain(cells,points){for(const [x,y] of points)markRect(cells,(x-2)*TILE,(y-2)*TILE,4*TILE,4*TILE);}
function drawTile(c,atlas,tid,x,y,w=32,h=32){const a=engine.byId.get(atlas),im=images.get(atlas);c.imageSmoothingEnabled=false;c.drawImage(im,(tid%a.columns)*TILE,Math.floor(tid/a.columns)*TILE,TILE,TILE,x,y,w,h);}
function drawStamps(cells=null){
 for(const s of state.stamps){const imp=state.imports.find(i=>i.id===s.sheet),im=imp&&sheetImages.get(imp.url);if(!imp||!im)continue;if(cells){let intersects=false;for(let b=Math.floor(s.y/TILE);b<Math.ceil((s.y+imp.size)/TILE)&&!intersects;b++)for(let a=Math.floor(s.x/TILE);a<Math.ceil((s.x+imp.size)/TILE);a++)if(cells.has(b*state.w+a)){intersects=true;break;}if(!intersects)continue;}const cols=imp.width/imp.size;ctx.drawImage(im,(s.tile%cols)*imp.size,Math.floor(s.tile/cols)*imp.size,imp.size,imp.size,s.x,s.y,imp.size,imp.size);}
}
function drawTerrainUpdates(dirtyCells){
 if(!dirtyCells.size)return;
 for(const i of dirtyCells){const x=i%state.w,y=Math.floor(i/state.w),q=engine.resolve(cellColors(state,x,y),x,y,state.seed);if(!q)throw Error('Uyğun olmayan tile');drawTile(ctx,q.atlas,q.tile,x*TILE,y*TILE);}
 if(state.stamps.length){ctx.save();ctx.beginPath();for(const i of dirtyCells)ctx.rect((i%state.w)*TILE,Math.floor(i/state.w)*TILE,TILE,TILE);ctx.clip();drawStamps(dirtyCells);ctx.restore();}
}
function drawMap(){
 if(canvas.width!==state.w*TILE||canvas.height!==state.h*TILE){canvas.width=state.w*TILE;canvas.height=state.h*TILE;resizeCanvas();}
 ctx.imageSmoothingEnabled=false;
 const cells=buildCells(state,engine);
 for(let i=0;i<cells.length;i++){const q=cells[i];drawTile(ctx,q.atlas,q.tile,(i%state.w)*TILE,Math.floor(i/state.w)*TILE);}
 drawStamps();
 $('dimensions').textContent=state.w+' × '+state.h+' · '+TILE+'px';refreshHistory();
}
function resizeCanvas(){pointerRect=null;canvas.style.width=canvas.width*zoom+'px';canvas.style.height=canvas.height*zoom+'px';$('grid-overlay').style.backgroundSize=(TILE*zoom)+'px '+(TILE*zoom)+'px';$('zoom-value').textContent=Math.round(zoom*100)+'%';}
function setZoom(i){
 const next=zoomLevels[Math.max(0,Math.min(zoomLevels.length-1,i))];
 if(next===zoom)return;zoom=next;resizeCanvas();cursorKey='';$('cursor').style.display='none';
}
function fitInitial(){const view=$('viewport');const mobile=window.innerWidth<=660,availableW=view.clientWidth-(mobile?22:60),availableH=view.clientHeight-(mobile?22:45);const max=Math.min(availableW/canvas.width,availableH/canvas.height,1);zoom=zoomLevels.findLast(z=>z<=max)??0.25;resizeCanvas();}
function palette(){
 const div=$('palette');div.replaceChildren();
 for(const g of [...new Set(MATERIALS.map(x=>x.group))]){
  const section=document.createElement('section'),header=document.createElement('h2');header.className='group-title';header.textContent=g;section.append(header);
  const items=document.createElement('div');items.className='group-grid';section.append(items);
  for(const m of MATERIALS.filter(m=>m.group===g)){
   const b=document.createElement('button');b.className='material';b.dataset.material=m.id;b.setAttribute('aria-label',m.name);b.setAttribute('aria-pressed','false');
   const c=document.createElement('canvas');c.width=64;c.height=32;const x=c.getContext('2d');const a=engine.byId.get(m.atlas);
   const shore=m.id==='lake'?'lake-bank':m.id==='sea'?'sea-bank':m.id==='river'||m.id==='river-shallow'?m.atlas:null;
   if(shore){const b=engine.byId.get(shore);drawTile(x,shore,b.masks[6][2],0,0);drawTile(x,m.atlas,a.masks[m.mask][5],32,0);}
   else {drawTile(x,m.atlas,a.masks[m.mask][2],0,0);drawTile(x,m.atlas,a.masks[m.mask][5],32,0);}
   const span=document.createElement('span');span.textContent=m.name;b.append(c,span);b.onclick=()=>{material=m.id;stampChoice=null;setTool('paint');refreshSelection();status();};items.append(b);
  }
  div.append(section);
 }
 refreshSelection();
}
function refreshSelection(){
 for(const b of document.querySelectorAll('[data-material]')){const selected=!stampChoice&&b.dataset.material===material;b.classList.toggle('active',selected);b.setAttribute('aria-pressed',String(selected));}
 for(const b of document.querySelectorAll('[data-stamp]')){const selected=stampChoice&&String(stampChoice.tile)===b.dataset.stamp&&stampChoice.sheet===$('sheet-select').value;b.classList.toggle('active',!!selected);b.setAttribute('aria-pressed',String(!!selected));}
}
function setTool(t){tool=t;$('paint').classList.toggle('selected',t==='paint');$('erase').classList.toggle('selected',t==='erase');$('paint').setAttribute('aria-pressed',String(t==='paint'));$('erase').setAttribute('aria-pressed',String(t==='erase'));status();}
function pushHistory(before){undoStack.push(before);if(undoStack.length>50)undoStack.shift();redoStack=[];dirty=true;}
function restore(p){state=p;stampChoice=null;refreshImportList();refreshSelection();drawMap();status();}
function undo(){settleEndedStroke();if(stroke||!undoStack.length)return;redoStack.push(clone(state));restore(undoStack.pop());status('Son hərəkət geri alındı.');}
function redo(){settleEndedStroke();if(stroke||!redoStack.length)return;undoStack.push(clone(state));restore(redoStack.pop());status('Hərəkət bərpa edildi.');}
let pointerRect=null,latestCursor=null,frameId=0,cursorKey='';
window.addEventListener('resize',()=>{pointerRect=null;cursorKey='';});
window.addEventListener('scroll',()=>{pointerRect=null;cursorKey='';},true);
function pointer(e){
 const r=pointerRect??=canvas.getBoundingClientRect(),px=Math.max(0,Math.min(canvas.width-.001,(e.clientX-r.left)*canvas.width/r.width)),py=Math.max(0,Math.min(canvas.height-.001,(e.clientY-r.top)*canvas.height/r.height));
 return {px,py,x:Math.round(px/TILE),y:Math.round(py/TILE)};
}
function showCursor(pos){
 const imp=stampChoice&&state.imports.find(i=>i.id===stampChoice.sheet);
 const n=imp&&tool!=='erase'?imp.size:brushSize*TILE,scale=(pointerRect??=canvas.getBoundingClientRect()).width/canvas.width;
 const center=imp&&tool!=='erase'?[(Math.floor(pos.px/n)+0.5)*n,(Math.floor(pos.py/n)+0.5)*n]:[(pos.x+(brushSize%2?0:0.5))*TILE,(pos.y+(brushSize%2?0:0.5))*TILE];
 const key=[center[0],center[1],n,scale,!!imp&&tool!=='erase',Math.floor(pos.px/TILE),Math.floor(pos.py/TILE)].join(':');if(key===cursorKey)return;cursorKey=key;
 const el=$('cursor');el.style.width=n*scale+'px';el.style.height=n*scale+'px';el.style.left=(center[0]-n/2)*scale+'px';el.style.top=(center[1]-n/2)*scale+'px';el.style.borderRadius=imp&&tool!=='erase'?'1px':'50%';el.style.display='block';
 $('coordinates').textContent=Math.min(state.w-1,Math.floor(pos.px/TILE))+', '+Math.min(state.h-1,Math.floor(pos.py/TILE));
}
function stampAt(px,py,choice,cells){
 const s=choice,imp=state.imports.find(i=>i.id===s?.sheet);if(!imp)return false;
 const x=Math.floor(px/imp.size)*imp.size,y=Math.floor(py/imp.size)*imp.size;
 if(x+imp.size>canvas.width||y+imp.size>canvas.height)return false;
 const old=state.stamps.findIndex(a=>a.x===x&&a.y===y&&a.sheet===s.sheet);
 if(old>=0&&state.stamps[old].tile===s.tile)return false;
 if(old>=0)state.stamps.splice(old,1);
 state.stamps.push({sheet:s.sheet,tile:s.tile,x,y});markRect(cells,x,y,imp.size,imp.size);return true;
}
function strokeStep(pos,cells){
 const last=stroke.last??pos;
 if(stroke.mode==='stamp-paint'){
  const imp=state.imports.find(i=>i.id===stroke.choice.sheet),steps=Math.max(1,Math.ceil(Math.hypot(pos.px-last.px,pos.py-last.py)/(imp.size/2)));
  for(let k=0;k<=steps;k++)if(stampAt(last.px+(pos.px-last.px)*k/steps,last.py+(pos.py-last.py)*k/steps,stroke.choice,cells))stroke.changed=true;
 }else if(stroke.mode==='stamp-erase'){
  if(eraseStampSegment(state,last,pos,!stroke.last,(s,imp)=>markRect(cells,s.x,s.y,imp.size,imp.size)))stroke.changed=true;
 }else{
  const points=pointsBetween([last.x,last.y],[pos.x,pos.y]),unique=new Map();
  for(const [x,y] of points)for(const q of brushPoints(state,x,y,stroke.width))unique.set(q[1]*(state.w+1)+q[0],q);
  const result=paint(state,[...unique.values()],stroke.mode==='terrain-erase'?'grass':stroke.material,engine);
  if(result.changed){stroke.changed=true;markTerrain(cells,result.touched);}stroke.blocked+=result.blocked;
 }
 stroke.last=pos;
}
function strokeStatus(){if(stroke.blocked)status('Bu materialların hazır birləşməsi yoxdur. Arada ot saxla.',true);else status(stroke.mode==='stamp-erase'?'Tile silinir…':stroke.mode==='terrain-erase'?'Sahə silinir…':'Çəkilir…');}
function drainStroke(flush=false){
 if(!stroke)return;
 const cells=new Set(),start=performance.now();
 while(stroke.queue.length&&(flush||performance.now()-start<6))strokeStep(stroke.queue.shift(),cells);
 drawTerrainUpdates(cells);strokeStatus();
}
function requestFrame(){if(!frameId)frameId=requestAnimationFrame(()=>{frameId=0;pointerRect=null;if(latestCursor){showCursor(latestCursor);latestCursor=null;}drainStroke();if(stroke?.queue.length)requestFrame();else if(stroke?.ended)finalizeStroke();});}
function queueSample(p){
 const last=stroke.queue.at(-1)??stroke.last;
 // Keep all terrain samples in event order: a partially accepted proposal can
 // make its blocked neighbors valid on a subsequent sample. Only identical
 // stamp coordinates can be skipped without changing erase/paint semantics.
 if(last&&stroke.mode.startsWith('stamp')&&last.px===p.px&&last.py===p.py)return;
 stroke.queue.push(p);
}
function finalizeStroke(){
 if(!stroke||stroke.queue.length)return;
 if(stroke.changed)pushHistory(stroke.before);
 const blocked=stroke.blocked;stroke=null;refreshHistory();status(blocked?'Uyğun olmayan keçid dəyişmədi. Arada ot saxla.':'',!!blocked);
}
function finishStroke(e){
 if(!stroke||stroke.ended||e&&e.pointerId!==stroke.pointerId)return;
 stroke.ended=true;drainStroke();
 if(stroke.queue.length)requestFrame();else finalizeStroke();
}
// A user-requested save/undo/new edit waits for queued edits to be applied.
// This is an explicit consistency boundary, not work on ordinary pointermove.
function settleEndedStroke(){if(stroke?.ended){drainStroke(true);finalizeStroke();}}

canvas.addEventListener('pointerdown',e=>{if(e.button!==0)return;settleEndedStroke();if(stroke)return;e.preventDefault();canvas.setPointerCapture(e.pointerId);pointerRect=null;const p=pointer(e);const mode=tool==='erase'?(beginEraseTarget(state,p.px,p.py)==='stamp'?'stamp-erase':'terrain-erase'):(stampChoice?'stamp-paint':'terrain-paint');stroke={before:clone(state),changed:false,blocked:0,pointerId:e.pointerId,last:null,queue:[p],mode,choice:stampChoice?{...stampChoice}:null,material,width:brushSize};latestCursor=p;requestFrame();});
canvas.addEventListener('pointermove',e=>{const p=pointer(e);latestCursor=p;if(stroke&&!stroke.ended&&stroke.pointerId===e.pointerId){const samples=e.getCoalescedEvents?.()??[];for(const sample of samples)queueSample(pointer(sample));const tail=samples.at?.(-1);if(!tail||tail.clientX!==e.clientX||tail.clientY!==e.clientY)queueSample(p);}requestFrame();});
canvas.addEventListener('pointerup',finishStroke);canvas.addEventListener('pointercancel',finishStroke);canvas.addEventListener('lostpointercapture',finishStroke);
canvas.addEventListener('pointerleave',()=>{if(!stroke){latestCursor=null;cursorKey='';$('cursor').style.display='none';}});
$('paint').onclick=()=>setTool('paint');$('erase').onclick=()=>setTool('erase');$('undo').onclick=undo;$('redo').onclick=redo;
$('brush-size').oninput=e=>{brushSize=Number(e.target.value);$('brush-value').textContent=brushSize;};
$('zoom-in').onclick=()=>setZoom(zoomLevels.indexOf(zoom)+1);$('zoom-out').onclick=()=>setZoom(zoomLevels.indexOf(zoom)-1);
$('toggle-grid').onclick=()=>{grid=!grid;$('grid-overlay').style.display=grid?'block':'none';$('toggle-grid').setAttribute('aria-pressed',String(grid));};
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);}
$('export-png').onclick=()=>{settleEndedStroke();canvas.toBlob(b=>{if(b){download(b,'rural-craft-map.png');status('Native PNG ixrac edildi.');}},'image/png');};
$('save-json').onclick=()=>{settleEndedStroke();download(new Blob([serialize(state)],{type:'application/json'}),'rural-craft-map.json');dirty=false;status('Layihə saxlanıldı.');};
$('load-json').onclick=()=>{settleEndedStroke();$('json-file').click();};
$('json-file').onchange=async e=>{
 const f=e.target.files[0];e.target.value='';if(!f)return;
 try{
  if(f.size>96e6)throw Error('Layihə faylı çox böyükdür.');
  const p=importProject(JSON.parse(await f.text()),engine),loaded=new Map();
  for(const i of p.imports){const im=await loadImage(i.url);if(im.width!==i.width||im.height!==i.height)throw Error('PNG ölçüsü uyğun deyil.');loaded.set(i.url,im);}
  for(const [id,im] of loaded)sheetImages.set(id,im);
  pushHistory(clone(state));restore(p);$('map-name').textContent='Açılmış xəritə';dirty=false;status('Layihə açıldı.');fitInitial();
 }catch(ex){status(ex.message||'Layihə açıla bilmədi.',true);}
};
$('new-map').onclick=()=>{settleEndedStroke();$('new-dialog').showModal();};
$('new-dialog').addEventListener('close',()=>{if($('new-dialog').returnValue==='create'){pushHistory(clone(state));restore(blank(Number($('new-width').value),Number($('new-height').value)));$('map-name').textContent='Yeni xəritə';fitInitial();status('Boş xəritə hazırdır.');}});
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
  pushHistory(clone(state));const id='sheet-'+crypto.randomUUID();state.imports.push({id,name:f.name.slice(0,100),size,width:im.width,height:im.height,url});sheetImages.set(url,im);stampChoice={sheet:id,tile:0};refreshImportList(id);setTool('paint');refreshSelection();drawMap();status('Tileset gətirildi. Tile-ı seçib xəritəyə yerləşdir.');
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
});
palette();drawMap();fitInitial();status();
