import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {createServer} from 'node:http'
import {execFileSync} from 'node:child_process'
import {startServer} from '../server.mjs'
import {enginePath} from '../engine.mjs'
const require=createRequire(join(enginePath,'package.json')), {chromium}=require('playwright'),{unzipSync}=require('fflate')
const art=resolve('artifacts/engine-export');await mkdir(art,{recursive:true})
const app=await startServer(0),errors=[],external=[];let browser,runtimeServer
try{
 browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox','--disable-dev-shm-usage']})
 const p=await browser.newPage({viewport:{width:1440,height:960},acceptDownloads:true})
 p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(!r.url().startsWith(app.baseURL)&&!r.url().startsWith('data:')&&!r.url().startsWith('blob:'))external.push(r.url())})
 const idle=()=>p.waitForFunction(()=>document.querySelector('#plan').getAttribute('aria-busy')==='false')
 await p.goto(app.baseURL);await p.locator('#renderInfo').filter({hasText:'Yoxlanmış render'}).waitFor();await idle()
 const old=await p.locator('#renderInfo').getAttribute('title');await p.locator('[data-tool=soil]').click();await p.locator('.cell[data-x="0"][data-y="0"]').click();await idle()
 const fp=await p.locator('#renderInfo').getAttribute('title');assert.notEqual(fp,old)
 const png=Buffer.from((await p.locator('#preview').getAttribute('src')).split(',')[1],'base64')
 const files={}
 for(const target of ['world','godot','phaser','tiled']){
  await p.locator('#exportTarget').selectOption(target)
  const [download]=await Promise.all([p.waitForEvent('download'),p.locator('#exportZIP').click()]);await idle()
  const path=join(art,target+'.zip');await download.saveAs(path);const extracted=Object.fromEntries(Object.entries(unzipSync(await readFile(path))).map(([k,v])=>[k,Buffer.from(v)]));files[target]=extracted
  assert.deepEqual(extracted['world.png'],png);assert.ok(extracted['routing-mask.png']);assert.equal(await p.locator('#renderInfo').getAttribute('title'),fp)
  assert.match(await p.locator('#mapTitle').innerText(),/\*$/)
  console.log(target,Object.keys(extracted),extracted['world.png'].length)
 }
 for(const key of ['godot','phaser','tiled'])assert.deepEqual(files[key]['routing-mask.png'],files.world['routing-mask.png'])
 const world=JSON.parse(files.world['world.json']);assert.equal(world.sha256.png,fp);assert.equal(world.recipe.materials[0][0],'s')
 const data=JSON.parse(files.godot['runtime.json']);assert.ok(data.edges.length>0);assert.deepEqual(files.godot['runtime.json'],files.phaser['runtime.json']);assert.deepEqual(files.godot['runtime.json'],files.tiled['runtime.json'])
 const tmj=JSON.parse(files.tiled['world.tmj']);assert.equal(tmj.tilesets.length,0);assert.equal(tmj.layers[0].type,'imagelayer');assert.equal(tmj.layers[0].image,'world.png');assert.equal(tmj.layers[1].type,'objectgroup')
 const godotDir=join(art,'godot');await mkdir(godotDir,{recursive:true});for(const [name,bytes] of Object.entries(files.godot))await writeFile(join(godotDir,name),bytes)
 const godot=execFileSync(process.env.GODOT_EXECUTABLE??'godot',['--headless','--path',godotDir,'--','--verify'],{encoding:'utf8',timeout:60000,env:{...process.env,GODOT_SILENCE_ROOT_WARNING:'1'}});assert.match(godot,/WORLD_ENGINE_PASS/);console.log(godot)
 runtimeServer=createServer((req,res)=>{const name=req.url==='/'?'index.html':req.url.slice(1);const b=files.phaser[name];if(!b){res.writeHead(404);return res.end()}res.writeHead(200,{'Content-Type':name.endsWith('.js')?'application/javascript':name.endsWith('.json')?'application/json':name.endsWith('.png')?'image/png':'text/html'});res.end(b)})
 await new Promise(ok=>runtimeServer.listen(0,'127.0.0.1',ok));const url='http://127.0.0.1:'+runtimeServer.address().port
 const demo=await browser.newPage({viewport:{width:950,height:750}});demo.on('pageerror',e=>errors.push(e.message));demo.on('request',r=>{if(!r.url().startsWith(url)&&!r.url().startsWith('data:')&&!r.url().startsWith('blob:'))external.push(r.url())})
 await demo.goto(url);await demo.waitForFunction(()=>{try{return Array.isArray(window.worldState?.().position)}catch{return false}})
 const phaser=await demo.evaluate(()=>window.verifyWorld());console.log('PHASER_WORLD_ENGINE_PASS',JSON.stringify(phaser))
 for(const name of ['graphSteps','blockedEdges','rampLinks','bridgeSteps','connectedBridges','bridgeGraphSteps'])assert.equal(phaser[name],JSON.parse(godot.match(/WORLD_ENGINE_PASS (\{[^\n]+\})/)[1])[name],name)
 assert.ok(phaser.graphSteps>0&&phaser.bridgeSteps>0&&phaser.rampLinks>0)
 await demo.screenshot({path:join(art,'phaser-runtime.png')});await p.screenshot({path:join(art,'export-ui.png'),fullPage:true})
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('PASS actual browser ZIP downloads, exact edited PNG/routing, Tiled raster schema (not app runtime), Godot headless and Phaser Canvas graph verification, no page errors/network.')
}finally{await browser?.close();if(runtimeServer)await new Promise(ok=>runtimeServer.close(ok));await app.close()}
