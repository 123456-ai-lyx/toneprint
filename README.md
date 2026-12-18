# toneprint：曲风分析器&格式转换器

[打开曲风分析器](https://123456-ai-lyx.github.io/toneprint/) · [独立格式工具](https://123456-ai-lyx.github.io/toneprint/media/) · [格式兼容表](https://123456-ai-lyx.github.io/toneprint/formats.html)

音纹 V1.2 可在浏览器里分析本地歌曲，查看曲风、BPM、调性、乐器和情绪候选，点击波形试听并导出报告。文件识别、音轨读取和转换由独立的 [media 模块](media/README.md) 处理。只用格式工具时，无需加载曲风模型。

打开网页后，点击示例曲目即可体验，无需注册。首次分析会下载模型，首次转码会下载解码器。你选择的音频只在浏览器内处理。模型限非商业使用。

## 快速使用

- **双击离线版**　用新版 Edge 或 Chrome 打开 `音纹曲风分析器.html` 或 `音纹格式工具.html`。二者都是独立单文件，无需安装 Python。网页版运行依赖已包含在对应文件中。
- **从项目启动**　完整解压后，在 Windows 的文件资源管理器里双击 `start.cmd`。如果编辑器显示脚本内容，请在文件资源管理器中运行它。也可在项目根目录执行 `python -I serve.py`，macOS 和 Linux 可用 `python3 -I serve.py`。只需 Python 3.9 或更新版本。保持启动窗口打开，使用 Ctrl+C 停止。该服务只监听本机。
- **单独部署格式工具**　将 `media/` 整个目录作为静态站点，或从主项目的 `/media/` 访问。源码版依赖同源静态资源，直接双击源码里的 `index.html` 会受浏览器限制。
- **重新生成单文件**　在项目根目录执行 `python -I build_offline.py`。加 `--media-only` 只打包格式工具，加 `--output 路径.html` 自定义输出位置。

## 处理文件

| 场景 | 操作 |
| --- | --- |
| 分析一首歌 | 拖入首页，或选择音频。报告可试听、切换曲风大类与细分、导出文本。打开报告的「格式转换」时只处理当前这首。 |
| 确认内部编码 | 打开「格式工具 → 音轨识别」，拖入文件。先读取文件头，再由 FFprobe 检查首条音轨。切换到转换和批量分析时保留同一列表。 |
| 提取或转码 | 「保留原音频」可提取兼容封装内的音频或分离视频的首条音轨。也可输出 MP3、WAV、FLAC 和 M4A（AAC）。成功后试听、保存或打包 ZIP。 |
| 整理一批歌 | 多选、拖入文件夹或点击「批量分析 → 导入文件夹」。逐首处理，失败可重试，停止后保留已完成的项目。可查看单曲报告，或下载 CSV 与按首选曲风分组的 ZIP。 |
| 查兼容性 | [格式查询页](formats.html)可按平台、完整文件名、后缀或编码查阅 99 种后缀写法和 51 个样本的测试结果。文件名统计仅读后缀，具体可读性以格式工具的实际处理为准。 |

- 单文件最多 200 MB。曲风分析要求约 10 秒到 15 分钟，转换支持不足 10 秒的片段。打包上限 768 MB，大曲库建议分批处理。高采样率、多声道和大文件会占用更多内存。
- 转码输出 44.1 kHz，保留最多两个声道。WAV 和 FLAC 输出 16 位，MP3 和 M4A 可选 128、192、320 kbps。不会从 16 kHz 分析数据生成下载音频。重新编码会丢弃外层标签和封面。要保留原始规格，优先选「保留原音频」。
- 支持 NCM 常见封装，另用自制样本验证过 UC、UC!、旧版 QMC0、QMCFLAC、KWM v1。其他平台文件依版本尝试。KGG、受保护的 M4P、非独立缓存、依赖客户端授权的版本会提示限制。详细边界见 [模块说明](media/README.md)。
- 分类 ZIP 放入的是原文件副本，保留原来的扩展名。其曲风文件夹只代表首选预测，建议结合其他候选复核。转换 ZIP 只包含成功的输出。重名项目会自动加序号，未完成的项目在 CSV 中记录原因。
- 不读取音乐软件账号或数据库，不上传歌曲，不改动原目录。刷新或关闭页面会丢失未保存结果。CSV 含文件名与所选目录的相对路径，请在分享前检查。只处理有权使用的内容。

## GitHub 与静态部署

将解压后 `toneprint` 目录内的文件作为仓库根目录，保留 `index.html`、`.nojekyll`、`media/`、`assets/`、`demo/`、`models/` 和许可文件的层级。个人音频、导出的报告、单文件 HTML 和 ZIP 无需加入仓库。仅使用格式工具时，可直接将 `media/` 内的内容作为站点根目录。

在 [GitHub Pages 发布设置](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) 选择部署分支与站点根目录。本站使用相对路径，支持仓库子路径。线上版首次使用会从同一网站读取程序、模型或解码组件，计算在浏览器里进行。模型具有非商业使用限制。公开分发时应保留相应署名、许可及对应源代码。

## 模型方法

- 浏览器通过 Web Audio 解码到 16 kHz 单声道。最多在全曲等距选择 18 个约 2.06 秒的片段，跳过能量极低的片段。不会分析每一秒，可能遗漏短暂风格切换。
- Essentia.js 提取 512 点窗口、256 点步长的 96 维梅尔特征。Discogs-EffNet 输出 400 个细分标签和 1280 维向量，MTG-Jamendo 分类器分别预测 87 个曲风标签、40 个乐器标签和 56 个情绪或主题标签。
- 报告对有效片段的独立标签分数取平均后排列。得分无需相加为 100%，不能当作曲风构成比例或准确率。大类和细分模型的标签体系不同，可能得出不同排序。首选低于 20% 或前两项相差不足 4 个百分点时，界面会给出经验性提醒。
- PercivalBpmEstimator 与 KeyExtractor 在有效音频中段附近取最多 45 秒估算速度与调性。弱鼓点、混合节拍、半速与倍速、转调和相对大小调容易产生误差。模型也可能给人声、噪声或冷门曲风匹配不合适的音乐标签。乐器与情绪仅供听辨参考。
- 本版不含音轨分离、逐段结构识别或混音参数还原。

## 模块与验收

- [页面](index.html) · [界面逻辑](app.js) · [音频处理接口](media/media.js) · [文件头识别](media/formats.js) · [音频处理线程](media/ffmpeg-worker.js) · [曲风分析接口](analysis.js) · [模型线程](engine.js) · [本机服务](serve.py) · [离线打包工具](build_offline.py)。
- `media/` 不依赖主站页面、推理线程或模型文件。`analysis.js` 从 `ToneMedia.decode` 接收 16 kHz 单声道波形。界面通过回调装配批量分析和报告。每首歌处理结束后终止独立线程，避免常驻多个模型实例。
- 在本机 Edge 中复测原有 45 例，44 个完整文件均通过了音轨检查、波形解码和五种输出。余下 1 个 M4S 缺少初始化信息，按预期停止。另测 1 个 APE 和 5 个自制平台样本均通过。测试按文件样本计数，同一后缀可能有多个样本，不代表所有变体或模型准确率。
- 50 个完整样本分别导出原音频、MP3、WAV、FLAC 和 M4A，共 250 个文件。使用系统 FFprobe 检查编码、声道、采样率，另用系统 FFmpeg 完整解码，按采样数核对时长，误差均小于 0.15 秒。7 个自制平台样本的原音频与封装前的内容逐字节一致。打开格式查询页的「本机实测」可导出 250 项明细。
- 回归检查可用 Vibe Ace 与糖梅仙子之舞，预期首选候选分别为爵士、古典。将 `demo/` 导入批量分析，导出 ZIP 后应包含两份原音频和一份 CSV。把任一示例转为 MP3 后重新导入可检查试听。使用 [独立模块自检](media/check.html) 可在浏览器中生成短测试音频并检查解码与转换，无需选择个人歌曲。

## 第三方来源和许可

本项目打包了带非商业限制的模型，供非商业体验。各组件分别适用其原始许可。模型和示例音乐的许可与代码分开。格式处理所含 FFmpeg、ncmdump-js、@clamber_l/crypto 与 fflate 的版本、代码来源和许可见 [独立模块说明](media/README.md)。

- MTG / Universitat Pompeu Fabra，Pablo Alonso 等，[模型库](https://essentia.upf.edu/models.html)，[CC BY-NC-SA 4.0](licenses/CC-BY-NC-SA-4.0.txt)。models 中保留原始 ONNX 权重与 JSON 元数据，仅简化文件名。源文件为 [Discogs-EffNet bsdynamic-1](https://essentia.upf.edu/models/feature-extractors/discogs-effnet/)、[genre](https://essentia.upf.edu/models/classification-heads/mtg_jamendo_genre/)、[instrument](https://essentia.upf.edu/models/classification-heads/mtg_jamendo_instrument/)、[moodtheme](https://essentia.upf.edu/models/classification-heads/mtg_jamendo_moodtheme/)，三个分类器均为 discogs-effnet-1 版本。模型论文为 Alonso-Jiménez, Serra & Bogdanov, Music Representation Learning Based on Editorial Metadata from Discogs, ISMIR 2022。
- [Essentia.js 0.1.3](https://www.npmjs.com/package/essentia.js/v/0.1.3)，[源码和构建说明](https://github.com/MTG/essentia.js)，[Essentia 源码](https://github.com/MTG/essentia)，[署名](licenses/Essentia-authors.md)，[AGPL-3.0](licenses/AGPL-3.0.txt)。assets 中使用未经修改的 npm 分发包内的 essentia-wasm.web.js、essentia-wasm.web.wasm 和 essentia.js-core.min.js。项目的网页和分析源码随附，采用同一 AGPL-3.0 许可，模型与音乐按其各自许可分发。
- [Microsoft ONNX Runtime Web 1.20.1](https://github.com/microsoft/onnxruntime/tree/v1.20.1)，使用 npm 包 onnxruntime-web 的 dist/ort.wasm.min.js 以及 ort-wasm-simd-threaded 的 mjs 与 wasm。[MIT](licenses/ORT-LICENSE.txt) · [第三方声明](licenses/ORT-NOTICES.txt)。
- 示例曲为 Kevin MacLeod 的 [Vibe Ace](https://freemusicarchive.org/music/Kevin_MacLeod/Jazz_Sampler/Vibe_Ace) 与 [P. I. Tchaikovsky – Dance of the Sugar Plum Fairy](https://freemusicarchive.org/music/Kevin_MacLeod/Classical_Sampler/Dance_of_the_Sugar_Plum_Fairy)，[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)。使用 librosa 示例音频库中的 [Vibe Ace OGG](https://librosa.org/data/audio/Kevin_MacLeod_-_Vibe_Ace.ogg) 和 [Sugar Plum Fairy OGG](https://librosa.org/data/audio/Kevin_MacLeod_-_P_I_Tchaikovsky_Dance_of_the_Sugar_Plum_Fairy.ogg)，仅重命名。
