/** Fixed atlas corner engine. It only selects prepared tile IDs, never draws terrain pixels. */
export const TILE=32;
export const MATERIALS=[
 {id:'grass',name:'Ot',group:'Zəmin',atlas:'soil',mask:0},
 {id:'soil',name:'Torpaq yol',group:'Zəmin',atlas:'soil',mask:15},
 {id:'gravel',name:'Çınqıl',group:'Zəmin',atlas:'gravel',mask:15},
 {id:'forest',name:'Meşə torpağı',group:'Zəmin',atlas:'forest',mask:15},
 {id:'mud',name:'Palçıq',group:'Zəmin',atlas:'mud',mask:15},
 {id:'peat',name:'Torf',group:'Zəmin',atlas:'peat',mask:15},
 {id:'river',name:'Çay',group:'Su və sahil',atlas:'river',mask:15},
 {id:'river-shallow',name:'Dayaz çay',group:'Su və sahil',atlas:'river-shallow',mask:15},
 {id:'lake',name:'Göl',group:'Su və sahil',atlas:'lake-depth',mask:15},
 {id:'sand',name:'Qum',group:'Su və sahil',atlas:'sand',mask:15},
 {id:'sea',name:'Dəniz',group:'Su və sahil',atlas:'sea-depth',mask:15},
 {id:'shade',name:'Kölgəli ot',group:'İşıq variasiyası',atlas:'shade',mask:15},
 {id:'sun',name:'Günəşli ot',group:'İşıq variasiyası',atlas:'sun',mask:15},
];
const IDS=new Set(MATERIALS.map(m=>m.id));
export const key=(a,b)=>[a,b].sort().join('|');
export function makeResolver(manifest) {
 const byId=new Map(),pairs=new Map(),pure=new Map(),triads=manifest.triads??[];
 for(const a of manifest.atlases){
  if(!a.masks.every(v=>v.length)) throw Error('Natamam atlas');
  byId.set(a.id,a);pairs.set(key(a.a,a.b),a);
  if(!pure.has(a.a))pure.set(a.a,{atlas:a,mask:0});
  if(!pure.has(a.b))pure.set(a.b,{atlas:a,mask:15});
 }
 for(const t of triads){if(Object.keys(t.keys).length!==81)throw Error('Natamam üçmateriallı atlas');byId.set(t.id,t);}
 const variant=(x,y,seed)=>{let n=Math.imul(x+1,1597334677)^Math.imul(y+1,3812015801)^seed;n=Math.imul(n^(n>>>16),2246822507);return (n^(n>>>13))>>>0;};
 const resolve=(colors,x,y,seed)=>{
  const s=[...new Set(colors)];let p,mask;
  if(s.length===1){p=pure.get(s[0]);if(!p)return null;mask=p.mask;p=p.atlas;}
  else if(s.length===2&&pairs.has(key(...s))){p=pairs.get(key(...s));mask=colors.reduce((n,c,i)=>n+(c===p.b?1<<i:0),0);}
  else {
   const t=triads.find(t=>s.every(c=>t.materials.includes(c)));if(!t)return null;
   const k=colors.map(c=>t.materials.indexOf(c)).join(''),variants=t.keys[k];if(!variants?.length)return null;
   return {atlas:t.id,mask:k,tile:variants[variant(x,y,seed)%variants.length]};
  }
  const variants=p.masks[mask];return {atlas:p.id,mask,tile:variants[variant(x,y,seed)%variants.length]};
 };
 return {resolve,byId};
}
export function blank(w=24,h=18, seed=2048){
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<8||h<8||w>64||h>64)throw Error('Xəritə ölçüsü 8–64 xana olmalıdır.');
 return {w,h,seed,vertices:Array((w+1)*(h+1)).fill('grass'),stamps:[],imports:[]};
}
export const clone=p=>({...p,vertices:p.vertices.slice(),stamps:p.stamps.map(s=>({...s})),imports:p.imports.map(i=>({...i}))});
const index=(p,x,y)=>y*(p.w+1)+x;
const inVertex=(p,x,y)=>x>=0&&y>=0&&x<=p.w&&y<=p.h;
export function physicalAt(p,x,y){
 const v=p.vertices[index(p,x,y)];
 // Hidden shelf derived only from the logical water brush, not destructive changes.
 if(v==='lake'||v==='sea'){
  let deep=true;
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if(inVertex(p,x+dx,y+dy)&&p.vertices[index(p,x+dx,y+dy)]!==v)deep=false;
  return v+(deep?'-deep':'-shallow');
 }
 if(v==='grass'){
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if(inVertex(p,x+dx,y+dy)&&p.vertices[index(p,x+dx,y+dy)]==='sea')return 'sand';
 }
 return v;
}
export const cellColors=(p,x,y)=>[physicalAt(p,x,y),physicalAt(p,x+1,y),physicalAt(p,x+1,y+1),physicalAt(p,x,y+1)];
export function buildCells(p,engine){
 const out=[]; for(let y=0;y<p.h;y++)for(let x=0;x<p.w;x++){const q=engine.resolve(cellColors(p,x,y),x,y,p.seed);if(!q)throw Error('Bu material keçidi hazır atlasda yoxdur.');out.push(q);}return out;
}
function validNear(p,points,engine){
 // A modified vertex affects its neighbors' water-depth and shore; those affect up to 16 cells.
 const seen=new Set();
 for(const [x,y] of points)for(let dy=-2;dy<=1;dy++)for(let dx=-2;dx<=1;dx++){
  const a=x+dx,b=y+dy;if(a<0||b<0||a>=p.w||b>=p.h)continue;
  const n=b*p.w+a;if(seen.has(n))continue;seen.add(n);
  if(!engine.resolve(cellColors(p,a,b),a,b,p.seed))return false;
 }
 return true;
}
export function brushPoints(p,x,y,width){
 const out=[],r=(width-1)/2;
 // even widths use consistent positive half-cell shift, exact cardinal span.
 const o=width%2?0:0.5;for(let b=Math.ceil(y+o-r);b<=Math.floor(y+o+r);b++)for(let a=Math.ceil(x+o-r);a<=Math.floor(x+o+r);a++)if(inVertex(p,a,b)&&Math.hypot(a-x-o,b-y-o)<=r+0.5)out.push([a,b]);
 return out;
}
export function paint(p,points,m,engine){
 if(!IDS.has(m))throw Error('Naməlum material');
 let changed=0,blocked=0,touched=[];
 const edits=points.filter(([x,y])=>inVertex(p,x,y)&&p.vertices[index(p,x,y)]!==m);
 if(!edits.length)return {changed,blocked,touched};
 const old=edits.map(([x,y])=>p.vertices[index(p,x,y)]);
 edits.forEach(([x,y])=>p.vertices[index(p,x,y)]=m);
 if(validNear(p,edits,engine))return {changed:edits.length,blocked:0,touched:edits};
 // Roll back the rejected proposal; then try individual vertices in stable order.
 edits.forEach(([x,y],i)=>p.vertices[index(p,x,y)]=old[i]);
 edits.forEach(([x,y],i)=>{const n=index(p,x,y);p.vertices[n]=m;if(validNear(p,[[x,y]],engine)){changed++;touched.push([x,y]);}else{p.vertices[n]=old[i];blocked++;}});
 return {changed,blocked,touched};
}
export function pointsBetween(a,b){
 const dx=b[0]-a[0],dy=b[1]-a[1],n=Math.max(Math.abs(dx),Math.abs(dy));if(!n)return [b];
 return Array.from({length:n+1},(_,i)=>[Math.round(a[0]+i*dx/n),Math.round(a[1]+i*dy/n)]);
}
export function starter(engine){
 const p=blank(24,18,67111);
 function region(m,test){const points=[];for(let y=0;y<=p.h;y++)for(let x=0;x<=p.w;x++)if(test(x,y))points.push([x,y]);paint(p,points,m,engine);}
 const cx=y=>5+1.45*Math.sin(y*.48)+y*.15;
 region('river',(x,y)=>Math.abs(x-cx(y))<1.65);
 region('lake',(x,y)=>((x-18.4)/4.5)**2+((y-12.7)/3.6)**2<1);
 region('soil',(x,y)=>(y<8&&Math.abs(x-(14.8+Math.sin(y*.55)*1.9))<1)||(x>=Math.ceil(cx(7)+1.65)&&x<=14&&Math.abs(y-7.6)<1));
 region('forest',(x,y)=>((x-2)/2.5)**2+((y-14.5)/3.6)**2<1);
 return p;
}
/** Stamps and terrain are distinct erase targets. Pick once at pointerdown. */
export function stampHitIndex(p,px,py){
 return p.stamps.findLastIndex(s=>{const a=p.imports.find(i=>i.id===s.sheet);return a&&px>=s.x&&px<s.x+a.size&&py>=s.y&&py<s.y+a.size;});
}
export function beginEraseTarget(p,px,py){return stampHitIndex(p,px,py)>=0?'stamp':'terrain';}
export function eraseStampSegment(p,a,b,includeStart=true){
 // Min supported stamp is 8px; interpolate so a fast drag cannot skip its full width.
 // Never calls terrain paint, including when the stamp has already been erased.
 const steps=Math.ceil(Math.hypot(b.px-a.px,b.py-a.py)/4);let changed=0;
 // A click has exactly one sample; subsequent move skips its already processed start.
 for(let k=includeStart?0:1;k<=steps;k++){const f=steps?k/steps:0,x=a.px+(b.px-a.px)*f,y=a.py+(b.py-a.py)*f,i=stampHitIndex(p,x,y);if(i>=0){p.stamps.splice(i,1);changed++;}}
 return changed;
}
export function importProject(data,engine){
 if(!data||data.schema!=='rural-craft-painter.v1')throw Error('Bu xəritə formatı dəstəklənmir.');
 const p=blank(data.w,data.h,data.seed);
 if(!Number.isSafeInteger(data.seed)||!Array.isArray(data.vertices)||data.vertices.length!==p.vertices.length||!data.vertices.every(v=>IDS.has(v)))throw Error('Xəritə material məlumatı yanlışdır.');
 p.vertices=data.vertices.slice();
 if(!Array.isArray(data.imports)||data.imports.length>8||!Array.isArray(data.stamps)||data.stamps.length>8192)throw Error('İdxal məlumatı yanlışdır.');
 const used=new Set();
 p.imports=data.imports.map(i=>{
  if(!i||typeof i.id!=='string'||used.has(i.id)||typeof i.name!=='string'||!Number.isInteger(i.size)||i.size<8||i.size>128||!Number.isInteger(i.width)||!Number.isInteger(i.height)||i.width<1||i.height<1||i.width>2048||i.height>2048||i.width%i.size||i.height%i.size||i.width*i.height/i.size**2>256||typeof i.url!=='string'||!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(i.url)||i.url.length>12e6)throw Error('PNG tileset məlumatı yanlışdır.');
  used.add(i.id);return {id:i.id,name:i.name.slice(0,100),size:i.size,width:i.width,height:i.height,url:i.url};
 });
 p.stamps=data.stamps.map(s=>{
  const i=p.imports.find(i=>i.id===s.sheet);
  if(!i||!Number.isInteger(s.tile)||s.tile<0||s.tile>=i.width*i.height/i.size**2||!Number.isInteger(s.x)||!Number.isInteger(s.y)||s.x<0||s.y<0||s.x+i.size>p.w*TILE||s.y+i.size>p.h*TILE)throw Error('Yerləşdirilmiş tile məlumatı yanlışdır.');
  return {sheet:s.sheet,tile:s.tile,x:s.x,y:s.y};
 });
 buildCells(p,engine);return p;
}
export const serialize=p=>JSON.stringify({schema:'rural-craft-painter.v1',...p},null,2);
