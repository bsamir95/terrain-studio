import {readFileSync,existsSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {resolve,dirname,join} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
const here=dirname(fileURLToPath(import.meta.url))
export const lock=Object.freeze(JSON.parse(readFileSync(join(here,'engine-lock.json'),'utf8')))
export const enginePath=resolve(process.env.SPRITEFORGE_CORE_PATH||join(here,'.engine'))
export async function openEngine(){
 if(!existsSync(join(enginePath,'sdk.js')))throw Error('Run npm run setup, or set SPRITEFORGE_CORE_PATH.')
 const actual=execFileSync('git',['rev-parse','HEAD'],{cwd:enginePath,encoding:'utf8'}).trim()
 if(actual!==lock.commit)throw Error('Incompatible SpriteForge engine: expected '+lock.commit+', got '+actual)
 execFileSync('git',['diff','--quiet','HEAD','--','core','public','sdk.js','package.json','package-lock.json','plugins'],{cwd:enginePath})
 const {studio}=await import(pathToFileURL(join(enginePath,'sdk.js')).href),app=studio({database:':memory:'})
 return {async example(){return (await app.call('terrain.world.example')).result.recipe},
 async render(recipe){return (await app.call('terrain.world.preview',{recipe})).result},
 async exportWorld(recipe,target){if(!['world','godot','phaser','tiled'].includes(target))throw Error('Unknown export target');return (await app.call(target==='world'?'terrain.world.export':'terrain.world.engine_export',target==='world'?{recipe}:{recipe,target})).result},
 async tileset(args){return (await app.call('tileset.preview',args)).result},
 async stroke(recipe,stroke,mode){if(!['height','material'].includes(mode))throw Error('Unknown brush mode');return (await app.call(mode==='height'?'terrain.world.stroke':'terrain.world.material_stroke',{recipe,stroke})).result},
 close(){app.close()}}
}
export function blankRecipe(width,height,seed=81){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<4||height<4||width>24||height>24)throw Error('Each dimension must be 4–24 cells')
 if(!Number.isInteger(seed)||seed<0||seed>2147483647)throw Error('Invalid seed')
 return {version:1,elevation:{version:1,heights:Array.from({length:height},()=> '0'.repeat(width)),rise:24,seed,ramps:[],rock:'granite',relief:'organic',artRevision:4},paths:[],materialArt:'landscape',pathArt:'natural'}
}
