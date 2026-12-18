'use strict';
// Read only packaged, fixed paths. Worker code is identical for file:// and static hosting.
const ToneRuntime=(()=>{
  const here=document.currentScript.src;
  const root=here&&new URL('../',here);
  const embedded=!!document.getElementById('portable-flag');
  const blobs=new Map(),scripts=new Map();
  class MediaError extends Error {
    constructor(message,code='media'){super(message);this.name='MediaError';this.code=code}
  }
  async function inflate(blob){
    const magic=new Uint8Array(await blob.slice(0,2).arrayBuffer());
    if(magic[0]!==31||magic[1]!==139)return blob;
    if(!globalThis.DecompressionStream)throw new MediaError('请用新版 Edge 或 Chrome 打开，当前浏览器不支持解压组件。','version');
    return new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).blob();
  }
  async function load(path){
    if(!/^[\w./-]+$/.test(path)||path.includes('..')||path.startsWith('/'))throw new Error('Invalid resource path');
    if(embedded){
      const el=document.getElementById('packed-'+path);
      if(!el)throw new MediaError('离线文件缺少组件，请重新获取完整版本。','bundle');
      const base64=el.textContent.trim();
      const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(base64):Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
      const contents=await inflate(new Blob([bytes]));
      return new Blob([contents],{type:el.dataset.mime||'application/octet-stream'});
    }
    if(location.protocol==='file:')throw new MediaError('请用 start.cmd 启动项目，或直接双击打包好的离线 HTML。','location');
    const url=path.startsWith('media/')?new URL(path.slice(6),here):new URL(path,root);
    const response=await fetch(url,{mode:'same-origin',redirect:'error'});
    if(!response.ok)throw new MediaError('缺少本地组件 '+path+'，请检查项目目录。','resource');
    const data=await response.blob();
    return path.endsWith('.gz')?inflate(data):data;
  }
  function get(path){
    if(!blobs.has(path))blobs.set(path,load(path).catch(e=>{blobs.delete(path);throw e}));
    return blobs.get(path);
  }
  async function resources(paths){
    const entries=await Promise.all(paths.map(async path=>[path,await get(path)]));
    return Object.fromEntries(entries);
  }
  async function task(paths,message,{signal,onStep,transfer=[],timeout=240000}={}){
    signal?.throwIfAborted();
    const key=paths.join('|');
    if(!scripts.has(key)){
      const parts=await Promise.all(paths.map(get));
      if(!scripts.has(key)){
        const code=parts.flatMap(blob=>[blob,'\n;\n']);
        if(paths.includes('media/vendor/um.js'))code.unshift('var exports={};\n');
        scripts.set(key,URL.createObjectURL(new Blob(code,{type:'text/javascript'})));
      }
    }
    signal?.throwIfAborted();
    return new Promise((resolve,reject)=>{
      const worker=new Worker(scripts.get(key)),abort=()=>finish(signal.reason);
      const timer=setTimeout(()=>finish(new MediaError('处理超时，请尝试更短的音频。','timeout')),timeout);
      function finish(err,value){
        clearTimeout(timer);worker.terminate();signal?.removeEventListener('abort',abort);
        if(err)reject(err);else resolve(value);
      }
      signal?.addEventListener('abort',abort,{once:true});
      worker.onmessage=({data})=>{
        if(data.error)finish(new MediaError(data.error,data.code));
        else if(data.result!==undefined)finish(null,data.result);
        else onStep?.(data.percent,data.status);
      };
      worker.onerror=event=>{
        console.warn('Worker:',paths.at(-1),event.message);
        finish(new MediaError('本地处理组件运行失败，请检查文件是否完整，或使用新版 Edge / Chrome。','worker'));
      };
      worker.onmessageerror=()=>finish(new MediaError('浏览器无法传递此文件，请缩小文件后重试。'));
      try{worker.postMessage(message,transfer)}catch(err){finish(err)}
    });
  }
  return Object.freeze({embedded,get,resources,task,MediaError});
})();
