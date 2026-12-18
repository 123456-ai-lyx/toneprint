'use strict';
const panel=TonePanel.mount(document.getElementById('workspace'));
window.ondragover=event=>{
  event.preventDefault();
  if(!panel.busy()&&event.dataTransfer.types.includes('Files'))document.body.classList.add('dragging');
};
window.ondragleave=event=>{if(!event.relatedTarget)document.body.classList.remove('dragging')};
window.ondrop=async event=>{
  event.preventDefault();document.body.classList.remove('dragging');
  if(panel.busy())return;
  try{
    const {items,folder}=await ToneFiles.drop(event.dataTransfer);
    await panel.add(items,{folder});
  }catch{panel.message('无法读取拖入的目录，请使用「导入文件夹」选择。',true)}
};
if(!ToneRuntime.embedded&&location.protocol==='file:')
  panel.message('这是项目源码。请通过本地服务打开，或直接双击独立版「音纹格式工具.html」。',true);
