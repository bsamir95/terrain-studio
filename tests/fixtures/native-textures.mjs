// Independent hand-authored fixture families with exact repeatable borders.
// Deliberate low-contrast pixel clusters, no borrowed or AI-generated art.
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {enginePath} from '../../engine.mjs'
export const raster=await import(pathToFileURL(join(enginePath,'core','raster.js')).href)
const {bitmap,png,set,color}=raster
const PALETTES={grass:['#4e6745','#5c7948','#6b8953','#77955c','#91a96e'],soil:['#775638','#896340','#9b754c','#a98459','#bea276'],water:['#305b70','#3a6d83','#487e91','#5594a1','#80b2b7']}
export function texture(material,variant=0){
 const b=bitmap(32,32),p=PALETTES[material].map(color),put=(x,y,i)=>{if(x>0&&y>0&&x<31&&y<31)set(b,x,y,p[i])}
 for(let y=0;y<32;y++)for(let x=0;x<32;x++)set(b,x,y,p[2])
 if(material==='grass'){
  const clumps=variant?[[6,5,2],[19,7,4],[26,13,2],[10,18,3],[22,22,4],[4,27,2]]:[[5,5,3],[16,7,2],[24,4,2],[24,15,3],[9,13,4],[15,23,3],[27,26,2],[5,27,2]]
  for(const [x,y,n] of clumps){for(let dx=0;dx<n;dx++)put(x+dx,y,1);put(x+1,y-1,3);put(x+1,y-2,3);put(x+2,y-1,3);if(n>2){put(x,y+1,1);put(x+2,y-2,4)}}
 }else if(material==='soil'){
  const clumps=variant?[[4,6,3],[18,3,4],[23,13,3],[8,19,3],[20,25,4]]:[[6,4,4],[22,8,3],[12,14,3],[25,20,2],[5,25,4],[17,27,3]]
  for(const [x,y,n] of clumps){for(let i=0;i<n;i++){put(x+i,y,1);if(i>0)put(x+i,y-1,3)}put(x+1,y+1,1);if(n>=4)put(x+2,y-1,4)}
 }else{
  const lines=variant?[[4,4,8],[20,8,6],[9,15,10],[20,22,7],[3,27,6]]:[[5,7,8],[19,4,5],[20,14,8],[7,20,10],[22,26,6]]
  for(const [x,y,n] of lines){for(let i=0;i<n;i++){put(x+i,y,3);if(i>1&&i<n-1)put(x+i,y+1,1)}for(let i=2;i<n-2;i++)put(x+i,y-1,4)}
 }
 return png(b)
}
