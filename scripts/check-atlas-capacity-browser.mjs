import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {performance} from 'node:perf_hooks'
import {startServer} from '../server.mjs'
import {enginePath} from '../engine.mjs'
const require=createRequire(join(enginePath,'package.json')),{chromium}=require('playwright'),{unzipSync}=require('fflate')
const {decode,bitmap,region,blit}=await import(pathToFileURL(join(enginePath,'core/raster.js')))
const art=resolve('artifacts/capacity');await mkdir(art,{recursive:true});const app=await startServer(0)
const source=resolve(process.argv[2]??'../terrain-studio/artifacts/soil-bed-editable.json'),errors=[],external=[],times=[],transfers=[];let browser
const monitor=p=>{p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(!r.url().startsWith(app.baseURL)&&!r.url().startsWith('data:')&&!r.url().startsWith('blob:'))external.push(r.url())});p.on('response',r=>{if(r.url().endsWith('/api/atlas/stroke')){const h=r.headers();transfers.push({encoding:h['content-encoding'],bytes:+h['content-length']})}})}
const idle=p=>p.waitForFunction(()=>document.querySelector('#mapGrid').getAttribute('aria-busy')==='false'),fp=p=>p.locator('#validation').getAttribute('title'),cell=(p,x,y)=>p.locator('.map-cell[data-x="'+x+'"][data-y="'+y+'"]')
const select=(p,m)=>p.locator('[data-material="'+m+'"] [data-action=paint]').click()
async function ready(p){await p.locator('#validation').filter({hasText:'Yoxlanmış native render'}).waitFor();await idle(p)}
const load=async(p,path)=>{await p.locator('#openFile').setInputFiles(path);await idle(p)}
try{
 browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox','--disable-dev-shm-usage']})
 const p=await browser.newPage({viewport:{width:1440,height:960},acceptDownloads:true});monitor(p)
 await p.goto(app.baseURL+'/atlas');await ready(p);await load(p,source);await p.locator('#rolesCount').filter({hasText:'141'}).waitFor();await p.locator('#newMap').click();await p.locator('#width').fill('64');await p.locator('#height').fill('64');await p.locator('#name').fill('64x64 native sınaq');await p.locator('#newForm button[type=submit]').click();await idle(p);await p.locator('#mapSize').filter({hasText:'64×64'}).waitFor()
 assert.equal(await p.locator('.map-cell').count(),4096);await p.locator('#mapImage').evaluate(im=>im.decode())
 await select(p,'water');await p.locator('#radius').selectOption('2');await cell(p,51,53).click();await idle(p);await p.locator('#bankSoil').click();await cell(p,51,53).click();await idle(p);assert.match(await p.locator('#bodyInfo').innerText(),/1 torpaq sahili/)
 await select(p,'water');await cell(p,59,58).click();await idle(p);await select(p,'soil');await p.locator('#radius').selectOption('0')
 await p.evaluate(()=>{window.keptCell=document.querySelector('.map-cell[data-x="60"][data-y="60"]');window.keptMaterial=document.querySelector('[data-material="grass"]');window.keptRole=document.querySelector('#roleGrid button')})
 await p.locator('#mapViewport').scrollIntoViewIfNeeded()
 const hashes=[await fp(p)];let maxRss=process.memoryUsage().rss
 for(let y=1;y<=40;y++){
  const a=await cell(p,2,y).boundingBox(),b=await cell(p,61,y).boundingBox(),start=performance.now()
  await p.mouse.move(a.x+a.width/2,a.y+a.height/2);await p.mouse.down();await p.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:12});await p.mouse.up();await idle(p)
  const now=await fp(p);assert.notEqual(now,hashes.at(-1),await p.locator('#status').innerText());hashes.push(now)
  assert.equal(await cell(p,32,y).getAttribute('data-material'),'soil');assert.equal(await cell(p,61,y).getAttribute('data-material'),'soil')
  times.push(performance.now()-start);maxRss=Math.max(maxRss,process.memoryUsage().rss)
 }
 assert.equal(await p.evaluate(()=>window.keptCell===document.querySelector('.map-cell[data-x="60"][data-y="60"]')&&window.keptMaterial===document.querySelector('[data-material="grass"]')&&window.keptRole===document.querySelector('#roleGrid button')),true)
 assert.match(await p.locator('#seams').innerText(),/8064 \/ 0/)
 await p.locator('#undo').click();await idle(p);assert.equal(await fp(p),hashes.at(-2));await p.locator('#redo').click();await idle(p);assert.equal(await fp(p),hashes.at(-1))
 await p.locator('#zoom').selectOption('1');assert.equal(await p.locator('#mapSurface').evaluate(n=>n.getBoundingClientRect().width),2048)
 const before=await fp(p);await p.locator('#panMode').click();const box=await p.locator('#mapViewport').boundingBox();await p.mouse.move(box.x+box.width*.8,box.y+box.height*.8);await p.mouse.down();await p.mouse.move(box.x+box.width*.15,box.y+box.height*.15,{steps:12});await p.mouse.up()
 const scroll=await p.locator('#mapViewport').evaluate(v=>[v.scrollLeft,v.scrollTop]);assert.ok(scroll[0]>100&&scroll[1]>100);assert.equal(await fp(p),before);await p.locator('#panMode').click();await p.locator('#zoom').selectOption('fit')
 const download=async(id,name)=>{const [d]=await Promise.all([p.waitForEvent('download'),p.locator('#'+id).click()]);const path=join(art,name);await d.saveAs(path);return readFile(path)}
 const sourceJson=JSON.parse(await download('saveMap','64-native.json')),native=await download('exportPNG','64-native.png')
 assert.equal(sourceJson.grid.length,64);assert.ok(sourceJson.grid.every(r=>r.length===64));assert.deepEqual(native,Buffer.from((await p.locator('#mapImage').getAttribute('src')).split(',')[1],'base64'))
 const archive=await download('exportTiles','64-native-tilemap.zip');await idle(p);const files=Object.fromEntries(Object.entries(unzipSync(archive)).map(([k,v])=>[k,Buffer.from(v)]));assert.deepEqual(files['terrain.png'],native);assert.deepEqual(JSON.parse(files['terrain-source.json']),sourceJson)
 const map=JSON.parse(files['terrain.tmj']),manifest=JSON.parse(files['terrain-map.json']),image=decode(native),out=bitmap(image.w,image.h),atlases=map.tilesets.map(ts=>({...ts,image:decode(files[ts.image])}))
 assert.equal(map.tilesets.length,3);assert.equal(manifest.cells.length,4096);assert.equal(map.layers[0].data.length,4096);assert.equal(image.w,2048);assert.equal(image.h,2048)
 for(const [i,gid] of map.layers[0].data.entries()){const ts=atlases.findLast(t=>gid>=t.firstgid),id=gid-ts.firstgid;assert.equal(manifest.cells[i].id,id);blit(out,region(ts.image,id%ts.columns*32,Math.floor(id/ts.columns)*32,32,32),i%64*32,Math.floor(i/64)*32)}
 assert.deepEqual(out.data,image.data);await p.locator('#exampleMap').click();await idle(p);await load(p,join(art,'64-native.json'));await p.waitForFunction(h=>document.querySelector('#validation').title===h,before);await idle(p);assert.equal(await fp(p),before)
 await p.screenshot({path:join(art,'64-native-fit-ui.png'),fullPage:true})
 const m=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});monitor(m);await m.goto(app.baseURL+'/atlas');await ready(m);await load(m,join(art,'64-native.json'));await m.waitForFunction(h=>document.querySelector('#validation').title===h,before);await idle(m)
 assert.equal(await m.evaluate(()=>document.documentElement.scrollWidth),390);await m.locator('#zoom').selectOption('1');await m.locator('#panMode').tap();await m.locator('#mapViewport').evaluate(v=>v.scrollIntoView({block:'center'}));await m.waitForTimeout(250)
 const mb=await m.locator('#mapViewport').boundingBox(),cdp=await m.context().newCDPSession(m);const pt=(x,y)=>({x:mb.x+mb.width*x,y:mb.y+mb.height*y,id:1});await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pt(.8,.5)]});for(let k=1;k<=8;k++){await m.waitForTimeout(25);await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[pt(.8-.65*k/8,.5)]})}await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await m.waitForTimeout(200)
 const mobileScroll=await m.locator('#mapViewport').evaluate(v=>v.scrollLeft);assert.ok(mobileScroll>100);assert.equal(await fp(m),before)
 const sorted=[...times].sort((a,b)=>a-b),report={cells:4096,strokes:40,p50:sorted[20],p95:sorted[37],max:sorted.at(-1),maxRssMB:maxRss/1048576,peakRssMB:process.resourceUsage().maxRSS/1024,transfers,desktopPan:scroll,mobilePan:mobileScroll,exactReplay:true,joins:8064,errors,external}
 await writeFile(join(art,'report.json'),JSON.stringify(report,null,2));assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.ok(transfers.every(t=>t.encoding==='gzip'&&t.bytes>0));console.log(JSON.stringify({...report,transfers:{count:transfers.length,p50:transfers.map(t=>t.bytes).sort((a,b)=>a-b)[Math.floor(transfers.length/2)],max:Math.max(...transfers.map(t=>t.bytes))}}))
}finally{await browser?.close();await app.close()}
