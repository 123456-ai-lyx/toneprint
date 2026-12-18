'use strict';
const ToneFiles=(()=>{
  function safe(value){
    let s=String(value).normalize('NFC').replace(/[\\/:*?"<>|\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,'_')
      .replace(/^[ .]+|[ .]+$/g,'');
    s=Array.from(s).slice(0,100).join('').replace(/[ .]+$/g,'');
    if(/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(s))s='_'+s;
    return s||'音频';
  }
  function nameFor(file,ext){
    const name=typeof file==='string'?file:file.name;
    return safe(ToneFormats.stem(name)) + '.' + safe(ext).toLowerCase();
  }
  function unique(entries){
    const seen=new Set();
    return entries.map(({name,dir,blob})=>{
      const dot=name.lastIndexOf('.');
      const stem=safe(dot>0?name.slice(0,dot):name),ext=dot>0?'.'+safe(name.slice(dot+1)):'';
      const start=(dir?safe(dir)+'/':'')+stem;
      let path=start+ext,n=2;
      while(seen.has(path.toLowerCase()))path=start+' ('+(n++)+')'+ext;
      seen.add(path.toLowerCase());
      return {path,blob};
    });
  }
  function save(blob,name){
    const a=document.createElement('a');
    a.download=name;a.href=URL.createObjectURL(blob);
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  function csv(rows){
    const quote=value=>{
      let s=String(value??'').replace(/[\r\n\t]/g,' ');
      if(/^[\s\u0000-\u001f]*[=+\-@＝＋－＠]/u.test(s))s="'"+s;
      return '"'+s.replaceAll('"','""')+'"';
    };
    return new Blob(['\ufeff',rows.map(row=>row.map(quote).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
  }
  const maxZip=768*1024*1024;
  async function archive(entries,opts){
    if(entries.reduce((n,e)=>n+e.blob.size,0)>maxZip)
      throw new ToneMedia.MediaError('本批合计超过 768 MB。请分批打包或逐个保存。','size');
    return ToneRuntime.task(['media/vendor/fflate.js','media/zip.js'],{entries:unique(entries)},opts);
  }
  const ignore=path=>path.split('/').some(piece=>piece.startsWith('.')||piece==='node_modules'||piece==='__MACOSX');
  function list(files){
    return Array.from(files,file=>({file,path:file.webkitRelativePath||file.name}));
  }
  async function drop(transfer){
    // Resolve entries before the drag data store is released by the browser.
    const roots=Array.from(transfer.items||[],item=>({entry:item.webkitGetAsEntry?.(),file:item.getAsFile?.()}));
    const folder=roots.some(r=>r.entry?.isDirectory);
    if(!folder)return {items:list(transfer.files),folder};
    const items=[];
    async function visit(entry,prefix=''){
      const path=prefix+entry.name;
      if(ignore(path))return;
      if(entry.isFile){
        const file=await new Promise((ok,bad)=>entry.file(ok,bad));
        items.push({file,path});return;
      }
      const reader=entry.createReader();
      for(;;){
        const children=await new Promise((ok,bad)=>reader.readEntries(ok,bad));
        if(!children.length)break;
        for(const child of children)await visit(child,path+'/');
      }
    }
    for(const {entry,file} of roots){
      if(entry)await visit(entry);
      else if(file)items.push({file,path:file.name});
    }
    return {items,folder};
  }
  function size(n){
    return n>=1048576?(n/1048576).toFixed(1)+' MB':n>=1024?Math.ceil(n/1024)+' KB':n+' B';
  }
  function time(seconds){
    if(!seconds)return '时长未知';
    if(seconds<1)return '不足 1 秒';
    const n=Math.round(seconds);
    return Math.floor(n/60)+':'+String(n%60).padStart(2,'0');
  }
  function describe(meta){
    if(!meta)return '';
    const channels=({1:'单声道',2:'立体声'})[meta.channels]||meta.channels+' 声道';
    const codec=({wmav1:'WMA 1',wmav2:'WMA 2',pcm_s16le:'PCM 16-bit',pcm_s24le:'PCM 24-bit'})[meta.codec]||meta.codec.toUpperCase();
    return [codec,Number((meta.hz/1000).toFixed(2))+' kHz',channels,time(meta.seconds),
      meta.video?'含视频':'',meta.streams>1?'共 '+meta.streams+' 条音轨':''].filter(Boolean).join(' · ');
  }
  return Object.freeze({list,drop,ignore,save,nameFor,archive,csv,size,time,describe,maxZip});
})();
