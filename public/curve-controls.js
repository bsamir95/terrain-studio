// Input geometry only. Actual path and water curves are rendered and validated
// by the pinned SpriteForge engine. No alternate raster/mesh implementation.
export function worldPixel(clientX,clientY,rect,width,height){
 if(!rect.width||!rect.height)return null
 const x=Math.floor((clientX-rect.left)/rect.width*width),y=Math.floor((clientY-rect.top)/rect.height*height)
 return x>=0&&x<width&&y>=0&&y<height?[x,y]:null
}
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
function segmentDistance(p,a,b){
 const dx=b[0]-a[0],dy=b[1]-a[1],n=dx*dx+dy*dy
 const t=n?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/n)):0
 return Math.hypot(p[0]-(a[0]+dx*t),p[1]-(a[1]+dy*t))
}
function rdp(points,tolerance){
 const keep=new Set([0,points.length-1]),stack=[[0,points.length-1]]
 while(stack.length){const [a,b]=stack.pop();let best=tolerance,index=-1
  for(let i=a+1;i<b;i++){const d=segmentDistance(points[i],points[a],points[b]);if(d>best){best=d;index=i}}
  if(index>=0){keep.add(index);stack.push([a,index],[index,b])}
 }
 return [...keep].sort((a,b)=>a-b).map(i=>points[i])
}
export function simplifyStroke(samples,limit,{spacing=2,tolerance=3}={}){
 if(!Number.isInteger(limit)||limit<2||limit>32||!Array.isArray(samples)||samples.length<2||samples.length>2048)return []
 const candidates=[]
 for(const p of samples){if(!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite))continue;const q=p.map(Math.round);if(!candidates.length||distance(q,candidates.at(-1))>=spacing)candidates.push(q)}
 const end=samples.at(-1).map(Math.round)
 if(candidates.length>1&&distance(end,candidates.at(-1))>0&&distance(end,candidates.at(-1))<spacing)candidates[candidates.length-1]=end
 if(candidates.length<2)return []
 let points=rdp(candidates,tolerance)
 for(let i=0;points.length>limit&&i<20;i++){tolerance*=1.5;points=rdp(candidates,tolerance)}
 if(points.length>limit)points=Array.from({length:limit},(_,i)=>candidates[Math.round(i*(candidates.length-1)/(limit-1))])
 const result=[]
 for(const p of points)if(!result.length||distance(p,result.at(-1))>=spacing)result.push(p)
 if(result.length>=2&&!result.at(-1).every((v,i)=>v===end[i])&&distance(end,result.at(-2))>=spacing)result[result.length-1]=end
 return result.length>=2?result:[]
}
