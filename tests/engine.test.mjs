import {test} from 'node:test'
import assert from 'node:assert/strict'
import {startServer} from '../server.mjs'
import {lock} from '../engine.mjs'
import {createHash} from 'node:crypto'
test('pinned world engine through local HTTP adapter',async t=>{
 const app=await startServer(0);t.after(()=>app.close())
 const req=async(path,o,expected=200,headers={})=>{const r=await fetch(app.baseURL+'/api/'+path,o===undefined?{headers}:{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(o)}),d=await r.json();assert.equal(r.status,expected,d.error);return d}
 await t.test('example PNG and deterministic replay',async()=>{assert.equal((await req('info')).engine,lock.commit);const a=await req('example');assert.deepEqual([a.metadata.width,a.metadata.height],[640,520]);assert.equal(Buffer.from(a.data,'base64').subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert.equal(createHash('sha256').update(Buffer.from(a.data,'base64')).digest('hex'),a.fingerprint);assert.equal((await req('render',{recipe:a.recipe})).data,a.data)})
 const blank=await req('new',{width:12,height:10,seed:81});let elevated
 await t.test('height and erase',async()=>{const stroke={kind:'height',points:[[2,2],[3,2]],radius:0,selection:'stroke',height:1};elevated=await req('stroke',{recipe:blank.recipe,mode:'height',stroke});assert.equal(elevated.recipe.elevation.heights[2].slice(2,4),'11');assert.notEqual(elevated.fingerprint,blank.fingerprint);assert.equal((await req('stroke',{recipe:elevated.recipe,mode:'height',stroke:{...stroke,kind:'erase',height:undefined}})).data,blank.data)})
 await t.test('material, fill and atomic rejection',async()=>{const a=await req('stroke',{recipe:elevated.recipe,mode:'material',stroke:{kind:'soil',points:[[10,8]],radius:0,selection:'stroke'}});assert.equal(a.recipe.materials[8][10],'s');const b=await req('stroke',{recipe:a.recipe,mode:'material',stroke:{kind:'gravel',points:[[10,8]],radius:0,selection:'fill'}});assert.equal(b.recipe.materials[8][10],'v');const bad=await req('stroke',{recipe:a.recipe,mode:'material',stroke:{kind:'soil',points:[[2,2]],radius:0,selection:'stroke'}},400);assert.match(bad.error,/Material/);assert.equal((await req('render',{recipe:a.recipe})).data,a.data)})
 await t.test('path and JSON replay',async()=>{const r=structuredClone(blank.recipe);r.paths.push([{x:48,y:48,width:20},{x:112,y:48,width:18},{x:176,y:80,width:24}]);const a=await req('render',{recipe:r});assert.notEqual(a.data,blank.data);assert.equal((await req('render',{recipe:JSON.parse(JSON.stringify(a.recipe))})).data,a.data)})
 await t.test('bounds and local-origin guard',async()=>{assert.match((await req('new',{width:25,height:8,seed:81},400)).error,/dimension/);assert.match((await req('info',undefined,403,{Origin:'https://example.com'})).error,/Local origin/);assert.match((await req('unknown',{},404)).error,/Not found/)})
})
