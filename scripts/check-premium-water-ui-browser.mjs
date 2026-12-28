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
async function download(page,id){const p=page.waitForEvent('download');if(id==='#export-native'){await page.locator('#export-png').click();}await page.locator(id).click();const f=await p;return readFile(await f.path());}
async function save(page){return download(page,'#save-json');}
async function canvasHash(page){return page.locator('#map').evaluate(async c=>{
 const v=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
 return [...new Uint8Array(await crypto.subtle.digest('SHA-256',v))].map(x=>x.toString(16).padStart(2,'0')).join('');
});}
async function open(browser,options){
 const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true,...options});
 await page.addInitScript(()=>{
  window.waterDraws=0;window.waterLongTasks=[];window.waterFrames=[];
  const fn=CanvasRenderingContext2D.prototype.drawImage;
  CanvasRenderingContext2D.prototype.drawImage=function(image,...args){if(image instanceof HTMLImageElement&&image.src.includes('/water-motion/'))window.waterDraws++;return fn.call(this,image,...args);};
  new PerformanceObserver(l=>window.waterLongTasks.push(...l.getEntries().map(e=>e.duration))).observe({type:'longtask',buffered:true});
  let last=0;function frame(t){if(last)window.waterFrames.push(t-last);last=t;requestAnimationFrame(frame);}requestAnimationFrame(frame);
 });
 await page.goto(url);await page.locator('[data-material="river"]').waitFor();return page;
}
async function enable(page){await page.locator('#water-motion').click();await page.waitForFunction(()=>document.querySelector('#water-motion').getAttribute('aria-pressed')==='true');await page.waitForTimeout(400);}
async function disable(page){await page.locator('#water-motion').click();await page.waitForFunction(()=>document.querySelector('#water-motion').getAttribute('aria-pressed')==='false');}
async function drag(page,points){
 const r=await page.locator('#map').boundingBox(),first={x:r.x+r.width*points[0][0],y:r.y+r.height*points[0][1]};
 await page.locator('[data-material="soil"]').click();await page.locator('#brush-size').evaluate(el=>{el.value='1';el.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.mouse.move(first.x,first.y);await page.evaluate(()=>{window.waterFrames.length=0;window.waterLongTasks.length=0;});
 const draws0=await page.evaluate(()=>window.waterDraws);await page.mouse.down();
 for(const [x,y] of points.slice(1))await page.mouse.move(r.x+r.width*x,r.y+r.height*y);
 await page.waitForTimeout(130);const during=await page.evaluate(()=>({draws:window.waterDraws,frames:[...window.waterFrames],longTasks:[...window.waterLongTasks]}));
 await page.mouse.up();await page.waitForTimeout(400);return {draws0,...during,after:await page.evaluate(()=>window.waterDraws)};
}
const percentile=(a,q)=>a.slice().sort((a,b)=>a-b)[Math.min(a.length-1,Math.floor(a.length*q))];
let browser;const report={errors:[],cases:[]};
try{
 const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
 browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox','--disable-dev-shm-usage']});
 const active=await open(browser),staticPage=await open(browser);
 active.on('pageerror',e=>report.errors.push(e.message));staticPage.on('pageerror',e=>report.errors.push(e.message));
 assert.equal(await active.locator('#water-motion').getAttribute('aria-pressed'),'false');
 assert.equal(await active.evaluate(()=>performance.getEntriesByType('resource').filter(r=>r.name.includes('/water-motion/')).length),0,'no motion assets by default');
 const base=await save(active),basePng=await download(active,'#export-native'),baseRaster=await canvasHash(active);
 await enable(active);
 const hashes=new Set();for(let i=0;i<5;i++){hashes.add(await canvasHash(active));await active.waitForTimeout(130);}
 assert.ok(hashes.size>=2,'native water preview really animates');
 assert.equal(sha(await save(active)),sha(base),'motion does not change native JSON');
 assert.equal(sha(await download(active,'#export-native')),sha(basePng),'PNG is static exact regardless of displayed phase');
 const requestNames=await active.evaluate(()=>performance.getEntriesByType('resource').filter(r=>r.name.includes('/water-motion/')).map(r=>r.name));
 assert.equal(requestNames.length,7,'one motion manifest and six atlas images loaded only on demand');
 const points=Array.from({length:100},(_,i)=>[.72+i*.0014,.12+.03*Math.sin(i/6)]);
 const animatedDrag=await drag(active,points);
 const plainDrag=await drag(staticPage,points);
 const stateA=await save(active),stateB=await save(staticPage);
 assert.equal(sha(stateA),sha(stateB),'same brush state with motion enabled/disabled');
 assert.equal(animatedDrag.draws,animatedDrag.draws0,'no animated atlas draws during brush');
 assert.ok(animatedDrag.after>animatedDrag.draws,'preview resumes after brush');
 await disable(active);assert.equal(await canvasHash(active),await canvasHash(staticPage),'disable restores static native raster');
 report.cases.push({case:'Desktop preview/brush',distinctFrames:hashes.size,initialRaster:baseRaster,staticExportHash:sha(basePng),motionRequests:requestNames.length,nominalDecodedBytes:6*512*2304*4,brush:{motionP95:percentile(animatedDrag.frames,.95),motionMax:Math.max(...animatedDrag.frames),plainP95:percentile(plainDrag.frames,.95),plainMax:Math.max(...plainDrag.frames),motionLongTasks:animatedDrag.longTasks,plainLongTasks:plainDrag.longTasks,drawsDuring:animatedDrag.draws-animatedDrag.draws0,resumedDraws:animatedDrag.after-animatedDrag.draws,stateHash:sha(stateA)}});
 await staticPage.close();await active.close();
 const mobile=await open(browser,{viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});
 mobile.on('pageerror',e=>report.errors.push(e.message));const m0=await save(mobile);
 const footer=await mobile.locator('.status').evaluate(e=>({width:e.clientWidth,scroll:e.scrollWidth}));assert.ok(footer.scroll<=footer.width,JSON.stringify(footer));
 await enable(mobile);const m1=await canvasHash(mobile);await mobile.waitForTimeout(200);assert.notEqual(await canvasHash(mobile),m1);
 assert.equal(sha(await save(mobile)),sha(m0));await disable(mobile);
 report.cases.push({case:'Mobile preview',footer,nominalDecodedBytes:6*512*2304*4,sourceExact:true});await mobile.close();
 const large=await open(browser);large.on('pageerror',e=>report.errors.push(e.message));
 await large.locator('#new-map').click();await large.locator('#new-width').fill('256');await large.locator('#new-height').fill('256');await large.locator('#create-map').click();await large.waitForFunction(()=>document.querySelector('#dimensions').textContent.startsWith('256 × 256'));
 await large.locator('#fill').click();await large.locator('[data-material="lake"]').click();const r=await large.locator('#map').boundingBox();await large.mouse.click(r.x+r.width/2,r.y+r.height/2);
 await large.waitForFunction(()=>!document.querySelector('#save-json').disabled&&document.querySelector('#status').textContent.includes('Sahə dolduruldu'));
 const largeBase=await save(large);await enable(large);await large.waitForTimeout(250);
 assert.match(await large.locator('#water-motion').getAttribute('title'),/512/);assert.equal(await large.evaluate(()=>window.waterDraws),0,'zoomed-out large map remains static');
 for(let i=0;i<4;i++){await large.locator('#zoom-in').click();await large.waitForTimeout(100);}
 await large.waitForTimeout(500);assert.ok(await large.evaluate(()=>window.waterDraws)>0,'zoomed-in native water resumes');
 assert.equal(sha(await save(large)),sha(largeBase));await disable(large);
 report.cases.push({case:'256×256 motion budget',wideViewStatic:true,zoomedMotion:true,sourceExact:true,viewport:await large.locator('#map').evaluate(c=>({width:c.width,height:c.height,bytes:c.width*c.height*4}))});
 assert.deepEqual(report.errors,[]);console.log(JSON.stringify(report,null,2));
}finally{await browser?.close();server.close();}
