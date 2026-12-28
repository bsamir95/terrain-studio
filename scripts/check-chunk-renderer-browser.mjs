import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve,extname,sep} from 'node:path';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('../painter/',import.meta.url));
const types={'.mjs':'text/javascript','.png':'image/png','.json':'application/json'};
const server=createServer(async(req,res)=>{try{if(req.url==='/'){res.writeHead(200,{'Content-Type':'text/html'});return res.end('<!doctype html><html><body></body></html>');}const f=resolve(root,'.'+new URL(req.url,'http://local').pathname);if(!f.startsWith(root)||!types[extname(f)])throw Error();res.writeHead(200,{'Content-Type':types[extname(f)]});res.end(await readFile(f));}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage();await page.goto('http://127.0.0.1:'+server.address().port);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const result=await page.evaluate(async()=>{
  const {createChunkRenderer}=await import('/chunk-renderer.mjs'),{TILE,makeResolver,blank,paint,cellColors,buildCells}=await import('/core.mjs');
  const manifest=await fetch('/assets/terrain.json').then(r=>r.json()),engine=makeResolver(manifest),imgs=new Map();
  await Promise.all([...manifest.atlases,...manifest.triads??[]].map(async a=>{const img=new Image();img.src='/'+a.image.replace(/^\.\//,'');await img.decode();imgs.set(a.id,img);}));
  const makeCanvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
  const resolveCell=(s,x,y)=>engine.resolve(cellColors(s,x,y),x,y,s.seed);
  const drawTile=(c,q,x,y,w,h)=>{const a=engine.byId.get(q.atlas);c.imageSmoothingEnabled=false;c.drawImage(imgs.get(a.id),q.tile%a.columns*TILE,Math.floor(q.tile/a.columns)*TILE,TILE,TILE,x,y,w,h);};
  const drawStamp=(c,s)=>{c.fillStyle=s.color;c.fillRect(s.x,s.y,s.width,s.height);c.fillStyle='#241703';c.fillRect(s.x+3,s.y+2,7,8);};
  const stampBounds=s=>({x:s.x,y:s.y,width:s.width,height:s.height});
  const state=blank(38,35);for(const [material,cx,cy] of [['lake',15,16],['soil',22,20],['river',16,6]]){let pts=[];for(let y=cy-4;y<=cy+4;y++)for(let x=cx-4;x<=cx+4;x++)pts.push([x,y]);paint(state,pts,material,engine);}
  state.stamps.push({x:496,y:495,width:67,height:39,color:'rgba(225,135,47,0.5)'},{x:502,y:505,width:32,height:26,color:'rgba(48,27,214,0.65)'});
  const native=()=>{const out=makeCanvas(state.w*TILE,state.h*TILE),c=out.getContext('2d',{alpha:false});buildCells(state,engine).forEach((q,i)=>drawTile(c,q,i%state.w*TILE,Math.floor(i/state.w)*TILE,TILE,TILE));state.stamps.forEach(s=>drawStamp(c,s));return out;};
  const view=makeCanvas(1,1),renderer=createChunkRenderer({canvas:view,resolveCell,drawTile,drawStamp,stampBounds});
  const compare=(a,b,label)=>{if(a.width!==b.width||a.height!==b.height)throw Error(label+' dimensions');const m=a.getContext('2d').getImageData(0,0,a.width,a.height).data,n=b.getContext('2d').getImageData(0,0,b.width,b.height).data;for(let i=0;i<m.length;i++)if(m[i]!==n[i])throw Error(label+' mismatch at pixel '+Math.floor(i/4)%a.width+','+Math.floor(i/4/a.width)+': '+m[i]+'!='+n[i]);return a.width*a.height;};
  let pixels=0;const reference=(x,y,w,h,zoom=1)=>{const b=makeCanvas(w,h),c=b.getContext('2d',{alpha:false});c.imageSmoothingEnabled=false;c.drawImage(native(),x,y,w/zoom,h/zoom,0,0,w,h);return b;};
  renderer.setState(state).resize(640,568).setView({x:251,y:240,zoom:1}).render();pixels+=compare(view,reference(251,240,640,568),'1x viewport across seams');
  renderer.setView({x:468,y:471,zoom:2}).render();pixels+=compare(view,reference(468,471,640,568,2),'2x viewport + stamped overlap');
  renderer.setView({x:251,y:240,zoom:1}).render();const edited=paint(state,[[16,16]],'grass',engine);const beforePatch=renderer.getStats();renderer.invalidateVertices(edited.touched).render();const afterPatch=renderer.getStats(),patchDraws=afterPatch.tilesResolved-beforePatch.tilesResolved;if(patchDraws!==16||afterPatch.built!==beforePatch.built||afterPatch.patched-beforePatch.patched!==4)throw Error('dirty patch must resolve 16 cells in four chunks');pixels+=compare(view,reference(251,240,640,568),'dirty lake shore');
  state.stamps.splice(0,1);renderer.invalidateStamps().render();pixels+=compare(view,reference(251,240,640,568),'stamp removal');
  const out=renderer.exportRegion({x:507,y:491,width:61,height:73});pixels+=compare(out,reference(507,491,61,73),'unaligned native export');pixels+=compare(renderer.exportFull(),native(),'full native export');
  // Smallest viewport and a 256x256 logical map. No native full map allocation.
  const huge={w:256,h:256,seed:7,stamps:[],imports:[],vertices:Array(257*257).fill('grass')};renderer.setState(huge).resize(800,600).setView({x:0,y:0,zoom:1}).render();const start=renderer.getStats();
  for(let i=0;i<20;i++)renderer.setView({x:i*352,y:3000+(i%2)*640,zoom:1}).render();const end=renderer.getStats();
  if(end.cacheBytes>32*1024*1024||end.viewportBytes!==800*600*4||start.tilesResolved>5000||end.evictions===0)throw Error('memory/culling failure: '+JSON.stringify({start,end}));
  let rejected=false;try{renderer.exportFull();}catch(e){rejected=/raster limit/.test(e.message);}if(!rejected)throw Error('oversized export accepted');
  return {exactPixelsCompared:pixels,patchDraws,previousDirtyChunkDraws:1024,initialLargeCacheBytes:start.cacheBytes,finalCacheBytes:end.cacheBytes,viewportBytes:end.viewportBytes,evictions:end.evictions,largeMapCachedChunks:end.cacheChunks,oversizedExportRejected:rejected};
 });assert.deepEqual(errors,[]);console.log(JSON.stringify(result,null,2));
}finally{await browser?.close();await new Promise(r=>server.close(r));}
