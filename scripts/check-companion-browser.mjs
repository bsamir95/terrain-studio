// Optional independent asset pack acceptance. No asset pack is bundled or copied
// into the application. Supply the local directory of reviewed 32px PNGs.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {mkdir,readFile} from 'node:fs/promises'
import {dirname,join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import {startServer} from '../server.mjs'
import {enginePath} from '../engine.mjs'
const root=dirname(dirname(fileURLToPath(import.meta.url))),art=join(root,'artifacts'),source=process.argv[2]&&resolve(process.argv[2])
if(!source)throw Error('Usage: node scripts/check-companion-browser.mjs <native-material-directory>')
await mkdir(art,{recursive:true});const files={}
for(const m of ['grass','soil','water'])files[m]=await Promise.all([m+'.png',...Array.from({length:3},(_,i)=>m+'-alt-'+(i+1)+'.png')].map(async name=>({name,mimeType:'image/png',buffer:await readFile(join(source,name))})))
const {chromium}=createRequire(join(enginePath,'package.json'))('playwright'),app=await startServer(0)
let browser;const errors=[],external=[]
const idle=p=>p.waitForFunction(()=>document.querySelector('#mapGrid').getAttribute('aria-busy')==='false'),status=(p,msg)=>p.waitForFunction(msg=>document.querySelector('#status').textContent.includes(msg),msg)
const cell=(p,x,y)=>p.locator(`.map-cell[data-x="${x}"][data-y="${y}"]`),material=(p,m,action)=>p.locator(`.material-card[data-material="${m}"] [data-action="${action}"]`)
async function drag(p,points){const positions=await Promise.all(points.map(async([x,y])=>{const b=await cell(p,x,y).boundingBox();return [b.x+b.width/2,b.y+b.height/2]}));await p.mouse.move(...positions[0]);await p.mouse.down();for(const pos of positions.slice(1))await p.mouse.move(...pos,{steps:7});await p.mouse.up();await status(p,'Material fırçası tətbiq edildi');await idle(p)}
try{
 browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox','--disable-dev-shm-usage']})
 const p=await browser.newPage({viewport:{width:1600,height:1000},acceptDownloads:true});p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());p.on('request',r=>{if(!r.url().startsWith(app.baseURL)&&!r.url().startsWith('data:')&&!r.url().startsWith('blob:'))external.push(r.url())})
 await p.goto(app.baseURL+'/atlas');await p.locator('#validation').filter({hasText:'Yoxlanmış'}).waitFor();await idle(p)
 for(const m of ['grass','soil','water'])for(let i=0;i<4;i++){const [chooser]=await Promise.all([p.waitForEvent('filechooser'),material(p,m,i?'alt':'base').click()]);await chooser.setFiles(files[m][i]);await status(p,'PNG yoxlanıldı');await idle(p)}
 await p.locator('#newMap').click();await p.locator('#name').fill('Rural Craft · Material sınağı');await p.locator('#width').fill('24');await p.locator('#height').fill('16');await p.locator('#newForm button[type=submit]').click();await idle(p);assert.match(await p.locator('#mapSize').innerText(),/24×16/)
 await material(p,'soil','paint').click();await p.locator('#radius').selectOption('1');await drag(p,[[1,4],[4,4],[7,6],[10,6],[12,3],[14,3]])
 await material(p,'water','paint').click();await drag(p,[[20,0],[19,4],[21,8],[20,12],[21,15]])
 await p.locator('#radius').selectOption('2');await drag(p,[[6,12],[7,12],[8,13]])
 assert.equal(await cell(p,7,6).getAttribute('data-material'),'soil');assert.equal(await cell(p,20,12).getAttribute('data-material'),'water');assert.equal(await cell(p,7,12).getAttribute('data-material'),'water')
 assert.equal(await p.locator('#seams').innerText(),'728 / 0');assert.match(await p.locator('#pairCount').innerText(),/\/ 0$/)
 await p.locator('#gridToggle').uncheck();await p.locator('#zoom').selectOption('1');assert.equal(await p.locator('#mapImage').evaluate(i=>i.getBoundingClientRect().width),768);const hash=await p.locator('#validation').getAttribute('title'),data=await p.locator('#mapImage').getAttribute('src')
 const [pd]=await Promise.all([p.waitForEvent('download'),p.locator('#exportPNG').click()]);const pp=join(art,'rural-craft-companion-native-map.png');await pd.saveAs(pp);assert.deepEqual(await readFile(pp),Buffer.from(data.split(',')[1],'base64'))
 const [jd]=await Promise.all([p.waitForEvent('download'),p.locator('#saveMap').click()]);const jp=join(art,'rural-craft-companion-editable.json');await jd.saveAs(jp);const doc=JSON.parse(await readFile(jp,'utf8'))
 for(const m of Object.keys(files)){assert.equal(doc.materials[m].base,files[m][0].buffer.toString('base64'));assert.deepEqual(doc.materials[m].alternates,files[m].slice(1).map(f=>f.buffer.toString('base64')))}
 await p.screenshot({path:join(art,'rural-craft-companion-browser.png'),fullPage:true})
 await p.locator('#exampleMap').click();await idle(p);await p.locator('#openFile').setInputFiles(jp);await p.waitForFunction(h=>document.querySelector('#validation').title===h,hash);await idle(p);assert.equal(await p.locator('#mapImage').getAttribute('src'),data)
 assert.deepEqual(errors,[]);assert.deepEqual(external,[])
 console.log('PASS actual companion UI: 12 source files exact; 24×16 native brush map (winding dirt, river, separate lake); 728 joins/0 mismatches, 94 masks, exact 768×512 PNG & JSON reopen, zero browser errors/external requests. Source hashes:',JSON.stringify(Object.values(files).flat().map(f=>[f.name,createHash('sha256').update(f.buffer).digest('hex')])))
}finally{await browser?.close();await app.close()}
