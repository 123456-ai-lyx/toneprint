'use strict';
// Each invocation uses its own in-memory filesystem. No paths supplied by the user
// are passed to FFmpeg. Playlist/network/device demuxers are intentionally excluded.
const allowed='aac,ac3,aiff,amr,ape,asf,au,avi,caf,dsf,dts,eac3,flac,flv,iff,matroska,webm,mov,mp4,m4a,3gp,3g2,mj2,mp3,mpc,mpc8,mpeg,mpegts,mpegtsraw,mpegvideo,ogg,rm,tak,truehd,tta,w64,wav,wv';
const inputs=['-protocol_whitelist','file','-format_whitelist',allowed];
const mime={mp3:'audio/mpeg',flac:'audio/flac',wav:'audio/wav',m4a:'audio/mp4',ogg:'audio/ogg',opus:'audio/ogg',aac:'audio/aac',mp2:'audio/mpeg'};
const check=(condition,message)=>{if(!condition)throw new Error('input:'+message)};
const progress=(percent,status)=>postMessage({percent,status});
function metadata(ff,name){
  ff.reset();
  ff.ffprobe('-v','error',...inputs,'-show_entries','stream=index,codec_type,codec_name,channels,sample_rate,duration:stream_disposition=attached_pic:format=duration,format_name','-of','json','-o','/probe.json',name);
  let details;
  try{details=JSON.parse(ff.FS.readFile('/probe.json',{encoding:'utf8'}))}catch{}
  const streams=details?.streams||[], audio=streams.find(s=>s.codec_type==='audio');
  const video=streams.some(s=>s.codec_type==='video'&&!s.disposition?.attached_pic);
  check(audio,video?'只有视频画面，没有可读取的音轨。':'没有找到可读取的音轨。请检查容器、分片完整性或授权状态。');
  check(audio.codec_name&&audio.channels>0&&Number(audio.sample_rate)>0,'音轨编码无法确认。此文件可能不完整或需要原客户端授权。');
  const seconds=Number(audio.duration)||Number(details.format?.duration)||0;
  const container=details.format?.format_name?.split(',')[0]||'';
  return {codec:audio.codec_name,channels:audio.channels,hz:Number(audio.sample_rate),seconds,container,video,
    streams:streams.filter(s=>s.codec_type==='audio').length};
}
function canonical(meta,hint){
  const type=meta.container;
  if(type==='mov'){
    if(meta.video)return ['mp4','mov','3gp','3g2','m4v','m4s'].includes(hint)?hint:'mp4';
    return ['mov','3gp','3g2','m4b','m4s','mp4','m4a'].includes(hint)?hint:'m4a';
  }
  if(type==='matroska')return ['webm','weba','mkv','mka'].includes(hint)?hint:(meta.video?'mkv':'mka');
  if(type==='ogg')return meta.codec==='opus'?'opus':'ogg';
  if(type==='mp3'&&meta.codec==='mp2')return 'mp2';
  if(type==='aiff'&&['aifc','aif'].includes(hint))return hint;
  return ({asf:meta.video?'wmv':'wma',mpegts:'ts',mpegtsraw:'ts',iff:'dff',mpc8:'mpc',rm:'ra'})[type]||type||hint;
}
function plan(target,rate,meta){
  if(target==='original'){
    const copy={aac:'m4a',alac:'m4a',mp3:'mp3',mp2:'mp2',vorbis:'ogg',opus:'opus',flac:'flac',ac3:'ac3',eac3:'eac3',dts:'dts'};
    const ext=copy[meta.codec]||(meta.codec.startsWith('pcm_')?'wav':'');
    check(ext,'此音轨不支持直接分离，请改用 WAV、FLAC 或 MP3。');
    return {ext,args:['-c:a','copy']};
  }
  const channels=String(Math.min(meta.channels,2));
  const base=['-ac',channels,'-ar','44100'];
  if(target==='mp3')return {ext:'mp3',args:[...base,'-c:a','libmp3lame','-b:a',(rate||192)+'k']};
  if(target==='m4a')return {ext:'m4a',args:[...base,'-c:a','aac','-b:a',(rate||192)+'k']};
  if(target==='flac')return {ext:'flac',args:[...base,'-c:a','flac','-sample_fmt','s16','-compression_level','4']};
  return {ext:'wav',args:[...base,'-c:a','pcm_s16le']};
}
onmessage=async({data})=>{
  try{
    const {binary,file,hint,target,rate}=data;
    progress(3,'加载本地解码器');
    const ff=await createFFmpegCore({wasmBinary:new Uint8Array(await binary.arrayBuffer())});
    const input='/source.'+(/^[a-z0-9]{1,10}$/.test(hint)?hint:'bin');
    ff.FS.writeFile(input,new Uint8Array(await file.arrayBuffer()),{canOwn:true});
    progress(10,'检查容器和音轨');
    const meta=metadata(ff,input);
    meta.ext=canonical(meta,hint);
    if(target==='inspect'){
      postMessage({result:{meta}});return;
    }
    check(meta.seconds<=900.1,'音频超过 15 分钟，请先裁剪成单曲。');
    const extract=meta.video||meta.streams>1||['m4s','mkv','mka','m4v','mp4','mov','ts','3gp','3g2','avi','flv','mpeg'].includes(meta.ext);
    if(target==='original'&&!extract){
      postMessage({result:{meta,blob:file,ext:meta.ext,unchanged:true}});return;
    }
    const {ext,args}=plan(target,rate,meta);
    const output='/audio.'+ext;
    const label=target==='original'?'提取首条音轨':target==='listen'?'解码首条音轨':'生成 '+ext.toUpperCase();
    progress(14,label);
    let last=14;
    ff.setProgress(({progress:p})=>{
      const percent=Math.floor(14+80*Math.min(1,Math.max(0,p)));
      if(percent>last){last=percent;progress(percent,label)}
    });
    ff.reset();ff.setTimeout(200000);
    const rc=ff.exec('-hide_banner','-v','error',...inputs,'-i',input,'-map','0:a:0','-vn','-sn','-dn','-map_metadata','-1','-map_chapters','-1','-t','901',...args,output);
    if(rc!==0&&target!=='original'&&meta.codec==='flac'){
      // Older FFmpeg builds cannot decode FLAC 1.4 32-bit frames.
      postMessage({result:{meta,native:true}});return;
    }
    check(rc===0&&ff.FS.analyzePath(output).exists,target==='original'?'无法直接分离音轨，请改用 WAV 或 FLAC。':'音轨解码失败。请检查音频是否损坏、被保护或只包含片段。');
    progress(96,'校验输出音频');
    const outMeta=metadata(ff,output);
    check(outMeta.seconds<=900.5,'解码后时长超过 15 分钟，未保存截断的音频。');
    if(meta.seconds&&outMeta.seconds&&meta.container!=='aac'&&!meta.video)
      check(Math.abs(outMeta.seconds-meta.seconds)<Math.max(2,meta.seconds*.045),'输出时长异常，请检查源文件完整性。');
    const bytes=ff.FS.readFile(output);
    check(bytes.length>44&&outMeta.channels,'输出音频为空，请检查源文件。');
    const blob=new Blob([bytes],{type:mime[ext]||'application/octet-stream'});
    postMessage({result:{meta,blob,ext,seconds:outMeta.seconds,unchanged:false}});
  }catch(error){
    const detail=String(error.message||'');
    postMessage({error:detail.startsWith('input:')?detail.slice(6):'本地解码器无法处理此文件，请检查格式与完整性。',code:'decode'});
  }
};
