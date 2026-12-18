'use strict';
// No DOM, model, or codec dependencies. The first pass reads at most 64 KiB.
const ToneFormats=(()=>{
  const kinds=new Map();
  function add(group,route,list,help=''){
    for(const ext of list.split(' '))kinds.set(ext,{group,route,help});
  }
  add('通用音频','audio','mp3 mp2 flac wav wave w64 aac aif aiff aifc wma ape wv tta caf au snd ac3 eac3 dts dsf dff oga ogg opus mpc tak amr spx ra m4a m4b alac');
  add('音视频容器','container','mp4 mov m4v mkv mka webm weba 3gp 3g2 ts mts m2ts avi flv mpg mpeg wmv asf ogv vob');
  add('分段媒体','segment','m4s');
  add('网易云音乐','ncm','ncm');
  add('网易云缓存','uc','uc uc!');
  add('QQ 音乐','qq','qmc qmc0 qmc2 qmc3 qmc4 qmc6 qmc8 qmcflac qmcogg tkm mflac mgg mmp4 mflac0 mflach mflacm mgg0 mgg1 mggl mgalaxy mflac1 mflaca mflacl mgga mggh mggm bkcmp3 bkcm4a bkcflac bkcwav bkcape bkcogg bkcwma mflac0.flac mgg1.ogg mflac.flac mgg.ogg mmp4.mp4');
  add('酷狗音乐','kg','kgm kgma vpr kgm.flac vpr.flac kgma.flac');
  add('酷我音乐','kw','kwm kwma');
  add('咪咕音乐','migu','mg3d');
  add('喜马拉雅','ximalaya','x2m x3m');
  add('酷狗音乐','restricted','kgg kgg.flac','KGG 通常需要原客户端的授权信息。此工具不读取账号或客户端数据库，请使用可独立播放的音频。');
  add('腾讯系旧格式','restricted','tm0 tm2 tm3 tm6','该旧版容器尚未验证，请使用完整的标准音频。');
  add('汽水音乐缓存','restricted','mdl','可能为应用专用缓存或分片，无法仅靠此文件确认完整音轨。');
  add('JOOX','restricted','joox ofl_en','该文件可能依赖原设备授权，不能保证独立读取。');
  add('Apple 受保护音频','restricted','m4p','该类受保护音频需在原应用中播放，请提供可导出的音频版本。');
  add('XM 格式','restricted','xm','此后缀可能对应不同平台或模块音乐，尚不能可靠解码。');
  add('歌词或字幕','sidecar','krc lrc qrc yrc srt ass vtt','歌词或字幕没有音轨，请选择配套的音频文件。');
  add('分轨索引','sidecar','cue','CUE 只记录分轨位置，请选择配套的 APE、FLAC 或 WAV 音频。');
  add('播放列表','sidecar','m3u m3u8 pls xspf','播放列表不含音轨，请选择实际音频。');
  add('附属文件','sidecar','jpg jpeg png gif webp bmp json txt pdf log nfo xml db ini url lnk zip rar 7z','附属文件不参与音乐分析。');
  const suffixes=[...kinds.keys()].sort((a,b)=>b.length-a.length);
  function suffix(name){
    const lower=String(name).toLowerCase().trim();
    return suffixes.find(k=>lower.endsWith('.'+k))||lower.match(/\.([a-z0-9!_]{1,14})$/)?.[1]||'';
  }
  const pretty={qq:'QQ 音乐',ncm:'网易云音乐',kg:'酷狗音乐',kw:'酷我音乐',uc:'网易云缓存',migu:'咪咕音乐',ximalaya:'喜马拉雅'};
  function audioSignature(bytes,skipTag=true){
    const head=String.fromCharCode(...bytes.subarray(0,16));
    if(head.startsWith('fLaC'))return 'flac';
    if(head.startsWith('OggS'))return 'ogg';
    if(head.startsWith('RIFF')&&head.slice(8,12)==='WAVE')return 'wav';
    if(head.startsWith('FORM')&&/^AIF[FC]/.test(head.slice(8)))return 'aiff';
    if(head.startsWith('MAC '))return 'ape';
    if(head.startsWith('wvpk'))return 'wv';
    if(head.startsWith('TTA1'))return 'tta';
    if(head.startsWith('caff'))return 'caf';
    if(head.startsWith('DSD '))return 'dsf';
    if(head.startsWith('FRM8')&&head.slice(12,16)==='DSD ')return 'dff';
    if(head.startsWith('.snd'))return 'au';
    if(head.startsWith('ID3')&&skipTag){
      // An ID3v2 tag can precede AAC, MP2 or FLAC as well as MP3.
      let n=0;
      for(let i=6;i<10;i++)n=n*128+(bytes[i]&127);
      const offset=10+n+(bytes[3]===4&&bytes[5]&16?10:0);
      if(offset+4<=bytes.length)return audioSignature(bytes.subarray(offset),false)||'mp3';
      return 'mp3';
    }
    if(head.slice(4,8)==='ftyp')return 'mp4';
    if(head.startsWith('\x1aE\xdf\xa3'))return 'mkv';
    if(head.startsWith('\x30\x26\xb2\x75'))return 'wma';
    if(bytes[0]===255&&(bytes[1]&0xf6)===0xf0)return 'aac';
    if(bytes[0]===255&&(bytes[1]&0xe6)===0xe2)return 'mp3';
    if(bytes[0]===255&&(bytes[1]&0xe6)===0xe4)return 'mp2';
    return '';
  }
  function detect(bytes,name){
    const ext=suffix(name);
    const rule=kinds.get(ext)||{group:'未知格式',route:'unknown',help:'无法确认音频格式，请使用完整的音乐文件。'};
    const magic=String.fromCharCode(...bytes.subarray(0,24));
    const sig=audioSignature(bytes);
    let {route,group,help=''}=rule;
    let fmt=ext;
    if(magic.startsWith('CTENFDAM')){route='ncm';fmt='ncm';group=pretty.ncm;help=''}
    else if(magic.startsWith('yeelion-kuwo')||magic.startsWith('Kuwo')){route='kw';fmt='kwm';group=pretty.kw;help=''}
    else if(route==='segment'&&!['ftyp','moov','styp'].includes(magic.slice(4,8))){
      route='fragment';help='此 M4S 片段缺少完整的初始化信息。请提供完整的音频轨或原视频。';
    }else if(route==='audio'||route==='container'||route==='unknown'||(pretty[route]&&sig)){
      if(sig){
        const keep=(sig==='mp4'&&['m4a','m4b','mp4','m4v','3gp','3g2','mov'].includes(ext))||
          (sig==='mkv'&&['mka','mkv','webm','weba'].includes(ext))||
          (sig==='ogg'&&['opus','oga','ogg','ogv','spx'].includes(ext))||
          (sig==='wma'&&['wma','wmv','asf'].includes(ext))||
          (sig==='aiff'&&['aif','aiff','aifc'].includes(ext));
        fmt=keep?ext:sig;
        ({route,group,help}=kinds.get(fmt));
      }
    }
    if(route==='audio'&&fmt==='wave')fmt='wav';
    if(!bytes.length){help='空文件，无法读取。';route='unknown'}
    const platform=!!pretty[route];
    return {name,ext,fmt,route,group,signature:sig,platform,help:help||'',
      label:fmt?fmt.toUpperCase():'未知',blocked:['restricted','fragment','sidecar','unknown'].includes(route)};
  }
  async function identify(file,name=file.name||'audio'){
    return detect(new Uint8Array(await file.slice(0,65536).arrayBuffer()),name);
  }
  function stem(name){
    const key=suffix(name);
    return key?name.trim().slice(0,-key.length-1):name;
  }
  const accept=suffixes.filter(k=>!k.includes('.')&&kinds.get(k).route!=='sidecar').map(k=>'.'+k).concat('audio/*','video/*').join(',');
  return Object.freeze({suffix,stem,detect,identify,audioSignature,accept,extensions:Object.freeze([...suffixes])});
})();
