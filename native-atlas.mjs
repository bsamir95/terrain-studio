/** Standalone composition adapter, using pinned SpriteForge native Blob47
 * atlas validation and rendering. No copy of the terrain renderer. */
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {enginePath,lock} from './engine.mjs'
import {V1,V2,MATERIALS,CODE,graphFor,waterComponents,soilBedCells,pairMask,cellPair,replaceWaterPerimeter} from './material-registry.mjs'
const SIZE=32,MAX=64
const assert=(v,m)=>{if(!v)throw Error(m)}
const digest=b=>createHash('sha256').update(b).digest('hex')
const pngString=p=>typeof p==='string'&&p.length>32&&p.length<=16000&&/^[A-Za-z0-9+/]+={0,2}$/.test(p)
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v))
export async function openAtlasWorkspace(engine){
 const imp=p=>import(pathToFileURL(join(enginePath,'core',p)).href)
 const [{bitmap,png,decode,blit,region,set,color},{decodeAuthoredPng},{layout,renderMap,maskAt,authoredTerrainChoice},{tilesetTiledFiles},{zip,jsonFile}]=await Promise.all([imp('raster.js'),imp('authored-tileset.js'),imp('terrain.js'),imp('tileset-tiled.js'),imp('pack.js')])
 const blob=layout('blob47'),cache=new Map()
 const b64=b=>png(b).toString('base64')
 const native=(s,label)=>{assert(pngString(s),label+': PNG size/encoding');const t=decodeAuthoredPng(s,SIZE,SIZE,label).source;for(let i=3;i<t.data.length;i+=4)assert(t.data[i]===255,label+': opaque PNG required');return t}
 const palette=t=>{const out=new Set();for(let i=0;i<t.data.length;i+=4)out.add('#'+t.data.subarray(i,i+3).toString('hex'));return [...out].sort()}
 function normalized(d){
  assert(d&&typeof d==='object'&&!Array.isArray(d)&&[V1,V2].includes(d.schema)&&d.engine===lock.commit,'Atlas document or engine version is incompatible')
  assert(typeof d.title==='string'&&d.title.length>=1&&d.title.length<=64,'Name must contain 1–64 characters')
  assert(Number.isInteger(d.seed)&&d.seed>=0&&d.seed<=2147483647,'Invalid seed')
  assert(Number.isInteger(d.strength)&&d.strength>=1&&d.strength<=3,'Boundary strength must be 1–3')
  assert(typeof d.repairEdges==='boolean'&&typeof d.contacts==='boolean','Invalid material settings')
  assert(Array.isArray(d.grid)&&d.grid.length>=4&&d.grid.length<=MAX&&typeof d.grid[0]==='string'&&d.grid[0].length>=4&&d.grid[0].length<=MAX&&d.grid.every(r=>typeof r==='string'&&r.length===d.grid[0].length&&/^[gsw]+$/.test(r)),'Grid must be 4–64 cells, with equal row lengths')
  const materials={},roles={},allColors=new Set()
  for(const m of MATERIALS){
   const item=d.materials?.[m];assert(item&&Array.isArray(item.alternates)&&item.alternates.length<=3,m+': maximum 3 alternate textures')
   for(const p of [item.base,...item.alternates])for(const c of palette(native(p,m)))allColors.add(c)
   materials[m]={base:item.base,alternates:[...item.alternates]}
  }
  for(const pair of Object.keys(graphFor(d.schema))){
   const entries=d.roles?.[pair]??[];assert(Array.isArray(entries)&&entries.length<=47,pair+': max 47 role overrides');const seen=new Set()
   roles[pair]=entries.map(e=>{assert(e&&blob.masks.includes(e.mask)&&!seen.has(e.mask),'Unknown or duplicate role mask');seen.add(e.mask);for(const c of palette(native(e.png,'Role '+e.mask)))allColors.add(c);return {mask:e.mask,png:e.png}}).sort((a,b)=>a.mask-b.mask)
  }
  assert(allColors.size<=64,'Shared material palette exceeds 64 colors')
  if(d.schema===V1){for(let y=0;y<d.grid.length;y++)for(let x=0;x<d.grid[0].length;x++)if(d.grid[y][x]==='s')for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)assert(d.grid[y+dy]?.[x+dx]!=='w','Soil and water require one grass buffer cell (including corners)')}else waterComponents(d.grid)
  return {schema:d.schema,engine:lock.commit,title:d.title,seed:d.seed,strength:d.strength,repairEdges:d.repairEdges,contacts:d.contacts,grid:[...d.grid],materials,roles}
 }
 const lum=c=>{const [r,g,b]=color(c);return .2126*r+.7152*g+.0722*b}
 async function atlasFor(d,pair){
  const {foreground,background}=graphFor(d.schema)[pair]
  const key=digest(JSON.stringify([pair,d.materials[background],d.materials[foreground],d.roles[pair],d.seed,d.strength,d.repairEdges,d.contacts]))
  if(cache.has(key)){const v=cache.get(key);cache.delete(key);cache.set(key,v);return v}
  const fg=d.materials[foreground],bg=d.materials[background],inks=palette(native(fg.base,foreground)).sort((a,b)=>lum(a)-lum(b)),boundary={mode:'organic',strength:d.strength,seed:d.seed}
  if(d.contacts)boundary.contactProfile={light:'nw',density:'sparse',foreground:{color:foreground==='water'?inks.at(-1):inks[0],facing:foreground==='water'?'light':'shadow'}}
  const baseTiles={foregroundPng:fg.base,backgroundPng:bg.base,foregroundVariantPngs:fg.alternates,backgroundVariantPngs:bg.alternates,variants:true,repairEdges:d.repairEdges,boundary}
  if(fg.alternates.length+bg.alternates.length)baseTiles.distribution='quiet'
  let a=await engine.tileset({baseTiles,grid:['0000','0110','0110','0000']})
  const repaired=Object.fromEntries(Object.entries(a.baseTileRepair??{}).map(([k,v])=>[k,v.changedPixels]))
  if(d.roles[pair].length){
   const atlas=decode(Buffer.from(a.sourceAtlasData,'base64'))
   for(const role of d.roles[pair]){const slot=a.tileset.authored.assignments.find(x=>x.mask===role.mask).tileId;blit(atlas,native(role.png,'Role '+role.mask),slot%8*32,Math.floor(slot/8)*32)}
   const {assignments,backgroundTileId,variants,distribution,variantWeights,boundary}=a.tileset.authored
   a=await engine.tileset({authored:{png:b64(atlas),assignments,backgroundTileId,variants,distribution,variantWeights,boundary},grid:['0000','0110','0110','0000']})
  }
  assert(a.validation.status==='Passed'&&a.validation.seams===0,'Role or atlas seam validation failed: '+JSON.stringify(a.validation.examples??[]).slice(0,250))
  const t=a.tileset,info={...t.recipe,...blob,seed:d.seed,authored:t.authored}
  const result={atlas:decode(Buffer.from(a.atlasData,'base64')),info,tileset:t,source:a.sourceAtlasData,meta:{masks:t.authored.assignments.map(({mask,tileId})=>({mask,tileId})),backgroundTileId:t.authored.backgroundTileId,variants:t.authored.variants??[],validation:a.validation,repaired}}
  cache.set(key,result);while(cache.size>8)cache.delete(cache.keys().next().value);return result
 }
 function seams(image,w,h){
  let mismatches=0,checked=0
  const px=(x,y)=>image.data.readUInt32BE((y*image.w+x)*4)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   if(x+1<w){checked++;for(let i=0;i<SIZE;i++)if(px(x*SIZE+31,y*SIZE+i)!==px((x+1)*SIZE,y*SIZE+i)){mismatches++;break}}
   if(y+1<h){checked++;for(let i=0;i<SIZE;i++)if(px(x*SIZE+i,y*SIZE+31)!==px(x*SIZE+i,(y+1)*SIZE)){mismatches++;break}}
  }
  return {checked,mismatches}
 }
 async function preview(document){
  const d=normalized(document),w=d.grid[0].length,h=d.grid.length,atlases={},pairs=Object.keys(graphFor(d.schema))
  const bodies=d.schema===V2?waterComponents(d.grid):[],soilWet=soilBedCells(bodies,w),image=bitmap(w*SIZE,h*SIZE),placements=Object.fromEntries(pairs.map(p=>[p,[]]))
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)placements[cellPair(d.grid,x,y,soilWet)].push(y*w+x)
  for(const pair of pairs){const a=await atlasFor(d,pair),grid=pairMask(d.grid,pair,soilWet)
   // Existing core supports rendering selected cells into a shared target.
   // Pair ownership is disjoint; no redundant 2–3 full-size images.
   renderMap(grid,a.atlas,a.info,a.info.profile,image,placements[pair])
   const roleCounts={},roleVariantCounts={};for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(grid[y][x]==='1'&&cellPair(d.grid,x,y,soilWet)===pair){const id=blob.lookup[maskAt(grid,x,y,false)],mask=blob.masks[id],count=1+(a.info.authored.variants??[]).filter(v=>v.mask===mask).length,variant=count>1?authoredTerrainChoice(a.info,id,x,y,count):0,target=variant?roleVariantCounts:roleCounts;target[mask]=(target[mask]??0)+1}
   atlases[pair]={sourceData:a.source,...a.meta,roleCounts,roleVariantCounts}
  }
  const joins=seams(image,w,h);assert(joins.mismatches===0,'Composite map contains '+joins.mismatches+' unsatisfied joins')
  for(const pair of pairs)assert(atlases[pair].masks.length===47,'Missing canonical Blob47 role')
  const bytes=png(image)
  return {document:d,data:bytes.toString('base64'),fingerprint:digest(bytes),width:image.w,height:image.h,atlases,...(d.schema===V2?{waterBodies:bodies.map(b=>({id:b.id,substrate:b.substrate,wetCells:b.cells.length,perimeterCells:b.perimeter.length}))}:{}),validation:{status:'Passed',mapJoins:joins,canonicalRoles:47*pairs.length,sourcePairs:pairs.reduce((n,p)=>n+atlases[p].validation.pairsChecked,0),sourceSeams:pairs.reduce((n,p)=>n+atlases[p].validation.seams,0)}}

 }
 // Only a logical brush; actual raster and neighbor roles are produced by SpriteForge.
 async function stroke(document,input){
  const d=normalized(document),w=d.grid[0].length,h=d.grid.length,rows=d.grid.map(r=>[...r])
  assert(input&&MATERIALS.includes(input.material)&&Number.isInteger(input.radius)&&input.radius>=0&&input.radius<=2&&typeof input.fill==='boolean'&&Array.isArray(input.points)&&input.points.length&&input.points.length<=576,'Invalid brush')
  const inside=(x,y)=>x>=0&&x<w&&y>=0&&y<h
  assert(input.points.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isInteger)&&inside(...p)),'Brush outside map')
  const target=CODE[input.material],selected=new Set(),add=(x,y)=>{if(inside(x,y))selected.add(y*w+x)}
  if(input.fill){assert(input.points.length===1,'Fill needs one point');const [x,y]=input.points[0],source=rows[y][x],q=[y*w+x];selected.add(q[0]);for(let i=0;i<q.length;i++){const n=q[i];for(const [dx,dy] of [[0,-1],[1,0],[0,1],[-1,0]]){const a=n%w+dx,b=Math.floor(n/w)+dy,k=b*w+a;if(inside(a,b)&&!selected.has(k)&&rows[b][a]===source){selected.add(k);q.push(k)}}}}
  else{const stamp=(x,y)=>{for(let dy=-input.radius;dy<=input.radius;dy++)for(let dx=-input.radius;dx<=input.radius;dx++)if(dx*dx+dy*dy<=input.radius**2)add(x+dx,y+dy)}
   stamp(...input.points[0]);for(let i=1;i<input.points.length;i++){let [x,y]=input.points[i-1];const [xx,yy]=input.points[i],dx=Math.abs(xx-x),dy=-Math.abs(yy-y),sx=x<xx?1:-1,sy=y<yy?1:-1;let e=dx+dy;for(;;){stamp(x,y);if(x===xx&&y===yy)break;const q=2*e;if(q>=dy){e+=dy;x+=sx}if(q<=dx){e+=dx;y+=sy}}}}
  for(const n of selected)rows[Math.floor(n/w)][n%w]=target
  return preview({...d,grid:rows.map(r=>r.join(''))})
 }
 function fixture(kind,variant=0){
  // Original small, flat native demo textures; no borrowed/generated AI art.
  const ramps={grass:['#53734b','#607f50','#6b8958','#7b9661'],soil:['#8e7049','#9f8054','#ab8a5c','#b79769'],water:['#376879','#40798a','#4d8795','#6b9fa7']}[kind].map(color),b=bitmap(32,32)
  for(let y=0;y<32;y++)for(let x=0;x<32;x++)set(b,x,y,ramps[1])
  const marks=kind==='water'?[[3,5,7],[17,8,5],[20,12,6],[8,20,8],[4,25,4],[23,26,4]]:[[5,6,3],[12,4,2],[20,9,2],[11,17,3],[19,19,4],[25,23,2],[6,26,3],[17,27,2]]
  for(const [x,y,n] of marks){const xx=clamp(x+(variant?3:-1),2,27),yy=clamp(y+(variant?-2:0),3,28)
   if(kind==='water'){for(let i=0;i<n&&xx+i<30;i++)set(b,xx+i,yy,ramps[2]);for(let i=1;i<n-1&&xx+i<30;i++)set(b,xx+i,yy+1,ramps[0])}
   else {for(let i=0;i<n&&xx+i<30;i++)set(b,xx+i,yy,ramps[0]);set(b,xx+1,yy-1,ramps[kind==='grass'?2:3]);if(kind==='grass'){set(b,xx,yy-2,ramps[2]);set(b,xx+2,yy-1,ramps[2])}else if(n>=3)set(b,xx+2,yy+1,ramps[2])}
  }return b64(b)
 }
 async function example(){
  const w=18,h=12,grid=Array.from({length:h},()=>Array(w).fill('g'))
  for(let x=1;x<=9;x++){const cy=3+Math.round(Math.sin(x*.7));for(let y=cy;y<=cy+1;y++)grid[y][x]='s'}
  for(let y=6;y<=10;y++)for(let x=12;x<=16;x++)if((x-14)**2+(y-8)**2<7)grid[y][x]='w'
  const materials=Object.fromEntries(MATERIALS.map(m=>[m,{base:fixture(m),alternates:[fixture(m,1)]}]))
  return preview({schema:V1,engine:lock.commit,title:'Nümunə material xəritəsi',seed:81,strength:2,repairEdges:false,contacts:true,grid:grid.map(r=>r.join('')),materials,roles:{soil:[],water:[]}})
 }
 async function bank(document,input){const d=normalized(document);assert(d.schema===V2,'Enable soil-bank mode first');assert(input&&typeof input==='object','Invalid bank operation');return preview({...d,grid:replaceWaterPerimeter(d.grid,input.x,input.y,input.substrate)})}
 // Export the same actual rendered pair atlases and core-authored variant
 // selection, not one crop per map cell. Reject any placement that cannot
 // independently reconstruct the accepted composite.
 async function exportTiles(document){
  const accepted=await preview(document),d=accepted.document,w=d.grid[0].length,h=d.grid.length
  const pairs=Object.keys(graphFor(d.schema)),soilWet=soilBedCells(d.schema===V2?waterComponents(d.grid):[],w),files={},tables={},tilesets=[],cells=[],recomposed=bitmap(w*SIZE,h*SIZE)
  let firstgid=1,template
  for(const pair of pairs){
   const a=await atlasFor(d,pair),t=a.tileset,grid=pairMask(d.grid,pair,soilWet),roles=new Map(),entries=new Map(t.tiles.map(e=>[e.id,e]))
   const bg=Math.ceil(a.info.masks.length/a.info.columns)*a.info.columns
   roles.set(bg,[bg])
   for(const [idx,v] of (a.info.authored.variants??[]).entries()){
    const role=v.mask===null?bg:a.info.lookup[v.mask];if(!roles.has(role))roles.set(role,[role]);roles.get(role).push(bg+1+idx)
   }
   const filename='atlas-'+pair+'.png',actual=png(a.atlas)
   files[filename]=actual;files['source-'+pair+'.png']=Buffer.from(a.source,'base64')
   const local=JSON.parse(Buffer.from(tilesetTiledFiles({...t,image:filename},{width:1,height:1,cells:[bg]})['tiled.tmj']))
   const ts=local.tilesets[0];delete ts.firstgid;delete ts.wangsets // no unsupported cross-pair Wang editing
   ts.name=pair;ts.type='tileset';ts.version='1.10'
   const semantics=graphFor(d.schema)[pair]
   for(const tile of ts.tiles){const entry=entries.get(tile.id),base=entry.mask===null?bg:a.info.lookup[entry.mask];tile.properties=[{name:'pair',type:'string',value:pair},{name:'material',type:'string',value:entry.mask===null?semantics.background:semantics.foreground},{name:'mask',type:'int',value:entry.mask===null?-1:entry.mask},{name:'variant',type:'int',value:(roles.get(base)??[base]).indexOf(entry.id)}]}
   files['atlas-'+pair+'.tsj']=jsonFile(ts);tilesets.push({...ts,firstgid})
   tables[pair]={a,t,entries,roles,bg,grid,firstgid,atlas:filename,sha256:digest(actual),tilecount:ts.tilecount}
   firstgid+=ts.tilecount;template??=local
  }
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const pair=cellPair(d.grid,x,y,soilWet),{a,entries,roles,bg,grid,firstgid}=tables[pair]
   const base=grid[y][x]==='1'?a.info.lookup[maskAt(grid,x,y,a.info.extend)]:bg,ids=roles.get(base)??[base]
   const variant=ids.length===1?0:authoredTerrainChoice(a.info,base,x,y,ids.length),id=ids[variant],entry=entries.get(id)
   assert(entry,'Resolved atlas tile is missing')
   const tile=region(a.atlas,entry.col*SIZE,entry.row*SIZE,SIZE,SIZE);blit(recomposed,tile,x*SIZE,y*SIZE)
   cells.push({x,y,pair,material:d.grid[y][x],mask:entry.mask,variant,id,gid:firstgid+id})
  }
  const expected=decode(Buffer.from(accepted.data,'base64'));assert(recomposed.data.equals(expected.data),'Resolved native tiles do not reproduce the accepted composite')
  const nativeMap={...template,width:w,height:h,tilesets,layers:[{...template.layers[0],width:w,height:h,data:cells.map(c=>c.gid)}]}
  files['terrain.tmj']=jsonFile(nativeMap);files['terrain.png']=Buffer.from(accepted.data,'base64');files['terrain-source.json']=jsonFile(d)
  files['terrain-map.json']=jsonFile({schema:'terrain-studio.tilemap.v1',engine:lock.commit,width:w,height:h,tileSize:SIZE,seed:d.seed,renderSha256:accepted.fingerprint,atlasPairs:pairs.map(pair=>({pair,firstgid:tables[pair].firstgid,tilecount:tables[pair].tilecount,image:tables[pair].atlas,sha256:tables[pair].sha256})),cells})
  files['README.txt']=Buffer.from('Native orthogonal 32px tile layer. terrain.tmj embeds its pair tilesets; TSJ files are reusable standalone definitions. Pair IDs, mask and variant are in terrain-map.json. terrain-source.json is the editable Terrain Studio source including all PNGs and role overrides. No automatic multi-pair Wang brush, collision shapes or navigation data. Import and edit individual tiles; use Terrain Studio for verified material topology and seams.\n')
  return {data:zip(files).toString('base64'),mimeType:'application/zip',fileName:'terrain-tilemap.zip',fingerprint:accepted.fingerprint,cells:cells.length,atlasPairs:pairs.length}
 }
 return {preview,stroke,example,bank,exportTiles}
}
