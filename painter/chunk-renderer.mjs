// Viewport-only rendering. Chunks are native terrain pixels; stamps remain overlay data.
const TILE=32, MiB=1024*1024;
const finite=(n,name)=>{if(!Number.isFinite(n))throw new RangeError(`${name} must be finite`);return n;};
const integer=(n,name)=>{if(!Number.isInteger(n))throw new RangeError(`${name} must be integer`);return n;};
const positive=(n,name)=>{if(integer(n,name)<1)throw new RangeError(`${name} must be positive`);return n;};
const intersect=(a,b)=>a.x<b.x+b.width&&b.x<a.x+a.width&&a.y<b.y+b.height&&b.y<a.y+a.height;
const defaultCanvas=()=>document.createElement('canvas');
export function createChunkRenderer({canvas,resolveCell,drawTile,drawStamp=()=>{},stampBounds,createCanvas=defaultCanvas,chunkTiles=16,cacheBytes=32*MiB,maxExportPixels=4096,maxExportBytes=64*MiB,maxViewportBytes=64*MiB,margin=1}={}){
 if(!canvas||typeof resolveCell!=='function'||typeof drawTile!=='function')throw new TypeError('canvas, resolveCell and drawTile are required');
 positive(chunkTiles,'chunkTiles'); positive(cacheBytes,'cacheBytes'); positive(maxExportPixels,'maxExportPixels'); positive(maxExportBytes,'maxExportBytes'); positive(maxViewportBytes,'maxViewportBytes');
 if(cacheBytes<(chunkTiles*TILE)**2*4)throw new RangeError('cacheBytes smaller than a chunk');
 if(!Number.isInteger(margin)||margin<0||margin>2)throw new RangeError('margin must be 0–2');
 const ctx=canvas.getContext('2d',{alpha:false}); if(!ctx)throw Error('Canvas context unavailable');
 const step=chunkTiles*TILE, stampStep=64, cache=new Map(), dirty=new Map(), stampDirty=new Map();
 let state=null,cols=0,rows=0,bytes=0,width=1,height=1,dpr=1,s=1,view={x:0,y:0,zoom:1},full=true,stampIndex=null;
 let counters={built:0,patched:0,patchTiles:0,tilesResolved:0,hits:0,evictions:0,rendered:0,stampDraws:0,prefetched:0,stampIndexBuilds:0,stampIndexAdds:0,stampIndexRemoves:0,stampPartialRedraws:0};
 const key=(cx,cy)=>cy*cols+cx;
 const worldWidth=()=>state.w*TILE,worldHeight=()=>state.h*TILE;
 const needState=()=>{if(!state)throw Error('Renderer state not set');};
 const release=c=>{c.canvas.width=0;c.canvas.height=0;};
 function clearCache(){for(const c of cache.values())release(c);cache.clear();dirty.clear();stampDirty.clear();bytes=0;}
 function setState(next,{reset=true}={}){
  positive(next?.w,'state.w');positive(next?.h,'state.h');
  if(next!==state||reset||cols!==Math.ceil(next.w/chunkTiles)||rows!==Math.ceil(next.h/chunkTiles)){clearCache();full=true;stampIndex=null;}
  state=next;cols=Math.ceil(state.w/chunkTiles);rows=Math.ceil(state.h/chunkTiles);return api;
 }
 function resize(w,h,ratio=1){
  finite(w,'width');finite(h,'height');finite(ratio,'dpr');if(w<=0||h<=0||ratio<=0)throw new RangeError('viewport size and dpr must be positive');
  const bw=Math.max(1,Math.round(w*ratio)),bh=Math.max(1,Math.round(h*ratio));
  if(bw*bh*4>maxViewportBytes||bw>8192||bh>8192)throw new RangeError('Viewport raster exceeds memory limit');
  if(canvas.width!==bw||canvas.height!==bh){canvas.width=bw;canvas.height=bh;full=true;}
  if(width!==w||height!==h||dpr!==ratio)full=true;
  width=w;height=h;dpr=ratio;s=view.zoom*dpr;
  if(canvas.style){canvas.style.width=w+'px';canvas.style.height=h+'px';canvas.style.imageRendering='pixelated';}
  return api;
 }
 function setView(next){const v={...view,...next};finite(v.x,'view.x');finite(v.y,'view.y');finite(v.zoom,'view.zoom');if(v.zoom<=0)throw new RangeError('zoom must be positive');
  if(v.x!==view.x||v.y!==view.y||v.zoom!==view.zoom){view=v;s=view.zoom*dpr;full=true;}return api;}
 const screenToWorld=(x,y)=>({x:view.x+x/view.zoom,y:view.y+y/view.zoom});
 const worldToScreen=(x,y)=>({x:(x-view.x)*view.zoom,y:(y-view.y)*view.zoom});
 const panBy=(dx,dy)=>setView({x:view.x-dx/view.zoom,y:view.y-dy/view.zoom});
 function zoomAt(zoom,x=width/2,y=height/2){const p=screenToWorld(x,y);return setView({zoom,x:p.x-x/zoom,y:p.y-y/zoom});}
 function fit({maxZoom=1,padding=0,minZoom=0.0001}={}){needState();let zoom=Math.max(minZoom,Math.min(maxZoom,(width-padding*2)/worldWidth(),(height-padding*2)/worldHeight()));return setView({zoom,x:(worldWidth()-width/zoom)/2,y:(worldHeight()-height/zoom)/2});}
 const box=(cx,cy)=>({x:cx*step,y:cy*step,width:Math.min(step,worldWidth()-cx*step),height:Math.min(step,worldHeight()-cy*step)});
 function getChunk(cx,cy){
  const id=key(cx,cy),old=cache.get(id);if(old&&!dirty.has(id)){cache.delete(id);cache.set(id,old);counters.hits++;return old;}
  let c=old;
  if(!c){const b=box(cx,cy),cost=b.width*b.height*4;
   while(bytes+cost>cacheBytes&&cache.size){const [k,v]=cache.entries().next().value;cache.delete(k);bytes-=v.bytes;release(v);counters.evictions++;}
   const surface=createCanvas();surface.width=b.width;surface.height=b.height;const context=surface.getContext('2d',{alpha:false});if(!context)throw Error('Chunk context unavailable');
   c={...b,canvas:surface,ctx:context,bytes:cost};bytes+=cost;
  }else cache.delete(id);
  c.ctx.imageSmoothingEnabled=false;
  const draw=(x,y)=>{const q=resolveCell(state,(c.x+x)/TILE,(c.y+y)/TILE);if(q==null)throw Error('Unresolved terrain cell');drawTile(c.ctx,q,x,y,TILE,TILE);counters.tilesResolved++;};
  if(old){
   // Only cached chunks have a valid base. Each dirty cell is deduplicated in native coordinates.
   const cells=dirty.get(id);
   for(const i of cells){draw((i%chunkTiles)*TILE,Math.floor(i/chunkTiles)*TILE);}
   counters.patched++;counters.patchTiles+=cells.size;
  }else{
   c.ctx.clearRect(0,0,c.width,c.height);
   for(let y=0;y<c.height;y+=TILE)for(let x=0;x<c.width;x+=TILE)draw(x,y);
   counters.built++;
  }
  cache.set(id,c);return c;
 }
 function dirtyOne(x,y){
  if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x>=state.w||y>=state.h)return;
  const id=key(Math.floor(x/chunkTiles),Math.floor(y/chunkTiles));
  let cells=dirty.get(id);if(!cells)dirty.set(id,cells=new Set());
  cells.add((y%chunkTiles)*chunkTiles+x%chunkTiles);
 }
 function invalidateCells(cells){needState();for(const p of cells){if(Number.isInteger(p))dirtyOne(p%state.w,Math.floor(p/state.w));else dirtyOne(p.x??p[0],p.y??p[1]);}return api;}
 function invalidateVertices(points){needState();for(const p of points){const x=p.x??p[0],y=p.y??p[1];for(let j=y-2;j<=y+1;j++)for(let i=x-2;i<=x+1;i++)dirtyOne(i,j);}return api;}
 // Full replacement (load/history/import) keeps its original invalidation contract.
 function invalidateStamps(){stampIndex=null;stampDirty.clear();full=true;return api;}
 function stampBox(stamp,imports){const imp=imports.get(stamp.sheet),b=stampBounds?stampBounds(stamp,state):imp&&{x:stamp.x,y:stamp.y,width:imp.size,height:imp.size};
  return b&&[b.x,b.y,b.width,b.height].every(Number.isFinite)&&b.width>0&&b.height>0?b:null;}
 function eachStampBucket(b,visit){
  const count=Math.ceil(worldWidth()/stampStep),height=Math.ceil(worldHeight()/stampStep);
  for(let y=Math.max(0,Math.floor(b.y/stampStep));y<=Math.min(height-1,Math.ceil((b.y+b.height)/stampStep)-1);y++)
   for(let x=Math.max(0,Math.floor(b.x/stampStep));x<=Math.min(count-1,Math.ceil((b.x+b.width)/stampStep)-1);x++)visit(y*count+x);
 }
 function addStamp(index,stamp,b){if(!b)return;const node={stamp,b,order:index.next++,keys:[]};
  let refs=index.items.get(stamp);if(!refs)index.items.set(stamp,refs=[]);refs.push(node);
  eachStampBucket(b,k=>{let bucket=index.buckets.get(k);if(!bucket)index.buckets.set(k,bucket=new Set());bucket.add(node);node.keys.push(k);});counters.stampIndexAdds++;
 }
 function removeStamp(index,stamp){
  const refs=index.items.get(stamp);if(!refs||refs.length!==1)return false;
  const node=refs[0];for(const k of node.keys){const bucket=index.buckets.get(k);bucket.delete(node);if(!bucket.size)index.buckets.delete(k);}
  index.items.delete(stamp);counters.stampIndexRemoves++;return true;
 }
 function getStampIndex(){if(stampIndex)return stampIndex;
  const index={buckets:new Map(),items:new Map(),next:0},imports=new Map((state.imports??[]).map(i=>[i.id,i]));
  for(const stamp of state.stamps??[])addStamp(index,stamp,stampBox(stamp,imports));
  counters.stampIndexBuilds++;return stampIndex=index;
 }
 function dirtyStampBox(b){
  if(!b)return;
  // Include a small screen-pixel margin at fractional zoom: the old draw's
  // raster may extend to adjacent rounded device pixels, even at chunk seams.
  const pad=Math.ceil(2/s)+1,x0=Math.max(0,Math.floor(b.x)-pad),y0=Math.max(0,Math.floor(b.y)-pad),x1=Math.min(worldWidth(),Math.ceil(b.x+b.width)+pad),y1=Math.min(worldHeight(),Math.ceil(b.y+b.height)+pad);
  for(let cy=Math.floor(y0/step);cy<=Math.min(rows-1,Math.ceil(y1/step)-1);cy++)for(let cx=Math.floor(x0/step);cx<=Math.min(cols-1,Math.ceil(x1/step)-1);cx++){
   const bounds=box(cx,cy),id=key(cx,cy),q={x:Math.max(x0,bounds.x),y:Math.max(y0,bounds.y),r:Math.min(x1,bounds.x+bounds.width),b:Math.min(y1,bounds.y+bounds.height)},prior=stampDirty.get(id);
   if(prior){prior.x=Math.min(prior.x,q.x);prior.y=Math.min(prior.y,q.y);prior.r=Math.max(prior.r,q.r);prior.b=Math.max(prior.b,q.b);}else stampDirty.set(id,q);
  }
 }
 /** Ordered mutations from the already-updated state: remove actual old ref,
  * then append new ref. If index is absent a later full rebuild reads final
  * state. Unknown refs conservatively fall back to original full invalidation. */
 function invalidateStampChanges(changes){
  needState();if(!changes.length)return api;const imports=new Map((state.imports??[]).map(i=>[i.id,i]));
  for(const {stamp,added} of changes){const b=stampBox(stamp,imports);dirtyStampBox(b);
   if(stampIndex&&b){
    if(added)addStamp(stampIndex,stamp,b);else if(!removeStamp(stampIndex,stamp))return invalidateStamps();
   }
  }return api;
 }
 function drawOverlay(c,area){const {buckets}=getStampIndex(),nodes=new Set();eachStampBucket(area,k=>{for(const node of buckets.get(k)??[])if(intersect(area,node.b))nodes.add(node);});
  for(const e of [...nodes].sort((a,b)=>a.order-b.order)){drawStamp(c,e.stamp,state);counters.stampDraws++;}
 }
 const edgeX=x=>Math.round((x-view.x)*s),edgeY=y=>Math.round((y-view.y)*s);
 function redrawChunk(cx,cy,area=null){const c=getChunk(cx,cy),l=edgeX(c.x),t=edgeY(c.y),r=edgeX(c.x+c.width),b=edgeY(c.y+c.height);if(r<=l||b<=t)return;
  const left=area?Math.max(l,edgeX(area.x)):l,top=area?Math.max(t,edgeY(area.y)):t,right=area?Math.min(r,edgeX(area.r)):r,bottom=area?Math.min(b,edgeY(area.b)):b;
  if(right<=left||bottom<=top)return;
  ctx.setTransform(1,0,0,1,0,0);ctx.imageSmoothingEnabled=false;ctx.save();ctx.beginPath();ctx.rect(left,top,right-left,bottom-top);ctx.clip();
  // Draw the same whole native terrain chunk under the clip, not a resized
  // sub-image: sampling/rounding stays identical to original full redraw.
  ctx.drawImage(c.canvas,l,t,r-l,b-t);ctx.setTransform(s,0,0,s,-view.x*s,-view.y*s);ctx.imageSmoothingEnabled=false;
  // Include native-pixel margin for conservative candidate lookup; device
  // clip ensures no pixels outside dirty screen area are touched.
  const region=area?{x:Math.max(c.x,area.x-2),y:Math.max(c.y,area.y-2),width:Math.min(c.x+c.width,area.r+2)-Math.max(c.x,area.x-2),height:Math.min(c.y+c.height,area.b+2)-Math.max(c.y,area.y-2)}:c;
  drawOverlay(ctx,region);ctx.restore();counters.rendered++;if(area)counters.stampPartialRedraws++;
 }
 function visibleRange(){return {
  loX:Math.max(0,Math.floor(view.x/step)),loY:Math.max(0,Math.floor(view.y/step)),
  hiX:Math.min(cols-1,Math.ceil((view.x+canvas.width/s)/step)-1),hiY:Math.min(rows-1,Math.ceil((view.y+canvas.height/s)/step)-1),
 };}
 // Cold visible chunks can be prepared in bounded batches without touching the
 // displayed viewport. The actual atomic frame is still composited by render().
 async function prepareVisible({batchChunks=2,yieldTask=async()=>{}}={}){
  needState();if(!Number.isInteger(batchChunks)||batchChunks<1||batchChunks>4)throw new RangeError('Invalid chunk preparation batch');
  const {loX,loY,hiX,hiY}=visibleRange();let count=0,cost=0;
  for(let cy=loY;cy<=hiY;cy++)for(let cx=loX;cx<=hiX;cx++){const b=box(cx,cy);cost+=b.width*b.height*4;}
  if(cost>cacheBytes)return false; // do not thrash a cache that cannot hold the view
  for(let cy=loY;cy<=hiY;cy++)for(let cx=loX;cx<=hiX;cx++){
   getChunk(cx,cy);if(++count%batchChunks===0)await yieldTask();
  }
  return true;
 }
 function render(){needState();ctx.setTransform(1,0,0,1,0,0);ctx.imageSmoothingEnabled=false;
  if(full){ctx.clearRect(0,0,canvas.width,canvas.height);}
  const {loX,loY,hiX,hiY}=visibleRange();
  for(let cy=loY;cy<=hiY;cy++)for(let cx=loX;cx<=hiX;cx++){const id=key(cx,cy);if(full||dirty.has(id)){redrawChunk(cx,cy);dirty.delete(id);}else if(stampDirty.has(id))redrawChunk(cx,cy,stampDirty.get(id));}stampDirty.clear();
  // Only retain dirty markers for already cached chunks, since misses always rebuild.
  for(const id of dirty.keys())if(!cache.has(id))dirty.delete(id);
  // Warm at most two nearby chunks per render, never evict visible chunks for prefetch.
  if(full&&margin&&hiX>=loX&&hiY>=loY){let count=0;outer:for(let cy=Math.max(0,loY-margin);cy<=Math.min(rows-1,hiY+margin);cy++)for(let cx=Math.max(0,loX-margin);cx<=Math.min(cols-1,hiX+margin);cx++){
   if(cx>=loX&&cx<=hiX&&cy>=loY&&cy<=hiY)continue;const id=key(cx,cy),b=box(cx,cy);if(!cache.has(id)&&bytes+b.width*b.height*4<=cacheBytes){getChunk(cx,cy);counters.prefetched++;if(++count>=2)break outer;}
  }}full=false;return api;
 }
 function exportRegion({x=0,y=0,width:w,height:h}={}){needState();integer(x,'x');integer(y,'y');positive(w,'width');positive(h,'height');if(x<0||y<0||x+w>worldWidth()||y+h>worldHeight())throw new RangeError('Export region is outside map');if(w>maxExportPixels||h>maxExportPixels||w*h*4>maxExportBytes)throw new RangeError('PNG export exceeds native raster limit; export a smaller region');
  const out=createCanvas();out.width=w;out.height=h;const c=out.getContext('2d',{alpha:false});if(!c)throw Error('Export context unavailable');c.imageSmoothingEnabled=false;c.setTransform(1,0,0,1,-x,-y);
  for(let ty=Math.floor(y/TILE);ty<Math.ceil((y+h)/TILE);ty++)for(let tx=Math.floor(x/TILE);tx<Math.ceil((x+w)/TILE);tx++){const q=resolveCell(state,tx,ty);if(q==null)throw Error('Unresolved terrain cell');drawTile(c,q,tx*TILE,ty*TILE,TILE,TILE);}
  drawOverlay(c,{x,y,width:w,height:h});return out;
 }
 function exportFull(){needState();return exportRegion({x:0,y:0,width:worldWidth(),height:worldHeight()});}
 function getStats(){return {...counters,cacheBytes:bytes,cacheChunks:cache.size,cacheLimit:cacheBytes,viewportBytes:canvas.width*canvas.height*4,viewportWidth:canvas.width,viewportHeight:canvas.height,dirtyChunks:dirty.size,dirtyStampChunks:stampDirty.size,view:{...view}};}
 function dispose(){clearCache();stampIndex=null;state=null;full=true;}
 const api={setState,resize,setView,prepareVisible,render,invalidateCells,invalidateVertices,invalidateStamps,invalidateStampChanges,screenToWorld,worldToScreen,panBy,zoomAt,fit,exportRegion,exportFull,getStats,dispose};return api;
}
