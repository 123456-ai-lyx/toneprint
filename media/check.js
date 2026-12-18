'use strict';
// The smoke test is deliberately independent of AI models, third-party audio and private files.
function testWave(){
  const hz=44100,n=hz*2;
  const bytes=new ArrayBuffer(44+n*2),view=new DataView(bytes);
  const word=(offset,num)=>view.setUint16(offset,num,true);
  const integer=(offset,num)=>view.setUint32(offset,num,true);
  const text=(offset,value)=>[...value].forEach((c,i)=>view.setUint8(offset+i,c.charCodeAt(0)));
  text(0,'RIFF');integer(4,36+n*2);text(8,'WAVEfmt ');integer(16,16);word(20,1);word(22,1);
  integer(24,hz);integer(28,hz*2);word(32,2);word(34,16);text(36,'data');integer(40,n*2);
  for(let i=0;i<n;i++)view.setInt16(44+2*i,Math.round(12000*Math.sin(2*Math.PI*440*i/hz)),true);
  return new File([bytes],'tone.wav',{type:'audio/wav'});
}
const start=document.getElementById('start'),statusLine=document.getElementById('status');
const tests=document.getElementById('tests');
const expect=(value,reason)=>{if(!value)throw new Error(reason)};
start.onclick=async()=>{
  start.disabled=true;tests.replaceChildren();delete statusLine.dataset.done;
  const wave=testWave();
  let total=0,passed=0;
  async function test(name,fn){
    total++;
    const line=document.createElement('li');
    tests.append(line);line.textContent=name+'　正在检查';
    try{
      await fn();passed++;line.textContent=name+'　通过';line.style.color='#1c673e';
    }catch(e){
      line.textContent=name+'　失败 · '+e.message;line.style.color='#a53615';
    }
  }
  statusLine.textContent='正在自检';
  await test('文件头与复合后缀',async()=>{
    const wrong=await ToneMedia.identify(wave,'song.mp3');
    expect(wrong.fmt==='wav','未识别 WAV 文件头');
    expect(ToneFormats.suffix('song.KGG.FlAc')==='kgg.flac','复合后缀未匹配');
  });
  await test('无效输入提示',async()=>{
    for(const name of ['song.cue','song.lrc','list.m3u8','part.m4s','song.kgg.flac']){
      const result=await ToneMedia.identify(new File(['test'],name));
      expect(result.blocked&&result.help,name+' 应给出原因');
    }
  });
  await test('音轨信息',async()=>{
    const {meta}=await ToneMedia.inspect(wave);
    expect(meta.hz===44100&&meta.channels===1&&Math.abs(meta.seconds-2)<.01,'音轨信息不一致');
  });
  for(const target of ToneMedia.targets){
    await test((target==='original'?'保留原音频':target.toUpperCase())+' 与重新解码',async()=>{
      const {blob,ext}=await ToneMedia.convert(wave,target,{rate:192});
      const input=new File([blob],'out.'+ext,{type:blob.type});
      const {meta}=await ToneMedia.inspect(input);
      const codec=({m4a:'aac',wav:'pcm_s16le',original:'pcm_s16le'})[target]||target;
      expect(meta.codec===codec&&meta.channels===1&&meta.hz===44100,'输出编码或规格异常');
      if(target==='original'){
        const before=new Uint8Array(await wave.arrayBuffer()),after=new Uint8Array(await blob.arrayBuffer());
        expect(before.length===after.length&&before.every((v,i)=>v===after[i]),'原始音频发生变化');
      }
      const {samples}=await ToneMedia.decode(input);
      expect(Math.abs(samples.length-32000)<1800,'解码时长不正确');
      let crossings=0,energy=0;
      for(let i=8001;i<=24000;i++){
        energy+=samples[i]**2;
        if(samples[i-1]<0&&samples[i]>=0)crossings++;
      }
      expect(Math.abs(crossings-440)<3&&energy>10,'解码频率或振幅异常');
    });
  }
  await test('取消操作',async()=>{
    const c=new AbortController();c.abort();
    try{await ToneMedia.inspect(wave,{signal:c.signal})}
    catch(e){if(e.name==='AbortError')return;throw e}
    throw Error('取消未生效');
  });
  await test('同名文件打包',async()=>{
    const pair=Array.from({length:2},()=>({name:'曲目.wav',blob:wave}));
    const blob=await ToneFiles.archive(pair);
    const bytes=new Uint8Array(await blob.arrayBuffer());
    expect(bytes[0]===80&&bytes[1]===75&&bytes.length>2*wave.size,'ZIP 大小或签名异常');
    expect(new TextDecoder().decode(bytes.slice(-200)).includes('曲目 (2).wav'),'ZIP 文件重名');
  });
  statusLine.textContent=passed+' / '+total+' 项通过';statusLine.dataset.done='true';
  start.disabled=false;start.textContent='重新检查';
};
