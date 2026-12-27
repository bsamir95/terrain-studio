import {test} from 'node:test'
import assert from 'node:assert/strict'
import {startServer} from '../server.mjs'
test('native Atlas supports bounded 64 cells with exact transport encoding, old World cap unchanged',async t=>{
 const app=await startServer(0);t.after(()=>app.close())
 const example=await(await fetch(app.baseURL+'/api/atlas/example')).json(),d=example.document
 const info=await(await fetch(app.baseURL+'/api/info')).json();assert.equal(info.maxAtlasCells,64);assert.equal(info.maxCells,24)
 const body=JSON.stringify({document:{...d,grid:Array.from({length:64},()=> 'g'.repeat(64))}})
 const req=encoding=>fetch(app.baseURL+'/api/atlas/preview',{method:'POST',headers:{'Content-Type':'application/json','Accept-Encoding':encoding},body})
 const a=await req('gzip');assert.equal(a.status,200);assert.equal(a.headers.get('content-encoding'),'gzip');const compressed=+a.headers.get('content-length'),result=await a.json();assert.equal(result.width,2048);assert.equal(result.height,2048);assert.deepEqual(result.validation.mapJoins,{checked:8064,mismatches:0})
 const b=await req('identity');assert.equal(b.status,200);assert.equal(b.headers.get('content-encoding'),null);assert.ok(compressed<+b.headers.get('content-length'));assert.deepEqual(await b.json(),result)
 const bad=await fetch(app.baseURL+'/api/atlas/preview',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({document:{...d,grid:Array.from({length:65},()=> 'g'.repeat(64))}})});assert.equal(bad.status,400)
})
