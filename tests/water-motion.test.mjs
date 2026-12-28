import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createWaterMotion} from '../painter/water-motion.mjs';
const root=new URL('../painter/',import.meta.url),dir=new URL('assets/water-motion/',root);
const manifest=JSON.parse(readFileSync(new URL('manifest.json',dir)));
const hash=url=>createHash('sha256').update(readFileSync(url)).digest('hex');
const motion=createWaterMotion(manifest);
test('Native source archives and every TSJ frame are hash-bound and map exactly',()=>{
 let count=0;
 for(const a of manifest.atlases){
  assert.equal(hash(new URL(a.image,root)),a.imageSha256);
  assert.equal(hash(new URL(a.sourceTSJ,dir)),a.tsjSha256);
  assert.equal(hash(new URL('assets/'+a.atlas+'.png',root)),a.baseSha256);
  const tsj=JSON.parse(readFileSync(new URL(a.sourceTSJ,dir)));
  assert.equal(tsj.tilecount,1152);assert.equal(tsj.columns,16);
  assert.deepEqual(a.tracks,Object.fromEntries(tsj.tiles.filter(t=>t.animation).map(t=>[t.id,t.animation])));
  for(const [id,frames] of Object.entries(a.tracks)){
   const q={atlas:a.atlas,tile:Number(id)},duration=frames[0].duration;
   assert.equal(motion.isAnimated(q),true);
   for(let i=0;i<8;i++){
    assert.equal(motion.selectFrame(q,i*duration).tile,frames[i].tileid);
    assert.equal(motion.selectFrame(q,(i+1)*duration-1).tile,frames[i].tileid);
    count++;
   }
   assert.equal(motion.selectFrame(q,8*duration).tile,frames[0].tileid);
   assert.equal(motion.selectFrame(q,null),null);
  }
 }
 assert.equal(count,577*8);
});
test('No fabricated motion for triad, sand or untracked static tiles',()=>{
 assert.equal(motion.selectFrame({atlas:'grass-soil-river',tile:1},100),null);
 assert.equal(motion.selectFrame({atlas:'sand',tile:1},100),null);
 assert.equal(motion.selectFrame({atlas:'river',tile:0},100),null);
});
test('Visible-only updates respect distinct durations and refuse over-budget work atomically',()=>{
 const points=manifest.atlases.map((a,x)=>({x,y:0,tile:{atlas:a.atlas,tile:Number(Object.keys(a.tracks)[0])}}));
 assert.equal(motion.planVisibleUpdates(points,null,0).updates.length,6);
 assert.equal(motion.planVisibleUpdates(points,0,119).updates.length,0);
 assert.equal(motion.planVisibleUpdates(points,119,120).updates.length,2);
 assert.equal(motion.planVisibleUpdates(points,149,150).updates.length,2);
 assert.equal(motion.planVisibleUpdates(points,169,170).updates.length,2);
 assert.deepEqual(motion.planVisibleUpdates(points,170,null).updates.map(x=>x.frame),Array(6).fill(null));
 assert.deepEqual(motion.planVisibleUpdates(points,0,170,{maxCells:5}),{limited:true,updates:[]});
 assert.equal(motion.planVisibleUpdates(points,0,170).updates.length,6);
});
test('Reject malformed frame references and base atlas identities',()=>{
 const bad=structuredClone(manifest);bad.atlases[0].tracks[Object.keys(bad.atlases[0].tracks)[0]][0].tileid=9999;
 assert.throws(()=>createWaterMotion(bad));
 const invalid=structuredClone(manifest);invalid.atlases[0].atlas='soil';assert.throws(()=>createWaterMotion(invalid));
});
