'use strict';
const $=id=>document.getElementById(id);
const audio=$('audio'),file=$('file'),canvas=document.querySelector('canvas');
let reader=null,sourceUrl=null,report=null,peaks=[],track=null,fromList=false;
const put=(id,s)=>$(id).textContent=s;
const label=item=>item.label.replace('---',' / ');
const score=item=>(item.score*100).toFixed(1)+'%';
const time=s=>[Math.floor(s/60),Math.floor(s%60)].map(n=>String(n).padStart(2,'0')).join(':');
const durationText=s=>time(Math.round(s));
const nodes=['home','tools','busy','result'];
const panel=TonePanel.mount($('workspace'),{
  analyze:ToneAnalysis.run,
  onReport:row=>analyze(row.file,row),
  onBusy:state=>{
    for(const id of ['return','navBatch','navTools'])$(id).disabled=state;
  }
});
function show(name){
  for(const id of nodes)$(id).hidden=id!==name;
  $('notice').hidden=true;
  window.scrollTo(0,0);
}
function reset(){
  reader?.abort();reader=null;track=null;report=null;peaks=[];
  audio.pause();audio.removeAttribute('src');audio.load();
  if(sourceUrl)URL.revokeObjectURL(sourceUrl);
  sourceUrl=null;panel.stopPreview();panel.resume();
}
function home(){
  if(panel.busy())return;
  reset();fromList=false;show('home');
}
function reveal(next){
  if(panel.busy())return;
  if(reader)reset();
  audio.pause();panel.stopPreview();panel.resume();
  if(next)panel.change(next);
  put('return',report&&!fromList?'← 返回报告':'← 返回首页');
  show('tools');
}
function back(){
  if(panel.busy())return;
  panel.stopPreview();
  if(report&&(!fromList||panel.focused())){panel.resume();show('result');updatePlayer()}
  else home();
}
function cancel(){
  const toList=fromList;
  reset();
  if(toList)reveal();else home();
}
function notice(msg){put('notice',msg);$('notice').hidden=false}
function progress(percent,status){
  put('stage',status);put('percent',percent+'%');
  $('busy').querySelector('progress').value=percent;
}
async function analyze(input,stored=null){
  if(panel.busy())return;
  reset();fromList=!!stored;
  reader=new AbortController();
  const {signal}=reader;
  put('loadingName',input.name);
  show('busy');progress(0,stored?'准备试听':'读取音频');
  let high=0;
  const onStep=(p,s)=>{if(!signal.aborted)progress(high=Math.max(high,p),s)};
  try{
    let result;
    if(stored){
      const selected=await ToneMedia.open(input,{signal,onStep});
      result={track:selected,report:stored.report,peaks:stored.peaks};
    }else result=await ToneAnalysis.run(input,{signal,onStep});
    if(signal.aborted)return;
    ({track,report,peaks}=result);reader=null;
    sourceUrl=URL.createObjectURL(track.blob);
    audio.src=sourceUrl;
    show('result');render();
  }catch(err){
    if(signal.aborted)return;
    cancel();
    notice(err instanceof ToneMedia.MediaError?err.message:'读取失败，请检查音频是否完整并使用新版 Edge 或 Chrome。');
  }
}
async function receive(items,folder=false){
  if(panel.busy()||!items.length&&!folder)return;
  if(!$('tools').hidden){panel.resume();await panel.add(items,{folder})}
  else if(folder||items.length>1){
    reveal('analyze');await panel.add(items,{folder,next:'analyze'});
  }else await analyze(items[0].file);
}
function ranks(detail){
  $('general').setAttribute('aria-pressed',!detail);
  $('detail').setAttribute('aria-pressed',detail);
  const rows=(detail?report.styles:report.genres).map(item=>{
    const row=document.createElement('div');
    row.className='score';
    const s=document.createElement('span'),bar=document.createElement('span'),val=document.createElement('span');
    s.textContent=label(item);s.title=item.name;
    bar.className='bar';
    const fill=document.createElement('b');
    fill.style.width=score(item);bar.append(fill);
    val.textContent=score(item);
    row.append(s,bar,val);return row;
  });
  $('scores').replaceChildren(...rows);
}

function render(){
  const r=report;
  $('backList').hidden=!fromList;
  $('extracted').hidden=!track.info.platform;
  if(track.info.platform){
    const ext=track.originalExt.toUpperCase();
    put('originText','已读取 '+track.info.label+' 中的 '+ext+'，可直接保存原音频。');
    put('extractLabel','保存 '+ext);
  }
  put('song',r.name.replace(/^(Vibe Ace|糖梅仙子之舞)\.ogg$/,'$1'));
  const fmt=track.ext.toUpperCase()+(track.meta?' / '+track.meta.codec.toUpperCase():'');
  put('info',fmt+' · '+r.segments+' 个采样片段 · 用时 '+r.elapsed+' 秒');
  put('bpm',r.bpm||'未确定');put('key',r.key||'未确定');
  put('primary',r.genres[0].label);
  ranks(false);
  for(const id of ['instruments','moods']){
    $(id).replaceChildren(...r[id].map(item=>{
      const tag=document.createElement('span');tag.textContent=item.label;
      tag.title=item.name+' · '+score(item);return tag;
    }));
  }
  const weak=r.genres[0].score<.2||r.genres[0].score-r.genres[1].score<.04;
  put('summary',(weak?'首选曲风得分偏低或前两项接近，建议对照其他候选试听。':'')+'大类和细分独立排序。速度可能为半速或倍速，调性仅代表采样段。');
  updatePlayer();
}
function updatePlayer(){
  if(!report||$('result').hidden)return;
  const t=audio.currentTime||0, length=audio.duration||report.duration;
  put('clock',time(audio.ended?Math.round(length):t)+' / '+durationText(length));
  $('seek').value=t/length*1000;
  $('seek').setAttribute('aria-valuetext',time(t));
  const ratio=window.devicePixelRatio||1,w=canvas.clientWidth,h=canvas.clientHeight;
  canvas.width=w*ratio;canvas.height=h*ratio;
  const ctx=canvas.getContext('2d');ctx.scale(ratio,ratio);
  for(let x=0;x<w;x+=4){
    const amp=Math.max(2,peaks[Math.floor(x/w*peaks.length)]*h);
    ctx.fillStyle=x/w<t/length?'#ff683b':'#c3c4c2';
    ctx.fillRect(x,(h-amp)/2,2.5,amp);
  }
}
function exportReport(){
  const r=report;
  const lines=['Toneprint 音纹 · 曲风分析报告',r.name,'时长 '+durationText(r.duration)+'  |  采样 '+r.segments+' 段  |  分析 '+r.elapsed+' 秒','速度 '+(r.bpm?r.bpm+' BPM':'未确定')+'  |  调性 '+(r.key||'未确定')];
  for(const [key,title] of Object.entries({genres:'曲风大类',styles:'细分风格',instruments:'乐器与音色',moods:'情绪与主题'})){
    lines.push('',title,...r[key].map(t=>label(t)+'  '+score(t)));
  }
  lines.push('','模型均分为独立标签得分，不代表构成比例或准确率。',$('summary').textContent,'模型来自 MTG · Discogs-EffNet / MTG-Jamendo · CC BY-NC-SA 4.0');
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob(['\ufeff'+lines.join('\r\n')],{type:'text/plain;charset=utf-8'}));
  a.download=r.name.replace(/[\\/:*?"<>|]/g,'_').slice(0,100)+'-曲风报告.txt';
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}

$('cancel').onclick=cancel;
$('return').onclick=back;
$('backList').onclick=()=>{reset();reveal('analyze')};
$('navTools').onclick=$('convertHome').onclick=()=>reveal('convert');
$('navBatch').onclick=()=>reveal('analyze');
$('convertResult').onclick=async()=>{
  const input=track.file;
  reveal('convert');
  put('return','← 返回报告');
  await panel.focus(input);
};
$('extractNow').onclick=()=>{
  if(track?.info.platform)ToneFiles.save(track.original,ToneFiles.nameFor(track.file,track.originalExt));
};
$('guide').onclick=$('credits').onclick=()=>$('about').showModal();
if(ToneRuntime.embedded&&$('offlineFormats')){
  ToneRuntime.get('formats.html').then(blob=>{
    $('offlineFormats').href=URL.createObjectURL(blob);$('offlineFormats').hidden=false;
  }).catch(()=>{ /* Optional reference page. Audio processing stays available. */ });
}
$('general').onclick=()=>ranks(false);$('detail').onclick=()=>ranks(true);
$('export').onclick=exportReport;
$('play').onclick=()=>audio.paused?audio.play().catch(()=>{if(report)notice('当前音频无法播放。')}):audio.pause();
audio.onplay=audio.onpause=()=>{
  $('play').classList.toggle('playing',!audio.paused);
  $('play').setAttribute('aria-label',audio.paused?'播放':'暂停');
};
audio.ontimeupdate=audio.onloadedmetadata=window.onresize=updatePlayer;
$('seek').oninput=()=>{audio.currentTime=$('seek').value*(audio.duration||report.duration)/1000;updatePlayer()};
document.querySelector('.brand').onclick=e=>{e.preventDefault();home()};
document.querySelectorAll('.choose').forEach(b=>b.onclick=()=>file.click());
file.onchange=()=>{const items=ToneFiles.list(file.files);file.value='';receive(items)};
document.querySelectorAll('.track').forEach(b=>b.onclick=async()=>{
  const name=b.querySelector('strong').textContent;
  try{
    const blob=await ToneRuntime.get('demo/'+b.dataset.file+'.ogg');
    if(!$('home').hidden)analyze(new File([blob],name+'.ogg',{type:'audio/ogg',lastModified:1}));
  }catch(e){notice(e instanceof ToneMedia.MediaError?e.message:'示例文件无法读取，请检查项目目录。')}
});
window.ondragover=e=>{
  e.preventDefault();
  if(!panel.busy()&&e.dataTransfer.types.includes('Files'))document.body.classList.add('dragging');
};
window.ondragleave=e=>{if(!e.relatedTarget)document.body.classList.remove('dragging')};
window.ondrop=async e=>{
  e.preventDefault();document.body.classList.remove('dragging');
  if(panel.busy())return;
  $('about').close();
  try{
    const {items,folder}=await ToneFiles.drop(e.dataTransfer);
    await receive(items,folder);
  }catch{notice('无法导入拖入的目录，请尝试「批量分析」中的「导入文件夹」。')}
};
if(!ToneRuntime.embedded&&location.protocol==='file:')notice('这是项目源码。请用 start.cmd 启动本地网页，或双击打包好的「音纹曲风分析器.html」。');
