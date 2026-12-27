import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {mkdir,readFile} from 'node:fs/promises'
import {dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {startServer} from '../server.mjs'
import {enginePath} from '../engine.mjs'
const root=dirname(dirname(fileURLToPath(import.meta.url))),art=join(root,'artifacts')
await mkdir(art,{recursive:true})
const {chromium}=createRequire(join(enginePath,'package.json'))('playwright'),app=await startServer(0)
let browser;const errors=[],external=[]
const idle=p=>p.waitForFunction(()=>document.querySelector('#plan').getAttribute('aria-busy')==='false')
const ready=async p=>{await p.locator('#renderInfo').filter({hasText:'Yoxlanmış render'}).waitFor();await idle(p)}
const fp=p=>p.locator('#renderInfo').getAttribute('title'),cell=(p,x,y)=>p.locator(`.cell[data-x="${x}"][data-y="${y}"]`),tool=(p,t)=>p.locator(`[data-tool="${t}"]`)
function monitor(p){p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(!r.url().startsWith(app.baseURL)&&!r.url().startsWith('data:')&&!r.url().startsWith('blob:'))external.push(r.url())})}
try{
 browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox','--disable-dev-shm-usage']})
 const p=await browser.newPage({viewport:{width:1440,height:960},acceptDownloads:true});monitor(p);await p.goto(app.baseURL);await ready(p);assert.equal(await p.locator('#mapSize').innerText(),'20 × 14 xana');await p.screenshot({path:join(art,'terrain-studio-desktop.png'),fullPage:true})
 await p.locator('#newMap').click();await p.locator('#newWidth').fill('12');await p.locator('#newHeight').fill('10');await p.locator('#mapName').fill('Sınaq meşəsi');await p.locator('#newForm button[type=submit]').click();await idle(p);assert.equal(await p.locator('#mapSize').innerText(),'12 × 10 xana');const original=await fp(p)
 const a=await cell(p,2,2).boundingBox(),b=await cell(p,4,2).boundingBox();await p.mouse.move(a.x+a.width/2,a.y+a.height/2);await p.mouse.down();await p.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:8});await p.mouse.up();await idle(p)
 for(let x=2;x<=4;x++)assert.equal(await cell(p,x,2).getAttribute('data-height'),'1')
 const changed=await fp(p);assert.notEqual(changed,original);await p.locator('#undo').click();assert.equal(await fp(p),original);await p.locator('#redo').click();assert.equal(await fp(p),changed)
 await tool(p,'erase').click();await cell(p,2,2).focus();await p.keyboard.press('Enter');await idle(p);assert.equal(await cell(p,2,2).getAttribute('data-height'),'0')
 await tool(p,'soil').click();await cell(p,10,8).click();await idle(p);assert.equal(await cell(p,10,8).getAttribute('data-material'),'s');const before=await fp(p)
 await cell(p,3,2).click();await idle(p);assert.equal(await fp(p),before);assert.match(await p.locator('#status').innerText(),/tətbiq edilmədi/)
 await tool(p,'path').click();await cell(p,2,7).click();await cell(p,5,7).click();await cell(p,7,8).click();await p.locator('#applyFeature').click();await idle(p);const pathHash=await fp(p);assert.notEqual(pathHash,before)
 // Reject discarding unsaved edits.
 p.once('dialog',dialog=>dialog.dismiss());await p.locator('#exampleMap').click();assert.equal(await fp(p),pathHash)
 await p.locator('#zoom').selectOption('1');assert.equal(await p.locator('#preview').evaluate(n=>n.getBoundingClientRect().width),384);await p.locator('#zoom').selectOption('fit')
 const data=await p.locator('#preview').getAttribute('src')
 const [jd]=await Promise.all([p.waitForEvent('download'),p.locator('#saveMap').click()]);const jp=join(art,'browser-map.json');await jd.saveAs(jp);const doc=JSON.parse(await readFile(jp,'utf8'));assert.equal(doc.recipe.paths.length,1);assert.equal(doc.recipe.materials[8][10],'s')
 const [pd]=await Promise.all([p.waitForEvent('download'),p.locator('#exportPNG').click()]);const pp=join(art,'browser-map.png');await pd.saveAs(pp);assert.deepEqual(await readFile(pp),Buffer.from(data.split(',')[1],'base64'))
 await p.locator('#exampleMap').click();await idle(p);assert.notEqual(await fp(p),pathHash);await p.locator('#importFile').setInputFiles(jp);await p.waitForFunction(h=>document.querySelector('#renderInfo').title===h,pathHash);await idle(p);assert.equal(await p.locator('#mapTitle').innerText(),'Sınaq meşəsi');await p.screenshot({path:join(art,'terrain-studio-edited.png'),fullPage:true})
 const m=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});monitor(m);await m.goto(app.baseURL);await ready(m);assert.equal(await m.evaluate(()=>document.documentElement.scrollWidth),390);await m.screenshot({path:join(art,'terrain-studio-mobile.png'),fullPage:true});await m.locator('#newMap').tap();await m.locator('#newWidth').fill('8');await m.locator('#newHeight').fill('8');await m.locator('#newForm button[type=submit]').tap();await idle(m);await cell(m,2,2).tap();await idle(m);assert.equal(await cell(m,2,2).getAttribute('data-height'),'1')
 await m.screenshot({path:join(art,'terrain-studio-mobile-edit.png'),fullPage:true});assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('PASS 1440: create, drag/erase, keyboard, materials, atomic rejection, undo/redo, path, unsaved guard, 1× zoom, exact PNG/JSON, reopen. 390: no horizontal overflow, touch brush. Zero external requests/page errors.')
}finally{await browser?.close();await app.close()}
