'use strict';
let form=null,audioUrl='',busy=false;
const demoText='装配二区输送线A卡料，物料无法继续进入，已经影响后续工位。';
const drafts={advice:'处置建议',notice:'班组通知',summary:'交接摘要'};
function fresh(){
 if(audioUrl)URL.revokeObjectURL(audioUrl);audioUrl='';
 form={step:0,reporter:db.user,text:'',location:'',time:'',note:'',image:null,speech:null,threshold:db.threshold,query:'',route:null,assignee:'',status:'待处理',result:'',reviewed:false,reviewNote:''};
}
function reportPage(){
 if(!form)fresh();
 const s=form.step;
 const steps=['现场上报','分析分级','处置建议','路线与确认'];
 return heading('新建异常单',(!s?btn('载入案例','sample','book'):'')+btn('重新填写','restart','reset'))+
 `<div class="steps panel">${steps.map((n,i)=>`<button data-go="step:${i}" class="${i===s?'current':i<s?'done':''}" ${i>s?'disabled':''}><i>${i<s?icon('check',16):i+1}</i>${n}</button>`).join('')}</div>`+
 [entry,analysisPage,suggestPage,routePage][s]()+
 `<div class="flowFoot"><div class="muted">${icon('shield',16)} 教学演示 · 不连接生产设备</div><div class="actions">${s?btn('上一步','prev','back'):''}${btn(['确认描述并分析','检索依据并生成建议','确认版本并规划路线','提交前预览'][s],'forward','','primary')}</div></div>`;
}
function entry(){
 const d=form;
 return `<div class="grid2 reportGrid"><div class="stack">${panel('基本信息',`<div class="pad grid2">${field('上报人代号 *',input('reporter',d.reporter))}${field('发生时间',`<span class="eventTime">${input('time',d.time,'','datetime-local')}<span aria-hidden="true"></span></span>`)}${field('发生区域',input('location',d.location,'可从描述提取或手动输入').replace('<input','<input list="zones"')+'<datalist id="zones">'+opts(Object.keys(zones))+'</datalist>')}${field('备注',input('note',d.note,'选填'))}</div>`)}
 ${panel('现场描述',`<div class="stack pad"><div><div class="actions" id="recordArea">${recordingControls()}</div><div id="recordError" class="red" role="alert"></div></div><div id="recordDetails" ${capture?'hidden':''}><div class="stack">
 ${d.speech?`<div class="hint">${esc(d.speech.filename)} · ${d.speech.mode}${audioUrl?`<audio controls src="${audioUrl}"></audio>${d.speech.notice?esc(d.speech.notice)+'，请回放核对并补充最终确认文本。':d.speech.automatic?'已填入最终确认文本，请核对。':'请回放后手工转写。'}`:' · 仅演示转写结果，无原始音频'}</div>${d.speech.automatic?`<details><summary>查看原始转写</summary><p>${esc(d.speech.transcript)}</p></details>`:`${field('原始转写',area('transcript',d.speech.transcript,'请记录原话，包含位置和异常现象',2))}<div>${btn('复制到确认文本','copyTranscript')}</div>`}`:'<small>点击开始，再次点击停止，最长 3 分钟。录音文件仅在本页回放。</small>'}</div></div>
 ${field('最终确认文本 *',area('text',d.text,'例如，装配二区输送线A卡料，后续工位暂时无法供料。',4))}</div>`)}</div>
 ${panel('现场图片',`<div class="pad stack"><div class="line"><small>按文件名模拟分类，不分析画面。</small>${btn('选用测试图','gallery','image','link')}</div>
 <label class="drop">${d.image?`<img src="${d.image.src}" alt="现场图片预览">点击更换图片`:`${icon('image',38)}<b>点击上传现场图片</b><small>JPG、PNG、WebP · 大图自动等比压缩，不裁剪</small>`}<small id="photoStatus" role="status">${busy?'正在处理图片…':''}</small><input type="file" id="photo" ${busy?'disabled':''} hidden accept="image/jpeg,image/png,image/webp"></label>
 ${d.image?`<div class="line"><small>${esc(d.image.filename)} · ${esc(d.image.info)}</small>${btn('移除','removeImage','','link')}</div>
 <div class="actions">${btn('放大查看存档图','inspectPhoto','image','link')}${originalPhotos.has(d.image)?btn('查看原图','inspectPhoto:original','','link')+'<small>仅保存压缩图，请保留原文件。</small>':''}</div>`:'<p class="muted">未上传图片，可仅凭文字继续。</p>'}
 <label class="line">复核阈值 <input type="range" id="score" min="30" max="90" value="${d.threshold}"><strong id="scoreVal">${d.threshold}%</strong></label>
 <div id="vision">${vision()}</div></div>`,'<span class="tag p1">模拟识别</span>')}</div>`;
}
const demoPhotos=["01-加工中心停机.png","02-机械臂停机.png","03-输送线纸箱卡料.png","04-料斗瓶坯堵塞.png","05-液压站油管泄漏.png","06-仓库颗粒洒落.png","07-托盘占用通道.png","08-周转车占用通道.png","09-质检工件划痕.png","10-外包装破损.png"];
const demoPath=name=>'现场测试图片/'+name;
actions.gallery=()=>{
 if(busy)return toast('正在读取图片，请稍候');
 syncForm();
 const choices=demoPhotos.map((name,i)=>{
  const v=predict(name,form.threshold);
  return `<button type="button" data-go="usePhoto:${i}"><img src="${demoPath(name)}" alt="${name.slice(3,-4)}"><b>${name.slice(3,-4)}</b><small>${v.label} · ${v.confidence}%</small></button>`;
 }).join('');
 modal('选用现场测试图',`<p class="muted">10 张 AI 生成素材，点击一张用于本单。类别和分值按文件名模拟。</p><div class="gallery">${choices}</div>`,'',true);
};
actions.usePhoto=i=>{
 const el=document.querySelector('[data-go="usePhoto:'+i+'"] img');
 if(!el.complete||!el.naturalWidth){
  $('dialog').querySelector('.muted').textContent='图片尚未加载，请稍后重试，或检查“现场测试图片”文件夹。';return;
 }
 const filename=demoPhotos[i];
 form.image={filename,src:demoPath(filename),info:el.naturalWidth+' × '+el.naturalHeight+' · AI 生成',...predict(filename,form.threshold)};
 $('dialog').close();render();
};
function vision(){
 const v=form.image;if(!v)return '';
 return `<div class="stack"><div class="line"><b>预测 · ${v.label}</b><strong class="blue">${v.confidence}%</strong></div>${v.candidates.map(k=>`<div class="bar"><span>${k.label}</span><meter min="0" max="100" value="${k.score}"></meter>${k.score}%</div>`).join('')}
 ${v.low?'<div class="warning">低于阈值，建议人工复核</div>':''}
 ${field('人工判定',select('correction',['保留预测',...labels],v.correction||'保留预测'))}</div>`;
}
function syncForm(){
 if(!form)return;
 const d=form;
 const values=(obj,fields)=>fields.forEach(k=>{if($(k))obj[k]=$(k).value.trim()});
 if(d.step===0){
  values(d,['reporter','location','time','note','text']);
  if(d.speech)values(d.speech,['transcript']);
  if(d.image&&$('correction'))d.image.correction=$('correction').selectedIndex?$('correction').value:'';
 }else if(d.step===1)values(d.f,[...Object.keys(keys),'category','priority']);
 else if(d.step===2){values(d.final,Object.keys(drafts));values(d,['assignee','query']);d.confirmed=$('confirmed').checked}
 else if(d.step===3){values(d,['status','result','reviewNote']);d.reviewed=$('reviewed').checked}
}
function bindForm(){
 const audio=document.querySelector('audio');
 if(audio)audio.onerror=()=>toast('无法播放此音频，请换用受支持的格式或移除录音后输入文字');
 const time=document.querySelector('.eventTime #time');
 if(time){
  // 保留原生日期选择器和表单值，仅在非编辑状态统一显示格式。
  const showTime=()=>{time.nextElementSibling.textContent=time.value.replaceAll('-','/').replace('T',' ')||'年/月/日 时 : 分'};
  time.oninput=time.onblur=showTime;
  showTime();
 }
 if($('score')){
  $('score').oninput=e=>{
   syncForm();const t=form.threshold=+e.target.value;$('scoreVal').textContent=t+'%';
   if(form.image){Object.assign(form.image,{threshold:t,low:form.image.confidence<t});$('vision').innerHTML=vision()}
  };
  $('photo').onchange=uploadPicture;
  if($('sound'))$('sound').onchange=uploadSound;
 }
 if($('priority'))$('priority').onchange=()=>{$('adjust').textContent=$('priority').value===form.raw.priority?'':'人工调整为'+$('priority').value};
 if($('confirmed'))for(const id of [...Object.keys(drafts),'assignee','query'])$(id).oninput=()=>{$('confirmed').checked=false};
 if($('start'))for(const k of ['start','end'])$(k).onchange=()=>changePath($('start').value,$('end').value,form.route?.blocks||baseBlocks);
}
function problem(id,msg){
 const el=$(id);el.focus();el.setCustomValidity(msg);el.reportValidity();
 el.addEventListener('input',()=>el.setCustomValidity(''),{once:true});return false;
}
function setStep(n){form.step=n;render();window.scrollTo(0,0)}
function forward(){
 if(busy)return toast('正在读取文件，请稍候');
 syncForm();const d=form;
 if(d.step===0){
   if(!d.reporter)return problem('reporter','请填写上报人代号');
   if(d.speech&&!d.speech.transcript&&!d.speech.notice)return problem('transcript','请手工转写或移除录音输入');
   if(!d.text)return problem('text','请填写包含位置和异常现象的描述');
   d.original=d.speech?.transcript||d.text;
   if(d.speech)d.speech.edited=d.original!==d.text;
   const raw=analyze(d.text,d.location,d.time.replace('T',' '));
   if(d.rawSource!==d.text||JSON.stringify(raw)!==JSON.stringify(d.raw)){d.raw=raw;d.rawSource=d.text;d.f={...raw}}
   setStep(1);
 }else if(d.step===1){
   for(const k of ['location','symptom'])if(!d.f[k])return problem(k,'待补充，请确认'+keys[k]);
   const f=d.f;f.reason=(f.priority===d.raw.priority?'':'人工从'+d.raw.priority+'调整为'+f.priority+'，原规则为')+d.raw.reason;
   if(d.matchedLocation!==f.location){
     const end=zones[zoneOf(f.location)]||'';
     d.route=end?plan(end==='A4'?'F4':'A4',end,[...baseBlocks]):null;
     d.matchedLocation=f.location;
   }
   if(d.signature!==JSON.stringify([f,d.text])){generateVersion('');d.signature=JSON.stringify([f,d.text])}
   setStep(2);
 }else if(d.step===2){
   if(d.query!==d.usedQuery)return problem('query','请先检索并重新生成，或还原上次关键词');
   for(const k of Object.keys(drafts))if(!d.final[k])return problem(k,'请填写或重新生成'+drafts[k]);
   if(!d.confirmed)return problem('confirmed','请核对并确认三个文本');
   setStep(3);
 }else{
   if(!d.route||!d.route.end)return problem('end','请为异常位置指定地图终点');
   if(d.status==='已完成'&&!d.result)return problem('result','请填写处理结果');
   modal('确认提交异常单',summaryBox(d)+`<p>处理状态　${esc(d.status)}　责任岗位　${esc(d.assignee||'待补充')}</p><p>建议路线　${point(d.route.start)} → ${point(d.route.end)} · ${d.route.status}</p><p class="warning">${safety} 仅保存至本机，不会发送消息。</p>`,btn('返回修改','close')+btn('确认保存','submit','','primary'));
 }
}
function analysisPage(){
 const {raw,f,text,image,speech}=form;
 return panel('确认文本',`<div class="pad"><p>${esc(text)}</p><small>${speech?esc(speech.mode)+(speech.edited?' · 已人工校对修改':' · 未修改'):'文字输入'}　${image?'模拟识别 · '+image.label+' '+image.confidence+'% '+(image.low?'建议人工复核':'')+(image.correction?' · 人工判定 '+image.correction:''):'未上传图片'}</small></div>`)+
 panel('信息提取与分级',`<div class="pad stack"><div class="grid2">${Object.entries(keys).map(([k,label])=>field(label+(['symptom','location'].includes(k)?' *':''),input(k,f[k],'待补充'))).join('')}
 ${field('异常类别',select('category',categories,f.category))}${field('优先级',select('priority',priorities,f.priority))}</div>
 <div class="hint">系统分类　${raw.category}（${esc(raw.match)}）　建议优先级　${raw.priority} · ${esc(raw.reason)} <b id="adjust">${f.priority!==raw.priority?'人工调整为'+f.priority:''}</b></div>
 ${missing(raw).length?'<div class="warning">待补充　'+missing(raw).join('、')+'。请确认位置与异常现象后继续。</div>':''}<small>教学规则仅辅助分级。${safety}</small></div>`,'<span class="tag p2">关键词规则</span>');
}
function generateVersion(q){
 const d=form;
 d.query=d.usedQuery=q;d.refs=searchKB(d.f,q);d.draft=generate(d.f,d.refs);d.final={...d.draft};d.confirmed=false;d.assignee=d.f.contact||d.refs[0]?.role||'';
}
function references(refs){
 return refs.length?refs.map(k=>`<article><b class="blue">${esc(k.id)}</b>　<strong>${esc(k.title)}</strong><p>${esc(k.body)}</p><small>匹配　${esc(k.why)}<br>${esc(k.source)} · ${esc(k.updated)} · ${esc(k.role)}</small></article>`).join(''):'<div class="warning">'+noRef+'，请人工复核并补充。</div>';
}
function suggestPage(){
 const d=form;
 return `<div class="grid2 split">${panel('知识依据',`<div class="pad stack"><div class="line">${input('query',d.query,'默认按类别、设备、位置匹配')}${btn('检索','retrieve','search')}</div><small>检索会重新生成草稿。清空关键词可恢复自动匹配。</small>${references(d.refs)}<div class="warning">教学资料，非正式规程。${safety}</div></div>`)}
 ${panel('协同处置草稿',`<div class="pad stack"><div class="line"><span class="tag p1">模板模式</span><small>未接入大模型 · 可直接编辑</small></div>
 ${Object.keys(drafts).map(k=>field(drafts[k],area(k,d.final[k],'',k==='advice'?9:4))).join('')}
 ${field('指派岗位 / 代号',input('assignee',d.assignee,'待补充'))}
 <label class="check"><input type="checkbox" id="confirmed" ${d.confirmed?'checked':''}>已核对建议、通知和交接摘要，确认保存本版本</label></div>`,btn('重新生成','retrieve','reset','link'))}</div>`;
}
function points(id,v){
 return `<select id="${id}">${!v?'<option value="">选择对应节点</option>':''}${[...new Set([...Object.values(zones),...cells])].map(c=>`<option value="${c}" ${c===v?'selected':''}>${point(c)}</option>`).join('')}</select>`;
}
function routePage(){
 const d=form,r=d.route||{start:'A4',end:'',blocks:baseBlocks,nodes:[]};
 return `<div class="grid2 mapSplit">${panel('建议路线',`<div class="pad stack"><div class="grid2">${field('响应起点',points('start',r.start))}${field('异常终点 · '+esc(d.f.location),points('end',r.end))}</div>
 <div class="routeGrid">${cells.map(c=>{
  const cls=c===r.start?'start':c===r.end?'end':r.blocks.includes(c)?'blocked':r.nodes.includes(c)?'path':'';
  return `<button data-go="cell:${c}" class="${cls}" aria-label="${point(c)}">${c}<small>${c===r.start?'起点':c===r.end?'终点':cls==='blocked'?'×':placeName(c)}</small></button>`;
 }).join('')}</div>
 <small>点击格子增删障碍 ×　绿色起点　红色终点　蓝色路径　每步约 5 米</small>
 ${!r.end?'<div class="warning">位置未映射，请从上方指定异常终点。</div>':r.nodes.length?`<div class="hint">可达　${r.steps} 步 / 约 ${r.distance} 米<br>${r.nodes.join(' → ')}</div>`:'<div class="warning">不可达，通道被障碍阻断。请移除障碍或重选起终点，也可记录本次失败。</div>'}
 <small>建议路线，需现场确认通行状态。不代表真实导航或安全许可。</small></div>`,btn('重置障碍','resetPath','reset','link'))}
 ${panel('处理与复核',`<div class="pad stack">${summaryBox(d)}${field('处理状态',select('status',states,d.status))}${field('处理结果',area('result',d.result,'已完成时必填'))}
 <label class="check"><input id="reviewed" type="checkbox" ${d.reviewed?'checked':''}>已人工复核</label>${field('复核意见',area('reviewNote',d.reviewNote,'记录人工核对结果',2))}</div>`)}</div>`;
}
function changePath(start,end,blocks){
 syncForm();
 if(start===end){toast('请为起点和终点选择不同节点');render();return}
 if(blocks.includes(start)||blocks.includes(end)){toast('节点已被阻挡，请先点击格子移除障碍');render();return}
 form.route=end?plan(start,end,blocks):{start,end,blocks,nodes:[]};render();
}
function sampleImage(){
 const c=document.createElement('canvas');c.width=640;c.height=320;
 const ctx=c.getContext('2d');
 ctx.fillStyle='#d7e3f1';ctx.fillRect(0,0,640,320);
 ctx.fillStyle='#50637e';ctx.fillRect(0,85,640,170);
 for(let i=0;i<640;i+=22){ctx.fillStyle='#96b1ca';ctx.fillRect(i,96,18,148)}
 for(const [x,y,r] of [[90,160,0],[228,160,0],[330,140,.18],[420,192,-.3],[492,130,.1]]){
  ctx.save();ctx.translate(x,y);ctx.rotate(r);ctx.fillStyle='#bd8046';ctx.fillRect(-46,-42,94,87);ctx.fillStyle='#efbc80';ctx.fillRect(-46,-42,90,80);ctx.fillStyle='#ffdfac';ctx.fillRect(-10,-42,18,80);ctx.restore();
 }
 ctx.fillStyle='#314357';ctx.font='bold 22px sans-serif';ctx.fillText('装配二区   /   输送线 A     ·     模拟现场',22,50);
 return {src:c.toDataURL('image/png'),info:'640 × 320 · PNG',filename:'输送线卡料.png',...predict('卡料',form.threshold)};
}
// 原文件只跟随当前草稿，不写入记录或备份。
const originalPhotos=new WeakMap();
actions.inspectPhoto=source=>{
 const image=form.image;
 const file=source==='original'&&originalPhotos.get(image);
 const url=file?URL.createObjectURL(file):image.src;
 modal(file?'现场原图':'存档图片','<div class="photoZoom"><img alt="现场图片"></div>',btn('按实际像素查看','zoomPhoto'),true);
 const dialog=$('dialog');
 dialog.querySelector('.photoZoom img').src=url;
 if(file)dialog.addEventListener('close',()=>URL.revokeObjectURL(url),{once:true});
};
actions.zoomPhoto=()=>{
 const zoom=$('dialog').querySelector('.photoZoom').classList.toggle('actual');
 $('dialog').querySelector('[data-go="zoomPhoto"]').textContent=zoom?'适应窗口':'按实际像素查看';
};
function photoData(blob){
 return new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(reader.result);
  reader.onerror=()=>reject(reader.error);
  reader.readAsDataURL(blob);
 });
}
function encodePhoto(canvas,type,quality){
 return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('编码失败')),type,quality));
}
async function compressPhoto(file,bitmap){
 const {width,height}=bitmap;
 const longest=Math.max(width,height);
 const target=384*1024;
 const original={blob:file,width,height};
 if(file.size<=target)return original;
 const canvas=document.createElement('canvas');
 const ctx=canvas.getContext('2d');
 // 先保留分辨率，再逐步降低尺寸。每次都从原图绘制，避免反复转码。
 const first=Math.min(longest,2880);
 const minimum=Math.min(longest,1440);
 let best=original;
 for(let edge=first;;edge=Math.max(minimum,Math.round(edge*.8))){
  canvas.width=Math.max(1,Math.round(width*edge/longest));
  canvas.height=Math.max(1,Math.round(height*edge/longest));
  ctx.imageSmoothingEnabled=true;
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
  // 截图和标注优先尝试无损编码。WebP 保留透明背景。
  const formats=file.type==='image/png'&&edge===first?[['image/png']]:[];
  formats.push(['image/webp',.94],['image/webp',.86]);
  for(const [type,quality] of formats){
   const blob=await encodePhoto(canvas,type,quality);
   if(blob.size<best.blob.size)best={blob,width:canvas.width,height:canvas.height};
   if(best.blob.size<=target)return best;
  }
  if(edge===minimum)return best;
 }
}
async function uploadPicture(e){
 const file=e.target.files[0];if(!file||busy)return;
 e.target.value='';
 if(!['image/png','image/jpeg','image/webp'].includes(file.type))return toast('请选择 JPG、PNG 或 WebP');
 const d=form,previous=d.image;
 busy=true;
 e.target.disabled=true;
 $('photoStatus').textContent='正在处理图片…';
 let bitmap;
 try{
  bitmap=await createImageBitmap(file,{imageOrientation:'from-image'});
  const result=await compressPhoto(file,bitmap);
  const src=await photoData(result.blob);
  if(d!==form||d.image!==previous||view!=='report')return;
  syncForm();
  const describe=(w,h,bytes)=>w+' × '+h+' · '+Math.ceil(bytes/1024)+' KB';
  const changed=result.blob!==file;
  const info=describe(bitmap.width,bitmap.height,file.size)+(changed?' → '+describe(result.width,result.height,result.blob.size):' · 保留原图');
  d.image={src,info,filename:file.name,...predict(file.name,d.threshold)};
  if(changed)originalPhotos.set(d.image,file);
  render();
 }catch{toast('图片处理失败，请检查格式或可用内存后重试')}
 finally{
  bitmap?.close();
  busy=false;
  if($('photo'))$('photo').disabled=false;
  if($('photoStatus'))$('photoStatus').textContent='';
 }
}
function uploadSound(e){
 const file=e.target.files[0];if(!file)return;
 if(!file.type.startsWith('audio/')||file.size>31457280)return toast('请选择 30 MB 以内的音频文件');
 syncForm();if(audioUrl)URL.revokeObjectURL(audioUrl);audioUrl=URL.createObjectURL(file);
 form.speech={mode:'手工转写',filename:file.name,transcript:''};render();
}
Object.assign(actions,{
 forward,prev:()=>{syncForm();setStep(form.step-1)},step:n=>{syncForm();setStep(+n)},
 sample:()=>{syncForm();const load=()=>{$('dialog').close();fresh();Object.assign(form,{text:demoText,image:sampleImage(),time:localDate().slice(0,16).replace(' ','T'),speech:{filename:'教学样例',mode:'模拟转写',transcript:demoText}});render()};
 if(form.text||form.image||form.speech||form.location||form.note||form.time)confirmBox('载入案例','当前未提交内容将被替换。',load,'确认载入');else load()},
 restart:()=>confirmBox('重新填写','放弃当前未提交内容？',()=>{$('dialog').close();fresh();render()},'重新填写'),
 removeImage:()=>{syncForm();form.image=null;render()},
 removeSound:()=>{syncForm();form.speech=null;URL.revokeObjectURL(audioUrl);audioUrl='';render()},
 copyTranscript:()=>{$('text').value=$('transcript').value},
 retrieve:()=>{syncForm();const run=()=>{$('dialog').close();generateVersion(form.query);render();toast('已更新知识依据和草稿')};
 if(JSON.stringify(form.final)!==JSON.stringify(form.draft))confirmBox('重新生成','当前编辑的三个草稿将被替换。',run,'重新生成');else run()},
 cell:c=>{const a=$('start').value,b=$('end').value;if([a,b].includes(c))return toast('请在上方更换起终点');
 const blocks=form.route?.blocks||baseBlocks;changePath(a,b,blocks.includes(c)?blocks.filter(v=>v!==c):[...blocks,c])},
 resetPath:()=>changePath($('start').value,$('end').value,baseBlocks.filter(c=>![$('start').value,$('end').value].includes(c))),
 submit:()=>{
   const created=localDate(),row={...form,id:newId(),created,updated:created,log:[{at:created,by:db.user,status:form.status,assignee:form.assignee,result:form.result,reviewed:form.reviewed,note:form.reviewNote}]};
   if(save({rows:[row,...db.rows]})){fresh();go('history');toast('已保存 '+row.id)}
 }
});
