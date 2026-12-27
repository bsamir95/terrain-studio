import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {mkdir,readFile} from 'node:fs/promises'
import {dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {startServer} from '../server.mjs'
import {enginePath} from '../engine.mjs'
import {texture,raster} from '../tests/fixtures/native-textures.mjs'
const root=dirname(dirname(fileURLToPath(import.meta.url))),art=join(root,'artifacts'),{decode,png,set,color}=raster
await mkdir(art,{recursive:true})
const {chromium}=createRequire(join(enginePath,'package.json'))('playwright'),app=await startServer(0)
let browser;const errors=[],external=[]
function monitor(p){p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(!r.url().startsWith(app.baseURL)&&!r.url().startsWith('data:')&&!r.url().startsWith('blob:'))external.push(r.url())})}
const idle=p=>p.waitForFunction(()=>document.querySelector('#mapGrid').getAttribute('aria-busy')==='false')
const ready=async p=>{await p.locator('#validation').filter({hasText:'Yoxlanmış'}).waitFor();await p.locator('#roleGrid button').first().waitFor();await idle(p)}
const fp=p=>p.locator('#validation').getAttribute('title'),cell=(p,x,y)=>p.locator(`.map-cell[data-x="${x}"][data-y="${y}"]`),material=(p,m,action)=>p.locator(`.material-card[data-material="${m}"] [data-action="${action}"]`)
const status=(p,msg)=>p.waitForFunction(msg=>document.querySelector('#status').textContent.includes(msg),msg)
async function chooseFile(p,button,name,buffer){const [chooser]=await Promise.all([p.waitForEvent('filechooser'),button.click()]);await chooser.setFiles({name,mimeType:'image/png',buffer})}
async function imported(p,m,variant,bytes){await chooseFile(p,material(p,m,variant?'alt':'base'),m+'-native-'+variant+'.png',bytes);await status(p,'PNG yoxlanıldı');await idle(p)}
try{
 browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox','--disable-dev-shm-usage']})
 const p=await browser.newPage({viewport:{width:1440,height:960},acceptDownloads:true});monitor(p);p.on('dialog',d=>d.accept())
 await p.goto(app.baseURL+'/atlas');await ready(p);assert.equal(await p.locator('#roleGrid button').count(),47);assert.equal(await p.locator('#rolesCount').innerText(),'94')
 const original=await fp(p);await p.screenshot({path:join(art,'material-atlas-before.png'),fullPage:true})
 for(const m of ['grass','soil','water']){await imported(p,m,0,texture(m));await imported(p,m,1,texture(m,1))}
 const importedHash=await fp(p);assert.notEqual(importedHash,original)
 assert.match(await p.locator('#seams').innerText(),/\/ 0$/)
 // Actual drag brush editing, and reject direct material contact.
 await material(p,'soil','paint').click();const a=await cell(p,1,0).boundingBox(),b=await cell(p,5,0).boundingBox()
 await p.mouse.move(a.x+a.width/2,a.y+a.height/2);await p.mouse.down();await p.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:10});await p.mouse.up();await idle(p)
 for(let x=1;x<=5;x++)assert.equal(await cell(p,x,0).getAttribute('data-material'),'soil')
 const painted=await fp(p);assert.notEqual(painted,importedHash);await p.locator('#undo').click();assert.equal(await fp(p),importedHash);await p.locator('#redo').click();assert.equal(await fp(p),painted)
 await material(p,'water','paint').click();await cell(p,15,0).focus();await p.keyboard.press('Enter');await idle(p);assert.equal(await cell(p,15,0).getAttribute('data-material'),'water')
 const beforeBad=await fp(p);await material(p,'soil','paint').click();await cell(p,14,0).click();await idle(p);assert.equal(await fp(p),beforeBad);assert.match(await p.locator('#status').innerText(),/bir xana ot/)
 // Actual pencil editing of canonical role; mask 38 is an occupied non-variant role in sample path.
 await p.locator('#roleGrid button[data-mask="38"]').click();await p.waitForFunction(()=>document.querySelector('#roleMask').textContent==='MASK 38')
 assert.match(await p.locator('#roleOccurrences').innerText(),/^[1-9]/)
 const c=await p.locator('#pixelEditor').boundingBox(),old=await p.locator('#pixelEditor').evaluate(c=>Array.from(c.getContext('2d').getImageData(16,16,1,1).data).slice(0,3).map(v=>v.toString(16).padStart(2,'0')).join(''))
 const ink=old==='775638'?'#bea276':'#775638';await p.locator('#ink').fill(ink);await p.mouse.click(c.x+16.5*c.width/32,c.y+16.5*c.height/32);await p.locator('#applyRole').click();await idle(p);assert.match(await p.locator('#status').innerText(),/seam yoxlamasından/);const paintedRole=await fp(p);assert.notEqual(paintedRole,beforeBad)
 // Replace role PNG as a draft, validate and keep existing snapshot on border mismatch.
 const goodRole=await p.locator('#pixelEditor').evaluate(c=>c.toDataURL('image/png').split(',')[1])
 const invalid=decode(Buffer.from(goodRole,'base64'));set(invalid,0,0,color('#bea276'));await chooseFile(p,p.locator('#replaceRole'),'bad-role.png',png(invalid));await status(p,'qaralaması hazırdır');await p.locator('#applyRole').click();await idle(p);assert.equal(await fp(p),paintedRole);assert.match(await p.locator('#status').innerText(),/kənar\/künc|Kənar təmiri/i);await p.locator('#cancelRole').click()
 // Accepted replacement PNG changes an interior point, independent of pencil action.
 const valid=decode(Buffer.from(goodRole,'base64'));set(valid,15,15,color('#bea276'));await chooseFile(p,p.locator('#replaceRole'),'good-role.png',png(valid));await status(p,'qaralaması hazırdır');await p.locator('#applyRole').click();await idle(p);assert.match(await p.locator('#status').innerText(),/seam yoxlamasından/)
 await p.locator('#seed').fill('219');await p.locator('#settingsApply').click();await idle(p);const seeded=await fp(p);assert.notEqual(seeded,paintedRole)
 await p.locator('#zoom').selectOption('1');assert.equal(await p.locator('#mapImage').evaluate(n=>n.getBoundingClientRect().width),576);await p.locator('#gridToggle').uncheck()
 const [jd]=await Promise.all([p.waitForEvent('download'),p.locator('#saveMap').click()]);const jp=join(art,'native-atlas-map.json');await jd.saveAs(jp);const doc=JSON.parse(await readFile(jp,'utf8'));assert.equal(doc.schema,'terrain-studio.atlas.v1');assert.equal(doc.roles.soil.length,1);assert.equal(doc.materials.grass.base,texture('grass').toString('base64'));assert.equal(doc.seed,219)
 const [pd]=await Promise.all([p.waitForEvent('download'),p.locator('#exportPNG').click()]);const pp=join(art,'native-atlas-map.png');await pd.saveAs(pp);const data=await p.locator('#mapImage').getAttribute('src');assert.deepEqual(await readFile(pp),Buffer.from(data.split(',')[1],'base64'))
 await p.screenshot({path:join(art,'material-atlas-after.png'),fullPage:true})
 await p.locator('#exampleMap').click();await idle(p);assert.notEqual(await fp(p),seeded);await p.locator('#openFile').setInputFiles(jp);await p.waitForFunction(h=>document.querySelector('#validation').title===h,seeded);await idle(p);assert.equal(await p.locator('#mapImage').getAttribute('src'),data)
 const m=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true});monitor(m);await m.goto(app.baseURL+'/atlas');await ready(m);assert.equal(await m.evaluate(()=>document.documentElement.scrollWidth),390);await material(m,'soil','paint').tap();await cell(m,1,0).tap();await idle(m);assert.equal(await cell(m,1,0).getAttribute('data-material'),'soil');await m.screenshot({path:join(art,'material-atlas-mobile.png'),fullPage:true})
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('PASS native atlas 1440: 6 PNG imports, actual drag/keyboard/undo/redo, contact rejection, synchronized role pencil, good/bad role PNG, seeded re-render, 1×, byte-exact PNG and full-source JSON reopen. 390 touch paint/no overflow. Zero errors and no external requests.')
}finally{await browser?.close();await app.close()}
