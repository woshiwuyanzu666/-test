'use strict';
// 回放文件留在本页。浏览器的语音识别服务可能联网处理麦克风输入。
let capture=null;
const speechEngine=window.SpeechRecognition||window.webkitSpeechRecognition;
function speechHint(){
 return speechEngine?'停止后自动将普通话转为文字，浏览器可能联网处理语音。':'当前浏览器不支持自动转写，可回放后手动填写。';
}
function listen(c){
 if(!speechEngine)return;
 try{
  const engine=c.engine=new speechEngine();
  engine.lang='zh-CN';
  engine.continuous=true;
  engine.interimResults=true;
  engine.onresult=e=>{
   if(capture!==c||c.engine!==engine)return;
   // 每次事件包含本轮全部结果，临时文字会被后续结果修订。
   c.partial=Array.from(e.results,r=>r[0].transcript).join('').trim();
  };
  engine.onerror=e=>{
   if(capture!==c||c.engine!==engine)return;
   if(e.error!=='no-speech')c.failure=e.error==='network'?'语音识别服务连接失败':'语音识别不可用';
  };
  engine.onend=()=>{
   if(capture!==c||c.engine!==engine)return;
   c.engine=null;
   c.words+=c.partial;
   c.partial='';
   if(c.closing)finishRecording(c);
   else if(!c.failure)c.retry=setTimeout(()=>{if(capture===c&&!c.closing)listen(c)},250);
  };
  engine.start();
 }catch{
  c.engine=null;
  c.failure='无法启动语音识别';
 }
}
function stopListening(c){
 clearTimeout(c.retry);
 if(!c.engine)return;
 const engine=c.engine;
 c.timeout=setTimeout(()=>{
  if(capture!==c||c.engine!==engine)return;
  c.failure='语音识别超时';
  c.engine=null;
  engine.abort();
  finishRecording(c);
 },5000);
 try{engine.stop()}catch{engine.onend()}
}
// 录音文件和最后一句识别结果可能以任意顺序到达。
function finishRecording(c){
 if(capture!==c||!c.blob||c.engine)return;
 clearTimeout(c.timeout);
 capture=null;
 if(!c.blob.size){updateRecorder();micError('未录到声音，请重新录制');return}
 const ext=c.blob.type.includes('mp4')?'m4a':c.blob.type.includes('ogg')?'ogg':'webm';
 syncForm();
 if(audioUrl)URL.revokeObjectURL(audioUrl);
 audioUrl=URL.createObjectURL(c.blob);
 const transcript=(c.words+c.partial).trim();
 const previous=form.speech;
 if(transcript){
  const replace=!form.text||(previous?.automatic&&form.text===previous.transcript);
  form.text=replace?transcript:form.text+'\n'+transcript;
 }
 const notice=c.failure||(!speechEngine?'浏览器不支持自动转写':!transcript?'未识别到语音':'');
 form.speech={mode:'现场录音 · '+(transcript?'自动转写':'手工转写'),automatic:!!transcript,
  filename:'现场录音-'+localDate().replace(/[: ]/g,'-')+'.'+ext,transcript,notice};
 render();
}
function recordingControls(){
 const c=capture;
 if(c?.closing)return '<small role="status">正在整理录音和转写结果…</small>'+btn('取消','discardAudio','','link');
 if(c&&!c.recorder)return btn('取消请求','discardAudio','','')+'<small role="status">正在等待麦克风授权…</small>';
 if(c)return btn('停止录音','stopAudio','','danger')+`<strong class="red" role="status">录音中 <span id="elapsed">${elapsed(c)}</span></strong>`+btn('取消','discardAudio','','link');
 return btn(form.speech?'重新录音':'点击录音','record','mic','primary')+
  `<label class="button importSound">导入音频<input type="file" id="sound" accept="audio/*" aria-label="导入音频"></label>`+
  (form.speech?btn('移除录音','removeSound','','link'):'')+'<small>'+speechHint()+'</small>';
}
function elapsed(c){
 const n=Math.floor((performance.now()-c.started)/1000);
 return pad(Math.floor(n/60))+':'+pad(n%60);
}
function releaseMic(c){
 clearInterval(c.timer);
 c.stream?.getTracks().forEach(track=>track.stop());
}
function discardAudio(){
 const c=capture;
 if(!c)return;
 capture=null;
 clearTimeout(c.retry);
 clearTimeout(c.timeout);
 c.engine?.abort();
 if(c.recorder?.state==='recording')c.recorder.stop();
 releaseMic(c);
 updateRecorder();
}
function updateRecorder(){
 if(!$('recordArea'))return;
 $('recordArea').innerHTML=recordingControls();
 if($('sound'))$('sound').onchange=uploadSound;
 if($('recordDetails'))$('recordDetails').hidden=!!capture;
 if($('recordTip'))$('recordTip').hidden=!!capture;
}
function stopAudio(){
 const c=capture;
 if(!c?.recorder||c.closing)return;
 c.closing=true;
 stopListening(c);
 if(c.recorder.state==='recording')c.recorder.stop();
 releaseMic(c);
 updateRecorder();
}
function micError(message){
 if($('recordError'))$('recordError').textContent=message+'。可导入音频或填写文字。';
}
async function record(){
 if(capture)return;
 if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){
  micError(window.isSecureContext?'当前浏览器不支持录音，请用新版 Edge 或 Chrome':'请通过 localhost 或 HTTPS 打开网页以录音');return;
 }
 syncForm();
 document.querySelector('audio')?.pause();
 $('recordError').textContent='';
 const c=capture={chunks:[],words:'',partial:''};
 updateRecorder();
 try{
  const stream=await navigator.mediaDevices.getUserMedia({audio:true});
  c.stream=stream;
  // 用户可能已取消，稍后才收到浏览器授权。
  if(capture!==c){releaseMic(c);return}
  const recorder=c.recorder=new MediaRecorder(stream);
  recorder.ondataavailable=e=>{if(capture===c&&e.data.size)c.chunks.push(e.data)};
  recorder.onerror=()=>{
   if(capture!==c)return;
   discardAudio();micError('录音中断，请检查麦克风后重试');
  };
  recorder.onstop=()=>{
   releaseMic(c);
   if(capture!==c)return;
   if(!c.closing){c.closing=true;stopListening(c);updateRecorder()}
   const type=c.chunks[0]?.type||recorder.mimeType;
   c.blob=new Blob(c.chunks,{type});
   finishRecording(c);
  };
  recorder.start();
  listen(c);
  c.started=performance.now();
  c.timer=setInterval(()=>{
   if(capture!==c)return;
   if($('elapsed'))$('elapsed').textContent=elapsed(c);
   if(performance.now()-c.started>=180000){stopAudio();toast('录音已达 3 分钟，已自动停止')}
  },250);
  updateRecorder();
 }catch(e){
  if(capture!==c)return;
  discardAudio();
  const errors={NotAllowedError:'未获得麦克风权限，请允许此页面使用麦克风后重试',NotFoundError:'未检测到麦克风',NotReadableError:'麦克风不可用，可能被其他程序占用'};
  micError(errors[e.name]||'无法开始录音，请检查设备和浏览器权限');
 }
}
window.addEventListener('pagehide',discardAudio);
Object.assign(actions,{record,stopAudio,discardAudio});
