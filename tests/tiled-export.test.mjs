import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {makeResolver,blank,paint,brushPoints,buildCells,serialize,importProject} from '../painter/core.mjs';
import {buildTiledFiles,encodeStoreZip,crc32} from '../painter/tiled-export.mjs';
const manifest=JSON.parse(await readFile(new URL('../painter/assets/terrain.json',import.meta.url))),engine=makeResolver(manifest),readAsset=async p=>readFile(new URL('../painter/'+p,import.meta.url));
const pngs={16:'iVBORw0KGgoAAAANSUhEUgAAACAAAAAQCAYAAAB3AH1ZAAAARElEQVR4nGNgGGDAyMDAwDBbU6SBVI2p19+QrAcbYKKGIZQAFmoaJhKwYB8p6t9sSHAa8BAYdcCoA0YdMOqAUQcMOAAArvMIHvTvRcIAAAAASUVORK5CYII=',64:'iVBORw0KGgoAAAANSUhEUgAAAIAAAABACAYAAADS1n9/AAAA4klEQVR4nO3UQRHCQAAEwYNCQkxgAwVI4IOP+OCDBBRgAxMRgYtcqqZbwT6mdgzSTmOM8bou6+Qdu3v+tnX2hiM4zx7AXJfZA45kub+/szfsafs8bh4gTgBxAogTQJwA4gQQJ4A4AcQJIE4AcQKIE0CcAOIEECeAOAHECSBOAHECiBNAnADiBBAngDgBxAkgTgBxAogTQJwA4gQQJ4A4AcQJIE4AcQKIE0CcAOIEECeAOAHECSBOAHECiBNAnADiBBAngDgBxAkgTgBxAogTQJwA4gQQJ4A4AcQJIE4AcQKAsj+3kAh+d4XmJwAAAABJRU5ErkJggg=='};
// Fixture: independently authored translucent rectangles, 2 tiles, different alpha.
const parse=(files,name)=>JSON.parse(new TextDecoder().decode(files.get(name)));
function project(n){const p=blank(n,n,2048,{maxSize:256,packId:engine.packId});
 for(const [i,m] of ['soil','gravel','forest','mud','peat','river','river-shallow','lake','sand','sea','shade','sun'].entries()){const x=12+(i%4)*24,y=12+Math.floor(i/4)*24;paint(p,brushPoints(p,x,y,9),m,engine);}
 paint(p,[[100,100]],'soil',engine);paint(p,[[101,100]],'river',engine);
 p.imports=[16,64].map(size=>({id:'imp'+size,name:'fixture-'+size+'.png',size,width:size*2,height:size,url:'data:image/png;base64,'+pngs[size]}));
 p.stamps=[{sheet:'imp64',tile:1,x:512,y:512},{sheet:'imp16',tile:0,x:528,y:528},{sheet:'imp16',tile:1,x:544,y:544},{sheet:'imp64',tile:0,x:512,y:512}];
 return p;
}
const build=p=>buildTiledFiles(p,engine,manifest,{readAsset});
test('128 and 256 finite map GIDs reconstruct every deterministic native cell; original PNGs and ordered stamps exact',async()=>{
 for(const n of [128,256]){
 const p=project(n),files=await build(p),map=parse(files,'map.tmj'),cells=buildCells(p,engine);
 assert.deepEqual([map.width,map.height,map.infinite,map.tilewidth,map.tileheight],[n,n,false,32,32]);assert.equal(map.layers.length,2);assert.equal(map.layers[1].draworder,'index');
 const sets=map.tilesets.map(t=>({...t,desc:parse(files,t.source)}));assert.equal(sets.length,17);let gid=1;
 for(const t of sets){assert.equal(t.firstgid,gid);gid+=t.desc.tilecount;const image=files.get('tilesets/'+t.desc.image);assert.ok(image?.length>33);}
 const find=g=>[...sets].reverse().find(t=>t.firstgid<=g);
 for(const [i,g] of map.layers[0].data.entries()){const t=find(g);assert.ok(g<t.firstgid+t.desc.tilecount);assert.equal(t.desc.name,cells[i].atlas);assert.equal(g-t.firstgid,cells[i].tile);}
 for(const [i,o] of map.layers[1].objects.entries()){const s=p.stamps[i],imp=p.imports.find(q=>q.id===s.sheet),t=find(o.gid);assert.equal(o.id,i+1);assert.equal(t.desc.objectalignment,'bottomleft');assert.deepEqual([o.x,o.y-o.height,o.width,o.height,o.gid-t.firstgid],[s.x,s.y,imp.size,imp.size,s.tile]);assert.deepEqual(files.get('tilesets/'+t.desc.image),new Uint8Array(Buffer.from(pngs[imp.size],'base64')));}
 for(const a of [...manifest.atlases,...manifest.triads]){const t=sets.find(t=>t.desc.name===a.id);assert.deepEqual(files.get('tilesets/'+t.desc.image),await readAsset(a.image));}
 assert.deepEqual(importProject(JSON.parse(serialize(p)),engine,{maxSize:256}),p);
 assert.deepEqual([...await build(p)], [...files]);
 if(process.env.TILED_TEST_ARTIFACTS&&n===128){await mkdir(process.env.TILED_TEST_ARTIFACTS,{recursive:true});const dir=process.env.TILED_TEST_ARTIFACTS;await writeFile(resolve(dir,'map.zip'),encodeStoreZip(files));await writeFile(resolve(dir,'oracle.json'),JSON.stringify({width:p.w,height:p.h,cells,stamps:p.stamps,imports:p.imports,manifest}));}
 }
});
test('Every Wang entry corresponds to the exact TL/TR/BR/BL corner; 81 triad keys and all variants',async()=>{
 const files=await build(project(128)),map=parse(files,'map.tmj');
 for(const a of [...manifest.atlases,...manifest.triads]){const t=map.tilesets.map(s=>parse(files,s.source)).find(t=>t.name===a.id),w=t.wangsets[0];assert.equal(w.type,'corner');const expected=new Map();
  const combos=a.masks?a.masks.map((tiles,mask)=>[[0,1,2,3].map(i=>(mask>>i)&1),tiles]):Object.entries(a.keys).map(([k,tiles])=>[[...k].map(Number),tiles]);
  for(const [[tl,tr,br,bl],tiles] of combos)for(const tile of tiles)expected.set(tile,[0,tr+1,0,br+1,0,bl+1,0,tl+1]);assert.equal(w.wangtiles.length,expected.size);assert.equal(new Set(w.wangtiles.map(t=>t.wangid.join(','))).size,a.masks?16:81);
  for(const t of w.wangtiles)assert.deepEqual(t.wangid,expected.get(t.tileid));assert.equal(w.colors.length,a.masks?2:3);
 }
});
test('Store ZIP local/central directory and CRC32 validated on all entries',async()=>{
 assert.equal(crc32(new TextEncoder().encode('123456789')),0xcbf43926);const files=await build(project(128)),zip=encodeStoreZip(files),v=new DataView(zip.buffer);let at=0;
 for(const [name,b] of files){assert.equal(v.getUint32(at,true),0x04034b50);const len=v.getUint16(at+26,true),size=v.getUint32(at+18,true);assert.equal(new TextDecoder().decode(zip.subarray(at+30,at+30+len)),name);assert.equal(size,b.length);assert.equal(v.getUint32(at+14,true),crc32(b));assert.deepEqual(zip.slice(at+30+len,at+30+len+size),new Uint8Array(b));at+=30+len+size;}
 const central=at;for(const [name] of files){assert.equal(v.getUint32(at,true),0x02014b50);const len=v.getUint16(at+28,true);assert.equal(new TextDecoder().decode(zip.subarray(at+46,at+46+len)),name);at+=46+len;}
 assert.equal(v.getUint32(at,true),0x06054b50);assert.equal(v.getUint32(at+16,true),central);assert.equal(v.getUint16(at+10,true),files.size);assert.equal(at+22,zip.length);
 assert.throws(()=>encodeStoreZip(new Map([['../evil.png',new Uint8Array(1)]])),/ZIP yolu/);assert.throws(()=>encodeStoreZip(files,{maxBytes:100}),/yaddaş/);
});
test('Reject mismatched pack, PNG dimensions, bad stamps, memory and missing atlas',async()=>{
 const p=project(128);await assert.rejects(()=>build({...p,packId:'wrong-pack'}),/paketi/);await assert.rejects(()=>buildTiledFiles(p,engine,manifest,{readAsset,maxBytes:100}),/yaddaş/);await assert.rejects(()=>buildTiledFiles(p,engine,manifest,{readAsset:async()=>new Uint8Array(5)}),/PNG/);
 await assert.rejects(()=>build({...p,imports:p.imports.map(i=>({...i,width:123}))}),/ölçüsü/);await assert.rejects(()=>build({...p,stamps:[{sheet:'imp16',tile:3,x:0,y:0}]}),/Tile ID/);await assert.rejects(()=>build({...p,stamps:[{sheet:'imp16',tile:0,x:100000,y:0}]}),/xəritə xaricində/);
});
