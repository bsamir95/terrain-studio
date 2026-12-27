import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createServer} from 'node:http'
import {startServer} from '../server.mjs'
import {enginePath} from '../engine.mjs'
const require=createRequire(join(enginePath,'package.json')),{chromium}=require('playwright'),{unzipSync}=require('fflate')
const {decode,bitmap,region,blit}=await import(pathToFileURL(join(enginePath,'core/raster.js')))
const art=resolve('artifacts/native-tilemap');await mkdir(art,{recursive:true})
const app=await startServer(0),errors=[],external=[];let browser,runtimeServer
const body=o=>({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(o)})
const req=async(path,o)=>{const r=await fetch(app.baseURL+'/api/atlas/'+path,o===undefined?undefined:body(o));const d=await r.json();assert.equal(r.status,200,d.error);return d}
const unzip=b=>Object.fromEntries(Object.entries(unzipSync(b)).map(([k,v])=>[k,Buffer.from(v)]))
function verify(files,expected){
 const project=JSON.parse(files['terrain-source.json']),manifest=JSON.parse(files['terrain-map.json']),map=JSON.parse(files['terrain.tmj']),native=decode(files['terrain.png'])
 assert.deepEqual(project,expected.document);assert.deepEqual(files['terrain.png'],Buffer.from(expected.data,'base64'))
 assert.equal(manifest.renderSha256,expected.fingerprint);assert.equal(map.layers.length,1);assert.equal(map.layers[0].type,'tilelayer');assert.equal(map.tilewidth,32);assert.equal(map.tileheight,32);assert.equal(map.layers[0].data.length,map.width*map.height)
 const result=bitmap(native.w,native.h),pairs=new Set(),ids=new Set(),variants=new Set()
 const atlases=map.tilesets.map(ts=>{const source=JSON.parse(files['atlas-'+ts.name+'.tsj']);const {firstgid,...rest}=ts;assert.deepEqual(source,rest);return {...ts,raster:decode(files[ts.image]),ids:new Map(ts.tiles.map(t=>[t.id,t]))}})
 for(const [i,gid] of map.layers[0].data.entries()){
  const ts=atlases.findLast(t=>gid>=t.firstgid);assert.ok(ts&&gid<ts.firstgid+ts.tilecount);const id=gid-ts.firstgid,t=ts.ids.get(id),entry=manifest.cells[i];assert.ok(t)
  assert.equal(entry.gid,gid);assert.equal(entry.id,id);assert.equal(entry.pair,ts.name)
  const prop=Object.fromEntries(t.properties.map(p=>[p.name,p.value]));assert.equal(prop.mask,entry.mask??-1);assert.equal(prop.variant,entry.variant);pairs.add(entry.pair);ids.add(gid);variants.add(entry.variant)
  const tile=region(ts.raster,id%ts.columns*32,Math.floor(id/ts.columns)*32,32,32);blit(result,tile,i%map.width*32,Math.floor(i/map.width)*32)
 }
 assert.deepEqual(result.data,native.data);assert.ok(variants.has(0)&&variants.has(1));return {map,manifest,pairs:[...pairs],uniqueTiles:ids.size,variants:[...variants],w:native.w,h:native.h}
}
try{
 const ex=await req('example'),one=await req('export',{document:ex.document}),two=await req('export',{document:ex.document})
 const oneFiles=unzip(Buffer.from(one.data,'base64')),twoFiles=unzip(Buffer.from(two.data,'base64'));assert.deepEqual(oneFiles,twoFiles);console.log('V1 native export exact stable IDs',verify(oneFiles,ex).uniqueTiles)
 browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox','--disable-dev-shm-usage']})
 const p=await browser.newPage({viewport:{width:1440,height:960},acceptDownloads:true})
 p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(!r.url().startsWith(app.baseURL)&&!r.url().startsWith('data:')&&!r.url().startsWith('blob:'))external.push(r.url())})
 const idle=()=>p.waitForFunction(()=>document.querySelector('#mapGrid').getAttribute('aria-busy')==='false')
 await p.goto(app.baseURL+'/atlas');await p.locator('#validation').filter({hasText:'Yoxlanmış native render'}).waitFor();await idle()
 const path=process.argv[2]??'artifacts/soil-bed-editable.json',doc=JSON.parse(await readFile(path)),expected=await req('preview',{document:doc});await p.locator('#openFile').setInputFiles(path);await p.waitForFunction(h=>document.querySelector('#validation').title===h,expected.fingerprint);await idle()
 const [download]=await Promise.all([p.waitForEvent('download'),p.locator('#exportTiles').click()]);await idle();await download.saveAs(join(art,'native-tilemap.zip'))
 const files=unzip(await readFile(join(art,'native-tilemap.zip'))),out=verify(files,expected);assert.equal(out.pairs.length,3);console.log('V2 actual UI',JSON.stringify({pairs:out.pairs,uniqueTiles:out.uniqueTiles,variants:out.variants,cells:out.manifest.cells.length,w:out.w,h:out.h}))
 await p.screenshot({path:join(art,'export-ui.png'),fullPage:true})
 // Actual Phaser Canvas imports the emitted Tiled tile layer and all three
 // atlas images with unique firstgid ranges. No substitute image rendering.
 const phaser=await readFile(join(enginePath,'core/vendor/phaser/phaser.min.js'))
 const runtime=Buffer.from(`const urls=${JSON.stringify(out.map.tilesets.map(t=>[t.name,t.image]))};
 const game=new Phaser.Game({type:Phaser.CANVAS,width:${out.w},height:${out.h},pixelArt:true,scene:{preload(){this.load.tilemapTiledJSON('map','terrain.tmj');for(const [name,url] of urls)this.load.image(name,url)},create(){const map=this.make.tilemap({key:'map'});const tilesets=urls.map(([name])=>map.addTilesetImage(name,name));const layer=map.createLayer('Terrain',tilesets,0,0);window.nativeGids=layer.layer.data.flat().map(t=>t.index);window.nativeReady=true;this.game.events.once('postrender',()=>{window.nativeRendered=true})}}});`)
 const assets={...files,'phaser.js':phaser,'runtime.js':runtime,'index.html':Buffer.from('<!doctype html><meta charset="utf-8"><style>body{margin:0}</style><script src="phaser.js"></script><script src="runtime.js"></script>')}
 runtimeServer=createServer((req,res)=>{const name=req.url==='/'?'index.html':req.url.slice(1),b=assets[name];if(!b){res.writeHead(404);return res.end()}res.writeHead(200,{'Content-Type':name.endsWith('.js')?'application/javascript':/\.(json|tmj|tsj)$/.test(name)?'application/json':name.endsWith('.png')?'image/png':'text/html'});res.end(b)})
 await new Promise(ok=>runtimeServer.listen(0,'127.0.0.1',ok));const url='http://127.0.0.1:'+runtimeServer.address().port
 const demo=await browser.newPage({viewport:{width:out.w+20,height:out.h+20}});demo.on('pageerror',e=>errors.push(e.message));demo.on('request',r=>{if(!r.url().startsWith(url)&&!r.url().startsWith('data:')&&!r.url().startsWith('blob:'))external.push(r.url())})
 await demo.goto(url);await demo.waitForFunction(()=>window.nativeRendered===true);assert.deepEqual(await demo.evaluate(()=>window.nativeGids),out.map.layers[0].data)
 const rendered=await demo.locator('canvas').evaluate(c=>c.toDataURL('image/png').split(',')[1]);const native=decode(Buffer.from(rendered,'base64'))
 assert.deepEqual(native.data,decode(files['terrain.png']).data)
 await demo.screenshot({path:join(art,'phaser-native-map.png')})
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('PASS actual Phaser tilemap loader, tile layer GIDs and native Canvas exact RGBA; no external requests or page errors.')
}finally{await browser?.close();if(runtimeServer)await new Promise(ok=>runtimeServer.close(ok));await app.close()}
