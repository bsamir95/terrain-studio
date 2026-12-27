import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {mkdir,readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {startServer} from '../server.mjs'
import {enginePath} from '../engine.mjs'
const art='artifacts';await mkdir(art,{recursive:true})
const {waterway}=await import(pathToFileURL(join(enginePath,'core/waterway-art.js')))
const {chromium}=createRequire(join(enginePath,'package.json'))('playwright'),app=await startServer(0)
const errors=[],external=[];let browser
try{
 browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox','--disable-dev-shm-usage']})
 const page=await browser.newPage({viewport:{width:1680,height:1050},acceptDownloads:true})
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith(app.baseURL)&&!r.url().startsWith('data:')&&!r.url().startsWith('blob:'))external.push(r.url())})
 const idle=()=>page.waitForFunction(()=>document.querySelector('#plan').getAttribute('aria-busy')==='false'),fp=()=>page.locator('#renderInfo').getAttribute('title'),tool=t=>page.locator('[data-tool="'+t+'"]')
 await page.goto(app.baseURL);await page.locator('#renderInfo').filter({hasText:'Yoxlanmış render'}).waitFor();await idle()
 const example=await fp();await page.locator('#newMap').click();await page.locator('#newWidth').fill('20');await page.locator('#newHeight').fill('16');await page.locator('#mapName').fill('Native əyri vadi');await page.locator('#newForm button[type=submit]').click();await idle()
 const blank=await fp()
 const xy=async ([x,y])=>{const b=await page.locator('#plan').boundingBox();return [b.x+b.width*(x+.5)/640,b.y+b.height*(y+.5)/512]}
 const click=async p=>page.mouse.click(...await xy(p))
 const drag=async a=>{await page.mouse.move(...await xy(a[0]));await page.mouse.down();for(const p of a.slice(1)){const [x,y]=await xy(p);await page.mouse.move(x,y,{steps:8})}await page.mouse.up()}
 const nodes=()=>page.locator('#pointList .node'),status=()=>page.locator('#status').innerText()
 const apply=async()=>{const old=await fp();await page.locator('#applyFeature').click();await idle();assert.notEqual(await fp(),old,await status())}
 await tool('path').click();await page.locator('#featureMode').selectOption('freehand');await page.locator('#featureWidth').fill('20')
 await drag([[42,78],[112,88],[155,130],[225,145],[302,94]])
 assert.ok(await nodes().count()>=4);assert.equal(await page.locator('#saveMap').isDisabled(),true)
 page.once('dialog',d=>d.dismiss());await tool('soil').click();assert.equal(await page.locator('#featureSettings').isVisible(),true)
 await page.locator('#pointDetails').evaluate(n=>n.open=true)
 await nodes().nth(1).locator('[data-field=width]').fill('30');await page.keyboard.press('Tab')
 await apply();const path=await fp();assert.notEqual(path,blank)
 await page.locator('#featureExisting').selectOption('i0');await page.locator('#featureMode').selectOption('precise')
 const first=nodes().first();const x=+await first.locator('[data-field=x]').inputValue(),y=+await first.locator('[data-field=y]').inputValue()
 await drag([[x,y],[x+9,y+13]]);const moved=[+await first.locator('[data-field=x]').inputValue(),+await first.locator('[data-field=y]').inputValue()]
 assert.ok(Math.hypot(moved[0]-x,moved[1]-y)>10);await apply();assert.notEqual(await fp(),path)
 await tool('river').click();await page.locator('#featureMode').selectOption('freehand');await page.locator('#featureWidth').fill('38')
 await page.locator('#pointDetails').evaluate(n=>n.open=false);await page.locator('#plan').scrollIntoViewIfNeeded();await drag([[520,5],[485,95],[505,190],[560,300],[530,506]]);console.log('river',await status(),await nodes().count());await apply()
 await tool('lake').click();for(const p of [[120,330],[170,315],[225,365],[205,425],[140,435],[98,385]])await click(p);await apply()
 const final=await fp();const data=await page.locator('#preview').getAttribute('src')
 const [jd]=await Promise.all([page.waitForEvent('download'),page.locator('#saveMap').click()]);const jp=join(art,'organic-world.json');await jd.saveAs(jp)
 const doc=JSON.parse(await readFile(jp,'utf8')),r=doc.recipe
 assert.equal(r.paths.length,1);assert.ok(r.paths[0].some(n=>n.x%32!==16&&n.y%32!==16));assert.ok(r.paths[0].some(n=>n.width===30));assert.equal(r.water.rivers.length,1);assert.equal(r.water.lakes.length,1)
 const {mask}=waterway({...r.water,width:640,height:512,seed:r.elevation.seed})
 const {w,h}=mask,visited=new Uint8Array(w*h),components=[]
 for(let i=0;i<w*h;i++)if(mask.data[i*4]===255&&!visited[i]){const q=[i];visited[i]=1;let top=0,bottom=0;for(let k=0;k<q.length;k++){const n=q[k],x=n%w,y=Math.floor(n/w);top+=y===0;bottom+=y===h-1;for(const m of [x>0?n-1:-1,x<w-1?n+1:-1,y>0?n-w:-1,y<h-1?n+w:-1])if(m>=0&&!visited[m]&&mask.data[m*4]===255){visited[m]=1;q.push(m)}}components.push({pixels:q.length,top,bottom})}
 assert.equal(components.length,2,JSON.stringify(components));assert.ok(components.some(c=>c.top>0&&c.bottom>0),JSON.stringify(components))
 const [pd]=await Promise.all([page.waitForEvent('download'),page.locator('#exportPNG').click()]);const pp=join(art,'organic-world.png');await pd.saveAs(pp);assert.deepEqual(await readFile(pp),Buffer.from(data.split(',')[1],'base64'))
 await page.locator('#exampleMap').click();await idle();assert.equal(await fp(),example);await page.locator('#importFile').setInputFiles(jp);await page.waitForFunction(h=>document.querySelector('#renderInfo').title===h,final);await idle()
 assert.equal(await page.locator('#preview').getAttribute('src'),data);await page.screenshot({path:join(art,'organic-world-desktop.png'),fullPage:true})
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log(JSON.stringify({final,example,pathNodes:r.paths[0],riverNodes:r.water.rivers[0],components,exactReplay:true,errors,external}))
}finally{await browser?.close();await app.close()}
