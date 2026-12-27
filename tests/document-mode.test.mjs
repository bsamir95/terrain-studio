import test from 'node:test'
import assert from 'node:assert/strict'
import {projectImportIssue,atlasError} from '../public/document-mode.js'
test('wrong workspace source and engine export guidance is actionable',()=>{
 assert.match(projectImportIssue({schema:'terrain-studio.map.v1'},'atlas'),/World · relyef/)
 assert.match(projectImportIssue({elevation:{heights:['0000']}},'atlas'),/World/)
 assert.match(projectImportIssue({schema:'terrain-studio.atlas.v2'},'world'),/Material Atlas · tilemap/)
 assert.match(projectImportIssue({schema:'terrain-studio.tilemap.v1'},'atlas'),/terrain-source.json/)
 assert.equal(projectImportIssue({schema:'terrain-studio.atlas.v1'},'atlas'),null)
 assert.equal(projectImportIssue({schema:'terrain-studio.map.v1'},'world'),null)
})
test('localized terrain guidance identifies repair, shore and scale next steps',()=>{
 assert.match(atlasError('Soil and water require one grass buffer cell (including corners)'),/bir xana ot/)
 assert.match(atlasError('Mixed water perimeter at body'),/bütün sahili eyni material/)
 assert.match(atlasError('Soil-bed water body touches the map edge'),/xəritənin kənarına toxunmamalıdır/)
 assert.match(atlasError('foreground edges differ'),/Kənar təmiri/)
 assert.match(atlasError('Role or atlas seam validation failed'),/avtomatik rolu bərpa/)
 assert.match(atlasError('Grid must be 4–64 cells'),/4–64/)
})
