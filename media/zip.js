'use strict';
// Use ZIP store mode. Audio is often already compressed. Read one chunk at a time.
onmessage=async({data:{entries}})=>{
  try{
    const total=entries.reduce((sum,entry)=>sum+entry.blob.size,0);
    let done=0,last=-1;
    const parts=[],zip=new fflate.Zip((err,chunk,final)=>{
      if(err)throw err;
      if(chunk.length)parts.push(new Blob([chunk]));
      if(final)postMessage({result:new Blob(parts,{type:'application/zip'})});
    });
    const size=1024*1024;
    for(const {path,blob} of entries){
      const file=new fflate.ZipPassThrough(path);
      zip.add(file);
      if(!blob.size)file.push(new Uint8Array(0),true);
      for(let pos=0;pos<blob.size;pos+=size){
        const bytes=new Uint8Array(await blob.slice(pos,pos+size).arrayBuffer());
        file.push(bytes,pos+size>=blob.size);
        done+=bytes.length;
        const percent=Math.floor(100*done/total);
        if(percent>last){last=percent;postMessage({percent,status:'正在打包'})}
      }
    }
    zip.end();
  }catch{postMessage({error:'打包失败，请尝试分批下载。',code:'zip'})}
};
