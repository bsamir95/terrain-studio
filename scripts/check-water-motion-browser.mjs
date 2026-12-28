import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve,extname} from 'node:path';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('../painter/',import.meta.url));
const types={'.mjs':'text/javascript','.png':'image/png','.json':'application/json'};
const server=createServer(async(req,res)=>{try{if(req.url==='/'){res.writeHead(200,{'Content-Type':'text/html'});return res.end('<!doctype html><html><body></body></html>');}const f=resolve(root,'.'+new URL(req.url,'http://local').pathname);if(!f.startsWith(root)||!types[extname(f)])throw Error();res.writeHead(200,{'Content-Type':types[extname(f)]});res.end(await readFile(f));}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
try {
 const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
 browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage();await page.goto('http://127.0.0.1:'+server.address().port);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const result=await page.evaluate(async()=>{
  const {createChunkRenderer}=await import('/chunk-renderer.mjs'),{createWaterMotion}=await import('/water-motion.mjs'),{TILE,makeResolver,blank,paint,cellColors,buildCells}=await import('/core.mjs');
  const manifest=await fetch('/assets/terrain.json').then(r=>r.json()),wm=await fetch('/assets/water-motion/manifest.json').then(r=>r.json()),engine=makeResolver(manifest),selector=createWaterMotion(wm),imgs=new Map(),motionImgs=new Map();
  const load=async(path)=>{const img=new Image();img.src='/'+path.replace(/^\.\//,'');await img.decode();return img;};
  await Promise.all([...manifest.atlases,...manifest.triads??[]].map(async a=>imgs.set(a.id,await load(a.image))));
  await Promise.all(wm.atlases.map(async a=>motionImgs.set(a.atlas,await load(a.image))));
  const makeCanvas=(w=1,h=1)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
  const resolveCell=(s,x,y)=>engine.resolve(cellColors(s,x,y),x,y,s.seed);
  const drawTile=(c,q,x,y,w,h)=>{const a=engine.byId.get(q.atlas);c.imageSmoothingEnabled=false;c.drawImage(imgs.get(a.id),q.tile%a.columns*TILE,Math.floor(q.tile/a.columns)*TILE,TILE,TILE,x,y,w,h);};
  const drawFrame=(c,q,x,y,w,h)=>{c.imageSmoothingEnabled=false;c.drawImage(motionImgs.get(q.atlas),q.tile%q.columns*TILE,Math.floor(q.tile/q.columns)*TILE,TILE,TILE,x,y,w,h);};
  const drawStamp=(c,s)=>{c.fillStyle=s.color;c.fillRect(s.x,s.y,s.width,s.height);};
  const stampBounds=s=>({x:s.x,y:s.y,width:s.width,height:s.height});
  const state=blank(20,16);for(const [material,cx,cy,r] of [['lake',5,6,3],['river',13,5,2],['sea',16,12,2]]){const pts=[];for(let y=cy-r;y<=cy+r;y++)for(let x=cx-r;x<=cx+r;x++)pts.push([x,y]);paint(state,pts,material,engine);}
  const stampCell=buildCells(state,engine).findIndex(q=>selector.isAnimated(q));if(stampCell<0)throw Error('No animation candidate');
  const sx=stampCell%state.w*32,sy=Math.floor(stampCell/state.w)*32;state.stamps.push({x:sx,y:sy,width:32,height:32,color:'#b13421'},{x:sx+4,y:sy+4,width:16,height:16,color:'#233811'});
  const view=makeCanvas(),renderer=createChunkRenderer({canvas:view,resolveCell,drawTile,drawStamp,stampBounds});
  const bytes=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data;
  const compare=(a,b,label)=>{const m=bytes(a),n=bytes(b);if(m.length!==n.length||m.some((x,i)=>x!==n[i]))throw Error(label+' raster mismatch');return m.length/4;};
  const oracle=(time,x=0,y=0,zoom=1,width=640,height=512)=>{
   const canvas=makeCanvas(),r=createChunkRenderer({canvas,resolveCell,drawTile:(c,q,x,y,w,h)=>{const frame=selector.selectFrame(q,time);if(frame)drawFrame(c,frame,x,y,w,h);else drawTile(c,q,x,y,w,h);},drawStamp,stampBounds});
   r.setState(state).resize(width,height).setView({x,y,zoom}).render();return {canvas,r};
  };
  renderer.setState(state).resize(640,512).setView({x:0,y:0,zoom:1}).render();
  const nativeStatic=renderer.exportFull(),base=bytes(view);const before=renderer.getStats();
  renderer.setWaterMotion({selector,drawFrame});renderer.render();
  let exact=0,changed=0;
  for(const t of [0,120,150,170,340,680,960,1200,1360]){
    renderer.advanceWaterMotion(t);const o=oracle(t);exact+=compare(view,o.canvas,'phase '+t);o.r.dispose();
    const after=bytes(view);for(let i=0;i<after.length;i+=4)if(after[i]!==base[i]||after[i+1]!==base[i+1]||after[i+2]!==base[i+2]||after[i+3]!==base[i+3]){
      const x=(i/4)%640,y=Math.floor(i/4/640),q=resolveCell(state,Math.floor(x/32),Math.floor(y/32));
      if(!selector.isAnimated(q)||x%32<2||x%32>29||y%32<2||y%32>29)throw Error('Static or edge pixel changed');
      if(x>=sx&&x<sx+32&&y>=sy&&y<sy+32)throw Error('Stamp occlusion broken');
      changed++;
    }
  }
  if(!changed)throw Error('No visible motion');
  const warm=renderer.getStats();renderer.advanceWaterMotion(1361);const idle=renderer.getStats();
  if(warm.motion.frameDraws!==idle.motion.frameDraws||warm.tilesResolved!==idle.tilesResolved)throw Error('Unchanged phase did work');
  exact+=compare(renderer.exportFull(),nativeStatic,'native static export');
  renderer.setView({x:17.25,y:31.75,zoom:.75}).resize(470,350).render();
  const frac=oracle(1361,17.25,31.75,.75,470,350);exact+=compare(view,frac.canvas,'fractional zoom');frac.r.dispose();
  renderer.advanceWaterMotion(null);const stopped=oracle(null,17.25,31.75,.75,470,350);exact+=compare(view,stopped.canvas,'pause exact static');stopped.r.dispose();
  const pending=renderer.getStats();renderer.advanceWaterMotion(null);if(renderer.getStats().motion.frameDraws!==pending.motion.frameDraws)throw Error('Paused frame work');
  // View larger than 512 logical cells: zero extra visible descriptor scans; static fallback.
  const large=blank(64,64);renderer.setState(large).resize(640,512).fit().render();const a=renderer.getStats();const p=renderer.advanceWaterMotion(0);const b=renderer.getStats();
  if(!p.limited||a.motion.scans!==b.motion.scans||p.updatedChunks!==0)throw Error('Oversized view motion not paused');
  return {exactPixelsCompared:exact,changedWaterPixels:changed,staticOutsideAndEdges:true,stampOcclusion:true,staticExport:true,baseChunkResolves:before.tilesResolved,warmMotionChunkResolves:warm.tilesResolved,visibleAnimatedCells:warm.motion.visibleAnimatedCells,animatedFrameDraws:warm.motion.frameDraws,scratchBytes:warm.motion.scratchBytes,largeViewFallback:true,idleDraws:0};
 });assert.deepEqual(errors,[]);console.log(JSON.stringify(result,null,2));
} finally {await browser?.close();await new Promise(r=>server.close(r));}
