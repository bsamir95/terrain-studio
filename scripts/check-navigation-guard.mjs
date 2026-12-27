import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {join} from 'node:path'
import {startServer} from '../server.mjs'
import {enginePath} from '../engine.mjs'
const {chromium}=createRequire(join(enginePath,'package.json'))('playwright'),app=await startServer(0)
let b;try{
 b=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox','--disable-dev-shm-usage']})
 const p=await b.newPage({viewport:{width:1440,height:960}})
 const ready=async selector=>{await p.locator(selector==='mapGrid'?'#validation':'#renderInfo').filter({hasText:'Yoxlanmış'}).waitFor();await p.waitForFunction(id=>document.querySelector('#'+id).getAttribute('aria-busy')==='false',selector)}
 const atlasHash=()=>p.locator('#validation').getAttribute('title'),worldHash=()=>p.locator('#renderInfo').getAttribute('title')
 await p.goto(app.baseURL+'/atlas');await ready('mapGrid')
 await p.locator('.material-card[data-material="soil"] [data-action="paint"]').click();await p.locator('.map-cell[data-x="1"][data-y="0"]').click();await ready('mapGrid')
 const atlas=await atlasHash();assert.match(await p.locator('#mapTitle').innerText(),/\*$/)
 let dialogs=0;p.once('dialog',async d=>{dialogs++;assert.equal(d.type(),'confirm');await d.dismiss()});await p.locator('a.mode-link').click();assert.equal(dialogs,1);assert.equal(await atlasHash(),atlas);assert.equal(new URL(p.url()).pathname,'/atlas')
 // Modifier navigation opens a new page without abandoning the current one;
 // a subsequent reload of the original page must still warn.
 const [other]=await Promise.all([p.context().waitForEvent('page'),p.locator('a.mode-link').click({modifiers:['Control']})])
 await other.waitForLoadState();await other.close();assert.equal(await atlasHash(),atlas)
 let atlasReload=false;p.once('dialog',async d=>{atlasReload=d.type()==='beforeunload';await d.dismiss()});await p.reload({timeout:3000}).catch(()=>{});assert.equal(atlasReload,true);assert.equal(await atlasHash(),atlas)
 // Intentional discard must proceed after explicit approval only.
 p.once('dialog',async d=>{dialogs++;assert.equal(d.type(),'confirm');await d.accept()});await Promise.all([p.waitForURL(app.baseURL+'/'),p.locator('a.mode-link').click()]);await ready('plan');assert.equal(dialogs,2)
 // Existing world editor has the same data-loss guard.
 await p.locator('#newMap').click();await p.locator('#newForm button[type=submit]').click();await ready('plan');await p.locator('.cell[data-x="2"][data-y="2"]').click();await ready('plan');const world=await worldHash()
 p.once('dialog',async d=>{dialogs++;assert.equal(d.type(),'confirm');await d.dismiss()});await p.locator('a.mode-link').click();assert.equal(dialogs,3);assert.equal(await worldHash(),world);assert.equal(new URL(p.url()).pathname,'/')
 // Browser reload confirmation is separate from in-app mode link.
 let reloadDialog=false;p.once('dialog',async d=>{reloadDialog=d.type()==='beforeunload';await d.dismiss()});await p.reload({timeout:3000}).catch(()=>{});assert.equal(reloadDialog,true);assert.equal(await worldHash(),world)
 console.log('PASS both dirty mode navigation cancellations preserve exact fingerprint; explicit discard works; beforeunload reload cancellation preserves world.')
}finally{await b?.close();await app.close()}
