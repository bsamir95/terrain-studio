// Real app acceptance. Requires Playwright and a Chromium executable.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve,extname} from 'node:path';
import {createHash} from 'node:crypto';
import {makeResolver,starter,serialize,importProject,blank,paint,brushPoints} from '../painter/core.mjs';
import {buildTiledFiles,encodeStoreZip} from '../painter/tiled-export.mjs';

const root=fileURLToPath(new URL('../painter/',import.meta.url));
const mime={'.html':'text/html','.css':'text/css','.mjs':'text/javascript','.json':'application/json','.png':'image/png'};
const server=createServer(async(req,res)=>{try{
 const raw=new URL(req.url,'http://local').pathname;
 const f=resolve(root,raw==='/'?'index.html':'.'+raw);
 if(!f.startsWith(root)||!mime[extname(f)])throw Error('bad path');
 res.writeHead(200,{'Content-Type':mime[extname(f)]});res.end(await readFile(f));
}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port;
const manifest=JSON.parse(await readFile(new URL('../painter/assets/terrain.json',import.meta.url)));
const engine=makeResolver(manifest);
const sha=v=>createHash('sha256').update(v).digest('hex');
const buildRef=async(page,data,region,png)=>{
 return page.evaluate(async({data,region,png})=>{
  const {makeResolver,importProject,cellColors,TILE}=await import('/core.mjs');
  const m=await fetch('/assets/terrain.json').then(r=>r.json()),e=makeResolver(m),p=importProject(data,e,{maxSize:256});
  const imgs=new Map();
  const load=async src=>{const im=new Image();im.src=src;await im.decode();return im;};
  for(const a of [...m.atlases,...m.triads??[]])imgs.set(a.id,await load(a.image));
  const {x=0,y=0,width,height}=region;
  const ref=document.createElement('canvas');ref.width=width;ref.height=height;
  const c=ref.getContext('2d',{alpha:false});c.imageSmoothingEnabled=false;
  for(let b=Math.floor(y/TILE);b<Math.ceil((y+height)/TILE);b++)for(let a=Math.floor(x/TILE);a<Math.ceil((x+width)/TILE);a++){
   const q=e.resolve(cellColors(p,a,b),a,b,p.seed),im=imgs.get(q.atlas),atlas=e.byId.get(q.atlas);
   c.drawImage(im,q.tile%atlas.columns*TILE,Math.floor(q.tile/atlas.columns)*TILE,TILE,TILE,a*TILE-x,b*TILE-y,TILE,TILE);
  }
  for(const s of p.stamps){const imp=p.imports.find(i=>i.id===s.sheet),im=await load(imp.url),cols=imp.width/imp.size;
   c.drawImage(im,s.tile%cols*imp.size,Math.floor(s.tile/cols)*imp.size,imp.size,imp.size,s.x-x,s.y-y,imp.size,imp.size);
  }
  const native=await load('data:image/png;base64,'+png),actual=document.createElement('canvas');actual.width=native.width;actual.height=native.height;
  const act=actual.getContext('2d',{alpha:false});act.drawImage(native,0,0);
  const hash=async(c,w,h)=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',c.getImageData(0,0,w,h).data))].map(x=>x.toString(16).padStart(2,'0')).join('');
  const output={actual:[actual.width,actual.height],reference:[width,height],actualHash:await hash(act,actual.width,actual.height),referenceHash:await hash(c,width,height)};
  ref.width=0;ref.height=0;actual.width=0;actual.height=0;return output;
 },{data,region,png:png.toString('base64')});
};
async function download(page,id){
 const promise=page.waitForEvent('download',{timeout:60000});
 if(id==='#export-png'||id==='#export-tiled'){
  await page.locator('#export-png').click();await page.locator(id==='#export-png'?'#export-native':'#export-tiled').click();
 }else await page.locator(id).click();
 const file=await promise;return {bytes:await readFile(await file.path()),name:file.suggestedFilename()};
}
async function verifyTiled(page,data){
 const actual=await download(page,'#export-tiled');assert.equal(actual.name,'rural-craft-tiled.zip');
 const expected=await buildTiledFiles(importProject(data,engine,{maxSize:256}),engine,manifest,{
  readAsset:async path=>readFile(resolve(root,path)),
  readImported:imp=>Buffer.from(imp.url.slice(22),'base64'),
 });
 const zip=encodeStoreZip(expected);assert.equal(sha(actual.bytes),sha(zip),'UI ZIP matches independently built exact archive');
 return {actual,files:expected.size,hash:sha(zip)};
}
async function save(page){const f=await download(page,'#save-json');return {data:JSON.parse(f.bytes),hash:sha(f.bytes),bytes:f.bytes};}
async function load(page,bytes){await page.locator('#json-file').setInputFiles({name:'roundtrip.json',mimeType:'application/json',buffer:bytes});await page.waitForFunction(()=>document.querySelector('#status').textContent==='Layihə açıldı.');}
async function create(page,w,h){
 await page.locator('#new-map').click();await page.locator('#new-width').fill(String(w));await page.locator('#new-height').fill(String(h));await page.locator('#create-map').click();
 await page.waitForFunction(({w,h})=>document.querySelector('#dimensions').textContent.startsWith(w+' × '+h),{w,h});
}
async function viewportInfo(page){return page.locator('#map').evaluate(c=>{
 const r=c.getBoundingClientRect(),vp=document.querySelector('#viewport').getBoundingClientRect();
 return {x:r.x,y:r.y,cssW:r.width,cssH:r.height,viewportW:vp.width,viewportH:vp.height,w:c.width,h:c.height,bytes:c.width*c.height*4,smoothing:c.getContext('2d').imageSmoothingEnabled,zoom:parseInt(document.querySelector('#zoom-value').textContent)/100};
});}
async function atCenter(page,dx=0,dy=0){const v=await viewportInfo(page);return {x:v.x+v.cssW/2+dx,y:v.y+v.cssH/2+dy};}
async function hoverCoords(page,p){await page.mouse.move(p.x+0.2,p.y+0.2);await page.mouse.move(p.x,p.y);await page.waitForTimeout(80);return page.locator('#coordinates').textContent();}
async function clickCenter(page){const p=await atCenter(page);await page.mouse.click(p.x,p.y);await page.waitForTimeout(100);}
async function undoRedo(page,base,edited){
 await page.locator('#undo').click();assert.equal((await save(page)).hash,base.hash,'undo exact');
 await page.locator('#redo').click();assert.equal((await save(page)).hash,edited.hash,'redo exact');
}
function pixels(png){return {width:png.readUInt32BE(16),height:png.readUInt32BE(20)};}

let browser;
const report={errors:[],external:[],checks:[]};
try{
 const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
 browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
 page.on('pageerror',e=>report.errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith(url)&&!r.url().startsWith('data:')&&!r.url().startsWith('blob:'))report.external.push(r.url());});
 await page.goto(url);await page.locator('[data-material="river"]').waitFor();
 assert.equal(await page.locator('#dimensions').textContent(),'24 × 18 · 32px');
 const legacy=await save(page);assert.equal(legacy.hash,sha(serialize(starter(engine))));
 const startInfo=await viewportInfo(page);assert.equal(startInfo.zoom,1);assert.equal(startInfo.w,768);assert.equal(startInfo.h,576);
 const startPng=await download(page,'#export-png'),startRef=await buildRef(page,legacy.data,{width:768,height:576},startPng.bytes);
 assert.equal(startRef.actualHash,startRef.referenceHash);
 report.checks.push({case:'V3 24×18 starter',json:legacy.hash,rgba:startRef.actualHash,viewport:startInfo});
 for(const n of [128,256]){
  await create(page,n,n);
  const base=await save(page),initial=await viewportInfo(page);
  assert.equal(base.data.schema,'rural-craft-painter.v2');assert.deepEqual(importProject(base.data,engine,{maxSize:256}),blank(n,n,2048,{maxSize:n}));
  assert.ok(initial.w<=1440&&initial.h<=900&&initial.bytes<1440*900*4);assert.equal(initial.smoothing,false);assert.ok(initial.zoom>=.5);
  await page.locator('[data-material="lake"]').click();
  await page.locator('#brush-size').evaluate(el=>{el.value='5';el.dispatchEvent(new Event('input',{bubbles:true}));});
  await clickCenter(page);
  const edited=await save(page);
  const expected=blank(n,n,2048,{maxSize:n});paint(expected,brushPoints(expected,n/2,n/2,5),'lake',engine);
  assert.deepEqual(importProject(edited.data,engine,{maxSize:256}),expected,'center brush exact world vertex');
  await undoRedo(page,base,edited);
  const a=await atCenter(page,53,61),coordsBefore=await hoverCoords(page,a);
  await page.mouse.wheel(0,-120);await page.waitForTimeout(160);
  const coordsAfter=await hoverCoords(page,a);assert.equal(coordsAfter,coordsBefore,'wheel cursor world tile anchor');
  const center=await atCenter(page),panBefore=await hoverCoords(page,center);
  await page.keyboard.down('Space');await page.mouse.move(center.x,center.y);await page.mouse.down();await page.mouse.move(center.x+180,center.y+90,{steps:8});await page.mouse.up();await page.keyboard.up('Space');await page.waitForTimeout(150);
  const panAfter=await hoverCoords(page,center);assert.notEqual(panAfter,panBefore,'Space+drag moved camera');
  assert.equal((await save(page)).hash,edited.hash,'pan and zoom do not paint');
  await page.keyboard.press('g');assert.equal(await page.locator('#toggle-grid').getAttribute('aria-pressed'),'true');
  await page.keyboard.press('g');assert.equal(await page.locator('#toggle-grid').getAttribute('aria-pressed'),'false');
  const png=await download(page,'#export-png'),size=pixels(png.bytes);
  let region={...size};
  if(n===128){assert.equal(png.name,'rural-craft-map.png');assert.deepEqual(size,{width:4096,height:4096});}
  else{const match=/rural-craft-region-(\d+)-(\d+)\.png/.exec(png.name);assert.ok(match,png.name);region.x=Number(match[1]);region.y=Number(match[2]);assert.ok(size.width<4096&&size.height<4096);}
  const ref=await buildRef(page,edited.data,region,png.bytes);
  assert.deepEqual(ref.actual,ref.reference);assert.equal(ref.actualHash,ref.referenceHash,'export pixel-exact reference');
  const tiled=await verifyTiled(page,edited.data);
  await load(page,edited.bytes);assert.equal((await save(page)).hash,edited.hash,'save/reopen V2 exact');
  report.checks.push({case:n+'×'+n,json:edited.hash,initial,after:await viewportInfo(page),coordsBefore,coordsAfter,panBefore,panAfter,region,rgba:ref.actualHash,tiled:{files:tiled.files,hash:tiled.hash,bytes:tiled.actual.bytes.length}});
 }
 await load(page,legacy.bytes);assert.equal((await save(page)).hash,legacy.hash,'V1 re-open exact');
 // Real imported transparent PNG tile, separate stamp history and locked erase target.
 const stampPng=await page.evaluate(()=>{
  const c=document.createElement('canvas');c.width=32;c.height=16;const x=c.getContext('2d');
  x.fillStyle='rgba(244,167,62,.6)';x.fillRect(2,2,12,12);x.fillStyle='#b8e5ef';x.fillRect(18,2,12,12);
  return c.toDataURL('image/png').split(',')[1];
 });
 await page.locator('#import-panel summary').click();await page.locator('#tile-size').fill('16');
 await page.locator('#png-file').setInputFiles({name:'qa-stamps.png',mimeType:'image/png',buffer:Buffer.from(stampPng,'base64')});
 await page.locator('[data-stamp="0"]').waitFor();
 const rect=await viewportInfo(page),p1={x:rect.x+136,y:rect.y+136},p2={x:rect.x+168,y:rect.y+136};
 await page.mouse.click(p1.x,p1.y);await page.waitForTimeout(100);await page.mouse.click(p2.x,p2.y);await page.waitForTimeout(100);
 const stamped=await save(page);assert.equal(stamped.data.stamps.length,2);assert.deepEqual(stamped.data.vertices,legacy.data.vertices);
 const stampExport=await download(page,'#export-png'),stampRef=await buildRef(page,stamped.data,{width:768,height:576},stampExport.bytes);
 assert.equal(stampRef.actualHash,stampRef.referenceHash,'transparent stamps render exact native PNG');
 const stampTiled=await verifyTiled(page,stamped.data);
 if(process.env.TILED_UI_ARTIFACTS){
  await mkdir(process.env.TILED_UI_ARTIFACTS,{recursive:true});
  await writeFile(resolve(process.env.TILED_UI_ARTIFACTS,'ui-stamps.zip'),stampTiled.actual.bytes);
  await writeFile(resolve(process.env.TILED_UI_ARTIFACTS,'ui-stamps-native.png'),stampExport.bytes);
  await writeFile(resolve(process.env.TILED_UI_ARTIFACTS,'ui-stamps.json'),JSON.stringify(stamped.data));
 }
 await page.locator('#erase').click();await page.mouse.move(p1.x,p1.y);await page.mouse.down();await page.mouse.move(p2.x+40,p2.y,{steps:8});await page.mouse.up();await page.waitForTimeout(100);
 const erased=await save(page);assert.equal(erased.data.stamps.length,0);assert.deepEqual(erased.data.vertices,stamped.data.vertices,'stamp erase does not change water/grass underneath');
 await undoRedo(page,stamped,erased);
 report.checks.push({case:'Transparent imported stamps, exact alpha composite and locked erase',stampsBefore:2,stampsAfter:0,jsonBefore:stamped.hash,jsonAfter:erased.hash,rgba:stampRef.actualHash,tiled:{files:stampTiled.files,hash:stampTiled.hash,bytes:stampTiled.actual.bytes.length}});
 await page.close();
 // Mobile native touch: two fingers pan/zoom without leaving a phantom brush mark.
 const mobile=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true,acceptDownloads:true});
 mobile.on('pageerror',e=>report.errors.push(e.message));await mobile.goto(url);await mobile.locator('[data-material="river"]').waitFor();
 await create(mobile,128,128);const before=await save(mobile),v=await viewportInfo(mobile);
 const c=await atCenter(mobile),cdp=await mobile.context().newCDPSession(mobile);
 const a={x:c.x-35,y:c.y,id:1},b={x:c.x+35,y:c.y,id:2};
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[a]});
 await mobile.waitForTimeout(80); // first finger can already have painted; second must roll it back.
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[a,b]});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...a,x:a.x-18,y:a.y+8},{...b,x:b.x+18,y:b.y+8}]});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 await mobile.waitForTimeout(180);
 const after=await viewportInfo(mobile);assert.ok(after.zoom>v.zoom,'touch pinch increases camera zoom');
 assert.equal((await save(mobile)).hash,before.hash,'two-finger interaction leaves native state unchanged');
 report.checks.push({case:'mobile two-finger pan/zoom',before:v,after,json:before.hash});
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);
 console.log(JSON.stringify(report,null,2));
}finally{await browser?.close();server.close();}
