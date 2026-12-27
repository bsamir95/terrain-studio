import {test} from 'node:test'
import assert from 'node:assert/strict'
import {startServer} from '../server.mjs'
import {texture,raster} from './fixtures/native-textures.mjs'
const {decode,png,region,set,get,color}=raster
const b64=b=>b.toString('base64')
test('native atlas: independent inputs, core masks and composite joins',async t=>{
 const app=await startServer(0);t.after(()=>app.close())
 const req=async(path,o,expected=200)=>{const r=await fetch(app.baseURL+'/api/atlas/'+path,o===undefined?undefined:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(o)}),d=await r.json();assert.equal(r.status,expected,d.error);return d}
 const example=await req('example');let document,custom,edited
 await t.test('two valid Blob47 sets; all 94 masks and joined map',()=>{assert.equal(example.validation.canonicalRoles,94);assert.equal(example.validation.sourceSeams,0);assert.equal(example.validation.mapJoins.mismatches,0);assert.equal(example.validation.sourcePairs,832);assert.equal(example.validation.mapJoins.checked,402);assert.equal(example.width,576);assert.equal(example.height,384);assert.equal(example.atlases.soil.masks.length,47);assert.equal(example.atlases.water.masks.length,47)})
 await t.test('three unseen native texture families with alternatives, seed and replay',async()=>{
   document=structuredClone(example.document);for(const m of ['grass','soil','water'])document.materials[m]={base:b64(texture(m)),alternates:[b64(texture(m,1))]}
   custom=await req('preview',{document});assert.notEqual(custom.fingerprint,example.fingerprint);assert.equal(custom.validation.mapJoins.mismatches,0);assert.equal(custom.validation.sourceSeams,0)
   const replay=await req('preview',{document:JSON.parse(JSON.stringify(custom.document))});assert.equal(replay.data,custom.data)
   const seed=await req('preview',{document:{...custom.document,seed:211}});assert.notEqual(seed.fingerprint,custom.fingerprint);assert.equal(seed.validation.mapJoins.mismatches,0)
 })
 await t.test('actual brush and connected fill, reject soil-water contact atomically',async()=>{
   const a=await req('stroke',{document:custom.document,stroke:{material:'soil',points:[[1,0],[5,0]],radius:0,fill:false}});assert.equal(a.document.grid[0].slice(1,6),'sssss');assert.equal(a.atlases.soil.sourceData,custom.atlases.soil.sourceData);assert.equal(a.validation.mapJoins.mismatches,0)
   const fill=await req('stroke',{document:a.document,stroke:{material:'grass',points:[[1,0]],radius:0,fill:true}});assert.equal(fill.data,custom.data)
   const bad=await req('stroke',{document:custom.document,stroke:{material:'soil',points:[[14,8]],radius:0,fill:false}},400);assert.match(bad.error,/grass buffer/)
 })
 await t.test('synchronized role interior replacement updates all canonical uses; boundary edits rejected',async()=>{
   const a=custom.atlases.soil,role=a.masks.find(m=>(a.roleCounts[m.mask]??0)>=2&&!(a.roleVariantCounts[m.mask]??0));assert.ok(role)
   const src=decode(Buffer.from(a.sourceData,'base64')),tile=region(src,role.tileId%8*32,Math.floor(role.tileId/8)*32,32,32),old=get(tile,16,16),ink=color('#775638')
   set(tile,16,16,old.join(',')===ink.join(',')?color('#bea276'):ink)
   const d=structuredClone(custom.document);d.roles.soil=[{mask:role.mask,png:b64(png(tile))}];edited=await req('preview',{document:d})
   const before=decode(Buffer.from(custom.data,'base64')),after=decode(Buffer.from(edited.data,'base64'));let changed=0
   for(let i=0;i<before.data.length;i+=4)if(before.data.readUInt32BE(i)!==after.data.readUInt32BE(i))changed++
   assert.equal(changed,a.roleCounts[role.mask]);assert.equal(edited.validation.mapJoins.mismatches,0);assert.equal(edited.validation.sourceSeams,0);assert.equal((await req('preview',{document:edited.document})).data,edited.data)
   set(tile,0,0,get(tile,0,0).join(',')===ink.join(',')?color('#bea276'):ink);d.roles.soil[0].png=b64(png(tile));const bad=await req('preview',{document:d},400);assert.match(bad.error,/seam/i)
 })
 await t.test('invalid source dimensions/border rejected; edge repair is explicit',async()=>{
   const d=structuredClone(custom.document),tile=decode(Buffer.from(d.materials.grass.base,'base64'));set(tile,31,31,color('#4e6745'));d.materials.grass.base=b64(png(tile))
   const bad=await req('preview',{document:d},400);assert.match(bad.error,/edges differ/);d.repairEdges=true
   const good=await req('preview',{document:d});assert.equal(good.validation.mapJoins.mismatches,0);assert.equal(good.atlases.soil.repaired.background,1);assert.equal(good.document.materials.grass.base,d.materials.grass.base)
   d.materials.grass.base=b64(png(region(tile,1,1,31,32)));const invalid=await req('preview',{document:d},400);assert.match(invalid.error,/32×32/)
 })
})
