import {test} from 'node:test'
import assert from 'node:assert/strict'
import {startServer} from '../server.mjs'
import {waterComponents,V1,V2,graphFor} from '../material-registry.mjs'
test('versioned native pair graph and single-substrate water component',async t=>{
 const app=await startServer(0);t.after(()=>app.close())
 const req=async(path,o,expected=200)=>{const r=await fetch(app.baseURL+'/api/atlas/'+path,o===undefined?undefined:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(o)}),d=await r.json();assert.equal(r.status,expected,d.error);return d}
 const v1=await req('example');let upgraded,soil,split
 await t.test('v1 exact previous rendered hash; v2 upgrade does not repaint grass bed',async()=>{
  assert.equal(v1.document.schema,V1);assert.equal(v1.fingerprint,'886022ba614e92131c522a8aea1be2b895d9460b17bca6f0065d9a72959b4a70')
  assert.deepEqual(Object.keys(graphFor(V1)),['soil','water']);assert.deepEqual(Object.keys(graphFor(V2)),['soil','water','water-soil'])
  upgraded=await req('preview',{document:{...v1.document,schema:V2,roles:{...v1.document.roles,'water-soil':[]}}})
  assert.equal(upgraded.data,v1.data);assert.equal(upgraded.validation.canonicalRoles,141);assert.equal(upgraded.validation.sourcePairs,1248);assert.equal(upgraded.validation.sourceSeams,0);assert.equal(upgraded.waterBodies[0].substrate,'grass')
 })
 await t.test('whole wet perimeter soil; 47 additional valid roles, all real map joins exact',async()=>{
  soil=await req('bank',{document:upgraded.document,bank:{x:14,y:8,substrate:'soil'}})
  assert.notEqual(soil.fingerprint,upgraded.fingerprint);assert.equal(soil.waterBodies[0].substrate,'soil');assert.equal(soil.waterBodies[0].wetCells,upgraded.waterBodies[0].wetCells)
  assert.equal(soil.validation.mapJoins.mismatches,0);assert.equal(soil.validation.sourceSeams,0)
  const bodies=waterComponents(soil.document.grid);assert.ok(bodies[0].perimeter.every(p=>p.code==='s'))
  assert.equal((await req('preview',{document:JSON.parse(JSON.stringify(soil.document))})).data,soil.data)
  const revert=await req('bank',{document:soil.document,bank:{x:14,y:8,substrate:'grass'}});assert.equal(revert.data,upgraded.data)
 })
 await t.test('reject mixed perimeter and restore untouched v1 state',async()=>{
  const p=waterComponents(soil.document.grid)[0].perimeter[0]
  const invalid=await req('stroke',{document:soil.document,stroke:{material:'grass',points:[[p.x,p.y]],radius:0,fill:false}},400)
  assert.match(invalid.error,/Mixed water perimeter at body.*grass.*soil/)
  assert.equal((await req('preview',{document:soil.document})).data,soil.data)
  assert.match((await req('bank',{document:v1.document,bank:{x:14,y:8,substrate:'soil'}},400)).error,/Enable soil-bank/)
  assert.match((await req('bank',{document:soil.document,bank:{x:0,y:0,substrate:'soil'}},400)).error,/Select a water cell/)
 })
 await t.test('two bodies, one soil and one grass; concave/convex/diagonal wet masks',async()=>{
  const rows=Array.from({length:15},()=>Array(23).fill('g'))
  // L-shaped water with concave inner corner and diagonal connection.
  for(const [x,y] of [[5,4],[6,4],[7,4],[5,5],[5,6],[6,7],[7,7],[8,8],[17,4],[18,4],[17,5],[18,5],[19,6]])rows[y][x]='w'
  const d={...upgraded.document,grid:rows.map(r=>r.join(''))}
  const a=await req('preview',{document:d});assert.equal(a.waterBodies.length,2)
  split=await req('bank',{document:a.document,bank:{x:5,y:4,substrate:'soil'}})
  assert.deepEqual(split.waterBodies.map(b=>b.substrate),['soil','grass'])
  assert.equal(split.validation.mapJoins.mismatches,0);assert.equal(split.validation.mapJoins.checked,652);assert.equal(split.validation.sourceSeams,0)
  // V1 still explicitly rejects diagonal soil-water contacts.
  const bad=await req('preview',{document:{...split.document,schema:V1,roles:{soil:[],water:[]}}},400);assert.match(bad.error,/grass buffer/)
 })
 await t.test('soil-bed water at map edge rejected; grass-bed edge remains supported',async()=>{
  const rows=Array.from({length:8},()=>Array(8).fill('g'));rows[0][2]='w';rows[1][2]='w';rows[1][3]='w'
  const a=await req('preview',{document:{...upgraded.document,grid:rows.map(r=>r.join(''))}})
  assert.equal(a.waterBodies[0].substrate,'grass');assert.equal(a.validation.mapJoins.mismatches,0)
  const bad=await req('bank',{document:a.document,bank:{x:2,y:0,substrate:'soil'}},400);assert.match(bad.error,/touches the map edge.*Leave one dry cell/)
  assert.equal((await req('preview',{document:a.document})).data,a.data)
 })
 await t.test('adjacent components sharing a one-cell perimeter: no partial ring mutation',async()=>{
  const rows=Array.from({length:8},()=>Array(8).fill('g'));rows[3][2]='w';rows[3][4]='w'
  const a=await req('preview',{document:{...upgraded.document,grid:rows.map(r=>r.join(''))}})
  const bad=await req('bank',{document:a.document,bank:{x:2,y:3,substrate:'soil'}},400);assert.match(bad.error,/Mixed water perimeter/)
  assert.equal((await req('preview',{document:a.document})).data,a.data)
 })
})
