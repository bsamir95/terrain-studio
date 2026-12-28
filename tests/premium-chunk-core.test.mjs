import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {
 TILE, LEGACY_MAX_MAP, PRIMARY_MAX_MAP, MAX_MAP, LEGACY_PACK_ID,
 blank, makeResolver, starter, buildCells, createCellCache, dirtyCellIndices,
 paint, brushPoints, physicalAt, serialize, importProject, clone, pngExportInfo,
 MATERIALS, applyTerrainDelta, mergeTerrainDeltas, pointsBetween
} from '../painter/core.mjs';
const manifest=JSON.parse(readFileSync(new URL('../painter/assets/terrain.json',import.meta.url)));
const engine=makeResolver(manifest);
const sha=v=>createHash('sha256').update(v).digest('hex');

test('Legacy V3 starter and v1 JSON remain byte-exact from the base commit',()=>{
 const p=starter(engine);
 assert.equal(p.packId,LEGACY_PACK_ID);
 assert.equal(sha(JSON.stringify(buildCells(p,engine))),'38ef112dd63f3d4b0d7a767d3dd995dddc7cd02ddfbe25a222dc9f52cd2dc023');
 assert.equal(sha(serialize(p)),'1fc3277f39b83fb16d7d85ab041f18e8f23aacae3b8292ed5bbb3cd9f0c6cce8');
 assert.equal(JSON.parse(serialize(p)).packId,undefined);
 assert.deepEqual(importProject(JSON.parse(serialize(p)),engine),p);
});

test('Large logical maps are opt-in, old V1 limits preserved, V2 carries stable pack identity',()=>{
 assert.equal(LEGACY_MAX_MAP,64);
 assert.throws(()=>blank(65,64));
 const p=blank(PRIMARY_MAX_MAP,97,2048,{maxSize:PRIMARY_MAX_MAP});
 assert.equal(p.vertices.length,129*98);
 assert.throws(()=>blank(MAX_MAP+1,8,0,{maxSize:MAX_MAP}));
 assert.throws(()=>blank(8,8,0,{maxSize:MAX_MAP+1}));
 assert.throws(()=>blank(8.5,8));
 assert.throws(()=>blank(8,8,Infinity));
 const data=JSON.parse(serialize(p));
 assert.equal(data.schema,'rural-craft-painter.v2');
 assert.equal(data.packId,LEGACY_PACK_ID);
 assert.throws(()=>importProject(data,engine));
 assert.deepEqual(importProject(data,engine,{maxSize:PRIMARY_MAX_MAP}),p);
 assert.throws(()=>importProject({...data,schema:'rural-craft-painter.v1'},engine,{maxSize:MAX_MAP}));
 assert.throws(()=>importProject({...data,w:undefined},engine,{maxSize:MAX_MAP}));
 assert.throws(()=>importProject({...data,packId:'different-revision'},engine,{maxSize:MAX_MAP}));
 assert.throws(()=>importProject({...data,packId:'../../bad'},engine,{maxSize:MAX_MAP}));
 const modern=makeResolver({...manifest,packId:'rural-craft-v4-pilot'});
 const fresh=starter(modern);
 assert.equal(fresh.packId,modern.packId);
 const newData=JSON.parse(serialize(fresh));
 assert.equal(newData.schema,'rural-craft-painter.v2');
 assert.deepEqual(importProject(newData,modern),fresh);
 assert.throws(()=>importProject(JSON.parse(serialize(starter(engine))),modern));
 assert.throws(()=>buildCells(fresh,engine));
});

test('PNG size guard separates supported logical map capacity from raster allocation',()=>{
 const p=blank(128,128,99,{maxSize:128});
 assert.deepEqual(pngExportInfo(p),{width:4096,height:4096,pixels:16777216,bytes:67108864,allowed:true});
 const q=blank(256,256,99,{maxSize:256});
 assert.equal(q.vertices.length,66049);
 assert.deepEqual(pngExportInfo(q),{width:8192,height:8192,pixels:67108864,bytes:268435456,allowed:false});
 assert.equal(pngExportInfo(blank(256,8,99,{maxSize:256})).allowed,false);
});

test('Local cache uses compact typed storage and exact halo at edges',()=>{
 const p=blank(256,256,61,{maxSize:256});
 const cache=createCellCache(p,engine);
 assert.deepEqual(dirtyCellIndices(p,[[0,0],[0,0]]),[0,1,256,257]);
 // Isolated vertex at interior affects exactly 4x4 cells (physical neighbor halo).
 assert.equal(dirtyCellIndices(p,[[50,60]]).length,16);
 assert.deepEqual(cache.stats,{typedBytes:197121,descriptors:8,cells:65536,physicalVertices:66049});
 assert.ok(Object.isFrozen(cache.get(0,0)));
 assert.equal(cache.get(-1,0),undefined);
 assert.equal(cache.get(0,256),undefined);
 assert.equal(cache.at(65536),undefined);
 const before=cache.get(80,80);
 const changes=paint(p,brushPoints(p,5,5,5),'sea',engine);
 assert.ok(changes.changed);
 const dirty=cache.update(changes.touched);
 assert.deepEqual(dirty,dirtyCellIndices(p,changes.touched));
 assert.equal(cache.get(80,80),before);
 assert.equal(physicalAt(p,5,5),'sea-deep');
 assert.equal(p.vertices.includes('sand'),false);
 assert.deepEqual(Array.from({length:p.w*p.h},(_,n)=>cache.at(n)),buildCells(p,engine));
});

test('Incremental cached cell resolution equals full recomputation across materials, boundaries, seeds and blocked strokes',()=>{
 let state=0x1234abcd;
 const rand=n=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state%n;};
 const p=blank(128,113,67,{maxSize:128}),calls={resolve:0};
 const counted={...engine,resolve(...args){calls.resolve++;return engine.resolve(...args);}};
 const cache=createCellCache(p,counted);
 assert.equal(calls.resolve,p.w*p.h);
 let totalChanged=0,totalBlocked=0,totalIncremental=0;
 for(let i=0;i<150;i++){
  const x=i%5===0?(i%2===0?0:p.w):rand(p.w+1),y=i%7===0?(i%2===0?0:p.h):rand(p.h+1);
  const pts=brushPoints(p,x,y,1+rand(8)),m=MATERIALS[(i+rand(13))%MATERIALS.length].id;
  const r=paint(p,pts,m,engine);
  totalChanged+=r.changed;totalBlocked+=r.blocked;
  calls.resolve=0;
  const dirty=cache.update(r.touched);
  assert.equal(calls.resolve,dirty.length);
  totalIncremental+=calls.resolve;
  const full=buildCells(p,engine);
  for(let n=0;n<full.length;n++)assert.deepEqual(cache.at(n),full[n],`stroke=${i}, cell=${n}`);
 }
 assert.ok(totalChanged>500);assert.ok(totalBlocked>0);
 assert.ok(totalIncremental<150*p.w*p.h/20);
 p.seed=123;
 const dirty=cache.update([]);
 assert.equal(dirty.length,p.w*p.h);
 assert.deepEqual(Array.from({length:p.w*p.h},(_,n)=>cache.at(n)),buildCells(p,engine));
});

test('Paint deduplicates segment points and undo deltas preserve nearby water, stamp data, and exact redo state',()=>{
 const p=blank(128,128,78,{maxSize:128});
 const cache=createCellCache(p,engine);
 p.stamps=[{sheet:'x',tile:1,x:0,y:0}];
 const base=clone(p),parts=[];
 for(const center of pointsBetween([13,13],[21,18])){
  const pts=brushPoints(p,...center,7);
  const r=paint(p,[...pts,...pts],'lake',engine);
  assert.equal(r.changed,r.changes.length);
  assert.equal(new Set(r.changes.map(c=>c.index)).size,r.changed);
  parts.push(r.changes);cache.update(r.touched);
 }
 const delta=mergeTerrainDeltas(...parts);
 const after=clone(p);
 assert.ok(delta.length>100&&delta.length<500);
 assert.ok(delta.every(c=>c.before==='grass'&&c.after==='lake'));
 assert.deepEqual(Array.from({length:p.w*p.h},(_,n)=>cache.at(n)),buildCells(p,engine));
 cache.update(applyTerrainDelta(p,delta,'undo',engine));
 assert.deepEqual(p,base);
 cache.update(applyTerrainDelta(p,delta,'redo',engine));
 assert.deepEqual(p,after);
 assert.deepEqual(Array.from({length:p.w*p.h},(_,n)=>cache.at(n)),buildCells(p,engine));
 assert.throws(()=>applyTerrainDelta(p,delta,'redo',engine));
 assert.deepEqual(p,after);
 // Reject illegal contact atomically, even if all before values match.
 const q=blank(12,12),a=5*(q.w+1)+5,b=a+1;
 paint(q,[[5,5]],'gravel',engine);const q0=clone(q);
 assert.throws(()=>applyTerrainDelta(q,[{index:b,before:'grass',after:'river'}],'redo',engine));
 assert.deepEqual(q,q0);
 assert.deepEqual(mergeTerrainDeltas([{index:3,before:'grass',after:'soil'}],[{index:3,before:'soil',after:'grass'}]),[]);
});

test('128 and conditional 256 maps support native stamp boundary and V2 roundtrip without raster allocation',()=>{
 for(const w of [128,256]){
  const p=blank(w,w,99,{maxSize:w});
  const r=paint(p,brushPoints(p,w-2,w-2,5),'sea',engine);assert.ok(r.changed);
  p.imports=[{id:'one',name:'a.png',size:16,width:32,height:16,url:'data:image/png;base64,AAAA'}];
  p.stamps=[{sheet:'one',tile:1,x:w*TILE-16,y:w*TILE-16}];
  const data=JSON.parse(serialize(p));
  assert.deepEqual(importProject(data,engine,{maxSize:w}),p);
  const q=structuredClone(data);q.stamps[0].x++;assert.throws(()=>importProject(q,engine,{maxSize:w}));
 }
});
