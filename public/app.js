import {projectImportIssue} from './document-mode.js'
import {worldPixel,simplifyStroke} from './curve-controls.js'
const $=id=>document.getElementById(id), NS='http://www.w3.org/2000/svg'
const cols={g:'#77955b',s:'#a67e50',v:'#8e927a',f:'#8c9690',t:'#72513d'}, names={g:'ot',s:'torpaq',v:'çınqıl',f:'daş döşəmə',t:'şumlanmış'}
const relief=[['height','↑ Hündürlük'],['erase','− Relyefi sil'],['ramp','Rampa'],['remove-ramp','Rampanı sil']]
const materials=[['grass','Ot','g'],['soil','Torpaq','s'],['gravel','Çınqıl','v'],['flagstone','Daş döşəmə','f'],['tilled','Şumlanmış','t']]
const features=[['path','Cığır'],['river','Çay'],['lake','Göl'],['bridge','Körpü']],limits={path:[2,32,6,64],river:[2,16,16,180],lake:[3,16],bridge:[2,2,12,32]}
const materialTools=new Set(materials.map(a=>a[0])),featureTools=new Set(features.map(a=>a[0])),hcolors=['','#9fb676','#bfd093','#d1deaa']
const s={current:null,tool:'height',busy:false,points:[],past:[],future:[],drag:null,title:'Nümunə vadi',engine:null,focus:[0,0],grid:[],saved:null,featureIndex:null,draftDirty:false,trace:null,moveNode:null}
const copy=structuredClone,dirty=()=>s.current&&JSON.stringify(s.current.recipe)!==s.saved
const canLeave=()=>!(dirty()||s.draftDirty)||window.confirm('Cari xəritədə və ya nöqtə qaralamasında saxlanmamış dəyişikliklər var. Davam etmək istəyirsiniz?')
const discardDraft=()=>!s.draftDirty||window.confirm('Tətbiq edilməmiş nəzarət nöqtələri ləğv edilsin?')
function status(msg,kind='ok'){$('status').textContent=msg;$('statusDot').className='dot '+kind}
async function req(path,payload){const r=await fetch('/api/'+path,payload===undefined?undefined:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}),d=await r.json();if(!r.ok)throw Error(d.error);return d}
function list(r,t){return t==='path'?r.paths:r.water?.[t==='river'?'rivers':t==='lake'?'lakes':'bridges']}
const hasWidth=t=>t==='path'||t==='river'
const defaultWidth=()=>Math.round(+$('featureWidth').value)
function refreshFeatureList(){
 const select=$('featureExisting');select.replaceChildren(new Option('Yeni element','new'))
 const items=s.current&&featureTools.has(s.tool)?list(s.current.recipe,s.tool)??[]:[]
 for(let i=0;i<items.length;i++)select.append(new Option((s.tool==='path'?'Cığır':s.tool==='river'?'Çay':s.tool==='lake'?'Göl':'Körpü')+' '+(i+1),'i'+i))
 if(s.featureIndex!==null&&s.featureIndex<items.length)select.value='i'+s.featureIndex
 else {s.featureIndex=null;select.value='new'}
}
function pointList(){
 const holder=$('pointList');holder.replaceChildren()
 const fields=hasWidth(s.tool)?['x','y','width']:['x','y']
 for(const [i,p] of s.points.entries()){
  const row=document.createElement('div');row.className='node';row.style.gridTemplateColumns=hasWidth(s.tool)?'1fr 1fr 1fr 24px':'1fr 1fr 24px'
  for(const f of fields){const label=document.createElement('label'),input=document.createElement('input');label.textContent=f==='width'?'En':f.toUpperCase();input.type='number';input.value=p[f];input.step=1;input.dataset.index=i;input.dataset.field=f;input.setAttribute('aria-label','Nöqtə '+(i+1)+' '+(f==='width'?'eni':f));if(f==='width'){input.min=limits[s.tool][2];input.max=limits[s.tool][3]}else{input.min=s.tool==='path'?0:-128;const axis=f==='x'?s.grid[0]?.length:s.grid.length;input.max=(axis??24)*32+(s.tool==='path'?-1:128)}
   input.onchange=()=>{const n=+input.value;if(!Number.isInteger(n)||n<+input.min||n>+input.max){input.value=p[f];status('Nöqtə koordinatı və ya eni həddən kənardır.','error');return}p[f]=n;s.draftDirty=true;highlight();controls()};label.append(input);row.append(label)}
  const remove=document.createElement('button');remove.type='button';remove.textContent='×';remove.setAttribute('aria-label','Nöqtə '+(i+1)+' sil');remove.onclick=()=>{if(s.busy)return;s.points.splice(i,1);s.draftDirty=true;pointList();highlight();controls()};row.append(remove)
  if(p.rampApproach){const note=document.createElement('span');note.className='node-note';note.textContent='Rampa bağlantısı qorunur';row.append(note)}
  holder.append(row)
 }
 if(!s.points.length){const p=document.createElement('p');p.className='help';p.textContent='Plan üzərində yeni nöqtələr seçin.';holder.append(p)}
}
function loadExisting(value){
 if(!discardDraft()){$('featureExisting').value=s.featureIndex===null?'new':'i'+s.featureIndex;return}
 s.featureIndex=value==='new'?null:Number(value.slice(1));s.points=[];s.draftDirty=false
 const entry=s.featureIndex===null?null:list(s.current.recipe,s.tool)?.[s.featureIndex]
 if(entry){if(s.tool==='path')s.points=copy(entry)
  else if(s.tool==='bridge'){s.points=[{x:entry.from[0],y:entry.from[1]},{x:entry.to[0],y:entry.to[1]}];$('featureWidth').value=entry.width}
  else s.points=entry.map(p=>({x:p[0],y:p[1],...(s.tool==='river'?{width:p[2]}:{})}))
  if(hasWidth(s.tool))$('featureWidth').value=s.points[0].width
 }
 pointList();highlight();controls()
}
function controls(){
 for(const id of ['newMap','exampleMap','openMap'])$(id).disabled=s.busy
 for(const id of ['saveMap','exportPNG','exportZIP','exportTarget'])$(id).disabled=s.busy||!s.current||s.draftDirty
 $('undo').disabled=s.busy||!s.past.length;$('redo').disabled=s.busy||!s.future.length;$('plan').setAttribute('aria-busy',String(s.busy))
 const feat=featureTools.has(s.tool),ramp=['ramp','remove-ramp'].includes(s.tool)
 for(const b of document.querySelectorAll('[data-tool]')){const active=b.dataset.tool===s.tool;b.classList.toggle('selected',active);b.setAttribute('aria-pressed',String(active));b.disabled=s.busy}
 $('heightSettings').hidden=s.tool!=='height';$('rampSettings').hidden=s.tool!=='ramp';$('radiusSettings').hidden=feat||ramp;$('fillSettings').hidden=feat||ramp;$('radius').disabled=$('fill').checked||s.busy;$('featureSettings').hidden=!feat;$('widthSettings').hidden=s.tool==='lake'
 if(feat){const [min,max]=limits[s.tool];$('pointsInfo').textContent=s.points.length+' / '+max+' nöqtə · '+(s.draftDirty?'tətbiq edilməyib':'ən az '+min);$('featureMode').querySelector('[value=freehand]').disabled=!hasWidth(s.tool);$('featureExisting').disabled=s.busy||!s.current;$('applyFeature').disabled=s.busy||!s.current||s.points.length<min;$('clearPoints').disabled=s.busy||(!s.points.length&&!s.draftDirty&&s.featureIndex===null);$('removeFeature').disabled=s.busy||!s.current||!list(s.current.recipe,s.tool)?.length}
 $('toolHelp').textContent=feat?($('featureMode').value==='freehand'?'Plan üzərində sərbəst xətt çəkin. Mühərrik üçün native nəzarət nöqtələri saxlanır.':'Piksel nöqtələrini seçin; mövcud nöqtəni sürüşdürə və dəqiq X/Y/en yaza bilərsiniz.'):ramp?'Rampa uyğun aşağı və yuxarı səviyyələr arasında qurulur.':'Plan üzərində basıb sürüşdürün. Buraxdıqda mühərrik yoxlayır.'
}
function selectTool(t){if(s.busy||t===s.tool||!discardDraft())return;s.tool=t;s.points=[];s.drag=null;s.trace=null;s.moveNode=null;s.featureIndex=null;s.draftDirty=false;if(featureTools.has(t)&&t!=='lake'){const [,,min,max]=limits[t];$('featureWidth').min=min;$('featureWidth').max=max;$('featureWidth').value=Math.max(min,Math.min(max,+$('featureWidth').value||24))}if(!hasWidth(t)&&$('featureMode').value==='freehand')$('featureMode').value='precise';refreshFeatureList();pointList();highlight();controls()}
for(const [id,items] of [['reliefTools',relief],['materialTools',materials],['featureTools',features]])for(const [k,label,c] of items){const b=document.createElement('button');b.className='tool';b.dataset.tool=k;b.type='button';if(c){const mark=document.createElement('span');mark.className='swatch';mark.style.background=cols[c];b.append(mark)}b.append(label);b.addEventListener('click',()=>selectTool(k));$(id).append(b)}
function addSvg(type,attrs){const el=document.createElementNS(NS,type);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));$('featureOverlay').append(el)}
function drawFeatures(r){
 const o=$('featureOverlay');o.replaceChildren();o.setAttribute('viewBox','0 0 '+r.elevation.heights[0].length*32+' '+r.elevation.heights.length*32);o.setAttribute('preserveAspectRatio','none')
 const stroke=(a,width,ink)=>addSvg('polyline',{points:a.map(p=>p.join(',')).join(' '),fill:'none',stroke:ink,'stroke-width':width,'stroke-linecap':'round','stroke-linejoin':'round',opacity:.86})
 for(const lake of r.water?.lakes??[])addSvg('polygon',{points:lake.map(p=>p.join(',')).join(' '),fill:'#659dae',stroke:'#97c8cd','stroke-width':3,opacity:.86})
 for(const river of r.water?.rivers??[])for(let i=1;i<river.length;i++)stroke([river[i-1].slice(0,2),river[i].slice(0,2)],(river[i-1][2]+river[i][2])/2,'#659dae')
 for(const path of r.paths??[])for(let i=1;i<path.length;i++)stroke([[path[i-1].x,path[i-1].y],[path[i].x,path[i].y]],(path[i-1].width+path[i].width)/2,'#caab75')
 for(const b of r.water?.bridges??[])stroke([b.from,b.to],b.width,'#d6c197')
 const pts=s.trace??s.points.map(p=>[p.x,p.y]);if(pts.length>1)addSvg(s.tool==='lake'&&pts.length>=3?'polygon':'polyline',{points:pts.map(p=>p.join(',')).join(' '),stroke:'#f0f9b1','stroke-width':3,'stroke-dasharray':'6 4',fill:s.tool==='lake'?'#e7f1a733':'none'})
 for(const [x,y] of (s.trace?[]:pts))addSvg('circle',{cx:x,cy:y,r:6,fill:'#f6ffbb',stroke:'#1e3729','stroke-width':2})
}
function highlight(){for(const node of $('plan').querySelectorAll('.pending'))node.classList.remove('pending');for(const [x,y] of s.drag??[])s.grid[y]?.[x]?.classList.add('pending');if(s.current)drawFeatures(s.current.recipe)}
function focus([x,y]){const old=s.grid[s.focus[1]]?.[s.focus[0]],next=s.grid[y]?.[x];if(old)old.tabIndex=-1;if(next)next.tabIndex=0;s.focus=[x,y];$('coordinates').textContent='X '+(x+1)+' · Y '+(y+1)}
function drawPlan(){
 const r=s.current.recipe,rows=r.elevation.heights,w=rows[0].length,plan=$('plan'),hadFocus=plan.contains(document.activeElement)
 const ramps=new Map(r.elevation.ramps.map(([x,y])=>[x+','+y,'↓']));for(const p of r.elevation.lateralRamps??[])ramps.set(p.x+','+p.y,p.direction==='east'?'→':'←')
 plan.style.gridTemplateColumns='repeat('+w+',minmax(0,1fr))';plan.style.gridTemplateRows='repeat('+rows.length+',minmax(0,1fr))';plan.style.aspectRatio=w+' / '+rows.length;plan.parentElement.style.setProperty('--plan-aspect',w/rows.length)
 plan.setAttribute('aria-rowcount',rows.length);plan.setAttribute('aria-colcount',w);s.focus=[Math.min(s.focus[0],w-1),Math.min(s.focus[1],rows.length-1)];s.grid=[]
 const frag=document.createDocumentFragment();for(let y=0;y<rows.length;y++){const row=document.createElement('div');row.setAttribute('role','row');row.style.display='contents';s.grid[y]=[]
 for(let x=0;x<w;x++){const b=document.createElement('button'),h=+rows[y][x],m=r.materials?.[y]?.[x]??'g',ramp=ramps.get(x+','+y);b.type='button';b.className='cell'+(h?' raised':'')+(ramp?' ramp':'');Object.assign(b.dataset,{x,y,height:h,material:m});b.style.setProperty('--cell',h?hcolors[h]:cols[m]);b.textContent=ramp??(h||'');b.setAttribute('role','gridcell');b.setAttribute('aria-label',`Xana ${x+1}, ${y+1}; səviyyə ${h}; ${names[m]}${ramp?'; rampa':''}`);b.setAttribute('aria-rowindex',y+1);b.setAttribute('aria-colindex',x+1);b.tabIndex=x===s.focus[0]&&y===s.focus[1]?0:-1;s.grid[y][x]=b;row.append(b)}frag.append(row)}
 plan.replaceChildren(frag);if(hadFocus)s.grid[s.focus[1]][s.focus[0]].focus({preventScroll:true});highlight()
}
function zoom(){if(!s.current)return;const z=$('zoom').value,i=$('preview');$('previewViewport').classList.toggle('native-view',z!=='fit');i.style.width=z==='fit'?'':s.current.metadata.width*+z+'px';i.style.height=z==='fit'?'':s.current.metadata.height*+z+'px'}
function draw(){if(!s.current)return;const {recipe,metadata,data,fingerprint}=s.current;$('mapTitle').textContent=s.title+(dirty()?' *':'');$('mapSize').textContent=recipe.elevation.heights[0].length+' × '+recipe.elevation.heights.length+' xana';$('renderSize').textContent=metadata.width+' × '+metadata.height+' px';$('preview').hidden=false;$('preview').src='data:image/png;base64,'+data;$('planLoading').hidden=true;$('previewLoading').hidden=true;$('renderInfo').textContent='Yoxlanmış render · '+fingerprint.slice(0,8);$('renderInfo').title=fingerprint;drawPlan();zoom();controls()}
function accept(next,record=true){if(record&&s.current&&JSON.stringify(next.recipe)!==JSON.stringify(s.current.recipe)){s.past.push(s.current);if(s.past.length>30)s.past.shift();s.future=[]}s.current=next;s.points=[];s.drag=null;s.trace=null;s.moveNode=null;s.featureIndex=null;s.draftDirty=false;refreshFeatureList();pointList();draw()}
function reset(next,title){s.past=[];s.future=[];s.title=title;s.saved=JSON.stringify(next.recipe);s.focus=[0,0];accept(next,false)}
async function perform(fn,msg='Dəyişiklik tətbiq olundu.'){if(s.busy)return;s.busy=true;controls();status('Mühərrik yoxlayır…','busy');try{await fn();status(msg)}catch(e){s.drag=null;s.trace=null;s.moveNode=null;highlight();status('Dəyişiklik tətbiq edilmədi: '+e.message,'error')}finally{s.busy=false;controls()}}
function point(e){const a=$('plan').getBoundingClientRect(),w=s.grid[0]?.length,h=s.grid.length,x=Math.floor((e.clientX-a.left)/a.width*w),y=Math.floor((e.clientY-a.top)/a.height*h);return x>=0&&y>=0&&x<w&&y<h?[x,y]:null}
function exactPoint(e){const a=$('plan').getBoundingClientRect();return worldPixel(e.clientX,e.clientY,a,s.grid[0].length*32,s.grid.length*32)}
function collect(p){if(s.points.length>=limits[s.tool][1])return status('Nöqtə limiti dolub.','error');const [x,y]=p,prev=s.points.at(-1);if(prev&&Math.hypot(prev.x-x,prev.y-y)<2)return;if(s.tool==='lake'&&s.points.some(q=>q.x===x&&q.y===y))return;s.points.push({x,y,...(hasWidth(s.tool)?{width:defaultWidth()}: {})});s.draftDirty=true;pointList();highlight();controls();status('Native nəzarət nöqtəsi əlavə edildi.')}
function hitNode(p){const a=$('plan').getBoundingClientRect(),range=Math.max(7,10*s.grid[0].length*32/a.width);let nearest=-1,best=range;for(const [i,q] of s.points.entries()){const d=Math.hypot(q.x-p[0],q.y-p[1]);if(d<=best){nearest=i;best=d}}return nearest}
function freehandEnd(){const sampled=simplifyStroke(s.trace??[],limits[s.tool][1],{spacing:2,tolerance:3});s.trace=null;if(sampled.length<2){highlight();return status('Daha uzun xətt çəkin.','error')}s.points=sampled.map(([x,y])=>({x,y,width:defaultWidth()}));s.draftDirty=true;pointList();highlight();controls();status('Sərbəst xətt '+s.points.length+' native nöqtəyə çevrildi. Tətbiq etməzdən əvvəl redaktə edə bilərsiniz.')}

function paint(points){if(!points.length||!s.current||s.busy)return;const t=s.tool,ramp=['ramp','remove-ramp'].includes(t),fill=!ramp&&$('fill').checked,stroke={kind:t,points:fill?points.slice(0,1):points,radius:ramp||fill?0:+$('radius').value,selection:fill?'fill':'stroke'};if(t==='height')stroke.height=+$('height').value;if(t==='ramp')stroke.direction=$('rampDirection').value;return perform(async()=>accept(await req('stroke',{recipe:s.current.recipe,stroke,mode:materialTools.has(t)?'material':'height'})),'Fırça tətbiq edildi.')}
const plan=$('plan')
plan.addEventListener('pointerdown',e=>{if(s.busy||!s.current||e.button!==0)return;const p=point(e);if(!p)return;e.preventDefault();focus(p);s.grid[p[1]][p[0]].focus({preventScroll:true});
 if(featureTools.has(s.tool)){const q=exactPoint(e),mode=$('featureMode').value;if(!q)return;if(mode==='freehand'&&hasWidth(s.tool)){if(s.points.some(n=>n.rampApproach))return status('Rampa bağlantılı cığırı nöqtələrdən redaktə edin.','error');if(!discardDraft())return;s.trace=[q];plan.setPointerCapture(e.pointerId);highlight();return}
 const hit=hitNode(q);if(hit>=0){s.moveNode=hit;plan.setPointerCapture(e.pointerId);return}collect(mode==='center'?[p[0]*32+16,p[1]*32+16]:q);return}
 s.drag=[p];plan.setPointerCapture(e.pointerId);highlight()})
plan.addEventListener('pointermove',e=>{const p=point(e);if(!p)return;const q=exactPoint(e);$('coordinates').textContent=featureTools.has(s.tool)&&q?'PX '+q[0]+' · '+q[1]:'X '+(p[0]+1)+' · Y '+(p[1]+1);
 if(s.trace&&q){const last=s.trace.at(-1);if(s.trace.length<2048&&Math.hypot(q[0]-last[0],q[1]-last[1])>=3){s.trace.push(q);highlight()}return}
 if(s.moveNode!==null&&q){const n=s.points[s.moveNode];if(n.x!==q[0]||n.y!==q[1]){n.x=q[0];n.y=q[1];s.draftDirty=true;highlight();controls()}return}
 if(!s.drag||s.busy||$('fill').checked&&!['ramp','remove-ramp'].includes(s.tool))return;const last=s.drag.at(-1);if(s.drag.length<400&&(p[0]!==last[0]||p[1]!==last[1])){s.drag.push(p);highlight()}})
plan.addEventListener('pointerup',e=>{if(s.trace){const q=exactPoint(e),last=s.trace.at(-1);if(q&&(q[0]!==last[0]||q[1]!==last[1])&&s.trace.length<2048)s.trace.push(q);if(plan.hasPointerCapture(e.pointerId))plan.releasePointerCapture(e.pointerId);freehandEnd();return}
 if(s.moveNode!==null){s.moveNode=null;if(plan.hasPointerCapture(e.pointerId))plan.releasePointerCapture(e.pointerId);pointList();highlight();controls();return}
 if(!s.drag)return;const p=s.drag;s.drag=null;if(plan.hasPointerCapture(e.pointerId))plan.releasePointerCapture(e.pointerId);highlight();paint(p)})
plan.addEventListener('pointercancel',()=>{s.drag=null;s.trace=null;s.moveNode=null;pointList();highlight();controls()})
plan.addEventListener('focusin',e=>{const c=e.target.closest('.cell');if(c)focus([+c.dataset.x,+c.dataset.y])})
plan.addEventListener('keydown',e=>{if(!s.current||s.busy)return;let [x,y]=s.focus;switch(e.key){case'ArrowLeft':x--;break;case'ArrowRight':x++;break;case'ArrowUp':y--;break;case'ArrowDown':y++;break;case'Enter':case' ':e.preventDefault();featureTools.has(s.tool)?collect([x*32+16,y*32+16]):paint([[x,y]]);return;default:return}e.preventDefault();x=Math.max(0,Math.min(s.grid[0].length-1,x));y=Math.max(0,Math.min(s.grid.length-1,y));focus([x,y]);s.grid[y][x].focus()})
$('zoom').onchange=zoom;$('fill').onchange=controls
$('featureExisting').onchange=()=>loadExisting($('featureExisting').value)
$('featureMode').onchange=controls
$('featureWidth').onchange=()=>{if(s.tool==='bridge'&&s.featureIndex!==null){s.draftDirty=true;controls()}}
$('clearPoints').onclick=()=>{s.points=[];s.trace=null;s.moveNode=null;s.featureIndex=null;s.draftDirty=false;refreshFeatureList();pointList();highlight();controls();status('Nöqtə qaralaması ləğv edildi.')}
$('applyFeature').onclick=()=>{const t=s.tool,r=copy(s.current.recipe),p=s.points,width=defaultWidth(),[min,max,wmin,wmax]=limits[t];if(p.length<min||p.length>max||wmin&&(!Number.isInteger(width)||width<wmin||width>wmax))return status('Nöqtə sayı və en hədlərini yoxlayın.','error');let target,entry
 if(t==='path'){target=r.paths;entry=copy(p)}
 else{r.water??={rivers:[],lakes:[],artRevision:2};if(t==='river'){target=r.water.rivers;entry=p.map(q=>[q.x,q.y,q.width])}else if(t==='lake'){target=r.water.lakes;entry=p.map(q=>[q.x,q.y])}else{r.water.bridges??=[];target=r.water.bridges;entry={from:[p[0].x,p[0].y],to:[p[1].x,p[1].y],width}}}
 if(s.featureIndex===null)target.push(entry);else target[s.featureIndex]=entry
 perform(async()=>accept(await req('render',{recipe:r})),'Native nöqtələr SpriteForge əyri həndəsəsi ilə tətbiq edildi.')
}
$('removeFeature').onclick=()=>{if(!discardDraft())return;const r=copy(s.current.recipe),l=list(r,s.tool);if(!l?.length)return;l.splice(s.featureIndex??(l.length-1),1);perform(async()=>accept(await req('render',{recipe:r})),'Element silindi.')}

function undo(){if(s.busy||!s.past.length||!discardDraft())return;s.future.push(s.current);accept(s.past.pop(),false);status('Əvvəlki vəziyyət bərpa edildi.')}
function redo(){if(s.busy||!s.future.length||!discardDraft())return;s.past.push(s.current);accept(s.future.pop(),false);status('Dəyişiklik təkrar tətbiq edildi.')}
$('undo').onclick=undo;$('redo').onclick=redo
document.addEventListener('keydown',e=>{if(['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName))return;if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?redo():undo()}})
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function safeName(){return s.title.replace(/[^\p{L}\p{N}_-]+/gu,'-').slice(0,64)||'terrain'}
$('saveMap').onclick=()=>{download(new Blob([JSON.stringify({schema:'terrain-studio.map.v1',engine:s.engine,title:s.title,recipe:s.current.recipe},null,2)+'\n'],{type:'application/json'}),safeName()+'.json');s.saved=JSON.stringify(s.current.recipe);$('mapTitle').textContent=s.title;status('Redaktə olunan resept endirməyə verildi.')}
$('exportPNG').onclick=()=>{const bytes=Uint8Array.from(atob(s.current.data),c=>c.charCodeAt(0));download(new Blob([bytes],{type:'image/png'}),safeName()+'.png');status('Native PNG endirməyə verildi.')}
$('exportZIP').onclick=()=>{if(s.busy||s.draftDirty||!s.current)return;const target=$('exportTarget').value;perform(async()=>{const out=await req('world/export',{recipe:s.current.recipe,target});const bytes=Uint8Array.from(atob(out.data),c=>c.charCodeAt(0));download(new Blob([bytes],{type:'application/zip'}),safeName()+'-'+target+'.zip')},'Yoxlanmış ZIP endirməyə verildi. Mənbə JSON ayrıca saxlanılır.')}
$('openMap').onclick=()=>{if(canLeave())$('importFile').click()}
$('importFile').onchange=()=>{const f=$('importFile').files[0];$('importFile').value='';if(!f)return;perform(async()=>{if(f.size>200000)throw Error('Fayl 200 KB-dan böyükdür.');const d=JSON.parse(await f.text()),issue=projectImportIssue(d,'world');if(issue)throw Error(issue);if(d.schema&&d.schema!=='terrain-studio.map.v1')throw Error('Naməlum format.');if(d.schema&&d.engine!==s.engine)throw Error('Mühərrik versiyası uyğun deyil.');reset(await req('render',{recipe:d.schema?d.recipe:d}),typeof d.title==='string'?d.title.slice(0,64):f.name.replace(/\.json$/i,'').slice(0,64))},'Xəritə resepti açıldı, mühərrik yenidən hesabladı.')}
$('newMap').onclick=()=>{if(canLeave())$('newDialog').showModal()};$('closeDialog').onclick=()=>$('newDialog').close()
$('newForm').onsubmit=e=>{e.preventDefault();if(!$('newForm').reportValidity())return;const p={width:+$('newWidth').value,height:+$('newHeight').value,seed:+$('newSeed').value},title=$('mapName').value.trim()||'Yeni xəritə';$('newDialog').close();perform(async()=>reset(await req('new',p),title),'Yeni xəritə yaradıldı.')}
$('exampleMap').onclick=()=>{if(canLeave())perform(async()=>reset(await req('example'),'Nümunə vadi'),'Nümunə xəritə açıldı.')}
controls();perform(async()=>{const i=await req('info');s.engine=i.engine;$('engineInfo').textContent='SpriteForge · '+i.engine.slice(0,7);reset(await req('example'),'Nümunə vadi')},'Hazır · plan üzərində fırça və ya nəzarət nöqtələrini sınayın.')

let modeNavigating=false
for(const link of document.querySelectorAll('a.mode-link'))link.addEventListener('click',e=>{
 // Modifier clicks/new-tab links leave this document alive and must never
 // suppress its unload protection.
 if(e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||(link.target&&link.target!=='_self'))return
 e.preventDefault()
 if(s.busy||!canLeave())return
 modeNavigating=true
 try{location.assign(link.href)}finally{setTimeout(()=>{modeNavigating=false},1000)}
})
window.addEventListener('beforeunload',e=>{
 if(!modeNavigating&&(dirty()||s.draftDirty)){e.preventDefault();e.returnValue=''}
})
