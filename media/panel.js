'use strict';
// Optional UI. The standalone tool mounts with no model or application callbacks.
const TonePanel=(()=>{
  const template=`
    <div class="tp-heading">
      <h2 data-el="title">格式工具</h2>
      <div class="tp-modes" role="group" aria-label="处理方式">
        <button data-mode="inspect">音轨识别</button>
        <button data-mode="convert">格式转换</button>
        <button data-mode="analyze">批量分析</button>
      </div>
    </div>
    <input data-el="files" type="file" multiple hidden>
    <input data-el="folder" type="file" webkitdirectory multiple hidden>
    <section class="tp-intake" data-el="intake">
      <div class="tp-waves" aria-hidden="true"></div>
      <div class="tp-intro">
        <span class="tp-kicker" data-el="kicker"></span>
        <h3 data-el="hint">拖入音频、视频或文件夹</h3>
        <p data-el="sub"></p>
      </div>
      <div class="tp-add">
        <button data-el="pick" class="tp-hot"><svg viewBox="0 0 24 24"><path d="M12 16V4m-5 5 5-5 5 5M4 15v5h16v-5"/></svg><span data-el="pickText">选择文件</span></button>
        <button data-el="pickFolder" class="tp-folder"><svg viewBox="0 0 24 24"><path d="M3 6a1 1 0 0 1 1-1h6l2 3h8a1 1 0 0 1 1 1v10H3z"/></svg>导入文件夹</button>
        <button data-el="clear" class="tp-link" hidden>清空</button>
      </div>
    </section>
    <div data-el="message" class="tp-message" role="status" hidden></div>
    <section data-el="control" class="tp-control">
      <div class="tp-params">
        <label data-el="targetLabel">输出格式
          <select data-el="target">
            <option value="original">保留原音频</option><option value="mp3">MP3</option>
            <option value="flac">FLAC</option><option value="wav">WAV</option><option value="m4a">M4A · AAC</option>
          </select>
        </label>
        <label data-el="rateLabel">目标比特率
          <select data-el="rate"><option>128</option><option selected>192</option><option>320</option></select> kbps
        </label>
        <strong data-el="purpose"></strong>
        <div class="tp-run">
          <button data-el="start" class="tp-primary">开始转换</button>
          <button data-el="stop" class="tp-stop" hidden>停止</button>
        </div>
      </div>
      <p class="tp-rule" data-el="rule"></p>
      <div data-el="running" hidden>
        <div class="tp-progress"><span data-el="step" role="status"></span><output data-el="percent"></output></div>
        <progress data-el="progress" aria-label="当前任务进度" max="100" value="0"></progress>
      </div>
    </section>
    <section data-el="queue" class="tp-queue" hidden>
      <div class="tp-summary"><strong data-el="totals"></strong>
        <div class="tp-actions">
          <button data-el="csv" class="tp-secondary">导出 CSV</button>
          <button data-el="zip" class="tp-secondary">打包 ZIP</button>
        </div>
      </div>
      <div class="tp-preview" data-el="preview" hidden>
        <span data-el="playing"></span><audio data-el="audio" controls preload="none"></audio>
        <button data-el="close" aria-label="关闭试听">×</button>
      </div>
      <ol data-el="list" class="tp-list"></ol>
    </section>
    <details class="tp-guide">
      <summary>支持哪些文件？</summary>
      <p><b>音轨识别</b>　先读文件头和完整后缀，再检查首条音轨的编码、采样率、声道和时长。同一后缀可以包含不同编码。识别到音轨不保证整首都可解码。</p>
      <p><b>音频与视频</b>　实测样本包括 MP3、FLAC、WAV、M4A（AAC / ALAC）、OGG、Opus、APE、AIFF、WMA 1 / 2、WavPack、TTA、CAF，以及 MP4、MOV、MKV、WebM、TS 和带初始化信息的 M4S。多音轨文件只处理第一条音轨。</p>
      <p><b>音乐平台</b>　使用自制样本验证过 NCM（MP3 / FLAC）、UC、UC!、旧版 QMC0、QMCFLAC 和 KWM v1。其他 QMC、MFLAC、MGG、KGM、KGMA、VPR 等按文件版本尝试读取。KGG、受保护的 M4P 和依赖客户端授权的版本只提示原因。</p>
      <p><b>文件夹</b>　可一次导入多首，自动略过隐藏文件、歌词、封面、播放列表和分轨索引。批量处理逐首进行，某首失败会继续下一首。停止后已完成的结果仍可保存。</p>
      <p><b>使用限制</b>　单文件最多 200 MB，转换最长 15 分钟。打包上限 768 MB。转换不覆盖原件，刷新会清空列表。请只处理你有权使用的文件。</p>
    </details>
    <p class="tp-limits">单文件 ≤ 200 MB · 最长 15 分钟 · 仅在本机处理</p>
  `;
  const modeText={
    inspect:['TRACK INFO','查看文件中的真实音轨','识别容器、编码、采样率、声道和时长。','检查首条音轨','识别音轨'],
    convert:['AUDIO CONVERTER','拖入音频、视频或文件夹','提取原音频，或批量转换为常用格式。','','开始转换'],
    analyze:['BATCH ANALYSIS','拖入多首歌或整个文件夹','逐首识别曲风、速度与调性，支持按曲风打包。','本地曲风分析','开始分析']
  };
  function mount(root,{analyze,onReport,onBusy}={}){
    root.classList.add('tp-panel');root.innerHTML=template;
    const ui=Object.fromEntries(Array.from(root.querySelectorAll('[data-el]'),el=>[el.dataset.el,el]));
    const tabs=[...root.querySelectorAll('[data-mode]')];
    tabs[2].hidden=!analyze;
    const waves=root.querySelector('.tp-waves');
    for(let i=0;i<70;i++){
      const bar=document.createElement('i');
      const f=i/69;
      bar.style.height=(6+91*Math.pow(Math.sin(Math.PI*f),.7)*(.25+.75*Math.abs(Math.sin(4.9*i)*Math.cos(.59*i))))+'%';
      waves.append(bar);
    }
    const {size,time,describe,save,nameFor}=ToneFiles;
    let mode='convert',rows=[],active=null,playUrl=null,playing=null,parked=null;
    const isLossy=()=>['mp3','m4a'].includes(ui.target.value);
    const key=()=>mode==='convert'?ui.target.value+(isLossy()?ui.rate.value:''):mode;
    const done=row=>mode==='analyze'?!!row.report:mode==='inspect'?!!row.meta:!!row.out&&row.outputKey===key();
    const error=row=>row.blocked||row.errors[key()]||'';
    const available=row=>!row.blocked&&!done(row);
    const busy=()=>!!active;
    function message(text='',alert=false){
      ui.message.textContent=text;ui.message.hidden=!text;ui.message.classList.toggle('tp-warn',alert);
    }
    function change(next){
      if(busy()||!modeText[next]||(next==='analyze'&&(!analyze||parked)))return;
      stopPreview();mode=next;message();paint();
    }
    function stopPreview(){
      if(playUrl){
        ui.audio.pause();ui.audio.removeAttribute('src');ui.audio.load();URL.revokeObjectURL(playUrl);
      }
      ui.preview.hidden=true;playing=playUrl=null;
    }
    async function preview(row){
      stopPreview();playing=row;
      ui.playing.textContent=outputName(row);
      ui.audio.src=playUrl=URL.createObjectURL(row.out.blob);
      ui.preview.hidden=false;
      try{await ui.audio.play()}catch{
        if(playing===row){stopPreview();message('浏览器无法直接试听这种原格式。可以保存后播放，或改转为 MP3。',true)}
      }
    }
    const outputName=row=>nameFor(row.file,row.out.ext);
    function rowAction(caption,callback,title){
      const button=document.createElement('button');
      button.textContent=caption;button.onclick=callback;button.disabled=busy();
      if(title)button.setAttribute('aria-label',title);
      return button;
    }
    function draw(row){
      const node=row.node,info=row.info;
      const state=error(row),ready=done(row);
      node.dataset.state=row.running?'run':state?'error':ready?'done':'pending';
      const desc=info.platform||info.route==='restricted'?info.group+' · ':'';
      const detected=info.platform?info.fmt:row.meta?.ext||info.fmt;
      const label=detected?detected.toUpperCase():info.label;
      const fmt=info.ext&&info.ext!==detected?info.ext.toUpperCase()+' → '+label:label;
      row.type.textContent=desc+fmt+' · '+size(row.file.size);
      row.metaLine.textContent=describe(row.meta);
      row.metaLine.hidden=!row.meta;
      const buttons=[];
      let text='待处理';
      if(row.running)text=row.step||'准备中';
      else if(state)text=state;
      else if(ready){
        if(mode==='convert'){
          text=(row.out.unchanged?(info.platform?'已提取':'保留原件'):'已生成')+' '+row.out.ext.toUpperCase()+' · '+size(row.out.blob.size);
          buttons.push(rowAction('试听',()=>preview(row),'试听 '+row.file.name),
            rowAction('保存',()=>save(row.out.blob,outputName(row)),'保存 '+outputName(row)));
        }else if(mode==='analyze'){
          const r=row.report;
          text=[r.genres[0].label,r.bpm?r.bpm+' BPM':'',r.key].filter(Boolean).join(' · ');
          if(onReport)buttons.push(rowAction('查看报告',()=>onReport(row),'查看 '+row.file.name+' 的报告'));
        }else text='已识别';
      }else if(mode==='convert')text=ui.target.value==='original'?'待提取':'→ '+ui.target.value.toUpperCase();
      else text=mode==='inspect'?'待识别':'待分析';
      row.status.textContent=text;
      if(state&&!row.blocked&&!row.running)buttons.push(rowAction('重试',()=>start([row])));
      const remove=rowAction('×',()=>{
        if(playing===row)stopPreview();
        rows=rows.filter(r=>r!==row);node.remove();message();paint();
      },'移除 '+row.file.name);
      remove.className='tp-remove';
      remove.hidden=!!parked;
      row.buttons.replaceChildren(...buttons,remove);
    }
    function create({file,path},info,blocked){
      const node=document.createElement('li');
      node.innerHTML='<span class="tp-index"></span><div class="tp-file"><strong></strong><small></small><small></small></div><span class="tp-status"></span><div class="tp-rowbuttons"></div>';
      const [number,details,status,buttons]=node.children;
      const [name,type,metaLine]=details.children;
      name.textContent=file.name;name.title=path;
      if(path!==file.name){
        const relative=document.createElement('small');
        relative.textContent=path.slice(0,-file.name.length);relative.className='tp-relative';details.append(relative);
      }
      return {file,path,info,blocked,errors:Object.create(null),node,number,type,metaLine,status,buttons};
    }

    function totals(){
      const success=rows.filter(done).length,failed=rows.filter(row=>!!error(row)).length;
      ui.totals.textContent=success+' 已完成 · '+(rows.length-success-failed)+' 待处理'+(failed?' · '+failed+' 未完成':'');
      ui.csv.hidden=mode==='convert'||!rows.length;
      ui.zip.hidden=!success||mode==='inspect'||mode==='convert'&&success<2;
      ui.zip.textContent=mode==='convert'?'打包 ZIP ('+success+')':'按曲风打包 ZIP';
      ui.csv.disabled=ui.zip.disabled=busy();
      ui.start.disabled=busy()||!rows.some(available);
      const allRetries=rows.some(available)&&rows.filter(available).every(row=>error(row));
      ui.start.textContent=allRetries?'重试失败项':rows.length&&success&&rows.some(available)?'继续处理':modeText[mode][4];
    }
    function paint(){
      const any=rows.length>0,convert=mode==='convert';
      tabs.forEach(btn=>{
        btn.setAttribute('aria-pressed',btn.dataset.mode===mode);
        btn.disabled=busy();
      });
      ui.title.textContent=parked?'当前歌曲':mode==='analyze'?'批量分析':'格式工具';
      tabs[2].hidden=!analyze||!!parked;
      ui.intake.hidden=!!parked;
      const [eyebrow,hint,sub,purpose]=modeText[mode];
      ui.kicker.textContent=eyebrow;
      ui.hint.textContent=any?'文件列表 · '+rows.length:hint;
      ui.sub.textContent=any?'拖入文件继续添加':sub;
      ui.pickText.textContent=any?'添加文件':'选择文件';
      ui.intake.classList.toggle('tp-compact',any);
      ui.clear.hidden=!any;ui.queue.hidden=!any;
      ui.control.hidden=!any&&!convert&&!busy();
      ui.targetLabel.hidden=!convert;
      ui.rateLabel.hidden=!convert||!isLossy();
      ui.purpose.textContent=purpose;ui.purpose.hidden=convert;
      ui.rule.textContent=convert?(ui.target.value==='original'?
        '普通音频保留原文件，兼容的平台文件提取内含音频，视频只取首条音轨。全程不重新编码。':
        isLossy()?'有损编码 · 44.1 kHz · 最多双声道。提高比特率无法补回已经损失的音质。':
        '输出 44.1 kHz / 16 位，最多双声道。需要保留源文件规格时请选择「保留原音频」。'):
        mode==='analyze'?'每首至少 10 秒。按首选曲风打包原文件副本，另附 CSV 报告。':
        '检查音轨信息，不会转码。切换到其他操作可继续使用这份列表。';
      ui.running.hidden=!busy();ui.stop.hidden=!busy();ui.start.hidden=busy()||!any;
      for(const x of [ui.pick,ui.pickFolder,ui.clear,ui.target,ui.rate])x.disabled=busy();
      totals();
      rows.forEach((row,i)=>{row.number.textContent=String(i+1).padStart(2,'0');draw(row)});
    }
    function progress(p,status){
      p=Math.min(100,Math.max(0,Math.floor(p)));
      ui.progress.value=p;ui.percent.textContent=p+'%';ui.step.textContent=status;
    }
    function begin(){
      active=new AbortController();
      stopPreview();message();onBusy?.(true);ui.stop.disabled=false;
      progress(0,'准备中');paint();return active.signal;
    }
    function finish(){
      active=null;onBusy?.(false);paint();
    }
    function explain(e){
      return e instanceof ToneMedia.MediaError?e.message:
        e?.name==='NotReadableError'?'浏览器无法访问这个文件，请重新选择。':'读取失败，请检查文件权限、格式或完整性。';
    }
    async function add(items,{folder=false,next=mode}={}){
      if(busy())return;
      change(next);
      const signal=begin();
      let added=0,ignored=0;
      try{
        const seen=new Set(rows.map(r=>[r.path,r.file.size,r.file.lastModified].join('\n')));
        const batch=document.createDocumentFragment();
        for(let i=0;i<items.length;i++){
          const {file,path=file.name}=items[i];
          if(signal.aborted)break;
          if(folder&&ToneFiles.ignore(path)){ignored++;continue}
          const id=[path,file.size,file.lastModified].join('\n');
          if(seen.has(id)){ignored++;continue}
          if(i%10===0)progress(i*100/items.length,'正在读取文件头 · '+(i+1)+' / '+items.length);
          let info,blocked='';
          try{
            info=await ToneMedia.identify(file);
            if(folder&&['sidecar','unknown'].includes(info.route)){ignored++;continue}
            if(info.blocked)blocked=info.help;
            else if(file.size>ToneMedia.maxSize)blocked='超过 200 MB，请先截取或缩小文件。';
          }catch(e){
            info={label:'无法读取',route:'unknown',ext:''};blocked=explain(e);
          }
          if(signal.aborted)break;
          const row=create({file,path},info,blocked);
          rows.push(row);batch.append(row.node);seen.add(id);added++;
        }
        ui.list.append(batch);
        if(signal.aborted)message('导入已停止。');
        else if(!added)message(rows.length?'没有新的音频文件，已略过重复项或附属文件。':'没有找到可导入的音频或视频。',true);
        else if(ignored)message('新增 '+added+' 个文件，已略过 '+ignored+' 个重复项或附属文件。');
      }finally{finish()}
      if(added&&!signal.aborted&&mode==='inspect'&&rows.some(available))await start(rows.filter(r=>available(r)&&!error(r)));
    }
    async function start(selection=rows){
      if(busy())return;
      const pending=selection.filter(available);
      if(!pending.length)return;
      const signal=begin();
      let completed=0,failures=0;
      try{
        for(const [index,row] of pending.entries()){
          if(signal.aborted)break;
          const label=(index+1)+' / '+pending.length+' · '+row.file.name+' · ';
          row.running=true;row.step='准备中';delete row.errors[key()];draw(row);progress(0,label+'准备中');
          let top=0;
          const opts={signal,onStep:(p,text)=>{
            if(signal.aborted)return;
            top=Math.max(top,p);progress(top,label+text);
            if(row.step!==text){row.step=text;row.status.textContent=text}
          }};
          try{
            if(mode==='convert'){
              const out=await ToneMedia.convert(row.file,ui.target.value,{...opts,rate:Number(ui.rate.value)});
              signal.throwIfAborted();
              row.out=out;row.outputKey=key();row.meta=out.meta;
            }else if(mode==='analyze'){
              const {report,peaks,track}=await analyze(row.file,{...opts,includeMeta:!row.meta});
              signal.throwIfAborted();
              row.report=report;row.peaks=peaks;
              if(track.meta)row.meta=track.meta;
            }else{
              const {meta}=await ToneMedia.inspect(row.file,opts);
              signal.throwIfAborted();row.meta=meta;
            }
            if(row.meta)delete row.errors.inspect;
            completed++;
          }catch(e){
            if(signal.aborted)break;
            row.errors[key()]=explain(e);failures++;
          }finally{row.running=false;draw(row);totals()}
        }
        if(signal.aborted)message('已停止。已完成的结果可以保存，点击开始可继续。');
        else if(failures)message('本次处理 '+(completed+failures)+' 个，成功 '+completed+' 个，失败 '+failures+' 个。'+(rows.some(r=>r.blocked)?'已跳过不兼容的文件。':''),true);
        else if(mode==='convert'&&completed===1)message('已处理完成。点击文件旁的「保存」下载副本。');
      }finally{finish()}
    }
    function spreadsheet(){
      const analysis=mode==='analyze';
      const cols=['文件名','相对路径','格式','来源','大小（字节）','时长（秒）','编码','采样率（Hz）','声道','音轨数','视频'];
      if(analysis)cols.push('首选曲风','匹配得分','细分风格','BPM','调性','曲风候选','乐器','情绪');
      cols.push('状态');
      const labels=arr=>arr?.map(item=>item.label).join(' / ');
      const data=rows.map(row=>{
        const m=row.meta,r=row.report;
        const values=[row.file.name,row.path,row.info.label,row.info.group,row.file.size,
          (m?.seconds||r?.duration)?.toFixed(2),m?.codec,m?.hz,m?.channels,m?.streams,m?m.video?'有':'无':''];
        if(analysis)values.push(r?.genres[0].label,r?(r.genres[0].score*100).toFixed(2)+'%':'',r?.styles[0].label,r?.bpm,r?.key,
          labels(r?.genres),labels(r?.instruments),labels(r?.moods));
        values.push(error(row)||(done(row)?'完成':'待处理'));
        return values;
      });
      return ToneFiles.csv([cols,...data]);
    }
    async function zip(){
      if(busy())return;
      const good=rows.filter(done),group=mode==='analyze';
      const entries=good.map(row=>group?{dir:row.report.genres[0].label,name:row.file.name,blob:row.file}:
        {name:outputName(row),blob:row.out.blob});
      if(group)entries.push({name:'曲风报告.csv',blob:spreadsheet()});
      const signal=begin();
      try{
        const blob=await ToneFiles.archive(entries,{signal,onStep:progress});
        signal.throwIfAborted();
        save(blob,group?'音纹-按曲风分类.zip':'音纹-转换结果.zip');
        message('已打包 '+good.length+' 个文件。未完成的项目未加入压缩包。');
      }catch(e){message(signal.aborted?'已取消打包。':explain(e),!signal.aborted)}
      finally{finish()}
    }
    // A conversion opened from a report must never process unrelated queue items.
    async function focus(file){
      if(busy()||parked)return;
      parked={rows,mode,target:ui.target.value,rate:ui.rate.value};
      rows=[];ui.list.replaceChildren();ui.target.value='original';
      await add(ToneFiles.list([file]),{next:'convert'});
    }
    function resume(){
      if(!parked||busy())return;
      stopPreview();
      const saved=parked;parked=null;rows=saved.rows;
      ui.list.replaceChildren(...rows.map(row=>row.node));
      ui.target.value=saved.target;ui.rate.value=saved.rate;change(saved.mode);
    }
    tabs.forEach(btn=>btn.onclick=()=>change(btn.dataset.mode));
    ui.rate.onchange=ui.target.onchange=()=>{stopPreview();message();paint()};
    ui.close.onclick=stopPreview;
    ui.pick.onclick=()=>ui.files.click();ui.pickFolder.onclick=()=>ui.folder.click();
    for(const input of [ui.files,ui.folder]){
      input.onchange=()=>{const items=ToneFiles.list(input.files);input.value='';if(items.length)add(items,{folder:input===ui.folder})};
    }
    ui.start.onclick=()=>start();
    ui.stop.onclick=()=>{if(active){active.abort();ui.stop.disabled=true;ui.step.textContent='正在停止'}};
    ui.clear.onclick=()=>{stopPreview();rows=[];ui.list.replaceChildren();message();paint()};
    ui.csv.onclick=()=>save(spreadsheet(),mode==='analyze'?'音纹-曲风报告.csv':'音纹-音轨信息.csv');
    ui.zip.onclick=zip;
    change('convert');
    return Object.freeze({add,change,busy,stopPreview,message,mode:()=>mode,count:()=>rows.length,
      focus,resume,focused:()=>!!parked});
  }
  return Object.freeze({mount});
})();
