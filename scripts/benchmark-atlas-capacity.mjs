import {readFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {performance} from 'node:perf_hooks'
const root=process.cwd(),{startServer}=await import(pathToFileURL(resolve(root,'server.mjs'))),app=await startServer(0)
const source=JSON.parse(await readFile(process.argv[2]??'artifacts/soil-bed-editable.json'))
const samples=[]
async function req(path,o){const body=JSON.stringify(o),start=performance.now();const r=await fetch(app.baseURL+'/api/atlas/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body});const text=await r.text(),d=JSON.parse(text);if(!r.ok)throw Error(d.error);return {d,ms:performance.now()-start,request:Buffer.byteLength(body),response:Buffer.byteLength(text),wireBytes:+r.headers.get('content-length')}}
try{
for(const n of [24,48,64]){
 let d=structuredClone(source),rows=Array.from({length:n},()=>Array(n).fill('g'));for(let y=n-10;y<n-5;y++)for(let x=n-10;x<n-5;x++)rows[y][x]='w';d.grid=rows.map(r=>r.join(''))
 const initial=await req('preview',{document:d});d=initial.d.document
 let ms=[],response=0,request=0,maxRss=0,wireBytes=0
 for(let i=0;i<8;i++){const r=await req('stroke',{document:d,stroke:{material:i%2===0?'soil':'grass',points:[[1,2+i],[n-12,2+i]],radius:1,fill:false}});d=r.d.document;ms.push(r.ms);response=Math.max(response,r.response);request=Math.max(request,r.request);wireBytes=Math.max(wireBytes,r.wireBytes);maxRss=Math.max(maxRss,process.memoryUsage().rss)}
 const e=await req('export',{document:d});ms.sort((a,b)=>a-b);const s={size:n,initial:initial.ms,p50:ms[Math.floor(ms.length*.5)],p95:ms[Math.ceil(ms.length*.95)-1],maxRssMB:maxRss/1048576,peakRssMB:process.resourceUsage().maxRSS/1024,response,request,wireBytes,exportMS:e.ms,exportResponse:e.response,joins:initial.d.validation.mapJoins};samples.push(s);console.log(JSON.stringify(s))
}
}finally{await app.close()}
