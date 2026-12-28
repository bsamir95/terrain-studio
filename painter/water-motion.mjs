// Optional visual-only native water motion; does not alter terrain or export state.
export const DEFAULT_MOTION_CELL_LIMIT=512;
const int=(v,lo,hi)=>Number.isInteger(v)&&v>=lo&&v<=hi;
const ids=new Set(['river','river-shallow','lake-bank','lake-depth','sea-bank','sea-depth']);
const invariant=(condition,message)=>{if(!condition)throw Error(message);};

export function createWaterMotion(manifest){
 invariant(manifest?.schema==='rural-craft-water-motion.v1'&&manifest.tileSize===32&&Array.isArray(manifest.atlases),'Invalid water motion manifest');
 const atlases=new Map();
 for(const a of manifest.atlases){
  invariant(ids.has(a.atlas)&&!atlases.has(a.atlas)&&a.columns===16&&a.baseTileCount===128&&a.tileCount===1152,'Invalid water motion atlas');
  invariant(typeof a.image==='string'&&a.image.startsWith('assets/water-motion/'),'Invalid water motion image');
  const tracks=new Map();let duration=null;
  for(const [key,frames] of Object.entries(a.tracks??{})){
   const base=Number(key);invariant(int(base,0,127)&&String(base)===key&&Array.isArray(frames)&&frames.length===8,'Invalid water motion track');
   for(let phase=0;phase<8;phase++){
    const f=frames[phase];invariant(f?.tileid===128*(phase+1)+base&&int(f.duration,1,10000),'Invalid water motion frame');
    duration??=f.duration;invariant(f.duration===duration,'Inconsistent water phase duration');
   }
   tracks.set(base,frames.map(f=>f.tileid));
  }
  invariant(tracks.size>0,'Empty water motion atlas');
  atlases.set(a.atlas,{image:a.image,columns:a.columns,tracks,duration});
 }
 invariant(atlases.size===ids.size,'Incomplete water motion atlas registry');
 function phase(a,time){return time==null?-1:Math.floor(Math.max(0,time)/a.duration)%8;}
 function selectFrame(q,time){
  if(time==null)return null;
  invariant(Number.isFinite(time),'Non-finite animation time');
  const a=atlases.get(q?.atlas),track=a?.tracks.get(q.tile);if(!track)return null;
  const k=phase(a,time),tile=track[k];
  return {atlas:q.atlas,image:a.image,columns:a.columns,tile,phase:k};
 }
 function isAnimated(q){return atlases.get(q?.atlas)?.tracks.has(q.tile)??false;}
 // Caller provides current visible base-cell descriptors only. null time means static.
 // No scan of full logical map; never select partial update sets on overload.
 function planVisibleUpdates(visible,previousTime,nextTime,{maxCells=DEFAULT_MOTION_CELL_LIMIT}={}){
  invariant(int(maxCells,1,4096),'Invalid water update budget');
  invariant((previousTime==null||Number.isFinite(previousTime))&&(nextTime==null||Number.isFinite(nextTime)),'Non-finite animation time');
  if([...atlases.values()].every(a=>phase(a,previousTime)===phase(a,nextTime)))return {limited:false,updates:[]};
  if(visible.length>maxCells)return {limited:true,updates:[]};
  const updates=[];
  for(const {x,y,tile:q} of visible){
   invariant(Number.isInteger(x)&&Number.isInteger(y),'Invalid visible water coordinates');
   const a=atlases.get(q?.atlas);if(!a?.tracks.has(q.tile)||phase(a,previousTime)===phase(a,nextTime))continue;
   updates.push({x,y,base:q,frame:selectFrame(q,nextTime)});
  }
  return {limited:false,updates};
 }
 return {isAnimated,selectFrame,planVisibleUpdates};
}
