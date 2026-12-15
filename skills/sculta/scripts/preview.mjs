// Local Sculta viewer. Run once per modeling task, from any project directory.
import { createServer } from 'node:http';
import { execFile, fork } from 'node:child_process';
import { readFileSync, statSync, writeFileSync, mkdirSync, renameSync } from 'node:fs';
import { readFile, unlink } from 'node:fs/promises';
import { dirname, basename, extname, resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { promisify } from 'node:util';

const here = fileURLToPath(import.meta.url);
const port = 43177, host = '127.0.0.1:' + port, url = 'http://' + host + '/';
const dir = join(tmpdir(), 'sculta-live-' + process.getuid());
const manifest = join(dir, 'targets.json');
const run = promisify(execFile);
const args = process.argv.slice(2);
const marker = 'sculta-live-preview-v1';
mkdirSync(dir, {recursive: true, mode: 0o700});

// Only the local CLI selects files. HTTP never accepts paths or modeling commands.
async function refresh() {
  try {
    const r = await fetch(url + 'ready', {signal: AbortSignal.timeout(1800),redirect:'error'});
    if (r.headers.get('x-preview') === marker) return await r.json();
  } catch (e) {
    if (e.cause?.code === 'ECONNREFUSED') return null;
    throw e;
  }
  throw Error('预览端口 43177 正被其他服务使用。');
}
async function launch() {
  const stop = args.includes('--stop');
  const paths = [...new Set(args.filter(a => !['--stop','--no-open'].includes(a)).map(a => resolve(a)))];
  if (!stop && (!paths.length || paths.some(p => !/\.(glb|sculta)$/i.test(p)))) {
    throw Error('用法  node preview.mjs [--no-open] "model.sculta" ["other.glb" …]  或  node preview.mjs --stop');
  }
  const existing = await refresh();
  if (stop && !existing) { console.log('预览服务未运行'); return; }
  const temp = manifest + '.' + randomUUID();
  writeFileSync(temp, JSON.stringify({session:randomUUID(), token:randomUUID(), paths:stop?[]:paths}), {mode:0o600});
  renameSync(temp,manifest);
  if (!existing) {
    await new Promise((ok,fail)=>{
      const child = fork(here, ['--serve'], {detached:true, cwd:dirname(here), stdio:['ignore','ignore','ignore','ipc']});
      child.once('error', fail);
      child.once('exit', code=>fail(Error('预览进程退出 '+code)));
      child.once('message', message=>{
        child.disconnect(); child.unref();
        if (message.error) fail(Error(message.error)); else ok();
      });
    });
  }
  const state = await refresh();
  if (stop) {console.log('预览服务已停止');return;}
  if (!state) throw Error('未能连接预览服务');
  console.log(url, existing?'已复用':'已启动', paths.map(p=>basename(p)).join(' / '));
  if (!args.includes('--no-open') && !state.visible) {
    try {await run(process.platform === 'darwin' ? 'open':'xdg-open', [url]);}
    catch {console.log('请在浏览器中打开 '+url);}
  }
}

async function compile(path) {
  if (/\.glb$/i.test(path)) return readFile(path);
  const temp = join(dir, randomUUID()+'.glb');
  try {
    await run('sculta',['eval','--strict','--scene','--out',temp,path],
      {cwd:dirname(path),timeout:60000,maxBuffer:16*1024*1024});
    return await readFile(temp);
  } catch (e) {
    throw Error(e.code==='ENOENT'?'未找到 sculta 命令':(e.stderr || e.stdout || e.message).trim().slice(0,350));
  } finally {
    await unlink(temp).catch(()=>{});
  }
}
function serve() {
  const ui = new Map(['index.html','viewer.js','three.js'].map(f=>[
    f==='index.html'?'/':'/'+f,readFileSync(join(dirname(here),'preview',f))]));
  let session, token, items=[], focus=null, lastSnapshot='';
  const clients=new Set();
  const mtime=path=>{
    const st=statSync(path,{throwIfNoEntry:false});
    return st?.isFile()?st.mtimeMs:0;
  };
  function snapshot(){
    return {session,focus,items:items.map(({name,path,step})=>{
      const time=mtime(path);
      // A completed check describes one particular file revision.
      return {name,time,source:/\.sculta$/i.test(path),
        step:step && (step.time===time || ['working','running'].includes(step.state)) ? step : null};
    })};
  }
  function broadcast(force=false) {
    if(!clients.size) return;
    const data=JSON.stringify(snapshot());
    if(!force && data===lastSnapshot)return;
    lastSnapshot=data;
    for(const client of clients)client.write('data: '+data+'\n\n');
  }
  // Poll only for file changes. Step changes are pushed immediately.
  setInterval(broadcast,1500).unref();
  async function receive(req) {
    let body='';
    req.setEncoding('utf8');
    for await(const chunk of req) {
      body+=chunk;
      if(body.length>4096)throw Error('步骤信息过长');
    }
    const event=JSON.parse(body);
    const {index,id,state,label,detail,finish}=event;
    const item=items[index];
    if(event.session!==session || !Number.isInteger(index) || !item) return false;
    if(finish && item.step?.id!==id) return true;
    if(!finish) focus={index,id};
    item.step={id,label,state,detail,time:mtime(item.path)};
    broadcast();
    return true;
  }
  const server=createServer(async(req,res)=>{
    const send=(code,mime,data)=>{
      res.writeHead(code, {'Content-Type':mime,'Cache-Control':'no-store','X-Preview':marker,
        'X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin',
        'Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self' blob: data:; frame-ancestors 'none'"});
      res.end(data);
    };
    const json=data=>send(200,'application/json',JSON.stringify(data));
    const error=(code,message)=>send(code,'text/plain; charset=utf-8',message);
    if (req.headers.host!==host) return error(403,'Forbidden');
    const route=req.url.split('?')[0];
    try {
      if (route==='/step' && req.method==='POST') {
        if(!token || req.headers['x-sculta-token']!==token) return error(403,'Forbidden');
        return await receive(req)?json({ok:true}):error(409,'Inactive target');
      }
      if (req.method!=='GET') return error(403,'Forbidden');
      if (ui.has(route)) return send(200,route==='/'?'text/html; charset=utf-8':'text/javascript; charset=utf-8',ui.get(route));
      if (route==='/ready') {
        const config=JSON.parse(readFileSync(manifest,'utf8'));
        if (config.session!==session) {
          session=config.session;token=config.token;focus=null;
          items=config.paths.map(path=>({path,name:basename(path,extname(path))}));
        }
        json({visible:clients.size>0});
        if(!items.length){
          for(const client of clients)client.end();
          server.close();
        }else broadcast();
        return;
      }
      if (route==='/state') return json(snapshot());
      if (route==='/events'){
        res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache','Cross-Origin-Resource-Policy':'same-origin'});
        clients.add(res);
        res.on('close',()=>clients.delete(res));
        broadcast(true);
        return;
      }
      const match=/^\/model\/([0-9a-f-]+)\/(\d+)$/.exec(route);
      const item=match && match[1]===session && items[Number(match[2])];
      if (!item) return error(404,'Not found');
      const time=statSync(item.path).mtimeMs;
      if (item.time!==time) {
        item.time=time;
        item.result=compile(item.path);
      }
      const data=await item.result;
      return send(200,'model/gltf-binary',data);
    } catch (e) {error(422,e.message);}
  });
  server.once('error',e=>{process.send?.({error:e.message})});
  server.listen(port,'127.0.0.1',()=>process.send?.({ready:true}));
}
if (args[0]==='--serve' && process.send) serve();
else launch().catch(e=>{console.error(e.message); process.exitCode=1;});

