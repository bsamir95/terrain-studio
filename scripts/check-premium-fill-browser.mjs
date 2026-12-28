import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve,extname} from 'node:path';
import {createHash} from 'node:crypto';
const root=fileURLToPath(new URL('../painter/',import.meta.url)),mime={'.html':'text/html','.css':'text/css','.mjs':'text/javascript','.json':'application/json','.png':'image/png'};
const server=createServer(async(req,res)=>{try{const p=new URL(req.url,'http://local').pathname,f=resolve(root,p==='/'?'index.html':'.'+p);if(!f.startsWith(root)||!mime[extname(f)])throw Error();res.writeHead(200,{'Content-Type':mime[extname(f)]});res.end(await readFile(f));}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port,sha=b=>createHash('sha256').update(b).digest('hex');
async function save(page){const dl=page.waitForEvent('download');await page.locator('#save-json').click();const f=await dl,b=await readFile(await f.path());return {data:JSON.parse(b),hash:sha(b)};}
async function create(page,w,h){await page.locator('#new-map').click();await page.locator('#new-width').fill(String(w));await page.locator('#new-height').fill(String(h));await page.locator('#create-map').click();await page.waitForFunction(({w,h})=>document.querySelector('#dimensions').textContent.startsWith(w+' × '+h),{w,h});}
async function point(page,dx=0,dy=0){const r=await page.locator('#map').boundingBox();return {x:r.x+r.width/2+dx,y:r.y+r.height/2+dy};}
async function click(page,dx=0,dy=0){const p=await point(page,dx,dy);await page.mouse.click(p.x,p.y);}
async function waitFill(page){await page.waitForFunction(()=>!document.querySelector('#save-json').disabled&&(/Sahə dolduruldu|Sahə artıq|Sahə dəyişdirilmədi|Sahə çox böyükdür/.test(document.querySelector('#status').textContent)),{},{timeout:60000});}
let browser;const report={cases:[],errors:[]};
try{
 const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
 browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
 page.on('pageerror',e=>report.errors.push(e.message));
 await page.addInitScript(()=>{window.fillLongTasks=[];new PerformanceObserver(l=>window.fillLongTasks.push(...l.getEntries().map(e=>e.duration))).observe({type:'longtask',buffered:true});});
 await page.goto(url);await page.locator('[data-material="river"]').waitFor();
 for(const n of [128,256]){
  await create(page,n,n);const before=await save(page);
  await page.locator('#fill').click();await page.locator('[data-material="soil"]').click();
  assert.equal(await page.locator('#fill').getAttribute('aria-pressed'),'true','palette does not exit fill mode');
  await page.waitForTimeout(150);await page.evaluate(()=>{window.fillLongTasks.length=0;});
  const start=Date.now();await click(page);await waitFill(page);const elapsed=Date.now()-start;
  await page.waitForTimeout(70);const longTasks=await page.evaluate(()=>window.fillLongTasks.slice());
  const filled=await save(page);assert.ok(filled.data.vertices.every(v=>v==='soil'));assert.equal(filled.data.vertices.length,(n+1)**2);
  assert.match(await page.locator('#status').textContent(),/Layihə saxlanıldı/);
  await page.locator('#undo').click();assert.equal((await save(page)).hash,before.hash);
  await page.locator('#redo').click();assert.equal((await save(page)).hash,filled.hash);
  await page.locator('[data-material="river"]').click();await page.keyboard.press('i');await click(page);
  assert.equal(await page.locator('[data-material="soil"]').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('#paint').getAttribute('aria-pressed'),'true');assert.equal((await save(page)).hash,filled.hash,'eyedropper does not change map');
  await page.locator('[data-material="grass"]').click();const p=await point(page);await page.keyboard.down('Alt');await page.mouse.click(p.x,p.y);await page.keyboard.up('Alt');
  assert.equal(await page.locator('[data-material="soil"]').getAttribute('aria-pressed'),'true');assert.equal((await save(page)).hash,filled.hash);
  report.cases.push({map:n+'×'+n,filled:(n+1)**2,elapsedMs:elapsed,longTasks,baseHash:before.hash,fillHash:filled.hash});
 }
 await create(page,24,18);await page.locator('#paint').click();await page.locator('[data-material="gravel"]').click();await click(page);await page.waitForTimeout(100);
 const blockedBefore=await save(page);await page.locator('[data-material="river"]').click();await page.locator('#fill').click();await click(page,-150,-100);await waitFill(page);
 assert.match(await page.locator('#status').textContent(),/Sahə dəyişdirilmədi/);assert.equal((await save(page)).hash,blockedBefore.hash);
 report.cases.push({map:'24×18',blocked:true,hash:blockedBefore.hash});
 await page.close();
 const mobile=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,acceptDownloads:true});mobile.on('pageerror',e=>report.errors.push(e.message));await mobile.goto(url);await mobile.locator('[data-material="river"]').waitFor();
 const tools=await mobile.locator('.tools').evaluate(e=>({width:e.clientWidth,scroll:e.scrollWidth}));assert.ok(tools.scroll<=tools.width,JSON.stringify(tools));
 await create(mobile,128,128);await mobile.locator('#fill').click();await mobile.locator('[data-material="soil"]').click();const base=await save(mobile),c=await point(mobile),cdp=await mobile.context().newCDPSession(mobile);
 const a={x:c.x-35,y:c.y,id:1},b={x:c.x+35,y:c.y,id:2};
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[a]});await mobile.waitForTimeout(100);
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[a,b]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...a,x:a.x-15},{...b,x:b.x+15}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await mobile.waitForTimeout(120);
 assert.equal((await save(mobile)).hash,base.hash,'pinch cannot trigger fill');
 await mobile.touchscreen.tap(c.x,c.y);await waitFill(mobile);const touchFilled=await save(mobile);assert.ok(touchFilled.data.vertices.every(v=>v==='soil'));
 report.cases.push({map:'mobile 128×128',tools,pinchUnchanged:true,touchFill:touchFilled.hash});
 assert.deepEqual(report.errors,[]);console.log(JSON.stringify(report,null,2));
}finally{await browser?.close();server.close();}
