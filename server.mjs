import {createServer} from 'node:http'
import {gzipSync} from 'node:zlib'
import {readFile} from 'node:fs/promises'
import {dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {openEngine,lock,blankRecipe} from './engine.mjs'
import {openAtlasWorkspace} from './native-atlas.mjs'
const here=dirname(fileURLToPath(import.meta.url))
const staticFiles={'/':['index.html','text/html; charset=utf-8'],'/app.js':['app.js','text/javascript; charset=utf-8'],'/style.css':['style.css','text/css; charset=utf-8'],'/atlas':['atlas.html','text/html; charset=utf-8'],'/atlas.js':['atlas.js','text/javascript; charset=utf-8'],'/atlas.css':['atlas.css','text/css; charset=utf-8'],'/curve-controls.js':['curve-controls.js','text/javascript; charset=utf-8'],'/document-mode.js':['document-mode.js','text/javascript; charset=utf-8']}
function send(res,status,value,type='application/json; charset=utf-8'){
 const json=type.startsWith('application/json'),body=json?Buffer.from(JSON.stringify(value)):value,headers={'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'"}
 const gzipOk=(res.req.headers['accept-encoding']??'').split(',').some(v=>{const [name,...params]=v.trim().split(';');return name.trim()==='gzip'&&!params.some(p=>/^\s*q\s*=\s*0(?:\.0*)?\s*$/.test(p))})
 if(json&&body.length>131072){headers.Vary='Accept-Encoding';if(gzipOk){const compressed=gzipSync(body,{level:1});headers['Content-Encoding']='gzip';headers['Content-Length']=compressed.length;res.writeHead(status,headers);return res.end(compressed)}}
 headers['Content-Length']=Buffer.byteLength(body);res.writeHead(status,headers);res.end(body)
}
async function body(req,max=200000){if(req.headers['content-type']?.split(';')[0]!=='application/json')throw Error('Expected JSON');const chunks=[];let len=0;for await(const c of req){len+=c.length;if(len>max)throw Error('Request exceeds size limit');chunks.push(c)}return JSON.parse(Buffer.concat(chunks).toString('utf8'))}
export async function startServer(port=4174){
 if(!Number.isInteger(port)||port<0||port>65535)throw Error('Invalid port')
 const engine=await openEngine()
 const atlas=await openAtlasWorkspace(engine)
 const server=createServer(async(req,res)=>{try{
  const actual=server.address()?.port,allowed=['localhost:'+actual,'127.0.0.1:'+actual]
  if(!allowed.includes(req.headers.host)||(req.headers.origin&&req.headers.origin!=='http://'+req.headers.host))return send(res,403,{error:'Local origin required'})
  const path=new URL(req.url,'http://'+req.headers.host).pathname
  if(req.method==='GET'&&Object.hasOwn(staticFiles,path)){const [f,type]=staticFiles[path];return send(res,200,await readFile(join(here,'public',f)),type)}
  if(req.method==='GET'&&path==='/api/info')return send(res,200,{version:'0.1.0',engine:lock.commit,tileSize:32,maxCells:24,maxAtlasCells:64})
  if(req.method==='GET'&&path==='/api/example'){const recipe=await engine.example();recipe.elevation.artRevision=4;recipe.pathArt='natural';recipe.materialArt='landscape';return send(res,200,await engine.render(recipe))}
  if(req.method==='GET'&&path==='/api/atlas/example')return send(res,200,await atlas.example())
  if(req.method==='POST'){const o=await body(req,path.startsWith('/api/atlas/')?1000000:200000);let result
   if(path==='/api/new')result=await engine.render(blankRecipe(o.width,o.height,o.seed))
   else if(path==='/api/render')result=await engine.render(o.recipe)
   else if(path==='/api/world/export')result=await engine.exportWorld(o.recipe,o.target)
   else if(path==='/api/stroke')result=await engine.stroke(o.recipe,o.stroke,o.mode)
   else if(path==='/api/atlas/preview')result=await atlas.preview(o.document)
   else if(path==='/api/atlas/stroke')result=await atlas.stroke(o.document,o.stroke)
   else if(path==='/api/atlas/export')result=await atlas.exportTiles(o.document)
   else if(path==='/api/atlas/bank')result=await atlas.bank(o.document,o.bank)
   else return send(res,404,{error:'Not found'})
   return send(res,200,result)}
  return send(res,404,{error:'Not found'})
 }catch(e){return send(res,400,{error:e.message})}})
 try{await new Promise((ok,fail)=>{server.once('error',fail);server.listen(port,'127.0.0.1',ok)})}catch(e){engine.close();throw e}
 return {server,baseURL:'http://127.0.0.1:'+server.address().port,close:()=>new Promise((ok,fail)=>server.close(e=>{engine.close();e?fail(e):ok()}))}
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){const app=await startServer(Number(process.env.PORT??4174));console.log('Terrain Studio: '+app.baseURL+' (SpriteForge '+lock.commit.slice(0,7)+')');for(const s of ['SIGINT','SIGTERM'])process.once(s,()=>app.close().then(()=>process.exit(0)))}
