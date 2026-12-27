import {projectImportIssue,atlasError} from './document-mode.js'
const $=id=>document.getElementById(id),NAMES={grass:'Ot',soil:'Torpaq',water:'Su'},CODE={g:'grass',s:'soil',w:'water'}
const s={current:null,busy:false,tool:'grass',past:[],future:[],saved:null,focus:[0,0],drag:null,grid:[],upload:null,editor:{mode:'role',pair:'soil',mask:255,dirty:false,x:0,y:0},generation:0,pan:false}
let navigating=false
const V2='terrain-studio.atlas.v2',PAIR_NAMES={soil:'Torpaq–ot',water:'Su–ot','water-soil':'Su–torpaq'},affectedPairs=m=>m==='grass'?['soil','water']:m==='soil'?['soil','water-soil']:['water','water-soil']
const isV2=()=>s.current?.document.schema===V2,bankMode=()=>s.tool==='bankGrass'||s.tool==='bankSoil'
const copy=x=>structuredClone(x),dirty=()=>s.current&&JSON.stringify(s.current.document)!==s.saved
const canvas=$('pixelEditor'),ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingEnabled=false
function status(msg,kind='ok',raw=''){$('status').textContent=msg;$('status').title=raw;$('statusDot').className='dot '+kind;$('status').parentElement.dataset.kind=kind}
async function req(path,payload){const r=await fetch('/api/atlas/'+path,payload===undefined?undefined:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}),d=await r.json();if(!r.ok)throw Error(d.error);return d}
const imgSrc=png=>'data:image/png;base64,'+png
async function image(png){const i=new Image();i.src=imgSrc(png);await i.decode();return i}
const b64=()=>canvas.toDataURL('image/png').split(',')[1]
const editorLeave=()=>!s.editor.dirty||window.confirm('Piksel redaktorunda tətbiq edilməmiş dəyişiklik var. Ləğv edilsin?')
const projectLeave=()=>editorLeave()&&(!dirty()||window.confirm('Xəritə reseptində saxlanmamış dəyişikliklər var. Davam edilsin?'))
function download(bytes,name,type){const b=typeof bytes==='string'?Uint8Array.from(atob(bytes),c=>c.charCodeAt(0)):bytes,url=URL.createObjectURL(new Blob([b],{type})),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}
const filename=()=>s.current.document.title.replace(/[^\p{L}\p{N}_-]+/gu,'-').slice(0,64)||'material-map'
function controls(){
 for(const id of ['newMap','exampleMap','openMap','saveMap','exportPNG','settingsApply','pair','atlasPNG','replaceRole','draftPNG','applyRole','cancelRole','resetRole'])$(id).disabled=s.busy||!s.current
 $('exportTiles').disabled=s.busy||!s.current||s.editor.dirty;$('undo').disabled=s.busy||!s.past.length;$('redo').disabled=s.busy||!s.future.length
 $('applyRole').disabled=s.busy||s.editor.loading||!s.current||!s.editor.dirty;$('cancelRole').disabled=s.busy||!s.current||!s.editor.dirty
 $('resetRole').disabled=s.busy||!s.current||s.editor.mode!=='role'||!s.current.document.roles[s.editor.pair].some(r=>r.mask===s.editor.mask)
 $('radius').disabled=s.busy||$('fill').checked
 for(const b of document.querySelectorAll('#materials button,#roleGrid button'))b.disabled=s.busy
 $('shoreUpgrade').disabled=s.busy||!s.current||isV2();$('bankTools').hidden=!isV2();$('bankGrass').disabled=s.busy||!isV2();$('bankSoil').disabled=s.busy||!isV2();$('mapGrid').setAttribute('aria-busy',String(s.busy))
}
function selectTool(m){s.tool=m;setPan(false);for(const a of $('materials').children){a.classList.toggle('active',a.dataset.material===m);const b=a.querySelector('[data-action=paint]');b.classList.toggle('selected',a.dataset.material===m);b.setAttribute('aria-pressed',String(a.dataset.material===m))}for(const id of ['bankGrass','bankSoil']){$(id).classList.toggle('active',m===id);$(id).setAttribute('aria-pressed',String(m===id))}status(bankMode()?'Bütöv su komponentinin sahili üçün su xanasını seçin.':NAMES[m]+' fırçası seçildi.')}
function makeButton(label,action,handler){const b=document.createElement('button');b.type='button';b.textContent=label;b.dataset.action=action;b.onclick=handler;return b}
function drawMaterials(){
 const holder=$('materials');holder.replaceChildren()
 for(const [m,item] of Object.entries(s.current.document.materials)){
  const card=document.createElement('section');card.className='material-card';card.dataset.material=m
  const head=document.createElement('div');head.className='material-head';const i=document.createElement('img');i.src=imgSrc(item.base);i.alt=NAMES[m]+' mənbə teksturası';const text=document.createElement('div'),h=document.createElement('h3'),small=document.createElement('small');h.textContent=NAMES[m];small.textContent='32px · '+(item.alternates.length)+' variant';text.append(h,small);head.append(i,text)
  const actions=document.createElement('div');actions.className='actions'
  actions.append(makeButton('Çək','paint',()=>selectTool(m)),makeButton('Mənbə PNG','base',()=>chooseMaterial(m,'base')),makeButton('Redaktə et','edit',()=>selectEditor({mode:'base',material:m})),makeButton('+ Variasiya','alt',()=>chooseMaterial(m,'alt')))
  if(item.alternates.length){const clear=makeButton('Sil','clear',()=>perform(async()=>{const d=copy(s.current.document);d.materials[m].alternates=[];accept(await req('preview',{document:d}))},'Alternativlər silindi.'));clear.title='Alternativ teksturaları sil';clear.setAttribute('aria-label',NAMES[m]+' alternativlərini sil');clear.className='clear-alts';head.append(clear)}
  card.append(head,actions);holder.append(card)
 }
 selectTool(s.tool)
}
function chooseMaterial(m,type){if(s.busy)return;if(!editorLeave())return;if(type==='alt'&&s.current.document.materials[m].alternates.length>=3)return status('Maksimum 3 alternativ PNG.','error');s.upload={m,type};$('materialFile').click()}
function replaceBase(d,m,png){d.materials[m]={base:png,alternates:[]};for(const pair of affectedPairs(m))if(Object.hasOwn(d.roles,pair))d.roles[pair]=[]}
function replacementAllowed(m){const d=s.current.document,affected=d.materials[m].alternates.length+affectedPairs(m).reduce((sum,p)=>sum+(d.roles[p]?.length??0),0);return !affected||window.confirm('Yeni baza əvvəlki alternativləri və bu materialın əl ilə dəyişdirilmiş rollarını sıfırlayacaq. Geri almaq mümkündür. Davam?')}
async function readPNG(file){if(!file||file.size>12000)throw Error('Mənbə PNG maksimum 12 KB olmalıdır.');const bytes=new Uint8Array(await file.arrayBuffer()),png=Array.from(bytes,b=>String.fromCharCode(b)).join('');const encoded=btoa(png),i=await image(encoded);if(i.naturalWidth!==32||i.naturalHeight!==32)throw Error('PNG dəqiq 32×32 olmalıdır.');return encoded}
$('materialFile').onchange=()=>{const f=$('materialFile').files[0],u=s.upload;$('materialFile').value='';if(!f||!u)return;if(u.type==='base'&&!replacementAllowed(u.m))return;perform(async()=>{const png=await readPNG(f),d=copy(s.current.document);if(u.type==='base')replaceBase(d,u.m,png);else d.materials[u.m].alternates.push(png);accept(await req('preview',{document:d}))},'PNG yoxlanıldı, atlaslar və xəritə yeniləndi.')}
function focus([x,y]){const old=s.grid[s.focus[1]]?.[s.focus[0]],next=s.grid[y]?.[x];if(old)old.tabIndex=-1;if(next)next.tabIndex=0;s.focus=[x,y];$('coords').textContent='X '+(x+1)+' · Y '+(y+1)}
function drawGrid(){const d=s.current.document,w=d.grid[0].length,h=d.grid.length,grid=$('mapGrid'),had=grid.contains(document.activeElement);s.focus=[Math.min(s.focus[0],w-1),Math.min(s.focus[1],h-1)];
 if(s.grid.length===h&&s.grid[0]?.length===w&&grid.contains(s.grid[0][0])){
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const b=s.grid[y][x],m=CODE[d.grid[y][x]];if(b.dataset.material!==m){b.dataset.material=m;b.setAttribute('aria-label',`Xana ${x+1}, ${y+1}; ${NAMES[m]}`)}b.tabIndex=x===s.focus[0]&&y===s.focus[1]?0:-1}if(had)s.grid[s.focus[1]][s.focus[0]].focus({preventScroll:true});return
 }
 s.grid=[];grid.style.gridTemplateColumns='repeat('+w+',minmax(0,1fr))';grid.style.gridTemplateRows='repeat('+h+',minmax(0,1fr))';grid.setAttribute('aria-rowcount',h);grid.setAttribute('aria-colcount',w);const frag=document.createDocumentFragment();for(let y=0;y<h;y++){const row=document.createElement('div');row.setAttribute('role','row');row.style.display='contents';s.grid[y]=[];for(let x=0;x<w;x++){const b=document.createElement('button');b.type='button';b.className='map-cell';b.dataset.x=x;b.dataset.y=y;b.dataset.material=CODE[d.grid[y][x]];b.setAttribute('role','gridcell');b.setAttribute('aria-rowindex',y+1);b.setAttribute('aria-colindex',x+1);b.setAttribute('aria-label',`Xana ${x+1}, ${y+1}; ${NAMES[CODE[d.grid[y][x]]]}`);b.tabIndex=x===s.focus[0]&&y===s.focus[1]?0:-1;row.append(b);s.grid[y][x]=b}frag.append(row)}grid.replaceChildren(frag);if(had)s.grid[s.focus[1]][s.focus[0]].focus({preventScroll:true})}
function zoom(){if(!s.current)return;const z=$('zoom').value,v=$('mapViewport'),w=s.current.width,h=s.current.height;v.classList.toggle('native-view',z!=='fit');const fit=Math.min((v.clientWidth-30)/w,innerWidth<=700?Infinity:(v.clientHeight-30)/h),scale=z==='fit'?(fit>=1?Math.max(1,Math.floor(fit)):Math.max(.1,fit)):+z;$('mapSurface').style.width=Math.floor(w*scale)+'px';$('mapSurface').style.maxWidth=z==='fit'?'100%':'none'}
function drawMap(){const r=s.current;$('mapTitle').textContent=r.document.title+(dirty()?' *':'');$('mapSize').textContent=r.document.grid[0].length+'×'+r.document.grid.length+' · '+r.width+'×'+r.height+' px';$('mapImage').src=imgSrc(r.data);$('mapSurface').classList.add('ready');$('loading').hidden=true;$('validation').textContent='Yoxlanmış native render · '+r.fingerprint.slice(0,8);$('validation').title=r.fingerprint;$('rolesCount').textContent=r.validation.canonicalRoles;$('pairCount').textContent=r.validation.sourcePairs+' / 0';$('seams').textContent=r.validation.mapJoins.checked+' / '+r.validation.mapJoins.mismatches;drawGrid();zoom();$('seed').value=r.document.seed;$('strength').value=r.document.strength;$('contacts').checked=r.document.contacts;$('repair').checked=r.document.repairEdges;const changed=Object.values(r.atlases).flatMap(a=>Object.values(a.repaired)).reduce((a,b)=>a+b,0);$('repairInfo').textContent=changed?'Kənar təmiri: '+changed+' pair-piksel. Orijinal PNG qorunur.':'Kənarlar dəyişmir.'}
function roleLabel(mask){return mask===255?'Daxili baza':mask===0?'Tək xana':(mask&15)===15?'İç künc':((mask&15).toString(2).replace(/0/g,'').length>=2?'Kənar / künc':'Xarici künc')}
async function drawRoles(){
 if(!s.current)return;const generation=++s.generation,pair=$('pair').value,a=s.current.atlases[pair],holder=$('roleGrid')
 if(s.roleDrawPair===pair&&s.roleDrawSource===a.sourceData&&holder.children.length===a.masks.length){for(const b of holder.children){const selected=s.editor.mode==='role'&&s.editor.pair===pair&&s.editor.mask===+b.dataset.mask;b.setAttribute('aria-pressed',String(selected));b.classList.toggle('selected',selected)}controls();return}
 const sheet=await image(a.sourceData);if(generation!==s.generation)return
 holder.replaceChildren();s.roleDrawPair=pair;s.roleDrawSource=a.sourceData
 for(const {mask,tileId} of a.masks){const b=document.createElement('button');b.type='button';b.dataset.mask=mask;b.title=roleLabel(mask)+' · mask '+mask;b.setAttribute('aria-label',roleLabel(mask)+' · mask '+mask);b.setAttribute('aria-pressed',String(s.editor.mode==='role'&&s.editor.pair===pair&&s.editor.mask===mask));b.classList.toggle('selected',s.editor.mode==='role'&&s.editor.pair===pair&&s.editor.mask===mask);const c=document.createElement('canvas');c.width=c.height=32;const x=c.getContext('2d');x.imageSmoothingEnabled=false;x.drawImage(sheet,tileId%8*32,Math.floor(tileId/8)*32,32,32,0,0,32,32);b.append(c);b.onclick=()=>selectEditor({mode:'role',pair,mask});holder.append(b)}
 controls()
}
function pixelCursor(x,y){s.editor.x=x;s.editor.y=y;$('pixelCoord').textContent=x+','+y;const c=$('pixelCursor');c.style.display='block';c.style.left=x/32*100+'%';c.style.top=y/32*100+'%'}
async function loadEditor(){
 if(!s.current)return;const e=s.editor,r=s.current;e.loading=true;controls()
 if(e.mode==='base'){const i=await image(r.document.materials[e.material].base);if(s.editor!==e||s.current!==r)return;ctx.clearRect(0,0,32,32);ctx.drawImage(i,0,0);$('editorTitle').textContent=NAMES[e.material]+' · baza';$('roleMask').textContent='BASE';$('roleOccurrences').textContent='Bütün uyğun atlaslar yenidən hesablanacaq.'}
 else{const a=r.atlases[e.pair],m=a.masks.find(x=>x.mask===e.mask);const i=await image(a.sourceData);if(s.editor!==e||s.current!==r)return;ctx.clearRect(0,0,32,32);ctx.drawImage(i,m.tileId%8*32,Math.floor(m.tileId/8)*32,32,32,0,0,32,32);$('editorTitle').textContent=roleLabel(e.mask);$('roleMask').textContent='MASK '+e.mask;$('roleOccurrences').textContent=(a.roleCounts[e.mask]??0)+' əsas rol xanası · '+(a.roleVariantCounts[e.mask]??0)+' alternativ · '+PAIR_NAMES[e.pair]}
 e.dirty=false;e.loading=false;pixelCursor(e.x??0,e.y??0);await drawRoles();controls()
}
function selectEditor(e){if(s.busy||!editorLeave())return;s.editor={...e,x:0,y:0,dirty:false};if(e.mode==='role')$('pair').value=e.pair;loadEditor().catch(err=>status(err.message,'error'))}
$('pair').onchange=()=>{if(!editorLeave()){$('pair').value=s.editor.pair??'soil';return}s.editor={mode:'role',pair:$('pair').value,mask:255,dirty:false,x:0,y:0};loadEditor().catch(e=>status(e.message,'error'))}
const snapshot=r=>r.width*r.height>1024*1024?{document:copy(r.document),fingerprint:r.fingerprint,compact:true}:r
function accept(next,record=true){
 if(record&&s.current&&JSON.stringify(next.document)!==JSON.stringify(s.current.document)){s.past.push(snapshot(s.current));if(s.past.length>20)s.past.shift();s.future=[]}
 const oldTool=s.tool,sameMaterials=s.current&&JSON.stringify(s.current.document.materials)===JSON.stringify(next.document.materials);s.current=next;s.editor.dirty=false;s.drag=null;if(!isV2()){if(bankMode())s.tool='grass';if(s.editor.mode==='role'&&s.editor.pair==='water-soil'){s.editor={mode:'role',pair:'soil',mask:255,dirty:false,x:0,y:0};$('pair').value='soil'}}const option=$('pair').querySelector('[value=water-soil]');option.hidden=option.disabled=!isV2();$('shoreUpgrade').textContent=isV2()?'Torpaq sahili aktivdir':'Torpaq sahilini aktiv et';$('bodyInfo').textContent=(next.waterBodies??[]).length+' su komponenti · '+(next.waterBodies??[]).filter(b=>b.substrate==='soil').length+' torpaq sahili';$('shoreInfo').textContent=isV2()?'V2 · bir sahil substratı; torpaq sahili üçün su kənara toxunmamalıdır.':'V1 · su və torpaq arasında ot buferi.';$('limitsNote').textContent=isV2()?'Üç pairwise Blob47 atlas. Su komponentinin bütün 8-qonşu quru perimetri bir material olmalıdır. Torpaq sahili tam daxildə, bir xana quru buferlə olmalıdır. Qarışıq ot–torpaq–su qovşağı rədd edilir, universal Wang deyil.':'Torpaq və su arasında ot buferi. İki pairwise Blob47 atlas, universal Wang deyil.';if(!sameMaterials)drawMaterials();else if(oldTool!==s.tool)selectTool(s.tool);drawMap();loadEditor().catch(e=>status(e.message,'error'));controls()
}
function reset(next){setPan(false);s.past=[];s.future=[];s.saved=JSON.stringify(next.document);s.focus=[0,0];s.editor={mode:'role',pair:'soil',mask:255,dirty:false,x:0,y:0};$('pair').value='soil';accept(next,false)}
async function perform(fn,msg){if(s.busy)return;s.busy=true;controls();status('Mühərrik yoxlayır…','busy');try{await fn();status(msg||'Tətbiq edildi.')}catch(e){s.drag=null;highlight();status('Dəyişiklik rədd edildi: '+atlasError(e.message),'error',e.message)}finally{s.busy=false;controls()}}
function mapPoint(e){const a=$('mapGrid').getBoundingClientRect(),w=s.grid[0]?.length,h=s.grid.length,x=Math.floor((e.clientX-a.left)/a.width*w),y=Math.floor((e.clientY-a.top)/a.height*h);return x>=0&&x<w&&y>=0&&y<h?[x,y]:null}
function highlight(){for(const b of $('mapGrid').querySelectorAll('.pending'))b.classList.remove('pending');for(const [x,y] of s.drag??[])s.grid[y]?.[x]?.classList.add('pending')}
function paint(points){if(s.busy||!s.current||!points.length)return;if(bankMode()){const [x,y]=points[0];perform(async()=>accept(await req('bank',{document:s.current.document,bank:{x,y,substrate:s.tool==='bankSoil'?'soil':'grass'}})),'Su komponentinin bütün sahili yoxlanıldı və yeniləndi.');return}const fill=$('fill').checked;perform(async()=>accept(await req('stroke',{document:s.current.document,stroke:{material:s.tool,points:fill?points.slice(0,1):points,radius:fill?0:+$('radius').value,fill}})),'Material fırçası tətbiq edildi; 8 qonşuluq maskaları yeniləndi.')}
const grid=$('mapGrid')
grid.onpointerdown=e=>{if(s.pan||s.busy||!s.current||e.button!==0||!editorLeave())return;const p=mapPoint(e);if(!p)return;e.preventDefault();focus(p);s.grid[p[1]][p[0]].focus({preventScroll:true});if(bankMode()){paint([p]);return}s.drag=[p];grid.setPointerCapture(e.pointerId);highlight()}
grid.onpointermove=e=>{const p=mapPoint(e);if(!p)return;$('coords').textContent='X '+(p[0]+1)+' · Y '+(p[1]+1);if(!s.drag||$('fill').checked||s.busy)return;const last=s.drag.at(-1);if(s.drag.length<576&&(p[0]!==last[0]||p[1]!==last[1])){s.drag.push(p);highlight()}}
grid.onpointerup=e=>{if(!s.drag)return;const p=s.drag;s.drag=null;if(grid.hasPointerCapture(e.pointerId))grid.releasePointerCapture(e.pointerId);highlight();paint(p)}
grid.onpointercancel=()=>{s.drag=null;highlight()};grid.addEventListener('focusin',e=>{const c=e.target.closest('.map-cell');if(c)focus([+c.dataset.x,+c.dataset.y])})
grid.onkeydown=e=>{if(s.pan||s.busy||!s.current)return;let [x,y]=s.focus;switch(e.key){case'ArrowLeft':x--;break;case'ArrowRight':x++;break;case'ArrowUp':y--;break;case'ArrowDown':y++;break;case'Enter':case' ':e.preventDefault();if(editorLeave())paint([[x,y]]);return;default:return}e.preventDefault();x=Math.max(0,Math.min(s.grid[0].length-1,x));y=Math.max(0,Math.min(s.grid.length-1,y));focus([x,y]);s.grid[y][x].focus()}
$('zoom').onchange=zoom;$('gridToggle').onchange=()=>grid.classList.toggle('no-grid',!$('gridToggle').checked);$('fill').onchange=controls;window.addEventListener('resize',zoom)
function pixelPoint(e){const a=canvas.getBoundingClientRect(),x=Math.floor((e.clientX-a.left)/a.width*32),y=Math.floor((e.clientY-a.top)/a.height*32);return x>=0&&x<32&&y>=0&&y<32?[x,y]:null}
function dot(x,y){ctx.fillStyle=$('ink').value;ctx.fillRect(x,y,1,1);s.editor.dirty=true;pixelCursor(x,y);controls()}
let lastPixel=null
canvas.onpointerdown=e=>{if(s.busy||s.editor.loading||!s.current||e.button!==0)return;const p=pixelPoint(e);if(!p)return;e.preventDefault();canvas.focus();canvas.setPointerCapture(e.pointerId);lastPixel=p;dot(...p)}
canvas.onpointermove=e=>{const p=pixelPoint(e);if(!p)return;pixelCursor(...p);if(!lastPixel)return;let [x,y]=lastPixel;const [xx,yy]=p,dx=Math.abs(xx-x),dy=-Math.abs(yy-y),sx=x<xx?1:-1,sy=y<yy?1:-1;let n=dx+dy;for(;;){dot(x,y);if(x===xx&&y===yy)break;const q=2*n;if(q>=dy){n+=dy;x+=sx}if(q<=dx){n+=dx;y+=sy}}lastPixel=p}
canvas.onpointerup=e=>{lastPixel=null;if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId)};canvas.onpointercancel=()=>{lastPixel=null}
canvas.onkeydown=e=>{if(s.busy||s.editor.loading||!s.current)return;let {x,y}=s.editor;switch(e.key){case'ArrowLeft':x--;break;case'ArrowRight':x++;break;case'ArrowUp':y--;break;case'ArrowDown':y++;break;case'Enter':case' ':e.preventDefault();dot(x,y);return;default:return}e.preventDefault();pixelCursor(Math.max(0,Math.min(31,x)),Math.max(0,Math.min(31,y)))}
$('applyRole').onclick=()=>{if(!s.current||!s.editor.dirty)return;const e=s.editor;if(e.mode==='base'&&!replacementAllowed(e.material))return;const png=b64();perform(async()=>{const d=copy(s.current.document);if(e.mode==='base')replaceBase(d,e.material,png);else d.roles[e.pair]=[...d.roles[e.pair].filter(r=>r.mask!==e.mask),{mask:e.mask,png}];accept(await req('preview',{document:d}))},'Mənbə redaktəsi seam yoxlamasından keçdi; bütün uyğun xanalar yeniləndi.')}
$('cancelRole').onclick=()=>loadEditor().catch(e=>status(e.message,'error'))
$('resetRole').onclick=()=>{if(!editorLeave())return;const e=s.editor;perform(async()=>{const d=copy(s.current.document);d.roles[e.pair]=d.roles[e.pair].filter(r=>r.mask!==e.mask);accept(await req('preview',{document:d}))},'Avtomatik rol bərpa edildi.')}
$('replaceRole').onclick=()=>$('roleFile').click()
$('roleFile').onchange=async()=>{const f=$('roleFile').files[0];$('roleFile').value='';if(!f)return;try{const p=await readPNG(f),i=await image(p);ctx.clearRect(0,0,32,32);ctx.drawImage(i,0,0);s.editor.dirty=true;controls();status('PNG qaralaması hazırdır. Tətbiq ilə yoxlayın.')}catch(e){status(e.message,'error')}}
$('draftPNG').onclick=()=>download(b64(),'native-32.png','image/png')
$('atlasPNG').onclick=()=>download(s.current.atlases[$('pair').value].sourceData,$('pair').value+'-source-atlas.png','image/png')
$('settingsApply').onclick=()=>{if(!editorLeave())return;const d=copy(s.current.document);Object.assign(d,{seed:+$('seed').value,strength:+$('strength').value,contacts:$('contacts').checked,repairEdges:$('repair').checked});perform(async()=>accept(await req('preview',{document:d})),'Seed və material keçidləri yenidən hesablandı.')}
function restoreHistory(from,to,message){if(s.busy||!from.length||!editorLeave())return;const item=from.at(-1)
 const apply=restored=>{to.push(snapshot(s.current));from.pop();accept(restored,false)}
 if(item.compact){perform(async()=>{const restored=await req('preview',{document:item.document});if(restored.fingerprint!==item.fingerprint)throw Error('Tarixçə renderi eyni deyil.');apply(restored)},message)}else{apply(item);status(message)}
}
function undo(){restoreHistory(s.past,s.future,'Əvvəlki vəziyyət bərpa edildi.')}
function redo(){restoreHistory(s.future,s.past,'Dəyişiklik təkrar tətbiq edildi.')}
$('undo').onclick=undo;$('redo').onclick=redo;document.addEventListener('keydown',e=>{if(['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName)||e.target===canvas)return;if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?redo():undo()}})
$('saveMap').onclick=()=>{if(!editorLeave())return;download(new TextEncoder().encode(JSON.stringify(s.current.document,null,2)+'\n'),filename()+'.json','application/json');s.saved=JSON.stringify(s.current.document);$('mapTitle').textContent=s.current.document.title;status('Mənbələri ilə birlikdə JSON endirməyə verildi.')}
$('exportTiles').onclick=()=>{if(s.busy||!s.current||s.editor.dirty)return;perform(async()=>{const out=await req('export',{document:s.current.document});if(out.fingerprint!==s.current.fingerprint)throw Error('Xəritə renderi dəyişib');download(out.data,filename()+'-tilemap.zip','application/zip')},'Native Tiled tilemap və mənbə ZIP endirməyə verildi.')}
$('exportPNG').onclick=()=>{if(!editorLeave())return;download(s.current.data,filename()+'.png','image/png');status('Yoxlanmış native PNG endirməyə verildi.')}
$('openMap').onclick=()=>{if(projectLeave())$('openFile').click()};$('openFile').onchange=()=>{const f=$('openFile').files[0];$('openFile').value='';if(!f)return;perform(async()=>{if(f.size>1000000)throw Error('JSON maksimum 1 MB.');const d=JSON.parse(await f.text()),issue=projectImportIssue(d,'atlas');if(issue)throw Error(issue);reset(await req('preview',{document:d}))},'Mənbələr və plan yenidən quruldu.')}
$('newMap').onclick=()=>{if(projectLeave())$('newDialog').showModal()};$('closeDialog').onclick=()=>$('newDialog').close();$('newForm').onsubmit=e=>{e.preventDefault();if(!$('newForm').reportValidity())return;const d=copy(s.current.document);d.title=$('name').value.trim()||'Yeni xəritə';d.grid=Array.from({length:+$('height').value},()=> 'g'.repeat(+$('width').value));$('newDialog').close();perform(async()=>reset(await req('preview',{document:d})),'Baza materialları ilə yeni xəritə hazırdır.')}
$('exampleMap').onclick=()=>{if(projectLeave())perform(async()=>reset(await req('example')),'Orijinal nümunə xəritəsi hazırdır.')}
controls();perform(async()=>{const r=await req('example');$('engine').textContent='SpriteForge · '+r.document.engine.slice(0,7);reset(r)},'Hazır · öz native materiallarınızı import edin və xəritə çəkin.')

// Losing the current project during mode changes/reload is never implicit.
for(const link of document.querySelectorAll('a.mode-link'))link.addEventListener('click',e=>{
 // Modifier clicks/new-tab links leave this document alive and must never
 // suppress its unload protection.
 if(e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||(link.target&&link.target!=='_self'))return
 e.preventDefault()
 if(s.busy||!projectLeave())return
 navigating=true
 try{location.assign(link.href)}finally{setTimeout(()=>{navigating=false},1000)}
})
window.addEventListener('beforeunload',e=>{
 if(!navigating&&(dirty()||s.editor.dirty)){e.preventDefault();e.returnValue=''}
})

// A real hand tool separates view navigation from painting. Native mobile
// scrolling works via browser touch-action; mouse drag scrolls the viewport.
const viewport=$('mapViewport')
let panDrag=null
function setPan(value){
 s.pan=Boolean(value);viewport.classList.toggle('panning',s.pan)
 $('panMode').classList.toggle('active',s.pan);$('panMode').setAttribute('aria-pressed',String(s.pan))
 $('panMode').textContent=s.pan?'Sürüşdür ✓':'Sürüşdür'
 if(!s.pan)panDrag=null
}
$('panMode').onclick=()=>{
 if(s.busy||!s.current)return
 setPan(!s.pan);status(s.pan?'Sürüşdürmə rejimi: barmaq və ya siçanla xəritəni sürüşdürün. Fırça söndürülüb.':'Fırça rejimi aktivdir.')
}
viewport.addEventListener('pointerdown',e=>{
 if(!s.pan||e.pointerType==='touch'||e.button!==0)return
 e.preventDefault();panDrag={x:e.clientX,y:e.clientY,left:viewport.scrollLeft,top:viewport.scrollTop}
 viewport.classList.add('dragging');viewport.setPointerCapture(e.pointerId)
})
viewport.addEventListener('pointermove',e=>{if(!panDrag||!s.pan)return;viewport.scrollLeft=panDrag.left+panDrag.x-e.clientX;viewport.scrollTop=panDrag.top+panDrag.y-e.clientY})
function stopPan(e){panDrag=null;viewport.classList.remove('dragging');if(viewport.hasPointerCapture(e.pointerId))viewport.releasePointerCapture(e.pointerId)}
viewport.addEventListener('pointerup',stopPan);viewport.addEventListener('pointercancel',stopPan)

$('shoreUpgrade').onclick=()=>{if(s.busy||!s.current||isV2()||!editorLeave())return;const d=copy(s.current.document);d.schema=V2;d.roles['water-soil']=[];perform(async()=>accept(await req('preview',{document:d})),'Üçüncü su–torpaq atlası hazırdır. Su komponentinin sahilini seçə bilərsiniz.')}
$('bankGrass').onclick=()=>selectTool('bankGrass')
$('bankSoil').onclick=()=>selectTool('bankSoil')
