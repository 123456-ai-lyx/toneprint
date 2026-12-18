'use strict';
// File-only adapters. No login, remote metadata, app directories, or external keys.
function readNcm(bytes){
  const view=new DataView(bytes.buffer);
  const read=i=>view.getUint32(i,true);
  if(String.fromCharCode(...bytes.subarray(0,8))!=='CTENFDAM')throw Error('invalid');
  const n=read(10);
  if(!n||n>65536||n%16)throw Error('invalid');
  const m=read(n+14);
  if(m>4*1024*1024)throw Error('invalid');
  const coverAt=n+23+m;
  const space=read(coverAt),size=read(coverAt+4);
  if(coverAt+8+Math.max(space,size)+32>bytes.length)throw Error('invalid');
  if(space<size)view.setUint32(coverAt,size,true);
  return NcmDump.parseNcm(bytes).audio;
}

function localPayload(bytes,info){
  const route=info.route;
  if(bytes.length<32)throw Error('short');
  if(route==='ncm')return readNcm(bytes);
  if(route==='uc'){
    for(let i=0;i<bytes.length;i++)bytes[i]^=0xa3;
    return bytes;
  }
  const u=self.exports,head=bytes.subarray(0,1024);
  let codec,offset=0,end=bytes.length;
  if(route==='qq'){
    const footer=u.QMCFooter.parse(bytes.subarray(-20480));
    if(footer?.ekey){
      end-=footer.size;
      codec=new u.QMC2(footer.ekey);
    }else if(footer?.mediaName){
      throw Error('external');
    }else{
      u.decryptQMC1(bytes,0);
      return bytes;
    }
  }else if(route==='kg'){
    const header=new u.KuGouHeader(head);
    offset=header.offsetToData;
    if(header.version>=5)throw Error('external');
    codec=u.KuGou.from_header(head);
  }else if(route==='kw'){
    offset=1024;
    codec=new u.KWMDecipher(u.KuwoHeader.parse(head));
  }else if(route==='migu'){
    codec=u.Migu3D.fromHeader(bytes.subarray(0,256));
  }else if(route==='ximalaya'&&head.length===1024){
    if(info.ext==='x2m')u.decryptX2MHeader(head);else u.decryptX3MHeader(head);
    return bytes;
  }else throw Error('unsupported');
  if(!Number.isSafeInteger(offset)||offset<0||offset>=end-32)throw Error('invalid');
  const audio=bytes.subarray(offset,end);
  for(let i=0;i<audio.length;i+=1048576){
    codec.decrypt(audio.subarray(i,i+1048576),i);
  }
  return audio;
}

onmessage=async({data:{info,file}})=>{
  try{
    const bytes=localPayload(new Uint8Array(await file.arrayBuffer()),info);
    const sig=ToneFormats.audioSignature(bytes);
    if(!sig)throw Error('invalid');
    const ext=sig==='mp4'?'m4a':sig;
    const blob=new Blob([bytes],{type:'audio/'+({mp3:'mpeg',m4a:'mp4'}[ext]||ext)});
    postMessage({result:{blob,ext}});
  }catch(e){
    const hints={
      ncm:'无法读取 NCM，请检查下载是否完整及版本是否兼容。',
      uc:'此网易云缓存无法还原为完整音频，请使用完整的下载文件。',
      qq:'该 QQ 音乐文件未能独立读取。新版或缺少授权信息的文件请使用原客户端支持的导出版本。',
      kg:'此酷狗文件需要原客户端信息，或文件版本不兼容。',
      kw:'此酷我文件版本不兼容、内容不全或需要原客户端授权。'
    };
    postMessage({error:hints[info.route]||info.group+'的此版本未能读取。请提供完整的通用音频。',code:'platform'});
  }
};
