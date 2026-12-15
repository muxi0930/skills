// Report a modeling step, or run Sculta and relay its machine-readable result.
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';

const [file, label, action, ...args] = process.argv.slice(2);
const statuses = {'--done':'done','--passed':'passed','--failed':'failed'};
const command = ['eval','lint','draw','render'].includes(action);
if (!file || !label?.trim() || (action && !command && !Object.hasOwn(statuses,action))) {
  console.error('node run.mjs "预览文件" "当前步骤" [eval|lint|render|draw ... | --done | --passed | --failed "原因"]');
  process.exit(2);
}
const id=randomUUID();
let context;
async function notify(state, detail='', finish=false) {
  try {
    if (!context) {
      const manifest = join(tmpdir(),'sculta-live-'+process.getuid(),'targets.json');
      const {session,paths,token}=JSON.parse(readFileSync(manifest,'utf8'));
      const index=paths.indexOf(resolve(file));
      if(index<0 || !token) throw Error('请先用 preview.mjs 注册此预览文件');
      context={session,index,token};
    }
    const {session,index,token}=context;
    const res=await fetch('http://127.0.0.1:43177/step',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(1500),
      headers:{'X-Sculta-Token':token,'Content-Type':'application/json'},
      body:JSON.stringify({session,index,id,label:label.trim().slice(0,120),state,detail:detail.slice(0,350),finish})
    });
    if(!res.ok) throw Error('预览会话已改变或服务未就绪');
    return true;
  } catch(e) {
    console.error('Sculta 预览未同步 · '+e.message);
    return false;
  }
}
async function execute() {
  const connected=await notify('running');
  // Keep stdout usable by generators and preserve Sculta's exit status.
  const child=spawn('sculta',[action,'--json','--scene',...args,'--strict'],{stdio:['inherit','pipe','pipe']});
  let out='', err='';
  child.stdout.setEncoding('utf8').on('data',chunk=>{out+=chunk;process.stdout.write(chunk)});
  child.stderr.setEncoding('utf8').on('data',chunk=>{err+=chunk;process.stderr.write(chunk)});
  child.on('error',e=>{err=e.message; console.error(err)});
  const code=await new Promise(resolve=>child.once('close',resolve));
  let result;
  try { result=JSON.parse(out); } catch {}
  const lint=action==='lint'?result:result?.lint;
  const warnings=(result?.warnings?.length || 0)+(lint?.findings?.length || 0);
  let state='passed', detail='';
  if(code!==0 || result?.ok===false || !result){
    state='failed'; detail=result?.error || err.trim() || '未获得有效的 Sculta 检查结果';
  }else if(warnings || lint?.clean===false){
    state='warning';
    detail=[...(result.warnings??[]),...(lint?.findings??[]).map(f=>[f.part,f.message].filter(Boolean).join(' · '))].join(' / ') || lint?.text || '请查看检查输出';
    detail=(warnings?warnings+' 项提示 · ':'')+detail;
  }
  if(connected)await notify(state,detail,true);
  process.exitCode=code>0?code:state==='failed'?1:0;
}
if(command) await execute();
else if(!await notify(statuses[action] || 'working',args.join(' '))) process.exitCode=1;
