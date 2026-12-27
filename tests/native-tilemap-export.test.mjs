import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {join} from 'node:path'
import {startServer} from '../server.mjs'
import {enginePath} from '../engine.mjs'
import {texture,raster} from './fixtures/native-textures.mjs'
const {unzipSync}=createRequire(join(enginePath,'package.json'))('fflate'),{decode,region,png,set,color,bitmap,blit}=raster
const unzip=s=>Object.fromEntries(Object.entries(unzipSync(Buffer.from(s,'base64'))).map(([k,v])=>[k,Buffer.from(v)]))
test('native Tiled export retains authored roles and source variants, exact replay and stable resolved IDs',async t=>{
 const app=await startServer(0);t.after(()=>app.close())
 const req=async(path,o,status=200)=>{const r=await fetch(app.baseURL+'/api/atlas/'+path,o===undefined?undefined:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(o)}),d=await r.json();assert.equal(r.status,status,d.error);return d}
 const e=await req('example'),d=structuredClone(e.document);d.seed=119
 for(const m of ['grass','soil','water'])d.materials[m]={base:texture(m).toString('base64'),alternates:[texture(m,1).toString('base64')]}
 const native=await req('preview',{document:d}),role=native.atlases.soil.masks.find(m=>(native.atlases.soil.roleCounts[m.mask]??0)>0)
 const atlas=decode(Buffer.from(native.atlases.soil.sourceData,'base64')),tile=region(atlas,role.tileId%8*32,Math.floor(role.tileId/8)*32,32,32)
 set(tile,16,16,color('#775638'));d.roles.soil=[{mask:role.mask,png:png(tile).toString('base64')}]
 const accepted=await req('preview',{document:d}),one=await req('export',{document:d}),two=await req('export',{document:JSON.parse(JSON.stringify(d))})
 assert.equal(one.fingerprint,accepted.fingerprint);assert.equal(one.cells,d.grid.length*d.grid[0].length)
 const files=unzip(one.data);assert.deepEqual(files,unzip(two.data));assert.deepEqual(JSON.parse(files['terrain-source.json']),accepted.document);assert.deepEqual(files['terrain.png'],Buffer.from(accepted.data,'base64'))
 const map=JSON.parse(files['terrain.tmj']),manifest=JSON.parse(files['terrain-map.json']),image=decode(files['terrain.png']),out=bitmap(image.w,image.h),atlases=map.tilesets.map(ts=>({...ts,image:decode(files[ts.image])}))
 assert.equal(map.layers[0].type,'tilelayer');assert.ok(manifest.cells.some(c=>c.pair==='soil'&&c.mask===role.mask&&c.variant===0))
 for(const [i,gid] of map.layers[0].data.entries()){const ts=atlases.findLast(t=>gid>=t.firstgid),id=gid-ts.firstgid;assert.equal(manifest.cells[i].id,id);blit(out,region(ts.image,id%ts.columns*32,Math.floor(id/ts.columns)*32,32,32),i%map.width*32,Math.floor(i/map.width)*32)}
 assert.deepEqual(out.data,image.data)
 d.materials.grass.base='bad';assert.match((await req('export',{document:d},400)).error,/PNG/)
})
