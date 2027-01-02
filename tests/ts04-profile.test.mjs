import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {createHash} from 'node:crypto';
import {blank,starter,buildCells,brushPoints,paint,createCellCache,clone,serialize,importProject,applyTerrainDelta,planFloodFill,applyFloodFill,LEGACY_PACK_ID} from '../painter/core.mjs';
import {packProfile,seasonalProfile,TS04_PACK_ID} from '../painter/pack-profiles.mjs';
import {buildTiledFiles} from '../painter/tiled-export.mjs';
const json=p=>JSON.parse(readFileSync(new URL('../painter/'+p,import.meta.url)));
const profile=packProfile(json('assets/ts04/terrain.json'),TS04_PACK_ID),e=profile.engine;
const registry=json('assets/ts04/app-registry.json');
const make=(w=18,h=18)=>blank(w,h,2048,{packId:TS04_PACK_ID,maxSize:256});
const readAsset=async p=>readFileSync(new URL('../painter/'+p,import.meta.url));
test('27 actual atlases, stable 4496 GIDs, exact image hashes, all 18 logical materials paint',()=>{
 const entries=[...profile.manifest.atlases,...profile.manifest.triads].sort((a,b)=>a.firstgid-b.firstgid);assert.equal(entries.length,27);
 let next=1;for(const a of entries){assert.equal(a.firstgid,next);next+=a.tileCount;assert.equal(createHash('sha256').update(readFileSync(new URL('../painter/'+a.image,import.meta.url))).digest('hex'),a.sha256);}
 assert.equal(next-1,4496);assert.equal(e.materials.length,18);
 for(const m of e.materials){const p=make(),r=paint(p,brushPoints(p,7,7,3),m.id,e);assert.equal(r.blocked,0,m.id);assert.equal(r.changed,m.id==='grass'?0:9,m.id);buildCells(p,e);}
});
test('new pair/triad groups actually resolve, unsupported four-color pattern does not change prior vertices',()=>{
 const cases=[['grass','soil','cobblestone','grass-soil-cobble-triad'],['grass','tilled-soil','watered-soil','grass-tilled-watered-triad'],['grass','gravel','lake-shallow','grass-gravel-lake-triad']];
 for(const [a,b,c,atlas] of cases){const q=e.resolve([a,b,c,a],3,3,123);assert.equal(q.atlas,atlas);assert.deepEqual(q,e.resolve([a,b,c,a],3,3,123));}
 assert.equal(e.resolve(['mud','lake-shallow','mud','mud'],2,3,77).atlas,'mud-shallow-wetland');
 assert.equal(e.resolve(['peat','lake-shallow','peat','peat'],2,3,77).atlas,'peat-shallow-wetland');
 const p=make();paint(p,[[5,5]],'cobblestone',e);paint(p,[[6,5]],'soil',e);const before=clone(p),r=paint(p,[[6,6]],'sea',e);assert.equal(r.changed,0);assert.ok(r.blockedAt);assert.deepEqual(p,before);buildCells(p,e);
});
test('new terrain stroke/cache, fill and JSON roundtrip preserve exact semantics and pack identity',async()=>{
 const p=make(128,128),cache=createCellCache(p,e),r=paint(p,brushPoints(p,64,64,5),'tilled-soil',e);
 assert.equal(r.blocked,0);for(const n of cache.update(r.touched))assert.deepEqual(cache.at(n),buildCells(p,e)[n]);
 const before=clone(p),fill=await planFloodFill(p,64,64,'watered-soil',e);assert.equal(fill.status,'ready');applyFloodFill(p,fill.delta,'redo',{source:fill.source,engine:e});assert.ok(p.vertices.includes('watered-soil'));applyFloodFill(p,fill.delta,'undo',{engine:e});assert.deepEqual(p,before);
 applyTerrainDelta(p,r.changes,'undo',e);assert.ok(p.vertices.every(v=>v==='grass'));
 const st=starter(e);assert.deepEqual(importProject(JSON.parse(serialize(st)),e),st);
 const old=packProfile(json('assets/terrain.json'),LEGACY_PACK_ID);assert.throws(()=>importProject(JSON.parse(serialize(st)),old.engine));
});
test('seasonal profile is an atomic accepted subset; flagstone/rocky missing data never falls back',async()=>{
 const winter=seasonalProfile(profile,registry,'winter-light'),p=starter(winter.engine);p.season='winter-light';assert.deepEqual(importProject(JSON.parse(serialize(p)),winter.engine),p);
 assert.throws(()=>importProject(JSON.parse(serialize(p)),e));
 const before=clone(p),r=paint(p,[[20,2]],'flagstone',winter.engine);assert.equal(r.changed,0);assert.deepEqual(p,before);
 assert.equal(winter.engine.resolve(['grass','gravel','lake-shallow','grass'],2,2,3),null);
 const f=await buildTiledFiles(p,winter.engine,winter.manifest,{readAsset}),map=JSON.parse(new TextDecoder().decode(f.get('map.tmj')));assert.equal(map.tilesets.length,24);assert.equal(map.properties.find(x=>x.name==='ruralCraftSeason').value,'winter-light');
 const expected=[...winter.manifest.atlases,...winter.manifest.triads].filter(a=>!winter.manifest.unavailableAtlasIds.includes(a.id)).map(a=>a.firstgid).sort((a,b)=>a-b);assert.deepEqual(map.tilesets.map(x=>x.firstgid),expected);
});
