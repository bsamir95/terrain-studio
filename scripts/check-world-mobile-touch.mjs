import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {mkdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {startServer} from '../server.mjs'
import {enginePath} from '../engine.mjs'
const app=await startServer(0), {chromium}=createRequire(join(enginePath,'package.json'))('playwright')
const art='artifacts/mobile-world';await mkdir(art,{recursive:true})
const results=[];let browser
try{
 browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox','--disable-dev-shm-usage']})
 for(let i=0;i<5;i++){
  const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1})
  const errors=[];p.on('pageerror',e=>errors.push(e.message))
  await p.goto(app.baseURL);await p.locator('#renderInfo').filter({hasText:'Yoxlanmış render'}).waitFor();await p.waitForFunction(()=>document.querySelector('#plan').getAttribute('aria-busy')==='false')
  await p.locator('#newMap').click();await p.locator('#newWidth').fill('20');await p.locator('#newHeight').fill('16');await p.locator('#newForm button[type=submit]').click();await p.waitForFunction(()=>document.querySelector('#plan').getAttribute('aria-busy')==='false')
  await p.locator('[data-tool=path]').click();await p.locator('#featureMode').selectOption('freehand')
  const before=await p.locator('#renderInfo').getAttribute('title'),session=await p.context().newCDPSession(p)
  await p.evaluate(()=>{window.tapEvents=[];for(const type of ['pointerdown','pointermove','pointerup','pointercancel','touchstart','touchend','touchcancel','click','gotpointercapture','lostpointercapture'])document.addEventListener(type,e=>{if(type==='pointermove')return;window.tapEvents.push({type,target:e.target.id||e.target.className,ptr:e.pointerType,trusted:e.isTrusted,prevented:e.defaultPrevented,x:e.clientX,y:e.clientY})},true)})
  await p.locator('#plan').evaluate(el=>el.scrollIntoView({block:'center'}));await p.waitForTimeout(250)
  const box=await p.locator('#plan').boundingBox()
  const pts=[[.15,.25],[.32,.33],[.54,.18],[.76,.38]].map(([x,y])=>({x:box.x+x*box.width,y:box.y+y*box.height,id:1}))
  await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pts[0]]})
  for(const pt of pts.slice(1)){await p.waitForTimeout(40);await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[pt]})}
  await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  const count=await p.locator('#pointList .node').count();await p.locator('#applyFeature').evaluate(el=>el.scrollIntoView({block:'center'}));await p.waitForTimeout(300)
  const b=await p.locator('#applyFeature').boundingBox(),target=await p.evaluate(([x,y])=>document.elementFromPoint(x,y)?.id,[b.x+b.width/2,b.y+b.height/2])
  assert.equal(target,'applyFeature');assert.equal(await p.locator('#applyFeature').isEnabled(),true);assert.ok(count>=3)
  let requests=0;p.on('request',r=>{if(r.url().endsWith('/api/render'))requests++})
  await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:b.x+b.width/2,y:b.y+b.height/2,id:2}]})
  await p.waitForTimeout(100);await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  try{await p.waitForFunction(hash=>document.querySelector('#renderInfo').title!==hash,before,{timeout:7000})}catch{}
  const after=await p.locator('#renderInfo').getAttribute('title'),events=await p.evaluate(()=>window.tapEvents),result={attempt:i+1,count,target,before,after,requests,errors,events,committed:after!==before}
  results.push(result);console.log(JSON.stringify({attempt:i+1,count,committed:result.committed,requests,apply:events.filter(e=>e.target==='applyFeature'),errors}))
  if(!result.committed)await p.screenshot({path:join(art,'failure-'+(i+1)+'.png'),fullPage:true})
  await p.close()
 }
 await writeFile(join(art,'report.json'),JSON.stringify(results,null,2));assert.ok(results.every(r=>r.committed&&r.requests===1&&r.errors.length===0),JSON.stringify(results.map(r=>({attempt:r.attempt,committed:r.committed,requests:r.requests}))))
}finally{await browser?.close();await app.close()}
