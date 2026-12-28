import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve,extname} from 'node:path';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('../painter/',import.meta.url));
const types={'.mjs':'text/javascript','.png':'image/png','.json':'application/json'};
const server=createServer(async(req,res)=>{try{if(req.url==='/'){res.writeHead(200,{'Content-Type':'text/html'});return res.end('<!doctype html><html><body></body></html>');}const f=resolve(root,'.'+new URL(req.url,'http://local').pathname);if(!f.startsWith(root)||!types[extname(f)])throw Error();res.writeHead(200,{'Content-Type':types[extname(f)]});res.end(await readFile(f));}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
try{
 const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:'+server.address().port);
 const out=await page.evaluate(async()=>{
  const {createChunkRenderer}=await import('/chunk-renderer.mjs');
  const make=(w=1,h=1)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
  const tile=make(32,32),tc=tile.getContext('2d');tc.fillStyle='#6f8152';tc.fillRect(0,0,32,32);tc.fillStyle='#a88d68';tc.fillRect(10,7,9,21);
  const sprite=make(256,128),sc=sprite.getContext('2d');sc.fillStyle='rgba(228,188,134,.5)';sc.fillRect(2,1,124,125);sc.fillStyle='#75654e';sc.fillRect(4,5,18,11);sc.fillStyle='rgba(95,127,128,.66)';sc.fillRect(130,1,124,125);sc.fillStyle='#98a76a';sc.fillRect(131,3,31,51);
  const state={w:256,h:256,imports:[],stamps:[]};
  const resolveCell=(_,x,y)=>[x,y],drawTile=(c,q,x,y,w,h)=>{c.imageSmoothingEnabled=false;c.drawImage(tile,x,y,w,h);};
  const stampBounds=s=>({x:s.x,y:s.y,width:s.size,height:s.size}),drawStamp=(c,s)=>{c.imageSmoothingEnabled=false;c.drawImage(sprite,s.tile*128,0,128,128,s.x,s.y,s.size,s.size);};
  const rCanvas=make(),refCanvas=make(),r=createChunkRenderer({canvas:rCanvas,resolveCell,drawTile,drawStamp,stampBounds}),ref=createChunkRenderer({canvas:refCanvas,resolveCell,drawTile,drawStamp,stampBounds});
  const options=[{zoom:1,dpr:1,x:362,y:380},{zoom:.5,dpr:1,x:271.5,y:354.5},{zoom:.75,dpr:1.25,x:307.3,y:349.8},{zoom:1.5,dpr:2,x:471.6,y:468.2}];
  let compared=0,checks=0;
  const compare=(a,b,label)=>{if(a.width!==b.width||a.height!==b.height)throw Error(label+' dimensions');const x=a.getContext('2d').getImageData(0,0,a.width,a.height).data,y=b.getContext('2d').getImageData(0,0,b.width,b.height).data;for(let i=0;i<x.length;i++)if(x[i]!==y[i])throw Error(label+' pixel '+(Math.floor(i/4)%a.width)+','+Math.floor(i/4/a.width)+': '+x[i]+'!='+y[i]);compared+=a.width*a.height;checks++;};
  const replace=(old,next)=>{state.stamps.splice(state.stamps.indexOf(old),1);state.stamps.push(next);return [{stamp:old,added:false},{stamp:next,added:true}];};
  for(const o of options){
   const first={x:494,y:488,size:128,tile:0},last={x:507,y:505,size:32,tile:1},remote={x:1100,y:1090,size:128,tile:0};
   state.stamps=[first,last,remote];for(let j=0;j<80;j++)for(let i=0;i<80;i++)state.stamps.push({x:384+i*8,y:384+j*8,size:8,tile:(i+j)%2});
   r.setState(state).resize(640,560,o.dpr).setView(o).render();ref.setState(state).resize(640,560,o.dpr).setView(o).render();compare(rCanvas,refCanvas,'initial');
   const before=r.getStats();
   const replacement={...first,tile:1};r.invalidateStampChanges(replace(first,replacement)).render();ref.invalidateStamps().render();compare(rCanvas,refCanvas,'replacement '+o.zoom);
   const removed=state.stamps.splice(state.stamps.indexOf(last),1)[0];r.invalidateStampChanges([{stamp:removed,added:false}]).render();ref.invalidateStamps().render();compare(rCanvas,refCanvas,'erase '+o.zoom);
   // Edge and off-screen changes; then pan into the freshly updated region.
   const next={x:1020,y:1014,size:128,tile:1};state.stamps.push(next);r.invalidateStampChanges([{stamp:next,added:true}]).render();ref.invalidateStamps().render();compare(rCanvas,refCanvas,'offscreen '+o.zoom);
   r.setView({x:890,y:880}).render();ref.setView({x:890,y:880}).render();compare(rCanvas,refCanvas,'pan '+o.zoom);
   const after=r.getStats();if(after.stampIndexBuilds!==before.stampIndexBuilds)throw Error('incremental changes rebuilt index');
   // Native export reference drawn independently by global array order.
   const x=475,y=486,w=199,h=201,manual=make(w,h),c=manual.getContext('2d',{alpha:false});c.imageSmoothingEnabled=false;c.setTransform(1,0,0,1,-x,-y);
   for(let yy=Math.floor(y/32);yy<Math.ceil((y+h)/32);yy++)for(let xx=Math.floor(x/32);xx<Math.ceil((x+w)/32);xx++)drawTile(c,[xx,yy],xx*32,yy*32,32,32);
   for(const z of state.stamps)drawStamp(c,z);
   compare(r.exportRegion({x,y,width:w,height:h}),manual,'export '+o.zoom);
  }
  return {viewAndExportChecks:checks,exactPixelsCompared:compared,stats:r.getStats()};
 });assert.deepEqual(errors,[]);console.log(JSON.stringify(out,null,2));
}finally{await browser?.close();await new Promise(r=>server.close(r));}
