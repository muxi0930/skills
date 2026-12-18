import * as T from './three.js';
const {OrbitControls,GLTFLoader,RoomEnvironment}=T;
const $=s=>document.querySelector(s), canvas=$('canvas'), area=$('main'), loader=new GLTFLoader();
let model, renderer, camera, controls, scene, plane, ao, raf=0;
const modes=[...document.querySelectorAll('#modes button')];
let mode='material';
const clay=new T.MeshStandardMaterial({
  color:0xb7bbc1,roughness:.91,metalness:0,
  polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1
});
const depth=new T.MeshBasicMaterial({
  colorWrite:false,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1
});
const wire=new T.MeshBasicMaterial({
  wireframe:true,color:0x1d4874,toneMapped:false,transparent:true,opacity:.76,depthWrite:false
});
const xray=wire.clone();
xray.depthTest=false;
xray.opacity=.26;
const overlay=new T.MeshBasicMaterial({
  wireframe:true,color:0x182738,toneMapped:false,transparent:true,opacity:.43,depthWrite:false
});
const originals=new WeakMap();
function renderPreview(){
  if(!model || mode==='material'){renderer.render(scene,camera);return}
  const root=isolated?focusMeshes:model;
  function useMaterial(material){
    root.traverseVisible(o=>{if(o.isMesh)o.material=material??originals.get(o)});
  }
  const originalLighting=scene.environmentIntensity;
  try{
    if(mode==='xray'){
      useMaterial(xray);
      renderer.render(root,camera);
      return;
    }
    if(mode==='wire'){
      // Prime the depth buffer so only visible triangle edges appear.
      useMaterial(depth);
      renderer.render(root,camera);
    }else{
      scene.environmentIntensity=.12;
      useMaterial(clay);
      renderer.render(scene,camera);
    }
    if(mode!=='clay'){
      renderer.autoClear=false;
      useMaterial(mode==='wire'?wire:overlay);
      renderer.render(root,camera);
    }
  }finally{
    scene.environmentIntensity=originalLighting;
    renderer.autoClear=true;
    useMaterial(null);
  }
}
// Composite the selected placement separately. Shared GLB materials stay untouched.
const wash=new T.Mesh(new T.PlaneGeometry(2,2),new T.MeshBasicMaterial({
  color:0xf1f5fa,transparent:true,opacity:.53,depthWrite:false,depthTest:false,toneMapped:false
}));
const screenCamera=new T.Camera(),focusScene=new T.Scene(),focusMeshes=new T.Group();
const keyLight=new T.DirectionalLight(0xffffff,2.2);
keyLight.position.set(4,7,-4);
focusScene.add(focusMeshes,keyLight,new T.HemisphereLight(0xffffff,0xffdfbb,1.42));
const orange=new T.MeshStandardMaterial({
  color:0xff8114,emissive:0x812900,roughness:.78,toneMapped:false,depthWrite:false,
  polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2
});
const behind=new T.MeshBasicMaterial({
  color:0xff7a14,transparent:true,opacity:.24,depthWrite:false,depthFunc:T.GreaterDepth,toneMapped:false
});
const orangeLines=new T.MeshBasicMaterial({wireframe:true,color:0xf56704,depthWrite:false,toneMapped:false});
const xrayLines=orangeLines.clone();
xrayLines.depthTest=false;
const darkLines=new T.MeshBasicMaterial({wireframe:true,color:0x923509,depthWrite:false,toneMapped:false});
function drawSelection(){
  renderer.autoClear=false;
  try{
    renderer.render(wash,screenCamera);
    if(mode==='xray'){
      focusScene.overrideMaterial=xrayLines;
      renderer.render(focusScene,camera);
      return;
    }
    // A faint silhouette locates internal parts selected from the ranking.
    behind.wireframe=mode==='wire';
    focusScene.overrideMaterial=behind;
    renderer.render(focusScene,camera);
    focusScene.overrideMaterial=mode==='wire'?orangeLines:orange;
    renderer.render(focusScene,camera);
    if(mode==='overlay'){
      focusScene.overrideMaterial=darkLines;
      renderer.render(focusScene,camera);
    }
  }finally{renderer.autoClear=true}
}
const clipToggle=$('#clipToggle'),clipPanel=$('#clips'),clipRows=$('#clipRows'),clipReset=$('#clipReset');
const clipAll=$('#clipAll'),clipSync=$('#clipSync');
let mixer=null,actions=[],paused=false,lastTick=null;
function showClips(open){
  if(open)showRanking(false);
  clipPanel.hidden=!open;
  clipToggle.setAttribute('aria-expanded',String(open));
}
clipToggle.onclick=()=>showClips(clipPanel.hidden);
const chosenClips=()=>[...clipRows.children].filter(row=>row.check?.checked).map(row=>row.clip);
const currentClips=clips=>actions.length===clips.length && actions.every((a,i)=>a.getClip()===clips[i]);
const running=()=>actions.some(a=>a.isRunning());
function updateClipButtons(){
  const chosen=chosenClips(),count=chosen.length;
  const label=!running()?'重播':paused?'继续':'暂停';
  clipReset.disabled=!actions.length;
  clipAll.checked=count>0 && count===clipRows.childElementCount;
  clipAll.indeterminate=count>0 && !clipAll.checked;
  clipSync.disabled=!count;
  const command=count && currentClips(chosen)?label:'播放';
  clipSync.textContent=count>1?'同步'+command+' ('+count+')':command+'所选';
  for(const row of clipRows.children){
    const grouped=row.check?.checked && count>1;
    const active=currentClips(grouped?chosen:[row.clip]);
    row.button.setAttribute('aria-pressed',String(active));
    row.button.lastChild.textContent=active?label:grouped?'同步播放':'播放';
  }
}
function resetClip(){
  mixer?.stopAllAction();
  actions=[];
  paused=false;
  lastTick=null;
  updateClipButtons();
  draw();
}
clipReset.onclick=resetClip;
clipAll.onchange=()=>{
  for(const row of clipRows.children)row.check.checked=clipAll.checked;
  updateClipButtons();
};
clipSync.onclick=()=>toggleClips(chosenClips());
function toggleClips(clips){
  if(currentClips(clips) && running()){
    paused=!paused;
  }else{
    mixer.stopAllAction();
    paused=false;
    actions=clips.map(clip=>{
      const action=mixer.clipAction(clip).reset().setLoop(T.LoopOnce,1);
      action.clampWhenFinished=true;
      return action.play();
    });
  }
  lastTick=null;
  updateClipButtons();
  draw();
}
function setClips(root,clips=[]){
  if(mixer){
    mixer.stopAllAction();
    mixer.uncacheRoot(mixer.getRoot());
    mixer=lastTick=null;
    actions=[];
    paused=false;
  }
  showClips(false);
  clipRows.replaceChildren();
  clipToggle.hidden=!clips.length;
  $('#clipBatch').hidden=clips.length<2;
  if(!clips.length)return;
  $('#clipCount').textContent=clips.length;
  mixer=new T.AnimationMixer(root);
  clips.forEach((clip,i)=>{
    const row=document.createElement('div'),name=document.createElement('span'),duration=document.createElement('small');
    name.textContent=row.title=clip.name || '动画 '+(i+1);
    duration.textContent=clip.duration.toFixed(2)+' s';
    row.clip=clip;
    if(clips.length>1){
      const label=document.createElement('label');
      row.check=document.createElement('input');
      row.check.type='checkbox';
      row.check.setAttribute('aria-label','选择 '+row.title);
      row.check.onchange=updateClipButtons;
      label.append(row.check);
      row.append(label);
    }
    row.button=document.createElement('button');
    row.button.append(name,duration,document.createElement('b'));
    row.button.onclick=()=>toggleClips(row.check?.checked?chosenClips():[clip]);
    row.append(row.button);
    clipRows.append(row);
  });
  updateClipButtons();
}
const draw=()=>{if(!raf)raf=requestAnimationFrame(now=>{
  raf=0;
  // One mixer clock starts all clips together. Shorter clips hold their last pose.
  if(!paused && running()){
    mixer.update(lastTick===null?0:(now-lastTick)/1000);
    lastTick=now;
    if(running())draw();
    else updateClipButtons();
  }
  if(picked)syncSelection();
  renderPreview();
  if(picked && !isolated)drawSelection();
})};
function setMode(button){
  mode=button.dataset.mode;
  for(const b of modes)b.setAttribute('aria-pressed',String(b===button));
  draw();
}
for(const button of modes)button.onclick=()=>setMode(button);
addEventListener('keydown',event=>{
  if(event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.repeat)return;
  if(event.key==='Escape'){pick(null);showRanking(false);showClips(false);return}
  if(/^[1-5]$/.test(event.key))setMode(modes[Number(event.key)-1]);
});
function fit(reset=true){
 if(!area.clientHeight || !area.clientWidth)return;
 const a=area.clientWidth/area.clientHeight;
 const d=Math.max(11.8,14.8/a);
 camera.aspect=a;camera.updateProjectionMatrix();
 renderer.setSize(area.clientWidth,area.clientHeight,false);
 if(reset){
   controls.target.set(0,0,0);
   camera.position.copy(controls.target).addScaledVector(new T.Vector3(.75,.445,-.85).normalize(),d);
 }else{
   camera.position.sub(controls.target).multiplyScalar(2*d/controls.maxDistance).add(controls.target);
 }
 controls.maxDistance=d*2;controls.update();draw()
}
function setDarkRoom(dark){
  document.body.classList.toggle('dark',dark);
  $('#darkRoom').setAttribute('aria-pressed',String(dark));
  $('#darkRoom').title=dark?'切换到亮房':'切换到暗房';
  // Keep the studio lighting, exposure and model materials identical in both rooms.
  wire.color.setHex(dark?0x9fcaff:0x1d4874);
  xray.color.copy(wire.color);
  wash.material.color.setHex(dark?0x0b1019:0xf1f5fa);
  plane.material.color.setHex(dark?0x000000:0x1b2741);
  plane.material.opacity=dark?.44:.18;
  ao.material.color.setHex(dark?0x000000:0xffffff);
  draw();
}
function init(){
 renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true});
 renderer.setPixelRatio(Math.min(devicePixelRatio,2));
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;
 scene=new T.Scene();camera=new T.PerspectiveCamera(32,1,.04,180);
 controls=new OrbitControls(camera,canvas);
 // Move OrbitControls' default screen-space pan from the right to the middle button.
 controls.mouseButtons.MIDDLE=controls.mouseButtons.RIGHT;
 controls.mouseButtons.RIGHT=null;
 controls.minDistance=.18;controls.maxPolarAngle=Math.PI;
 controls.addEventListener('change',draw);
 const pm=new T.PMREMGenerator(renderer),room=new RoomEnvironment();
 scene.environment=pm.fromScene(room,.04).texture;scene.environmentIntensity=.94;room.dispose();pm.dispose();
 const sun=new T.DirectionalLight(0xfff4e9,2.2);sun.position.set(4,9,-4);
 sun.castShadow=true;sun.shadow.mapSize.set(1536,1536);
 Object.assign(sun.shadow.camera,{left:-5,right:5,bottom:-5,top:5,near:1,far:24});sun.shadow.camera.updateProjectionMatrix();
 sun.shadow.normalBias=.015;sun.shadow.bias=-.00025;sun.shadow.radius=3;
 const rim=new T.DirectionalLight(0xe1edff,2.05);rim.position.set(-4,4,4);
 scene.add(sun,rim,new T.HemisphereLight(0xf3fbff,0xb9c8e2,.73));
 plane=new T.Mesh(new T.PlaneGeometry(40,40),new T.ShadowMaterial({opacity:.18,color:0x1b2741}));
 plane.rotation.x=-Math.PI/2;plane.receiveShadow=true;plane.position.y=-.005;scene.add(plane);
 const tex=document.createElement('canvas');tex.width=tex.height=256;
 const ctx=tex.getContext('2d'),rad=ctx.createRadialGradient(128,128,0,128,128,128);
 rad.addColorStop(0,'rgba(18,29,46,.55)');rad.addColorStop(.56,'rgba(26,36,55,.29)');rad.addColorStop(1,'rgba(33,48,67,0)');ctx.fillStyle=rad;ctx.fillRect(0,0,256,256);
 ao=new T.Mesh(new T.PlaneGeometry(6.3,8.1),new T.MeshBasicMaterial({map:new T.CanvasTexture(tex),transparent:true,depthWrite:false,toneMapped:false}));
 ao.rotation.x=-Math.PI/2;scene.add(ao);ao.visible=false;
 let dark=false;
 try{dark=localStorage.getItem('sculta.darkRoom')==='true'}catch{}
 setDarkRoom(dark);
 $('#darkRoom').onclick=()=>{
   dark=!dark;
   setDarkRoom(dark);
   try{localStorage.setItem('sculta.darkRoom',String(dark))}catch{}
 };
 $('#reset').onclick=()=>fit();new ResizeObserver(()=>fit(false)).observe(area);fit()
}

function live(text,good=true){$('#live span').textContent=text;$('#live i').style.background=good?'#1cb078':'#df9323'}

function dispose(obj){
 const materials=new Set(),meshes=new Set();
 obj.traverse(n=>{if(n.isMesh){materials.add(n.material);meshes.add(n.geometry)}});
 for(const x of [...materials,...meshes])x.dispose()
}

let session,items=[],selected=0,focusId,events,loading='',displayed='',problem='',stats=null,attempt=0;
const colors=['#4fa2f3','#ff9753','#57c699','#ae91fb','#f0c347'];
function note(message,warning=false){
  $('#error').textContent=message;
  $('#error').classList.toggle('warning',warning);
}
function status(){
  const {name,source,step,time}=items[selected];
  const error=problem || (step?.state==='failed' ? step.detail : '');
  const changed=displayed!==session+'/'+selected+'?v='+time;
  let state=step?.state, label=step?.label;
  if(!label)label=source?'检查模型几何':'预览模型';
  if(!state || state==='done') {
    if(loading && source)state='running';
    else if(source && !changed) state='passed';
    else if(!state)state=time?'unknown':'waiting';
  }
  if(error)state='failed';
  const labels={passed:'严格检查通过',warning:'检查有提示',failed:'检查失败',working:'处理中',
    running:'检查中',unknown:'未检查',waiting:'等待文件',done:'步骤完成'};
  if(problem && !source)labels.failed='加载失败';
  const badge=$('#check');
  badge.textContent=labels[state];badge.dataset.state=state;
  badge.title=step?.detail||'';
  $('#step').textContent=label;$('#step').title=label;
  const text=[name];
  if(stats){
    text.push(stats.triangles.toLocaleString('zh-CN')+' 三角面',stats.count.toLocaleString('zh-CN')+' 个零件');
    if(changed)text.push('上次预览');
    else text.push(new Date(time).toLocaleTimeString('zh-CN',{hour12:false})+' 更新');
  }
  $('#status').textContent=text.join(' · ');
  if(error)note(error,true);
  else if(state==='warning')note(step.detail,true);
  else if(!time)note(model?'等待新文件，保留上次预览':'等待保存 '+name+' …',!!model);
  else note(!model?'正在加载模型…':'');
}
function select(i) {
  if(selected!==i){
    attempt++;loading='';problem='';displayed='';refreshParts(null);
    if(model){setClips();scene.remove(model);dispose(model);model=null;ao.visible=false;draw()}
  }
  selected=i;
  for(const [j,b] of [...$('nav').children].entries()) b.setAttribute('aria-pressed',String(i===j));
  $('nav').children[i]?.scrollIntoView({block:'nearest',inline:'nearest'});
  document.title=items[i].name+' · Sculta';
  loadCurrent()
}
function update(list) {
  const {focus}=list;
  const newStep=focus && focus.id!==focusId;
  focusId=focus?.id;
  if(session!==list.session){
    session=list.session;items=list.items;selected=-1;
    $('nav').replaceChildren();
    items.forEach(({name},index)=>{
      const button=document.createElement('button'), dot=document.createElement('i'), label=document.createElement('span');
      dot.style.setProperty('--c',colors[index%colors.length]);label.textContent=name;button.title=name;
      button.append(dot,label);button.onclick=()=>select(index);
      $('nav').append(button);
    });
    select(focus?.index??0);fit();return
  }
  const changed=list.items.map((f,i)=>i).filter(i=>list.items[i].time && list.items[i].time!==items[i]?.time);
  items=list.items;
  if(newStep) return select(focus.index);
  // Manual selection persists until another step. Old jobs finishing cannot take focus.
  const active=items[focus?.index]?.step;
  const unreported=changed.filter(i=>!items[i].step);
  if(!['working','running'].includes(active?.state) && unreported.length && !changed.includes(selected)){
    return select(unreported.sort((a,b)=>items[b].time-items[a].time)[0]);
  }
  loadCurrent()
}
// Each visible placement is independently selectable, even with a shared mesh.
function indexParts(root,parser){
  const parts=[],hits=new Map(),owners=new Map(),shared=new Map();
  let triangles=0;
  root.traverseVisible(o=>{
    if(!o.isMesh)return;
    originals.set(o,o.material);
    o.castShadow=true;o.receiveShadow=true;
    const ref=parser.associations.get(o)?.meshes;
    // GLTFLoader groups the primitives of a multi-material mesh under one node.
    const owner=ref!=null && o.parent.isGroup && parser.associations.get(o.parent)?.meshes===ref ? o.parent : o;
    const copies=o.isInstancedMesh?o.count:1;
    if(!owners.has(owner)){
      const name=owner.userData.name || owner.name || '零件 '+(parts.length+1);
      const path=[];
      for(let p=owner.parent;p && p!==root;p=p.parent){
        if(p.userData.name || p.name)path.unshift(p.userData.name || p.name);
      }
      const key=ref??o.geometry;
      if(!shared.has(key))shared.set(key,{count:0,triangles:0});
      const group=shared.get(key);
      const placements=Array.from({length:copies},(_,i)=>{
        const part={name:copies>1?name+' #'+(i+1):name,path:path.join(' / '),instance:i,meshes:[],triangles:0,group};
        group.count++;parts.push(part);
        return part;
      });
      owners.set(owner,placements);
    }
    const placements=owners.get(owner);
    hits.set(o,placements);
    const n=Math.floor((o.geometry.index?.count??o.geometry.attributes.position.count)/3);
    for(const part of placements){
      part.meshes.push(o);part.triangles+=n;part.group.triangles+=n;triangles+=n;
    }
  });
  if(!parts.length)throw Error('模型中没有可显示的网格');
  parts.sort((a,b)=>b.triangles-a.triangles);
  return {parts,hits,triangles,count:parts.length};
}

let picked=null,press=null,isolated=false;
const isolate=$('#isolate');
function setIsolation(on){
  isolated=on && !!picked;
  isolate.hidden=!picked;
  $('#hint').hidden=!!picked;
  isolate.textContent=isolated?'显示全部':'隐藏其他';
  isolate.setAttribute('aria-pressed',String(isolated));
  if(model)model.visible=!isolated;
  ao.visible=!!model && !isolated;
  plane.visible=!isolated;
  // Reuse the selected placement in the lit scene, including single instances.
  const parent=isolated?scene:focusScene;
  if(focusMeshes.parent!==parent)parent.add(focusMeshes);
  for(const mesh of focusMeshes.children)mesh.material=isolated?originals.get(mesh):orange;
  draw();
}
isolate.onclick=()=>setIsolation(!isolated);
const picker=new T.Raycaster();
const rank=$('#ranking'),toggle=$('#rankToggle'),rows=$('#rankRows');
const fmt=n=>n.toLocaleString('zh-CN');
function share(n){
  const pct=stats.triangles?100*n/stats.triangles:0;
  return pct>0 && pct<.01?'<0.01%':pct.toFixed(2)+'%';
}
function markRow(){
  const old=rows.querySelector('[aria-pressed=true]');
  if(old)old.setAttribute('aria-pressed','false');
  if(!picked || rank.hidden)return;
  const row=rows.children[stats.parts.indexOf(picked)];
  row.setAttribute('aria-pressed','true');
  if(row.offsetTop<rank.scrollTop+$('#rankHead').offsetHeight || row.offsetTop+row.offsetHeight>rank.scrollTop+rank.clientHeight){
    rank.scrollTop=row.offsetTop-rank.clientHeight/2;
  }
}
function makeRanking(){
  if(!stats || rows.childElementCount)return;
  const list=document.createDocumentFragment();
  for(const [i,part] of stats.parts.entries()){
    const row=document.createElement('button');
    row.className='rankRow';row.title=[part.path,part.name].filter(Boolean).join(' / ');
    row.setAttribute('aria-pressed','false');
    for(const label of [i+1,part.name,fmt(part.triangles),share(part.triangles)]){
      const cell=document.createElement('span');cell.textContent=label;row.append(cell);
    }
    row.onclick=()=>{
      pick(part);
      if(innerWidth<840)showRanking(false);
    };
    list.append(row);
  }
  rows.append(list);
}
function showRanking(open){
  if(open)showClips(false);
  rank.hidden=!open;toggle.setAttribute('aria-expanded',String(open));
  if(open){makeRanking();markRow()}
}
toggle.onclick=()=>showRanking(rank.hidden);
$('#clearPart').onclick=()=>pick(null);
function refreshParts(next){
  const keep=picked;
  stats=next;press=null;rows.replaceChildren();rank.scrollTop=0;
  toggle.disabled=!stats;
  if(!rank.hidden)makeRanking();
  const match=keep && stats?.parts.find(p=>p.name===keep.name && p.path===keep.path);
  pick(match??null);
}
// Highlights and isolated parts use copies outside the animated hierarchy.
function syncSelection(){
  picked.meshes.forEach((source,i)=>{
    const copy=focusMeshes.children[i];
    source.updateWorldMatrix(true,false);
    if(source.isInstancedMesh){
      source.getMatrixAt(picked.instance,copy.matrix);
      copy.matrix.premultiply(source.matrixWorld);
    }else copy.matrix.copy(source.matrixWorld);
    copy.matrixWorldNeedsUpdate=true;
  });
}
function pick(part){
  picked=part;$('#partInfo').hidden=!part;
  focusMeshes.clear();
  if(part){
    $('#partName').textContent=part.name;
    $('#partPath').textContent=part.path || '根节点';
    $('#partFigures').textContent=fmt(part.triangles)+' 三角面 · 占整体 '+share(part.triangles);
    const g=part.group;
    $('#partShared').textContent=g.count>1?'同网格 '+fmt(g.count)+' 个 · 合计 '+fmt(g.triangles)+' 面（'+share(g.triangles)+'）':'';
    for(const source of part.meshes){
      const copy=source.isSkinnedMesh?source.clone(false):new T.Mesh(source.geometry,orange);
      if(source.morphTargetInfluences)copy.morphTargetInfluences=source.morphTargetInfluences;
      originals.set(copy,originals.get(source));
      copy.matrixAutoUpdate=false;
      focusMeshes.add(copy);
    }
  }
  markRow();setIsolation(isolated);
}
canvas.addEventListener('pointerdown',e=>{
  if(e.button===1)e.preventDefault();
  press=e.isPrimary && e.button===0?{x:e.clientX,y:e.clientY,id:e.pointerId}:null;
});
canvas.addEventListener('pointermove',e=>{
  if(press && Math.hypot(e.clientX-press.x,e.clientY-press.y)>5)press=null;
});
canvas.addEventListener('pointercancel',()=>{press=null});
canvas.addEventListener('pointerup',e=>{
  const down=press;press=null;
  if(!stats || !down || down.id!==e.pointerId || Math.hypot(e.clientX-down.x,e.clientY-down.y)>5)return;
  const box=canvas.getBoundingClientRect();
  picker.setFromCamera({x:2*(e.clientX-box.left)/box.width-1,y:1-2*(e.clientY-box.top)/box.height},camera);
  if(isolated){
    if(!picker.intersectObjects(focusMeshes.children,false).length)pick(null);
    return;
  }
  const hit=picker.intersectObjects([...stats.hits.keys()],false)[0];
  pick(hit?stats.hits.get(hit.object)[hit.instanceId??0]:null);
});

function replace({scene:root,parser,animations}){
  const box=new T.Box3().setFromObject(root,true), size=box.getSize(new T.Vector3()), center=box.getCenter(new T.Vector3());
  const scale=5.3/size.length();
  if(!Number.isFinite(scale)||scale<=0)throw Error('无法读取模型尺寸');
  const next=indexParts(root,parser);
  setClips(root,animations);
  if(model){scene.remove(model);dispose(model)}
  model=new T.Group();model.add(root);model.scale.setScalar(scale);model.position.copy(center).multiplyScalar(-scale);
  scene.add(model);
  plane.position.y=-scale*size.y/2-.005;ao.position.y=plane.position.y+.003;ao.visible=true;
  ao.scale.set(Math.max(.8,size.x*scale)*1.7/6.3,Math.max(.8,size.z*scale)*1.5/8.1,1);
  refreshParts(next);
}
async function loadCurrent(){
  const {time}=items[selected],key=session+'/'+selected+'?v='+time;
  if(!time){attempt++;problem='';loading='';status();return}
  if(key===displayed || key===loading){status();return}
  const stamp=++attempt;
  loading=key;problem='';status();
  try{
    const response=await fetch('/model/'+key);
    if(!response.ok)throw Error(await response.text());
    const gltf=await loader.parseAsync(await response.arrayBuffer(),'');
    if(stamp!==attempt){dispose(gltf.scene);return}
    replace(gltf);displayed=key;
  }catch(e){
    if(stamp!==attempt)return;
    problem=e.message.slice(0,350);
  }
  loading='';status();
}
function connect(){
  lastTick=null;
  events?.close();
  if(document.hidden)return;
  events=new EventSource('/events');
  events.onmessage=e=>{live('自动同步');update(JSON.parse(e.data))};
  events.onerror=()=>live('等待重连',false);
}
if(!canvas.getContext('webgl2',{alpha:true,antialias:true})){
  live('无法渲染',false);note('请使用支持 WebGL 2 的浏览器打开预览页。');
}else{
  init();connect();document.addEventListener('visibilitychange',connect)
}
