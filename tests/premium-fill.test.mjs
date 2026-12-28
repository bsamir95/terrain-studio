import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {blank,clone,makeResolver,paint,physicalAt,buildCells,MAX_FILL_VERTICES,planFloodFill,applyFloodFill} from '../painter/core.mjs';
const engine=makeResolver(JSON.parse(readFileSync(new URL('../painter/assets/terrain.json',import.meta.url))));
test('Flood fill changes only four-connected logical area, exact one-operation undo and redo',async()=>{
 const p=blank(16,16);paint(p,Array.from({length:17},(_,y)=>[8,y]),'soil',engine);
 const before=clone(p);let yields=0;
 const r=await planFloodFill(p,0,0,'river',engine,{batchSize:16,yieldTask:async()=>{yields++;assert.deepEqual(p,before)}});
 assert.equal(r.status,'ready');assert.equal(r.delta.indices.length,8*17);assert.ok(yields>10);
 assert.equal(applyFloodFill(p,r.delta,'redo',{source:r.source}),8*17);
 for(let y=0;y<=16;y++)for(let x=0;x<=16;x++)assert.equal(p.vertices[y*17+x],x<8?'river':x===8?'soil':'grass');
 buildCells(p,engine);const after=clone(p);applyFloodFill(p,r.delta,'undo');assert.deepEqual(p,before);
 applyFloodFill(p,r.delta,'redo');assert.deepEqual(p,after);
});
test('Incompatible fill refuses whole proposal and retains prior neighbor, not partial fallback',async()=>{
 const p=blank(16,16);paint(p,[[8,8]],'gravel',engine);const before=clone(p);
 assert.deepEqual(await planFloodFill(p,0,0,'river',engine),{status:'blocked'});assert.deepEqual(p,before);
 assert.deepEqual(await planFloodFill(p,0,0,'grass',engine),{status:'unchanged'});
});
test('256² flood plans yield bounded batches, compact uniform delta and native deep-water semantics',async()=>{
 const p=blank(256,256,9,{maxSize:256}),before=clone(p);let yields=0;
 const r=await planFloodFill(p,128,128,'lake',engine,{yieldTask:async()=>{yields++;}});
 assert.equal(r.status,'ready');assert.equal(r.delta.indices.length,MAX_FILL_VERTICES);
 assert.equal(r.delta.indices.byteLength,264196);assert.ok(yields>=90);assert.deepEqual(p,before);
 applyFloodFill(p,r.delta,'redo',{source:r.source});assert.ok(p.vertices.every(v=>v==='lake'));assert.equal(physicalAt(p,0,0),'lake-deep');buildCells(p,engine);
 applyFloodFill(p,r.delta,'undo');assert.deepEqual(p,before);
});
test('Fill cap, concurrent mutation and stale history reject atomically',async()=>{
 const p=blank(128,128,2,{maxSize:128}),before=clone(p);
 assert.deepEqual(await planFloodFill(p,20,20,'soil',engine,{maxVertices:8192}),{status:'limit',limit:8192});
 assert.deepEqual(p,before);
 const r=await planFloodFill(p,20,20,'soil',engine);
 paint(p,[[100,100]],'gravel',engine);const concurrent=clone(p);
 assert.throws(()=>applyFloodFill(p,r.delta,'redo',{source:r.source}));assert.deepEqual(p,concurrent);
 assert.throws(()=>applyFloodFill(p,r.delta,'redo'));assert.deepEqual(p,concurrent);
});
test('Deferred derived cache yields before atomic display, then equals direct native resolution',async()=>{
 const {createCellCache}=await import('../painter/core.mjs'),p=blank(128,128,7,{maxSize:128});
 const delta=await planFloodFill(p,0,0,'sea',engine);applyFloodFill(p,delta.delta,'redo');
 const cache=createCellCache(p,engine,{defer:true});assert.equal(cache.ready,false);assert.equal(cache.get(0,0),undefined);
 assert.throws(()=>cache.update([]));let yields=0;
 await cache.rebuildAsync({batchSize:1024,yieldTask:async()=>{yields++;assert.equal(cache.ready,false);}});
 assert.ok(yields>=30);assert.equal(cache.ready,true);
 assert.deepEqual(Array.from({length:p.w*p.h},(_,n)=>cache.at(n)),buildCells(p,engine));
});
