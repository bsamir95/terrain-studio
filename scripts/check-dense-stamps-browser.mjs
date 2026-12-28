import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve,extname,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const own=dirname(fileURLToPath(import.meta.url));
const root=resolve(process.argv[2]??own+'/../painter');
const reportPath=resolve(process.argv[3]??own+'/dense-stamp-qa.json');
const mime={'.html':'text/html','.css':'text/css','.mjs':'text/javascript','.json':'application/json','.png':'image/png'};
const server=createServer(async(req,res)=>{try{const raw=new URL(req.url,'http://local').pathname;const f=resolve(root,raw==='/'?'index.html':'.'+raw);if(!f.startsWith(root+'/')||!mime[extname(f)])throw Error('bad path');res.writeHead(200,{'Content-Type':mime[extname(f)]});res.end(await readFile(f));}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
const core=await import(pathToFileURL(root+'/core.mjs'));const {makeResolver,blank,paint,brushPoints,serialize}=core;
const eng=makeResolver(JSON.parse(await readFile(root+'/assets/terrain.json')));
const sheet={id:'fixture-8',name:'fixture.png',size:8,width:16,height:8,url:'data:image/png;base64,'+'iVBORw0KGgoAAAANSUhEUgAAABAAAAAICAYAAADwdn+XAAAAVklEQVR4nGNgoBAwMjAwMDzZ09aATVLGpaqBgYGBIb6+Aav8wsaGBhYYZ+LKE/Uwdn64RSO6YkuNV3D54zfE4PJMJLsZDVBsANwL2JyNDJCdTVUXUAwA2eQTxQIZOrAAAAAASUVORK5CYII='};
const sha=b=>createHash('sha256').update(b).digest('hex');
function fixture(n,layout){
 const p=blank(256,256,2048,{maxSize:256,packId:eng.packId});
 paint(p,brushPoints(p,128,128,8),'soil',eng);
 const rows=Math.ceil(n/128),used=new Set();let state=93218;
 const next=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state;};
 function add(x,y){const id=x+','+y;if(used.has(id)||p.stamps.length>=n)return;used.add(id);p.stamps.push({sheet:sheet.id,tile:0,x,y});}
 for(let k=-64;k<64;k++)add(4096+k*8,4096);
 if(layout==='dense'){
  for(let y=1;y<=Math.ceil(rows/2)+2;y++)for(const sign of [-1,1])for(let x=-64;x<64;x++)add(4096+x*8,4096+sign*y*8);
 }else{
  while(p.stamps.length<n)add((next()%1024)*8,((next()>>>8)%1024)*8);
 }
 assert.equal(p.stamps.length,n);p.imports=[sheet];return p;
}
async function save(page){const dl=page.waitForEvent('download',{timeout:60000});await page.locator('#save-json').click();const b=await readFile(await (await dl).path());return {data:JSON.parse(b),sha:sha(b),size:b.length};}
async function load(page,p){await page.locator('#json-file').setInputFiles({name:'stamp-fixture.json',mimeType:'application/json',buffer:Buffer.from(serialize(p))});await page.waitForFunction(()=>document.querySelector('#status').textContent==='Layihə açıldı.');}
async function vp(page){return page.locator('#map').evaluate(c=>{const r=c.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,zoom:parseFloat(document.querySelector('#zoom-value').textContent)/100};});}
function summarize(a){a=a.filter(Number.isFinite).sort((a,b)=>a-b);return {count:a.length,p50:+(a[Math.floor(a.length*.5)]??0).toFixed(2),p95:+(a[Math.min(a.length-1,Math.ceil(a.length*.95)-1)]??0).toFixed(2),max:+(a.at(-1)??0).toFixed(2)};}
async function install(page){
 await page.evaluate(()=>{
  window.__measure={active:false,raf:[],long:[],events:[],prev:null,start:0,end:0};
  const q=window.__measure;
  new PerformanceObserver(list=>{if(q.active)for(const e of list.getEntries())q.long.push({start:e.startTime,duration:e.duration});}).observe({entryTypes:['longtask']});
  function frame(t){if(q.active&&q.prev!==null)q.raf.push(t-q.prev);q.prev=q.active?t:null;requestAnimationFrame(frame);}requestAnimationFrame(frame);
  for(const name of ['pointerdown','pointermove','pointerup'])document.querySelector('#map').addEventListener(name,e=>{if(q.active)q.events.push({type:name,t:performance.now(),stamp:e.timeStamp,x:e.clientX,y:e.clientY,trusted:e.isTrusted,coalesced:e.getCoalescedEvents?.().length??0});},{capture:true});
 });
}
async function drag(page,mode){
 const v=await vp(page);const centerX=v.x+v.w/2,centerY=v.y+v.h/2;
 const x1=centerX-240*v.zoom,x2=centerX+240*v.zoom;
 const y=centerY+4*v.zoom;
 await page.mouse.move(x1,y);
 await page.evaluate(()=>{const q=window.__measure;Object.assign(q,{active:true,raf:[],long:[],events:[],prev:null,start:performance.now()});});
 const wallStart=performance.now();await page.mouse.down();await page.mouse.move(x2,y,{steps:100});await page.mouse.up();
 const wallUp=performance.now();
 await page.waitForFunction(()=>!['Tile silinir…','Çəkilir…','Sahə silinir…'].includes(document.querySelector('#status').textContent));
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const result=await page.evaluate(()=>{const q=window.__measure;q.active=false;return {...q,end:performance.now(),status:document.querySelector('#status').textContent};});
 return {mode,wallDragMs:+(wallUp-wallStart).toFixed(2),wallAfterUpMs:+(performance.now()-wallUp).toFixed(2),viewport:v,pointerMoves:result.events.filter(e=>e.type==='pointermove').length,
   coalesced:result.events.reduce((s,e)=>s+e.coalesced,0),trustedEventCount:result.events.filter(e=>e.trusted).length,rafGaps:summarize(result.raf),eventDeliveryLag:summarize(result.events.map(e=>e.t-e.stamp)),
   longTasks:result.long.length,longestTask:Math.max(0,...result.long.map(e=>e.duration)),status:result.status};
}
let browser;const report={app:root,cases:[],errors:[],external:[]};
try{
 const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
 browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
 page.on('pageerror',e=>report.errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith(url)&&!r.url().startsWith('data:')&&!r.url().startsWith('blob:'))report.external.push(r.url());});
 await page.goto(url);await page.locator('[data-material="river"]').waitFor();await install(page);
 for(const layout of ['dispersed','dense'])for(const n of [1024,4096,8192]){
  const p=fixture(n,layout);await load(page,p);
  const before=await save(page);assert.deepEqual(before.data.stamps,p.stamps);assert.deepEqual(before.data.vertices,p.vertices);
  const panel=page.locator('#import-panel');if(!await panel.evaluate(e=>e.open))await panel.locator('summary').click();
  await page.locator('[data-stamp="1"]').click();await page.waitForTimeout(100);
  const draw=await drag(page,'replace');const edited=await save(page);
  assert.deepEqual(edited.data.vertices,before.data.vertices,'stamp replace must preserve terrain');
  assert.equal(edited.data.stamps.length,before.data.stamps.length,'replacement only');
  const changed=edited.data.stamps.filter(s=>s.tile===1).length;assert.ok(changed>=50,'expected >=50 touched tiles, got '+changed);
  await page.locator('#undo').click();const restored=await save(page);assert.equal(restored.sha,before.sha,'stamp replace undo exact JSON');
  await page.locator('#erase').click();await page.waitForTimeout(100);const erase=await drag(page,'erase');const erased=await save(page);
  assert.deepEqual(erased.data.vertices,before.data.vertices,'stamp erase must preserve terrain');
  const removed=n-erased.data.stamps.length;assert.ok(removed>=50,'expected >=50 erased, got '+removed);
  await page.locator('#undo').click();assert.equal((await save(page)).sha,before.sha,'stamp erase undo exact JSON');
  const {w,h,zoom}=draw.viewport;const halfX=w/(2*zoom),halfY=h/(2*zoom);
  const visible=p.stamps.filter(s=>s.x+8>4096-halfX&&s.x<4096+halfX&&s.y+8>4096-halfY&&s.y<4096+halfY).length;
  const row={layout,n,visible,changed,removed,draw,erase,terrainPreserved:true,exactUndoBoth:true,jsonBytes:before.size};
  report.cases.push(row);console.log(JSON.stringify(row));await writeFile(reportPath,JSON.stringify(report,null,2));
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);
}finally{await browser?.close();server.close();await writeFile(reportPath,JSON.stringify(report,null,2));}
