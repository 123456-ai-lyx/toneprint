// New worker per song. Termination also releases both WebAssembly heaps.
let files;
const progress = (percent, status) => postMessage({percent, status});
const SR = 16000, patch = 128, hop = 256, frame = 512;
const asset = name => URL.createObjectURL(files['assets/' + name]);
const dict = {
  mtg_jamendo_genre: '60年代 70年代 80年代 90年代 酸爵士 另类 另类摇滚 氛围电子 氛围音乐 蓝调 蓝调摇滚 波萨诺瓦 碎拍 凯尔特 香颂 驰放 合唱 古典 经典摇滚 俱乐部 当代 乡村 舞曲 暗氛围 暗潮 深浩室 迪斯科 慢拍 鼓打贝斯 回响 回响贝斯 轻音乐 电子舞曲 电子 电子音乐 电子流行 民族 欧陆舞曲 实验 民谣 放克 融合 律动 垃圾摇滚 重型 硬摇滚 嘻哈 浩室 智能舞曲 即兴 独立 工业 器乐流行 器乐摇滚 爵士 融合爵士 拉丁 沙发音乐 中世纪 金属 极简 新世纪 新浪潮 管弦乐 流行 流行民谣 流行摇滚 后摇 前卫 迷幻 朋克摇滚 说唱 雷鬼 节奏蓝调 摇滚 摇滚乐 创作歌手 灵魂乐 配乐 摇摆 交响 合成器流行 科技舞曲 迷幻舞曲 神游舞曲 世界音乐 世界融合',
  mtg_jamendo_instrument: '手风琴 木贝斯 木吉他 贝斯 节拍 钟铃 邦戈鼓 铜管 大提琴 单簧管 古典吉他 电子音源 低音提琴 鼓机 鼓组 电吉他 电钢琴 长笛 吉他 口琴 竖琴 圆号 键盘 双簧管 管弦乐 管风琴音色 铺底音色 打击乐 钢琴 管风琴 罗兹电钢琴 采样器 萨克斯 弦乐 合成器 长号 小号 中提琴 小提琴 人声',
  mtg_jamendo_moodtheme: '动作 冒险 广告 背景音乐 抒情 平静 童趣 圣诞 商业 酷感 企业 暗黑 深邃 纪录片 戏剧 戏剧感 梦幻 感性 活力 史诗 快节奏 电影 趣味 诙谐 游戏 律动 欢快 厚重 假日 希望 鼓舞 爱意 冥想 忧郁 旋律感 励志 电影 自然 派对 积极 有力 放松 复古 浪漫 悲伤 性感 慢节奏 轻柔 声景 太空 运动 夏日 预告片 旅行 轻快 振奋'
};
async function load(name) {
  const base = 'models/' + name;
  const meta = JSON.parse(await files[base + '.json'].text());
  const net = await ort.InferenceSession.create(new Uint8Array(await files[base + '.onnx'].arrayBuffer()), {executionProviders:['wasm']});
  const cn = dict[name]?.split(' ');
  if (cn && cn.length !== meta.classes.length) throw Error('label count mismatch');
  return {net, names: meta.classes, cn};
}
function rank({names,cn}, scores, count) {
  if (scores.length % names.length) throw Error('Invalid output dimensions');
  return names.map((name,i) => {
    let sum=0;
    for (let j=i; j<scores.length; j+=names.length) sum+=scores[j];
    const score=sum*names.length/scores.length;
    if (!Number.isFinite(score)) throw Error('Invalid model score');
    return {name,label:cn?.[i]||name,score};
  }).sort((a,b)=>b.score-a.score).slice(0,count);
}
async function tags(model,embedding) {
  const {net}=model;
  const result=await net.run({[net.inputNames[0]]:embedding});
  const output=net.outputNames.find(n=>/sigmoid/i.test(n))||net.outputNames[0];
  return rank(model,result[output].data,5);
}
// Choose patches across the track, skipping near-silence.
function select(signal) {
  const size=hop*(patch-1)+frame;
  const n=Math.min(18,Math.ceil(signal.length/size)), samples=[];
  for(let k=0;k<n;k++){
    const start=Math.floor((signal.length-size)*(k+.5)/n);
    const audio=signal.subarray(start,start+size);
    let energy=0;
    for(const value of audio) energy+=value*value;
    samples.push({start,audio,energy});
  }
  const peak=Math.max(...samples.map(s=>s.energy));
  return samples.filter(s=>s.energy>=peak*.005 && s.energy/size>1e-9);
}
function mel(e,samples) {
  const data=new Float32Array(samples.length*patch*96);
  let offset=0;
  for(const {audio} of samples) {
    for(let i=0;i<patch;i++){
      const v=e.arrayToVector(audio.subarray(i*hop,i*hop+frame));
      const {bands}=e.TensorflowInputMusiCNN(v);
      data.set(e.vectorToArray(bands),offset);
      offset+=96;
      bands.delete(); v.delete();
    }
  }
  return new ort.Tensor('float32',data,[samples.length,patch,96]);
}
function rhythm(e,signal,samples) {
  const length=Math.min(signal.length,SR*45);
  const center=samples[Math.floor(samples.length/2)].start;
  const start=Math.max(0,Math.min(signal.length-length,center-(length>>1)));
  const v=e.arrayToVector(signal.subarray(start,start+length));
  let bpm=null, key=null;
  try {
    const t=e.PercivalBpmEstimator(v,512,2048,64,128,205,55,SR).bpm;
    if (Number.isFinite(t)&&t>0) bpm=Math.round(t);
  } catch(err){console.warn('tempo',err)}
  try {
    const k=e.KeyExtractor(v,true,4096,2048,36,3500,60,35,0.2,'edma',SR);
    if (k.strength>0.1) key=k.key+(k.scale==='minor'?' 小调':' 大调');
  } catch(err){console.warn('key',err)}
  v.delete();
  return {bpm,key};
}
onmessage=async ({data})=>{
  const signal=data.signal;
  files=data.files;
  try {
    const samples=select(signal);
    if(!samples.length) return postMessage({error:'未找到可分析的声音，请检查音量或更换文件。'});
    progress(15,'载入本地模型');
    ort.env.wasm.numThreads=1;
    ort.env.wasm.wasmPaths={
       mjs:asset('ort-wasm-simd-threaded.mjs'),wasm:asset('ort-wasm-simd-threaded.wasm')
    };
    // Essentia's web loader checks document.currentScript even in a worker.
    self.document={currentScript:null};
    const ready=EssentiaWASM({locateFile:asset,wasmBinary:new Uint8Array(await files['assets/essentia-wasm.web.wasm'].arrayBuffer())});
    delete self.document;
    const e=new Essentia(await ready);
    const model=await load('discogs');
    progress(32,'估算速度与调性');
    const basics=rhythm(e,signal,samples);
    progress(46,'提取频谱特征');
    const input=mel(e,samples);
    progress(62,'识别曲风');
    const {net}=model;
    const result=await net.run({[net.inputNames[0]]:input});
    const outputs=Object.values(result);
    const styles=rank(model,outputs.find(x=>x.dims.at(-1)===400).data,5);
    const embedding=outputs.find(x=>x.dims.at(-1)===1280);
    progress(82,'匹配乐器与氛围');
    const genres=await tags(await load('mtg_jamendo_genre'),embedding);
    const instruments=await tags(await load('mtg_jamendo_instrument'),embedding);
    const moods=await tags(await load('mtg_jamendo_moodtheme'),embedding);
    postMessage({result:{...basics,genres,styles,instruments,moods,segments:samples.length}});
  } catch(err){
    console.error(err,err.stack);
    postMessage({error:'模型加载或计算失败，请检查项目文件是否完整，或用新版 Edge / Chrome 重新打开。'});
  }
};
