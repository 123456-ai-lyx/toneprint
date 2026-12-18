'use strict';
// Public, headless browser API. All operations take local File/Blob instances.
const ToneMedia=(()=>{
  const {MediaError,get,task}=ToneRuntime;
  const maxSize=200*1024*1024;
  const maxDuration=900;
  const targets=['original','mp3','wav','flac','m4a'];
  const fast=['mp3','flac','wav','ogg','oga','opus','aac'];
  function check(signal){signal?.throwIfAborted()}
  const note=(opts,p,s)=>opts.onStep?.(p,s);
  async function prepare(file,opts){
    const {signal}=opts;
    check(signal);
    note(opts,1,'识别文件头');
    const info=await ToneFormats.identify(file,opts.name||file.name||'audio');
    if(info.blocked)throw new MediaError(info.help,info.route);
    if(file.size>maxSize)throw new MediaError('文件超过 200 MB，请先缩小文件或截取单曲。','size');
    let blob=file,ext=info.fmt;
    if(info.platform){
      note(opts,3,'读取'+info.group+'文件');
      const deps=['media/formats.js'];
      if(info.route==='ncm')deps.push('media/vendor/ncmdump.umd.min.js');
      else if(info.route!=='uc')deps.push('media/vendor/um.js');
      ({blob,ext}=await task([...deps,'media/unpack.js'],{file,info},{signal,timeout:45000}));
    }
    check(signal);
    return {file,info,blob,ext};
  }
  // Some browsers decode newer FLAC streams than the bundled FFmpeg.
  // Reuse the losslessly extracted track, never the low-rate analysis signal.
  async function nativeWave(blob,meta,opts){
    check(opts.signal);
    note(opts,15,'使用浏览器解码 FLAC');
    let audio;
    try{
      audio=await new OfflineAudioContext(1,1,44100).decodeAudioData(await blob.arrayBuffer());
    }catch{
      throw new MediaError('当前浏览器无法解码这种 FLAC，可尝试「保留原音频」。','flac');
    }
    if(!audio.length||audio.duration>maxDuration+.1||meta.seconds&&Math.abs(audio.duration-meta.seconds)>2)
      throw new MediaError('FLAC 音轨时长超限或不完整。','duration');
    if(audio.numberOfChannels>2){
      const ctx=new OfflineAudioContext(2,audio.length,44100);
      const node=ctx.createBufferSource();
      node.buffer=audio;node.connect(ctx.destination);node.start();
      audio=await ctx.startRendering();
    }
    const n=audio.numberOfChannels,bytes=audio.length*n*2,header=new DataView(new ArrayBuffer(44));
    const tag=(offset,text)=>[...text].forEach((c,i)=>header.setUint8(offset+i,c.charCodeAt(0)));
    const short=(offset,value)=>header.setUint16(offset,value,true);
    const long=(offset,value)=>header.setUint32(offset,value,true);
    tag(0,'RIFF');long(4,bytes+36);tag(8,'WAVEfmt ');long(16,16);short(20,1);short(22,n);
    long(24,44100);long(28,44100*n*2);short(32,n*2);short(34,16);tag(36,'data');long(40,bytes);
    const parts=[header],channels=Array.from({length:n},(_,i)=>audio.getChannelData(i));
    const chunk=524288;
    for(let i=0;i<audio.length;i+=chunk){
      check(opts.signal);
      const count=Math.min(chunk,audio.length-i),block=new Int16Array(count*n);
      for(let j=0;j<count;j++)for(let c=0;c<n;c++){
        const v=Math.round(channels[c][i+j]*32768);
        block[j*n+c]=Math.max(-32768,Math.min(32767,v));
      }
      parts.push(new Blob([block]));
      await new Promise(r=>setTimeout(r,0));
    }
    return {blob:new Blob(parts,{type:'audio/wav'}),ext:'wav',seconds:audio.duration,unchanged:false,meta};
  }
  async function run(source,target,opts){
    note(opts,4,'准备音轨');
    const binary=await get('media/vendor/ffmpeg-core.wasm.gz');
    const out=await task(['media/vendor/ffmpeg-core.js','media/ffmpeg-worker.js'],
      {binary,target,file:source.blob,hint:source.ext,rate:Number(opts.rate)||192},
      {signal:opts.signal,onStep:(percent,status)=>note(opts,Math.max(5,percent),status)});
    if(!out.native)return out;
    const original=await run(source,'original',{signal:opts.signal});
    const wave=await nativeWave(original.blob,out.meta,opts);
    if(target==='listen'||target==='wav')return wave;
    const converted=await run(wave,target,opts);
    return {...converted,meta:out.meta};
  }
  function probe(blob,signal){
    return new Promise((resolve,reject)=>{
      check(signal);
      const el=new Audio(),url=URL.createObjectURL(blob);
      const abort=()=>end(signal.reason);
      const timer=setTimeout(()=>end(new MediaError('媒体时长读取超时。')),12000);
      function end(err,duration){
        clearTimeout(timer);signal?.removeEventListener('abort',abort);
        el.onloadedmetadata=el.onerror=null;
        el.removeAttribute('src');el.load();URL.revokeObjectURL(url);
        if(err)reject(err);else resolve(duration);
      }
      signal?.addEventListener('abort',abort,{once:true});
      el.preload='metadata';
      el.onloadedmetadata=()=>Number.isFinite(el.duration)&&el.duration>0?end(null,el.duration):end(new MediaError('时长未知。'));
      el.onerror=()=>end(new MediaError('浏览器无法直接播放。'));
      el.src=url;
    });
  }
  async function inspect(file,opts={}){
    const source=await prepare(file,opts);
    const {meta}=await run(source,'inspect',opts);
    return {info:source.info,meta};
  }
  async function convert(file,target='original',opts={}){
    if(!targets.includes(target))throw new MediaError('输出格式无效。');
    if(['m4a','mp3'].includes(target)&&opts.rate!=null&&![128,192,320].includes(Number(opts.rate)))throw new MediaError('不支持该比特率。');
    const source=await prepare(file,opts);
    const out=await run(source,target,opts);
    if(!out.blob?.size)throw new MediaError('未生成有效音频。');
    check(opts.signal);
    return {...out,info:source.info};
  }
  async function open(file,opts={}){
    const source=await prepare(file,opts);
    let {info,blob,ext}=source;
    let seconds=0,meta=null;
    if(fast.includes(ext)&&!opts.force){
      try{seconds=await probe(blob,opts.signal)}catch{check(opts.signal)}
    }
    if(!seconds){
      const out=await run(source,'listen',opts);
      blob=out.blob;meta=out.meta;ext=meta.ext;seconds=await probe(blob,opts.signal);
    }
    if(seconds>maxDuration+.1)throw new MediaError('音轨超过 15 分钟，请先裁剪。','duration');
    return {name:info.name,info,meta,ext,blob,seconds,file,original:source.blob,originalExt:source.ext};
  }
  async function decode(file,opts={}){
    const track=await open(file,opts);
    const ctx=new OfflineAudioContext(1,1,16000);
    let buffer;
    try{
      buffer=await ctx.decodeAudioData(await track.blob.arrayBuffer());
    }catch(e){
      check(opts.signal);
      if(!opts.force&&!track.meta)return decode(file,{...opts,force:true});
      throw new MediaError('无法读取声音波形。','decode');
    }
    check(opts.signal);
    if(buffer.duration>maxDuration+.1)throw new MediaError('解码时长超过 15 分钟，请先截取单曲。','duration');
    const samples=new Float32Array(buffer.length);
    for(let c=0;c<buffer.numberOfChannels;c++){
      const data=buffer.getChannelData(c);
      for(let i=0;i<data.length;i++)samples[i]+=data[i]/buffer.numberOfChannels;
    }
    if(opts.includeMeta&&!track.meta){
      // A native decode alone does not tell us the source codec or sample rate.
      try{
        const {meta}=await run({blob:track.original,ext:track.originalExt},'inspect',{signal:opts.signal});
        track.meta=meta;track.ext=meta.ext;
      }catch{check(opts.signal)} // Preserve the valid waveform if probing is unavailable.
    }
    return {track:{...track,seconds:buffer.duration},samples};
  }
  return Object.freeze({identify:ToneFormats.identify,inspect,convert,open,decode,targets:Object.freeze(targets),
    accept:ToneFormats.accept,MediaError,maxSize,maxDuration});
})();
globalThis.ToneMedia=ToneMedia;
