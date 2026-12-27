import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {mkdir,readFile} from 'node:fs/promises'
import {dirname,join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {startServer} from '../server.mjs'
import {enginePath} from '../engine.mjs'
const root=dirname(dirname(fileURLToPath(import.meta.url))),art=join(root,'artifacts');await mkdir(art,{recursive:true})
const {chromium}=createRequire(join(enginePath,'package.json'))('playwright'),app=await startServer(0);let b
const idle=p=>p.waitForFunction(()=>document.querySelector('#mapGrid').getAttribute('aria-busy')==='false'),ready=async p=>{await p.locator('#validation').filter({hasText:'Yoxlanmış'}).waitFor();await idle(p)},hash=p=>p.locator('#validation').getAttribute('title'),cell=(p,x,y)=>p.locator(`.map-cell[data-x="${x}"][data-y="${y}"]`)
const errors=[],external=[]
try{
 b=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox','--disable-dev-shm-usage']})
 const p=await b.newPage({viewport:{width:1600,height:1120},acceptDownloads:true});p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());p.on('request',r=>{if(!r.url().startsWith(app.baseURL)&&!r.url().startsWith('data:')&&!r.url().startsWith('blob:'))external.push(r.url())})
 await p.goto(app.baseURL+'/atlas');await ready(p)
 const companion=process.argv[2]
 let lake=[14,8],shore=[14,5]
 if(companion){await p.locator('#openFile').setInputFiles(resolve(companion));await p.waitForFunction(()=>document.querySelector('#mapTitle').textContent.includes('Rural Craft'));await idle(p);lake=[7,12];shore=[7,9]}
 const v1=await hash(p);await p.locator('#shoreUpgrade').click();await idle(p);assert.equal(await hash(p),v1);assert.equal(await p.locator('#rolesCount').innerText(),'141')
 let beforeBank=v1
 if(companion){await p.locator('#bankSoil').click();await cell(p,...lake).click();await idle(p);assert.equal(await hash(p),v1);assert.match(await p.locator('#status').innerText(),/xəritənin kənarına toxunmamalıdır/);await p.locator('.material-card[data-material=grass] [data-action=paint]').click();await cell(p,8,15).click();await idle(p);beforeBank=await hash(p);assert.notEqual(beforeBank,v1)}
 await p.locator('#bankSoil').click();await cell(p,...lake).click();await idle(p)
 const converted=await hash(p);assert.notEqual(converted,beforeBank);assert.match(await p.locator('#bodyInfo').innerText(),/1 torpaq sahili/)
 assert.match(await p.locator('#seams').innerText(),/\/ 0$/);assert.match(await p.locator('#pairCount').innerText(),/\/ 0$/)
 await p.locator('#pair').selectOption('water-soil');await p.waitForFunction(()=>document.querySelector('#roleOccurrences').textContent.includes('Su–torpaq'));assert.equal(await p.locator('#roleGrid button').count(),47)
 await p.locator('#undo').click();assert.equal(await hash(p),beforeBank);await p.locator('#redo').click();assert.equal(await hash(p),converted)
 // Atomic mixed-ring rejection via actual UI. Find a canonical dry perimeter
 // cell because the companion shape differs from the demo and verify rejection.
 const perimeter=await p.evaluate(()=>{const cells=[...document.querySelectorAll('.map-cell')],lookup=new Map(cells.map(c=>[c.dataset.x+','+c.dataset.y,c.dataset.material]));return cells.filter(c=>c.dataset.material==='soil').map(c=>[+c.dataset.x,+c.dataset.y]).find(([x,y])=>[-1,0,1].some(dx=>[-1,0,1].some(dy=>lookup.get((x+dx)+','+(y+dy))==='water')))})
 assert.ok(perimeter);await p.locator('.material-card[data-material=grass] [data-action=paint]').click();await cell(p,...perimeter).click();await idle(p);assert.equal(await hash(p),converted);assert.match(await p.locator('#status').innerText(),/bütün sahili eyni material/)
 await p.locator('#gridToggle').uncheck();await p.locator('#zoom').selectOption('1');await p.locator('#mapViewport').evaluate(e=>{e.scrollTop=0;e.scrollLeft=0})
 const data=await p.locator('#mapImage').getAttribute('src')
 const [pd]=await Promise.all([p.waitForEvent('download'),p.locator('#exportPNG').click()]);const pp=join(art,'soil-bed-native-map.png');await pd.saveAs(pp);assert.deepEqual(await readFile(pp),Buffer.from(data.split(',')[1],'base64'))
 const [jd]=await Promise.all([p.waitForEvent('download'),p.locator('#saveMap').click()]);const jp=join(art,'soil-bed-editable.json');await jd.saveAs(jp);const doc=JSON.parse(await readFile(jp,'utf8'));assert.equal(doc.schema,'terrain-studio.atlas.v2');assert.equal(doc.roles['water-soil'].length,0)
 await p.screenshot({path:join(art,'soil-bed-browser.png'),fullPage:true})
 await p.locator('#exampleMap').click();await idle(p);await p.locator('#openFile').setInputFiles(jp);await p.waitForFunction(h=>document.querySelector('#validation').title===h,converted);await idle(p);assert.equal(await p.locator('#mapImage').getAttribute('src'),data);assert.equal(await p.locator('#rolesCount').innerText(),'141')
 assert.deepEqual(errors,[]);assert.deepEqual(external,[])
 console.log('PASS real UI v1→v2 pixel exact, soil bank conversion whole lake, three source atlases/141 roles, undo/redo, wrong mixed shore rejected atomically, actual native PNG and V2 JSON reopen, no page errors/network. Companion:',Boolean(companion))
}finally{await b?.close();await app.close()}
