import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeResolver,blank,starter,paint,brushPoints,buildCells,clone,serialize,importProject,physicalAt,cellColors,MATERIALS,pointsBetween,beginEraseTarget,eraseStampSegment} from '../painter/core.mjs';
const manifest=JSON.parse(readFileSync(new URL('../painter/assets/terrain.json',import.meta.url)));
const engine=makeResolver(manifest);
test('All 14 prepared atlases: complete masks, deterministic ready IDs',()=>{
 assert.equal(manifest.atlases.length,14);
 let n=0;for(const a of manifest.atlases)for(let m=0;m<16;m++){
  assert.equal(a.masks[m].length,8);const colors=Array.from({length:4},(_,i)=>m&(1<<i)?a.b:a.a);
  const actual=engine.resolve(colors,3,4,123);assert.ok(actual);
  if(m>0&&m<15){assert.equal(actual.atlas,a.id);assert.equal(actual.mask,m);assert.ok(a.masks[m].includes(actual.tile));}
  assert.deepEqual(actual,engine.resolve(colors,3,4,123));n++;
 }assert.equal(n,224);
});
test('Starter has legal winding river, lake, path and forest, native map count',()=>{
 const p=starter(engine);assert.equal(buildCells(p,engine).length,p.w*p.h);
 for(const name of ['river','lake','soil','forest'])assert.ok(p.vertices.includes(name));
});
test('Sea brush creates derived sand shore and deep/shallow without mutating logical grass',()=>{
 const p=blank(16,16);
 const result=paint(p,brushPoints(p,7,7,5),'sea',engine);assert.ok(result.changed);assert.equal(result.blocked,0);assert.equal(p.vertices.filter(v=>v==='sand').length,0);
 const phys=[];for(let y=0;y<=p.h;y++)for(let x=0;x<=p.w;x++)phys.push(physicalAt(p,x,y));for(const color of ['sand','sea-shallow','sea-deep','grass'])assert.ok(phys.includes(color),color);
 assert.equal(buildCells(p,engine).length,256);
 const old=clone(p);paint(p,brushPoints(p,7,7,5),'grass',engine);assert.ok(p.vertices.every(v=>v==='grass'));assert.ok(old.vertices.includes('sea'));
});
test('Lake depth ring preserves logical lake material and no sand',()=>{
 const p=blank(16,16);paint(p,brushPoints(p,7,7,5),'lake',engine);
 const a=[];for(let y=0;y<=p.h;y++)for(let x=0;x<=p.w;x++)a.push(physicalAt(p,x,y));
 assert.ok(a.includes('lake-deep'));assert.ok(a.includes('lake-shallow'));assert.ok(!a.includes('sand'));buildCells(p,engine);
});
test('Unsupported material contact is rejected and does not erase neighbor',()=>{
 const p=blank(12,12);paint(p,[[5,5]],'gravel',engine);const before=clone(p);
 const r=paint(p,[[6,5]],'river',engine);assert.equal(r.changed,0);assert.equal(r.blocked,1);assert.deepEqual(p,before);buildCells(p,engine);
});
test('All 81 grass/soil/river ready keys and actual road to river contact',()=>{
 const t=manifest.triads[0];assert.equal(Object.keys(t.keys).length,81);
 let n=0;for(const [k,ids] of Object.entries(t.keys)){assert.equal(ids.length,4);const colors=[...k].map(i=>t.materials[Number(i)]);const r=engine.resolve(colors,2,3,99);assert.ok(r,k);if(new Set(colors).size===3||new Set(colors).size===2&&!colors.includes('grass')){assert.equal(r.atlas,t.id);assert.ok(ids.includes(r.tile));n++;}}
 assert.equal(n,50);
 const p=blank(12,12);paint(p,[[5,5]],'soil',engine);const r=paint(p,[[6,5]],'river',engine);assert.equal(r.changed,1);assert.equal(r.blocked,0);assert.equal(p.vertices[5*(p.w+1)+5],'soil');assert.ok(buildCells(p,engine).some(c=>c.atlas===t.id)); 
});
test('Unsupported sea shore near existing path is rejected, path unchanged',()=>{
 const p=blank(16,16);paint(p,[[6,6]],'soil',engine);const old=clone(p);
 const r=paint(p,[[7,7]],'sea',engine);assert.equal(r.changed,0);assert.ok(r.blocked);assert.deepEqual(p,old);
});
test('All exposed materials work away from neighbors',()=>{
 for(const m of MATERIALS){const p=blank(12,12);const r=paint(p,brushPoints(p,5,5,3),m.id,engine);if(m.id==='grass')assert.equal(r.changed,0);else{assert.ok(r.changed,m.id);assert.equal(r.blocked,0,m.id);}buildCells(p,engine);}
});
test('Drag interpolation crosses all cells and unchanged cells keep exact atlas IDs',()=>{
 const p=blank(24,18);const before=buildCells(p,engine);const pts=pointsBetween([2,2],[15,7]);assert.equal(pts.length,14);paint(p,pts,'soil',engine);const after=buildCells(p,engine);
 for(let y=10;y<p.h;y++)for(let x=0;x<p.w;x++)assert.deepEqual(after[y*p.w+x],before[y*p.w+x]);
});
test('Project native roundtrip and imported sheet validation',()=>{
 const p=starter(engine);p.imports=[{id:'a',name:'sprite.png',size:16,width:32,height:16,url:'data:image/png;base64,AAAA'}];p.stamps=[{sheet:'a',tile:1,x:0,y:0}];
 assert.deepEqual(importProject(JSON.parse(serialize(p)),engine),p);
 const q=JSON.parse(serialize(p));q.stamps[0].tile=4;assert.throws(()=>importProject(q,engine));
 const invalid=JSON.parse(serialize(p));invalid.vertices[0]='unknown';assert.throws(()=>importProject(invalid,engine));
});
test('Random strokes preserve legal cell mapping even at boundaries',()=>{
 const p=blank(24,20);let seed=871;const random=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n;};
 for(let i=0;i<150;i++){const x=random(p.w+1),y=random(p.h+1),m=MATERIALS[random(MATERIALS.length)].id;paint(p,brushPoints(p,x,y,1+random(5)),m,engine);assert.doesNotThrow(()=>buildCells(p,engine));}
});

test('Stamp erase target is locked: empty continuation never modifies underlying soil',()=>{
 const p=blank(16,16);paint(p,brushPoints(p,5,5,5),'soil',engine);
 const before=p.vertices.slice();p.imports=[{id:'small',name:'a.png',size:16,width:32,height:16,url:'data:image/png;base64,AAAA'}];
 p.stamps=[{sheet:'small',tile:0,x:160,y:160},{sheet:'small',tile:1,x:192,y:160}];
 const mode=beginEraseTarget(p,163,163);assert.equal(mode,'stamp');
 assert.equal(eraseStampSegment(p,{px:163,py:163},{px:174,py:174}),1);
 // The hit-test now sees empty ground, but the current stroke continues in stamp mode.
 assert.equal(beginEraseTarget(p,174,174),'terrain');
 assert.equal(eraseStampSegment(p,{px:174,py:174},{px:205,py:163}),1);
 assert.equal(eraseStampSegment(p,{px:205,py:163},{px:250,py:170}),0);
 assert.deepEqual(p.vertices,before);assert.equal(p.stamps.length,0);buildCells(p,engine);
});

test('A single click erases exactly the top overlapping stamp, repeated stationary move does not erase others',()=>{
 const p=blank(8,8);p.imports=[{id:'a',size:16},{id:'b',size:16}];p.stamps=[{sheet:'a',tile:0,x:32,y:32},{sheet:'b',tile:0,x:32,y:32}];
 const pos={px:36,py:36};
 assert.equal(eraseStampSegment(p,pos,pos,true),1);
 assert.equal(p.stamps.length,1);assert.equal(p.stamps[0].sheet,'a');
 assert.equal(eraseStampSegment(p,pos,pos,false),0);assert.equal(p.stamps.length,1);
});

test('Cached corner descriptors preserve the same eligibility and deterministic variants',()=>{
 const physical=[...new Set(manifest.atlases.flatMap(a=>[a.a,a.b]))];
 const reference=makeResolver(manifest);
 for(const a of physical)for(const b of physical)for(const c of physical)for(const d of physical){
  const colors=[a,b,c,d];const supported=!!reference.resolve(colors,0,0,2048);
  assert.equal(engine.supports(colors),supported);
  assert.deepEqual(engine.resolve(colors,11,39,988),reference.resolve(colors,11,39,988));
 }
});
test('Stamp erase callback reports exact removed region and preserves other layers',()=>{
 const p=blank(8,8);p.imports=[{id:'a',size:16},{id:'b',size:64}];p.stamps=[{sheet:'a',tile:0,x:32,y:32},{sheet:'b',tile:0,x:32,y:32}];
 const point={px:36,py:36},regions=[];assert.equal(eraseStampSegment(p,point,point,true,(s,imp)=>regions.push([s.x,s.y,imp.size])),1);
 assert.deepEqual(regions,[[32,32,64]]);assert.equal(p.stamps[0].sheet,'a');assert.ok(p.vertices.every(v=>v==='grass'));
});
