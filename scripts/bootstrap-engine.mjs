import {readFileSync,existsSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
const root=dirname(dirname(fileURLToPath(import.meta.url))),target=join(root,'.engine')
const {repository,commit}=JSON.parse(readFileSync(join(root,'engine-lock.json'),'utf8'))
const run=(cmd,args,cwd=root)=>execFileSync(cmd,args,{cwd,stdio:'inherit'})
if(!existsSync(target)){run('git',['clone','--no-checkout',repository,target]);run('git',['checkout','--detach',commit],target)}
else if(execFileSync('git',['rev-parse','HEAD'],{cwd:target,encoding:'utf8'}).trim()!==commit)throw Error('Preserve or move existing .engine before installing pinned revision.')
if(process.env.npm_execpath)run(process.execPath,[process.env.npm_execpath,'ci'],target)
else if(process.platform==='win32')run('cmd.exe',['/d','/s','/c','npm ci'],target)
else run('npm',['ci'],target)
console.log('Pinned engine ready. Run npm start.')
