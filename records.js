'use strict';
const corrected=r=>!!(r.image?.correction&&r.image.correction!==r.image.label||r.speech?.edited||[...Object.keys(keys),'category','priority'].some(k=>r.raw[k]!==r.f[k])||Object.keys(drafts).some(k=>r.final[k]!==r.draft[k]));
const mode=r=>r.image?.mode||'无图片';
const review=r=>r.reviewed?'已复核':'未复核';
const source=r=>[r.image?'图片':'',r.speech?r.speech.mode:'文字'].filter(Boolean).join(' + ');
const low=r=>!!r.image?.low;
const filterNames={from:'起始日期',to:'结束日期',category:'类别',priority:'优先级',status:'处理状态',zone:'区域',review:'人工复核',mode:'图片模式',low:'低置信度',q:'关键词'};
function filtered(f=filters){
 return db.rows.filter(r=>{
  const date=r.created.slice(0,10);
  return (view!=='work'||active(r))&&(!f.from||date>=f.from)&&(!f.to||date<=f.to)&&(!f.category||r.f.category===f.category)&&(!f.priority||r.f.priority===f.priority)&&(!f.status||r.status===f.status)&&(!f.review||review(r)===f.review)&&(!f.mode||mode(r)===f.mode)&&(!f.low||low(r))&&(!f.zone||zoneOf(r.f.location)===f.zone)&&(!f.q||[r.id,r.text,r.assignee,r.reporter,...Object.values(r.f)].join(' ').toLowerCase().includes(f.q.toLowerCase()));
 }).sort((a,b)=>b.created.localeCompare(a.created));
}
function filterBar(){
 const lists={category:categories,priority:priorities,status:view==='work'?states.slice(0,3):states,zone:Object.keys(zones),review:['已复核','未复核'],mode:['模拟识别','无图片'],low:['仅低置信度']};
 return `<div class="panel filters" id="filters">${input('q',filters.q,'搜索单号、设备、岗位…')}<div class="datePair">${input('from',filters.from,'','date').replace('<input','<input aria-label="上报起始日期"')} 至 ${input('to',filters.to,'','date').replace('<input','<input aria-label="上报结束日期"')}</div>${Object.entries(lists).map(([k,l])=>`<select id="${k}" aria-label="${filterNames[k]}"><option value="">${k==='low'?'全部置信度':'全部'+filterNames[k]}</option>${opts(l,filters[k])}</select>`).join('')}${btn('重置','resetFilters','reset','link')}</div><div id="output">${output()}</div>`;
}
function bindFilters(){
 for(const k of Object.keys(filterNames)){
  $(k)[k==='q'?'oninput':'onchange']=()=>{filters[k]=$(k).value.trim();page=1;$('output').innerHTML=output()};
 }
}
function output(){
 if(filters.from&&filters.to&&filters.from>filters.to)return '<div class="warning">起始日期不能晚于结束日期</div>';
 const list=filtered();
 if(view==='stats')return stats(list);
 const max=Math.max(1,Math.ceil(list.length/10));page=Math.min(page,max);
 return panel((view==='work'?'未完成异常':'异常记录')+' <small>共 '+list.length+' 条</small>',table(list.slice((page-1)*10,page*10))+`<div class="foot">${page>1?btn('上一页','page:-1'):''}${page} / ${max}${page<max?btn('下一页','page:1'):''}</div>`);
}
function recordsPage(){return heading(nav[view][0],btn('导出 CSV','export','download','primary'))+filterBar()}
const priorityTag=p=>`<span class="tag p${priorities.indexOf(p)}">${esc(p)}</span>`;
const statusTag=s=>`<span class="status s${states.indexOf(s)}"><i></i>${esc(s)}</span>`;
function table(rows){
 if(!rows.length)return empty('暂无异常记录，可新建异常单或调整筛选条件');
 return `<div class="scroll"><table><thead><tr><th>异常单号</th><th>异常描述</th><th>发生区域</th><th>异常类别</th><th>优先级</th><th>处理状态</th><th>上报时间</th><th>操作</th></tr></thead><tbody>${rows.map(r=>`<tr data-go="detail:${r.id}"><td class="num">${esc(r.id)}</td><td><div class="clip" title="${esc(r.text)}">${esc(r.f.asset&&!r.f.symptom.includes(r.f.asset)?r.f.asset+' '+r.f.symptom:r.f.symptom)}</div></td><td>${esc(r.f.location)}</td><td>${esc(r.f.category)}</td><td>${priorityTag(r.f.priority)}</td><td>${statusTag(r.status)}</td><td class="num">${esc(r.created.slice(5,16))}</td><td>${btn('详情','detail:'+r.id,'','link')}${view==='history'?btn('删除','delete:'+r.id,'','link red'):''}</td></tr>`).join('')}</tbody></table></div>`;
}
function summaryBox(r){
 return `<div class="summary"><div class="line"><b>${esc(r.f.category)}</b>${priorityTag(r.f.priority)}</div><p>${esc(r.text)}</p><small>${esc(r.f.location)}　${esc(r.f.asset||'对象待补充')}　${esc(r.f.symptom)}<br>上报人　${esc(r.reporter)}　${esc(source(r))}</small>${low(r)?'<div class="warning">低置信度 · 建议人工复核</div>':''}</div>`;
}
function breakdown(list,labels,read){
 return '<div class="pad stack">'+labels.map((label,i)=>{
   const n=list.filter(r=>read(r)===label).length;
   return `<div class="bar"><span>${label}</span><div class="track"><div style="background:${colors[i]};width:${n/list.length*100}%"></div></div><b>${n} 条　${pct(n,list.length)}</b></div>`;
 }).join('')+'</div>';
}
const condition=()=>[view==='work'?'仅未完成':'',...Object.entries(filters).filter(([,v])=>v).map(([k,v])=>filterNames[k]+' '+v)].filter(Boolean).join('，')||'全部上报时间与记录';
function stats(rows){
 const n=rows.length;
 if(!n)return empty('范围内没有记录，请调整筛选条件');
 const counts=[['异常总数',n],['低置信度复核',rows.filter(low).length],['人工修正',rows.filter(corrected).length],['已完成',rows.filter(r=>!active(r)).length]];
 return `<div class="metrics">${counts.map(([k,v],i)=>`<div class="panel stat">${k}<strong>${v}</strong><small>${i===0?'条':(i===1?'复核率 ':i===3?'完成率 ':'占比 ')+pct(v,n)}</small></div>`).join('')}</div>
 <div class="grid2">${panel('异常类别分布',donut(rows))}${panel('处理状态',breakdown(rows,states,r=>r.status))}${panel('优先级',breakdown(rows,priorities,r=>r.f.priority))}${panel('图像识别模式',breakdown(rows,['模拟识别','无图片'],mode))}</div>
 ${panel('统计口径',`<div class="pad prose">统计时间　${localDate()}　样本 ${n} 条（含演示记录 ${rows.filter(r=>r.sample).length} 条）<p>范围　${esc(condition())}</p>每张单计一次，独立提交不合并。按本地上报日期筛选，采用当前状态和最终分类。各占比 = 对应单数 ÷ 范围总单数 × 100%，四舍五入到一位小数。<p>复核率以预测低于当次阈值的单数计算，人工复核后仍保留该标记。已人工复核 ${rows.filter(r=>r.reviewed).length} 条。人工修正统计图片、转写、分析字段或生成文本与原始值不同的异常单。无图片不参与低置信度判断，缺失标签不计入对应分组。已完成即已处理。</p></div>`)}`;
}
const detailsBlock=(title,body)=>`<details><summary>${title}</summary><div class="pad">${body}</div></details>`;
function detail(id){
 const r=db.rows.find(r=>r.id===id);if(!r)return;
 const v=r.image,s=r.speech,t=r.route;
 const diff=Object.entries({...keys,category:'异常类别',priority:'优先级'}).map(([k,l])=>`<p>${l}　${r.raw[k]!==r.f[k]?esc(r.raw[k]||'待补充')+' → ':''}${esc(r.f[k]||'待补充')}</p>`).join('');
 const body=`<div class="stack">${summaryBox(r)}<small>${esc(r.created)}　${r.sample?'预置演示记录':'本地上报'}　${esc(r.note)}</small>
 ${detailsBlock('输入来源与人工修正',`${v?`${v.src?'<details class="archivePhoto"><summary><img class="preview" src="'+esc(v.src)+'" alt="存档图片"><br>查看图片细节</summary><div class="photoZoom actual"><img src="'+esc(v.src)+'" alt="实际像素"></div></details>':''}<p>${esc(v.filename)}　${esc(v.info)}　模拟识别 · 阈值 ${v.threshold}%</p><p>${esc(v.candidates.map(k=>k.label+' '+k.score+'%').join(' / '))}　人工判定　${esc(v.correction||'保留预测')}</p>`:'无图片'}
 <p>${s?esc(s.filename)+' · '+esc(s.mode)+' · '+(s.edited?'已修改':'未修改')+'<br>原始转写　'+esc(s.transcript):'文字输入'}</p><p>确认文本　${esc(r.text)}</p>${diff}<p>分级理由　${esc(r.f.reason)}</p>`)}
 ${detailsBlock('知识依据与确认版本 · 模板模式',references(r.refs)+Object.entries(drafts).map(([k,l])=>'<h3>'+l+'</h3><pre>'+esc(r.final[k])+'</pre>'+(r.final[k]!==r.draft[k]?detailsBlock('原始草稿','<pre>'+esc(r.draft[k])+'</pre>'):'')).join('')+'<small>'+safety+'</small>')}
 ${detailsBlock('建议路线 · '+esc(t.status),`${esc(point(t.start))} → ${esc(point(t.end))}　${t.steps==null?'不可达，通道受阻':t.steps+' 步 / 约 '+t.distance+' 米'}<p>${esc(t.nodes.join(' → '))}</p><small>障碍　${esc(t.blocks.join('、'))}　${esc(t.version)}　仅供教学</small>`)}
 ${detailsBlock('状态变更记录',r.log.map(a=>'<p>'+esc([a.at,a.by,a.status,a.assignee,a.result,a.reviewed?'已复核':'',a.note].filter(Boolean).join(' · '))+'</p>').join(''))}
 <div class="grid2">${field('处理状态',select('updateState',states,r.status))}${field('责任岗位 / 代号',input('updateOwner',r.assignee))}</div>
 ${field('处理结果',area('updateResult',r.result,'已完成时必填',2))}
 <label class="check"><input id="updateReview" type="checkbox" ${r.reviewed?'checked':''}>已人工复核</label>
 ${v?field('图片人工判定',select('updateLabel',['保留预测',...labels],v.correction||'保留预测')):''}
 ${field('复核意见',input('updateNote',r.reviewNote))}</div>`;
 modal(id,body,btn('删除','delete:'+id,'','red')+btn('关闭','close')+btn('保存更新','update:'+id,'','primary'));
}
function update(id){
 const r=db.rows.find(r=>r.id===id),status=$('updateState').value,result=$('updateResult').value.trim(),reviewed=$('updateReview').checked,reviewNote=$('updateNote').value.trim(),assignee=$('updateOwner').value.trim(),updated=localDate();
 if(status==='已完成'&&!result)return problem('updateResult','请填写处理结果');
 const image=r.image?{...r.image,correction:$('updateLabel').selectedIndex?$('updateLabel').value:''}:null;
 const next={...r,image,updated,status,result,reviewed,reviewNote,assignee,log:[...r.log,{at:updated,by:db.user,status,result,reviewed,note:reviewNote,assignee,correction:image?.correction}]};
 if(save({rows:db.rows.map(x=>x.id===id?next:x)})){$('dialog').close();render();toast('已保存处理记录')}
}
function csvRow(r){
 const v=r.image,s=r.speech,t=r.route;
 return {'异常单号':r.id,'演示记录':r.sample?'是':'否','上报时间':r.created,'上报人':r.reporter,'输入来源':source(r),'图片文件':v?.filename,'图片信息':v?.info,'图片预测类别':v?.label,'置信度(%)':v?.confidence,'阈值(%)':v?.threshold,'图片候选':v?.candidates,'识别模式':mode(r),'低置信度复核':low(r)?'是':'否','图片人工判定':v?.correction,'音频文件':s?.filename,'转写来源':s?.mode,'原始转写':s?.transcript,'转写修改':s?s.edited?'是':'否':'','确认文本':r.text,'备注':r.note,'规则原始输出':r.raw,'发生时间':r.f.time,'区域':r.f.location,'设备或对象':r.f.asset,'异常现象':r.f.symptom,'影响范围':r.f.impact,'建议联系人':r.f.contact,'异常类别':r.f.category,'优先级':r.f.priority,'分级理由':r.f.reason,'缺失项':missing(r.f),'知识依据ID':r.refs.map(k=>k.id).join('、')||noRef,'检索依据':r.refs,'生成方式':'模板模式','初始草稿':r.draft,'处置建议':r.final.advice,'班组通知':r.final.notice,'交接摘要':r.final.summary,'责任岗位':r.assignee,'路线起点':point(t.start),'路线终点':point(t.end),'路线状态':t.status,'路径节点':t.nodes,'步数':t.steps,'估算米数':t.distance,'障碍':t.blocks,'地图版本':t.version,'人工修正':corrected(r)?'是':'否','人工复核':review(r),'复核意见':r.reviewNote,'处理状态':r.status,'处理结果':r.result,'变更记录':r.log,'更新时间':r.updated};
}
function download(name,content,type){
 const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([content],{type}));link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),10000)
}
function exportFile(){
 const rows=filtered();if(!rows.length)return toast('当前范围没有可导出的异常记录');
 modal('导出 CSV 报告',`<p>筛选范围　${esc(condition())}</p><p>共 ${rows.length} 条，包含 ${rows.filter(r=>r.sample).length} 条演示数据。导出全部匹配页，包含文本、来源和处理日志，不包含媒体文件。</p><small>UTF-8 BOM · 适用于 Excel</small>`,btn('取消','close')+btn('确认导出','doCSV','download','primary'));
 actions.doCSV=()=>{
  const data=rows.map(csvRow);
  const quote=x=>{
    let s=typeof x==='object'&&x!==null?JSON.stringify(x):String(x??'');
    if(/^\s*[=+@-]/.test(s))s="'"+s;
    return '"'+s.replaceAll('"','""')+'"';
  };
  download('异常报告-'+day()+'.csv','\uFEFF'+[Object.keys(data[0]),...data.map(Object.values)].map(row=>row.map(quote).join(',')).join('\r\n'),'text/csv;charset=utf-8');
  $('dialog').close();
 };
}
async function restoreBackup(e){
 const file=e.target.files[0];if(!file)return;e.target.value='';
 try{
  const data=JSON.parse(await file.text());
  if(data.version!==1||!Array.isArray(data.rows)||!data.rows.length)throw Error();
  const ids=new Set(db.rows.map(r=>r.id)),rows=[];
  for(const r of data.rows){
   if(!/^INC-\d{8}-[A-Z0-9]{3,8}$/.test(r.id)||typeof r.id!=='string'||!states.includes(r.status)||!categories.includes(r.f.category)||!priorities.includes(r.f.priority)||!Array.isArray(r.log)||!r.log.every(x=>typeof x.at==='string')||!Array.isArray(r.refs)||!r.refs.every(x=>typeof x.id==='string')||typeof r.f.location!=='string'||typeof r.f.symptom!=='string'||typeof r.created!=='string'||!Array.isArray(r.route.nodes)||!Array.isArray(r.route.blocks)||![r.route.steps,r.route.distance].every(n=>n===null||Number.isFinite(n)))throw Error();
   if(r.image&&(!Number.isFinite(r.image.threshold)||!Array.isArray(r.image.candidates)||!r.image.candidates.every(x=>typeof x.label==='string')||r.image.src&&!demoPhotos.some(name=>demoPath(name)===r.image.src)&&!/^data:image\/(jpeg|png|webp);base64,/.test(r.image.src)))throw Error();
   csvRow(r);if(!ids.has(r.id)){rows.push(r);ids.add(r.id)}
  }
  if(!rows.length)return toast('记录已经存在，没有新增数据');
  if(save({rows:[...rows,...db.rows]})){render();toast('已导入 '+rows.length+' 条记录')}
 }catch{toast('导入失败，文件为空、格式不符或记录损坏。请选择本平台的 JSON 备份。')}
}
Object.assign(actions,{detail,update,export:exportFile,resetFilters:()=>go(view),page:n=>{page+=+n;$('output').innerHTML=output()},
 delete:id=>confirmBox('删除异常记录','确认永久删除 '+id+' 及其处置记录？此操作无法撤销。',()=>{
   if(save({rows:db.rows.filter(r=>r.id!==id)})){$('dialog').close();render();toast('记录已删除')}
 }),backup:()=>download('异常备份-'+day()+'.json',JSON.stringify({version:1,rows:db.rows}),'application/json')});
