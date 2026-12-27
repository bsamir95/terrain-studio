import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {mkdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {startServer} from '../server.mjs'
import {enginePath,lock} from '../engine.mjs'
import {texture,raster} from '../tests/fixtures/native-textures.mjs'
const {chromium}=createRequire(join(enginePath,'package.json'))('playwright'),app=await startServer(0),art='artifacts/mode-status';await mkdir(art,{recursive:true})
let browser;const errors=[],network=[]
const idle=(p,world=false)=>p.waitForFunction(sel=>document.querySelector(sel).getAttribute('aria-busy')==='false',world?'#plan':'#mapGrid')
const fp=(p,world=false)=>p.locator(world?'#renderInfo':'#validation').getAttribute('title')
const monitor=p=>{p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(!r.url().startsWith(app.baseURL)&&!r.url().startsWith('data:')&&!r.url().startsWith('blob:'))network.push(r.url())})}
const vis=async p=>{const r=await p.locator('#status').boundingBox(),height=await p.evaluate(()=>innerHeight);assert.ok(r.y>=-1&&r.y+r.height<=height+1,JSON.stringify({r,height}));return r.y}
try{
 const world=await(await fetch(app.baseURL+'/api/example')).json(),atlas=await(await fetch(app.baseURL+'/api/atlas/example')).json()
 const worldFile=join(art,'world-source.json'),atlasFile=join(art,'atlas-source.json')
 await writeFile(worldFile,JSON.stringify({schema:'terrain-studio.map.v1',engine:lock.commit,title:'World',recipe:world.recipe}));await writeFile(atlasFile,JSON.stringify(atlas.document))
 const native=raster.decode(texture('grass'));raster.set(native,31,31,raster.color('#4e6745'));const badPng=join(art,'bad-edge.png');await writeFile(badPng,raster.png(native))
 browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox','--disable-dev-shm-usage']})
 const p=await browser.newPage({viewport:{width:1440,height:960},acceptDownloads:true});monitor(p)
 await p.goto(app.baseURL);await p.locator('#renderInfo').filter({hasText:'Yoxlanmış render'}).waitFor();await idle(p,true);assert.match(await p.locator('h1').innerText(),/WORLD/);assert.match(await p.locator('a.mode-link').innerText(),/Material Atlas · tilemap/)
 const previousWorld=await fp(p,true);await p.locator('#importFile').setInputFiles(atlasFile);await idle(p,true);assert.equal(await fp(p,true),previousWorld);assert.match(await p.locator('#status').innerText(),/Material Atlas.*JSON açın/)
 await p.screenshot({path:join(art,'world-wrong-mode.png')});await p.locator('a.mode-link').click();await p.locator('#validation').filter({hasText:'Yoxlanmış native render'}).waitFor();await idle(p)
 const before=await fp(p);assert.match(await p.locator('a.mode-link').innerText(),/World · relyef/)
 await p.locator('#openFile').setInputFiles(worldFile);await idle(p);assert.equal(await fp(p),before);assert.match(await p.locator('#status').innerText(),/World · relyef.*JSON açın/);await vis(p)
 const choose=(m,a)=>p.locator('[data-material="'+m+'"] [data-action="'+a+'"]')
 await choose('soil','paint').click();await p.locator('.map-cell[data-x="14"][data-y="6"]').click();await idle(p);assert.equal(await fp(p),before);assert.match(await p.locator('#status').innerText(),/bir xana ot/);await vis(p)
 await p.screenshot({path:join(art,'atlas-grass-buffer-desktop.png')})
 // Actual invalid PNG import after source replacement confirmation.
 const [chooser]=await Promise.all([p.waitForEvent('filechooser'),choose('grass','base').click()]);p.once('dialog',d=>d.accept());await chooser.setFiles(badPng);await idle(p);assert.equal(await fp(p),before);assert.match(await p.locator('#status').innerText(),/Kənar təmiri/);await vis(p)
 await p.screenshot({path:join(art,'atlas-repair-desktop.png')})
 const m=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});monitor(m);await m.goto(app.baseURL+'/atlas');await m.locator('#validation').filter({hasText:'Yoxlanmış native render'}).waitFor();await idle(m)
 assert.equal(await m.evaluate(()=>document.documentElement.scrollWidth),390);const mh=await fp(m)
 await m.locator('#openFile').setInputFiles(worldFile);await idle(m);assert.equal(await fp(m),mh);assert.match(await m.locator('#status').innerText(),/World · relyef/)
 await m.locator('#mapViewport').evaluate(e=>e.scrollIntoView({block:'center'}));await m.waitForTimeout(200);const top=await vis(m);assert.ok(top<70)
 await m.screenshot({path:join(art,'atlas-wrong-mode-mobile.png')})
 await m.locator('[data-material=soil] [data-action=paint]').tap();await m.locator('.map-cell[data-x="14"][data-y="6"]').tap();await idle(m);assert.equal(await fp(m),mh);assert.match(await m.locator('#status').innerText(),/bir xana ot/);await vis(m)
 await m.screenshot({path:join(art,'atlas-grass-buffer-mobile.png')})
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);console.log('PASS desktop/mobile current mode names, wrong JSON atomic, actual grass buffer and seam-repair guidance, sticky visible status; 390 no horizontal overflow, no errors/network.')
}finally{await browser?.close();await app.close()}
