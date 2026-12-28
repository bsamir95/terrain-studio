import test from 'node:test';
import assert from 'node:assert/strict';
import {createChunkRenderer} from '../painter/chunk-renderer.mjs';
const noop=()=>{};
function fakeCanvas(){const surface={width:1,height:1,style:{}};const ctx={clearRect:noop,drawImage:noop,setTransform:noop,save:noop,beginPath:noop,rect:noop,clip:noop,restore:noop};surface.getContext=()=>ctx;return surface;}
function setup(w=256,h=256,options={}){const canvas=fakeCanvas(),state={w,h,stamps:[],imports:[]};const r=createChunkRenderer({canvas,createCanvas:fakeCanvas,resolveCell:(_,x,y)=>[x,y],drawTile:noop,...options});r.setState(state).resize(800,600).setView({x:100,y:100,zoom:1}).render();return {r,state,canvas};}
test('viewport and cache memory bounded with large logical map; repeat render does no chunk work',()=>{const {r,canvas}=setup();const first=r.getStats();assert.equal(canvas.width,800);assert.equal(canvas.height,600);assert.ok(first.tilesResolved<256*256);assert.equal(first.rendered,4);r.render();assert.equal(r.getStats().tilesResolved,first.tilesResolved);for(let x=0;x<8192-800;x+=512)r.setView({x,y:2000}).render();const last=r.getStats();assert.ok(last.evictions>0);assert.ok(last.cacheBytes<=32*1024*1024);assert.equal(last.viewportBytes,1920000);r.dispose();assert.equal(r.getStats().cacheBytes,0);});
test('vertex halo at chunk border invalidates 4 chunks, single interior invalidates 1',()=>{const {r}=setup();const a=r.getStats();r.invalidateVertices([[16,16]]).render();assert.equal(r.getStats().patched-a.patched,4);assert.equal(r.getStats().tilesResolved-a.tilesResolved,16);assert.equal(r.getStats().built,a.built);const b=r.getStats();r.invalidateVertices([{x:8,y:8}]).render();assert.equal(r.getStats().patched-b.patched,1);assert.equal(r.getStats().tilesResolved-b.tilesResolved,16);r.invalidateCells([8*256+8]).render();assert.equal(r.getStats().patched-b.patched,2);assert.equal(r.getStats().tilesResolved-b.tilesResolved,17);});
test('offscreen invalidation survives cached chunk pan; no stale state on replacement',()=>{const {r,state}=setup();r.setView({x:3100,y:3100}).render();r.invalidateCells([[8,8]]).render();const before=r.getStats().patched;r.setView({x:100,y:100}).render();assert.ok(r.getStats().patched>before);const old=r.getStats().built;r.setState({...state},{reset:false}).render();assert.ok(r.getStats().built>old);});
test('zoom at anchor and pan coordinate inverse, fit and DPR memory limit',()=>{const {r}=setup();let p=r.screenToWorld(456,123);r.zoomAt(2,456,123);assert.deepEqual(r.screenToWorld(456,123),p);assert.deepEqual(r.worldToScreen(p.x,p.y),{x:456,y:123});r.panBy(50,-10);assert.deepEqual(r.worldToScreen(p.x,p.y),{x:506,y:113});r.resize(800,600,2).fit();assert.equal(r.getStats().viewportWidth,1600);assert.throws(()=>r.resize(5000,5000,2),/memory limit/);});
test('native export does not allocate oversized world; exact region independent of viewport',()=>{const {r}=setup();assert.throws(()=>r.exportFull(),/raster limit/);assert.throws(()=>r.exportRegion({x:0,y:0,width:4097,height:16}),/raster limit/);assert.throws(()=>r.exportRegion({x:8190,y:0,width:10,height:10}),/outside map/);const a=r.getStats();const c=r.exportRegion({x:3000,y:29,width:65,height:99});assert.deepEqual([c.width,c.height],[65,99]);assert.equal(r.getStats().viewportBytes,a.viewportBytes);assert.equal(r.getStats().cacheBytes,a.cacheBytes);});
test('stamps indexed by visible region and preserved original stacking order across chunks',()=>{let draws=[];const {r,state}=setup(64,64,{drawStamp:(_,stamp)=>draws.push(stamp.tag),stampBounds:stamp=>({x:stamp.x,y:stamp.y,width:stamp.w,height:stamp.h})});state.stamps=[{tag:'first',x:500,y:500,w:64,h:64},{tag:'remote',x:1900,y:1900,w:64,h:64},{tag:'last',x:505,y:500,w:64,h:64}];draws=[];r.invalidateStamps().render();assert.ok(draws.includes('first'));assert.ok(!draws.includes('remote'));for(let i=0;i<draws.length;i+=2)assert.deepEqual(draws.slice(i,i+2),['first','last']);draws=[];r.exportRegion({x:500,y:500,width:80,height:80});assert.deepEqual(draws,['first','last']);});
test('Visible chunk prewarm yields without compositing displayed canvas and final render reuses warmed chunks',async()=>{
 const {r,state}=setup();r.setState({...state});const before=r.getStats();let yields=0;
 assert.equal(await r.prepareVisible({batchChunks:1,yieldTask:async()=>{yields++;assert.equal(r.getStats().rendered,before.rendered);}}),true);
 assert.equal(yields,4);const warm=r.getStats();assert.equal(warm.built-before.built,4);assert.equal(warm.rendered,before.rendered);
 r.render();const done=r.getStats();assert.equal(done.rendered-before.rendered,4);assert.ok(done.built-warm.built<=2); // optional neighbor prefetch only
});
test('incremental stamp replacement redraws narrow dirty regions, no terrain patch or full index rebuild',()=>{
 let draws=[];const {r,state}=setup(64,64,{drawStamp:(_,s)=>draws.push(s.tag),stampBounds:s=>({x:s.x,y:s.y,width:s.w,height:s.h})});
 const first={tag:'first',x:500,y:500,w:64,h:64},last={tag:'last',x:505,y:500,w:64,h:64},remote={tag:'remote',x:720,y:600,w:8,h:8};
 state.stamps=[first,last,remote];r.invalidateStamps().render();const before=r.getStats();draws=[];
 const replacement={...first,tag:'replacement'};state.stamps.splice(0,1);state.stamps.push(replacement);
 r.invalidateStampChanges([{stamp:first,added:false},{stamp:replacement,added:true}]).render();
 const after=r.getStats();assert.equal(after.stampIndexBuilds,before.stampIndexBuilds);assert.equal(after.stampIndexAdds-before.stampIndexAdds,1);assert.equal(after.stampIndexRemoves-before.stampIndexRemoves,1);
 assert.equal(after.tilesResolved,before.tilesResolved);assert.equal(after.stampPartialRedraws-before.stampPartialRedraws,4);
 assert.ok(!draws.includes('first')&&!draws.includes('remote'));for(let i=0;i<draws.length;i+=2)assert.deepEqual(draws.slice(i,i+2),['last','replacement']);
 draws=[];r.exportRegion({x:500,y:500,width:64,height:64});assert.deepEqual(draws,['last','replacement']);
 // Temporary add/remove in one ordered batch does not leak into render/export.
 const tmp={tag:'tmp',x:501,y:501,w:8,h:8};r.invalidateStampChanges([{stamp:tmp,added:true},{stamp:tmp,added:false}]).render();draws=[];
 r.exportRegion({x:500,y:500,width:64,height:64});assert.deepEqual(draws,['last','replacement']);
});
test('Optional motion uses only visible footprint; disabled and repeat ticks do no work',()=>{
 const {r}=setup(64,64,{resolveCell:()=>({atlas:'river',tile:1})});
 let calls=0;
 const selector={isAnimated:()=>true,selectFrame:(_,time)=>({phase:Math.floor(time/120)}),planVisibleUpdates:(v,a,b)=>({updates:a===null||b===null||Math.floor(a/120)!==Math.floor(b/120)?v:[]})};
 r.resize(320,320).setView({x:0,y:0,zoom:1}).render();
 r.setWaterMotion({selector,drawFrame:()=>calls++}).render();assert.equal(calls,0);
 const start=r.getStats();r.advanceWaterMotion(0);assert.equal(calls,100);
 assert.equal(r.getStats().tilesResolved,start.tilesResolved);assert.ok(r.getStats().motion.scratchBytes<=1024*1024);
 r.advanceWaterMotion(119);assert.equal(calls,100);r.advanceWaterMotion(120);assert.equal(calls,200);
 r.advanceWaterMotion(null);assert.equal(calls,200);
 r.fit().render();const before=r.getStats();const p=r.advanceWaterMotion(0);assert.equal(p.limited,true);assert.equal(before.motion.scans,r.getStats().motion.scans);
 r.setWaterMotion(null).render();assert.equal(r.getStats().motion.scratchBytes,0);
});
