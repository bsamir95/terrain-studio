/** Canonical material identifiers and supported pair graph.
 * Extensible schema, not arbitrary multi-material junction renderer.
 */
export const V1='terrain-studio.atlas.v1',V2='terrain-studio.atlas.v2'
export const MATERIAL_REGISTRY=Object.freeze({
 grass:Object.freeze({code:'g',label:'Ot',role:'ground'}),
 soil:Object.freeze({code:'s',label:'Torpaq',role:'ground'}),
 water:Object.freeze({code:'w',label:'Su',role:'wet'})
})
const pair=(foreground,background)=>Object.freeze({foreground,background})
export const GRAPH_V1=Object.freeze({soil:pair('soil','grass'),water:pair('water','grass')})
export const GRAPH_V2=Object.freeze({...GRAPH_V1,'water-soil':pair('water','soil')})
export const graphFor=schema=>schema===V2?GRAPH_V2:GRAPH_V1
export const MATERIALS=Object.keys(MATERIAL_REGISTRY)
export const CODE=Object.fromEntries(MATERIALS.map(m=>[m,MATERIAL_REGISTRY[m].code]))
const around=[[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]]
const point=(x,y)=>'('+String(x+1)+','+String(y+1)+')'
function assert(condition,message){if(!condition)throw Error(message)}

/** Water components use 8-connectivity so diagonally touching wet cells
 * cannot select inconsistent ground substrates. Every in-map dry perimeter
 * cell belongs to one substrate; arbitrary triple junctions are rejected.
 */
export function waterComponents(grid,{strict=true}={}){
 const h=grid.length,w=grid[0].length,seen=new Set(),out=[]
 const inside=(x,y)=>x>=0&&y>=0&&x<w&&y<h
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const key=y*w+x;if(grid[y][x]!=='w'||seen.has(key))continue
  const cells=[[x,y]],perimeter=new Map();seen.add(key)
  for(let i=0;i<cells.length;i++){const [cx,cy]=cells[i];for(const [dx,dy] of around){const nx=cx+dx,ny=cy+dy;if(!inside(nx,ny))continue;const k=ny*w+nx,c=grid[ny][nx];if(c==='w'){if(!seen.has(k)){seen.add(k);cells.push([nx,ny])}}else perimeter.set(k,{x:nx,y:ny,code:c})}}
  const rim=[...perimeter.values()],grass=rim.find(p=>p.code==='g'),soil=rim.find(p=>p.code==='s')
  if(strict&&grass&&soil)throw Error('Mixed water perimeter at body '+point(x,y)+': grass '+point(grass.x,grass.y)+' and soil '+point(soil.x,soil.y)+'. Use one shore substrate for the whole 8-connected water body.')
  const edge=cells.find(([a,b])=>a===0||a===w-1||b===0||b===h-1)
  if(strict&&soil&&!grass&&edge)throw Error('Soil-bed water body '+point(x,y)+' touches the map edge at '+point(...edge)+'. Leave one dry cell around the water or retain a grass shore.')
  out.push({id:point(x,y),cells,perimeter:rim,substrate:grass&&soil?'mixed':soil?'soil':'grass'})
 }
 return out
}
export function soilBedCells(components,width){return new Set(components.filter(c=>c.substrate==='soil').flatMap(c=>c.cells.map(([x,y])=>y*width+x)))}
export function pairMask(grid,pair,soilWetCells=new Set()){
 const w=grid[0].length
 return grid.map((row,y)=>[...row].map((c,x)=>{const soilWet=soilWetCells.has(y*w+x)
   return (pair==='soil'?(c==='s'||soilWet):pair==='water'?(c==='w'&&!soilWet):soilWet)?'1':'0'
 }).join(''))
}
export function cellPair(grid,x,y,soilWetCells=new Set()){return grid[y][x]==='w'?(soilWetCells.has(y*grid[0].length+x)?'water-soil':'water'):'soil'}
export function replaceWaterPerimeter(grid,x,y,substrate){
 assert(Number.isInteger(x)&&Number.isInteger(y)&&grid[y]?.[x]==='w','Select a water cell to change its whole shore')
 assert(substrate==='soil'||substrate==='grass','Choose soil or grass shore substrate')
 const body=waterComponents(grid).find(c=>c.cells.some(([a,b])=>a===x&&b===y));assert(body&&body.perimeter.length,'Water body has no dry perimeter in this map')
 const rows=grid.map(r=>[...r]);for(const p of body.perimeter)rows[p.y][p.x]=CODE[substrate]
 const result=rows.map(r=>r.join(''));waterComponents(result) // atomic validation: a ring shared with another component must not create a junction
 return result
}
