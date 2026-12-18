'use strict';
// Optional consumer of ToneMedia. The format tool never imports these models.
const ToneAnalysis=(()=>{
  const scripts=['assets/essentia-wasm.web.js','assets/essentia.js-core.min.js','assets/ort.wasm.min.js','engine.js'];
  const models=['discogs','mtg_jamendo_genre','mtg_jamendo_moodtheme','mtg_jamendo_instrument'];
  const resources=['assets/essentia-wasm.web.wasm','assets/ort-wasm-simd-threaded.mjs','assets/ort-wasm-simd-threaded.wasm',
    ...models.flatMap(name=>['models/'+name+'.json','models/'+name+'.onnx'])];
  function waveform(samples){
    const n=500,peaks=[];
    for(let i=0;i<n;i++){
      let peak=0;
      const end=Math.floor((i+1)*samples.length/n);
      for(let j=Math.floor(i*samples.length/n);j<end;j++)peak=Math.max(peak,Math.abs(samples[j]));
      peaks.push(peak);
    }
    const max=Math.max(1e-7,...peaks);
    return peaks.map(x=>x/max);
  }
  async function run(file,{name=file.name,signal,onStep,includeMeta=false}={}){
    const started=performance.now();
    const {track,samples}=await ToneMedia.decode(file,{name,signal,includeMeta,onStep:(p,s)=>onStep?.(Math.ceil(p*.19),s)});
    if(track.seconds<9.999)throw new ToneMedia.MediaError('分析需要至少 10 秒的音频。短片段可以使用格式转换。','duration');
    signal?.throwIfAborted();
    const peaks=waveform(samples);
    onStep?.(20,'准备本地模型');
    const files=await ToneRuntime.resources(resources);
    const result=await ToneRuntime.task(scripts,{files,signal:samples},{
      signal,transfer:[samples.buffer],onStep:(p,s)=>onStep?.(20+Math.floor(.8*p),s)
    });
    const elapsed=((performance.now()-started)/1000).toFixed(1);
    const report={...result,name,duration:track.seconds,elapsed,format:track.ext,source:track.info.label};
    onStep?.(100,'分析完成');
    return {track,peaks,report};
  }
  return Object.freeze({run});
})();
