import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {join} from 'node:path'
import {startServer} from '../server.mjs'
import {enginePath} from '../engine.mjs'
const {chromium}=createRequire(join(enginePath,'package.json'))('playwright'),app=await startServer(0);let b
const idle=p=>p.waitForFunction(()=>document.querySelector('#mapGrid').getAttribute('aria-busy')==='false')
const ready=async p=>{await p.locator('#validation').filter({hasText:'Yoxlanmış'}).waitFor();await idle(p)}
const hash=p=>p.locator('#validation').getAttribute('title')
async function bigMap(p){await p.goto(app.baseURL+'/atlas');await ready(p);await p.locator('#newMap').click();await p.locator('#width').fill('24');await p.locator('#height').fill('24');await p.locator('#newForm button[type=submit]').click();await idle(p);assert.match(await p.locator('#mapSize').innerText(),/24×24/)}
try{
 b=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox','--disable-dev-shm-usage']})
 const d=await b.newPage({viewport:{width:1440,height:960}});await bigMap(d);await d.locator('#zoom').selectOption('2');await d.locator('#panMode').click();const dh=await hash(d),v=await d.locator('#mapViewport').boundingBox()
 await d.mouse.move(v.x+v.width*.75,v.y+v.height*.7);await d.mouse.down();await d.mouse.move(v.x+v.width*.2,v.y+v.height*.25,{steps:12});await d.mouse.up()
 const desktop=await d.locator('#mapViewport').evaluate(e=>[e.scrollLeft,e.scrollTop]);assert.ok(desktop[0]>100&&desktop[1]>100,JSON.stringify(desktop));assert.equal(await hash(d),dh)
 await d.locator('#panMode').click();await d.locator('.material-card[data-material=soil] [data-action=paint]').click();await d.locator('.map-cell[data-x="16"][data-y="16"]').click();await idle(d);assert.notEqual(await hash(d),dh)
 const m=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});await bigMap(m);await m.locator('#zoom').selectOption('1');await m.locator('#panMode').tap();await m.locator('#mapViewport').scrollIntoViewIfNeeded();const mh=await hash(m),mv=await m.locator('#mapViewport').boundingBox(),cdp=await m.context().newCDPSession(m),y=Math.min(700,mv.y+mv.height*.4),sx=mv.x+mv.width*.8,ex=mv.x+mv.width*.2
 assert.ok(y>0&&y<844);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:sx,y}]})
 for(let i=1;i<=12;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:sx+(ex-sx)*i/12,y}]});await new Promise(r=>setTimeout(r,20))}
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await m.waitForFunction(()=>document.querySelector('#mapViewport').scrollLeft>50)
 const mobile=await m.locator('#mapViewport').evaluate(e=>[e.scrollLeft,e.scrollTop]);assert.equal(await hash(m),mh);assert.equal(await m.locator('#panMode').getAttribute('aria-pressed'),'true')
 await m.locator('#panMode').tap();await m.locator('.material-card[data-material=soil] [data-action=paint]').tap();await m.locator('.map-cell[data-x="12"][data-y="12"]').tap();await idle(m);assert.notEqual(await hash(m),mh)
 console.log('PASS desktop mouse pan '+desktop.join(',')+' and actual mobile CDP touch pan '+mobile.join(',')+' with unchanged PNG; paint still works after Pan off.')
}finally{await b?.close();await app.close()}
