import test from 'node:test'
import assert from 'node:assert/strict'
import {worldPixel,simplifyStroke} from '../public/curve-controls.js'
test('native pixel coordinates scale accurately and reject outside',()=>{
 const r={left:10,top:20,width:320,height:256}
 assert.deepEqual(worldPixel(31.75,59.75,r,640,512),[43,79])
 assert.deepEqual(worldPixel(329.8,275.8,r,640,512),[639,511])
 assert.equal(worldPixel(330,20,r,640,512),null)
})
test('deterministic bounded curve samples retain endpoints and minimum spacing',()=>{
 const a=Array.from({length:500},(_,i)=>[i+5,Math.round(120+50*Math.sin(i/16))])
 for(const limit of [16,32]){
  const p=simplifyStroke(a,limit);assert.deepEqual(p,simplifyStroke(a,limit));assert.ok(p.length>2&&p.length<=limit)
  assert.deepEqual(p[0],a[0]);assert.deepEqual(p.at(-1),a.at(-1))
  assert.ok(p.slice(1).every((q,i)=>Math.hypot(q[0]-p[i][0],q[1]-p[i][1])>=2))
 }
 assert.deepEqual(simplifyStroke([[10,10],[10,10],[11,10]],16),[])
})
