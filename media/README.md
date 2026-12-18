# 音纹格式工具 1.2

这是一个可单独部署的静态网页。识别、读取文件、转码、打包都在浏览器内完成。工具不需要曲风模型、Node.js、系统 FFmpeg、客户端账号或在线服务。建议用新版 Edge 或 Chrome。

## 独立使用

- 拿到 `音纹格式工具.html` 时可直接双击，单文件包含解码器。离线状态也能用。
- 拿到源代码时，在本目录运行 `python -I -m http.server 8765 --bind 127.0.0.1`，浏览器访问 `http://127.0.0.1:8765/`。若保留在完整项目中，启动项目后访问 `/media/`。
- 也可以把本目录原样放到其他静态站点的任意子目录。独立源码包附带 `start.cmd` 与 `serve.py`，直接在解压后的目录中运行即可。在完整项目或独立源码包根目录运行 `python -I build_offline.py --media-only` 可重新生成单文件。
- 通过本地服务打开 [浏览器自检](check.html)，可现场生成 440 Hz 测试音频，验证音轨识别、取消、五种输出与同名打包。无需选择任何个人文件。
- 先点「音轨识别」再拖入文件，会自动检查音轨。切换到「格式转换」保留列表。选择输出规格，点「开始转换」，完成后试听或保存。两个以上成功输出可打包。任务结束后再关闭页面，结果不会自动写回磁盘。

## 能力与界限

| 操作 | 行为 |
| --- | --- |
| 文件头识别 | 查看完整文件名、复合后缀和前 64 KiB，区分普通音频、视频、平台文件、缺少初始化信息的 M4S、CUE、播放列表和歌词。初判不等于成功解码。 |
| 检查音轨 | 使用本地 FFprobe 检查容器、首条音轨编码、采样率、声道、时长和音轨数。不会将封面图当成视频。 |
| 保留原音频 | 常规单音轨音频保留原有字节。兼容的平台文件输出内部音频，不附加平台外层标签。视频、多音轨及部分复合容器仅复制首条音轨到匹配的容器，可能丢失标签和封面。不能直接分离的编码会提示另选格式。 |
| MP3 / M4A | 使用 MP3 或 AAC 有损编码，目标 128、192 或 320 kbps。实际比特率可能受声道、编码器和输入内容影响。 |
| WAV / FLAC | 44.1 kHz、16 位 PCM 或 FLAC。转码会重采样并保留最多 2 声道。不会恢复源文件已经丢失的细节。 |

每个文件上限 200 MB，转码与试听解码最长 15 分钟。原音频模式不拼接缓存片段。转换只处理首条音轨，不分离人声和伴奏。浏览器下载的结果与原文件分开，使用者自行决定保存位置。ZIP 不超过 768 MB。同名项自动加序号。导入文件夹会略过隐藏文件、常见附属文件及无法识别的类型。列表和输出保存在当前页面，建议分批处理大型曲库。

**通过样本验证**　常规样本涵盖 MP3、PCM / ADPCM WAV、FLAC、AAC、ALAC、M4A / M4B、AIFF / AIFC、Ogg、Opus、WebM、WMA v1 / v2、APE、WavPack、TTA、CAF、Wave64、AC3、AU、MP2、MOV、MP4、MKV、MKA、3GP、TS 和带初始化信息的 M4S。32 位 FLAC 在本次 Edge 环境下由浏览器辅助解码。结果取决于内部编码及具体浏览器。

**平台文件**　自制兼容样本覆盖 NCM 内含 MP3 和 FLAC、UC、UC!、旧版 QMC0、QMCFLAC 及 KWM v1。MFLAC、MGG、其他 QMC 变体、KGM、KGMA、VPR、MG3D、X2M / X3M 等根据文件内容尝试，未逐版本验证。KGG、受保护的 M4P、依赖原客户端授权或仅剩片段的文件无法保证处理。工具不读取账号、设备密钥、平台数据库或网络封面。请仅使用你有权处理的音频。

## 在其他网页中调用

按顺序加载下列脚本。以下示例假设本目录位于 `media/`。也可以把模块部署到其他目录，资源以 `runtime.js` 的 URL 为基准定位。源代码版需要从同源 HTTP(S) 网站打开。

```html
<input type="file" id="song">
<output id="status"></output>
<script src="media/runtime.js"></script>
<script src="media/formats.js"></script>
<script src="media/media.js"></script>
<script>
  const statusLine = document.getElementById('status');
  document.getElementById('song').onchange = async event => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      const info = await ToneMedia.identify(file);
      if (info.blocked) {
        statusLine.textContent = info.help;
        return;
      }
      const { meta } = await ToneMedia.inspect(file);
      statusLine.textContent = meta.codec + ' · ' + meta.hz + ' Hz';
      const result = await ToneMedia.convert(file, 'mp3', { rate: 192 });
      const link = document.createElement('a');
      link.textContent = '保存 MP3';
      link.href = URL.createObjectURL(result.blob);
      link.download = 'track.mp3';
      link.onclick = () => setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      document.body.append(link);
    } catch (err) {
      statusLine.textContent = err.message;
    }
  };
</script>
```

| 调用 | 返回 |
| --- | --- |
| `ToneFormats.identify(file)` 或 `ToneMedia.identify(file)` | `name, ext, fmt, route, group, signature, label, platform, blocked, help`。单独加载 `formats.js` 就能做初判。 |
| `ToneMedia.inspect(file, opts)` | `{ info, meta }`。`meta` 包含 `codec, channels, hz, seconds, container, video, streams, ext`。时长未知时为 0。 |
| `ToneMedia.convert(file, target, opts)` | `{ blob, ext, meta, info, unchanged }`。目标为 `original / mp3 / wav / flac / m4a`。`meta` 描述源音轨。`unchanged` 表示内部音频字节未改动。 |
| `ToneMedia.open(file, opts)` | 可试听的 `blob`、时长 `seconds`、实际文件和原音频引用。优先使用浏览器，必要时转为 WAV。 |
| `ToneMedia.decode(file, opts)` | `{ track, samples }`。`samples` 为 16 kHz 单声道 Float32Array，可供其他分析器使用。设置 `includeMeta: true` 可在调用原生解码时额外获取源音轨信息。 |
| `TonePanel.mount(element)` | 加载 `files.js`、`panel.js` 和 `panel.css` 后可挂载完整操作面板。可选传入 `{ analyze, onReport, onBusy }` 接入分析逻辑。 |

`opts` 可传 `name`、`signal: controller.signal`、`onStep(percent, status)`，有损编码可传数字 `rate`。`controller.abort()` 可终止后台线程。浏览器原生解码不一定立刻停止，完成后放弃结果。处理异常包含 `message` 与 `code`。普通输入使用本地 File 或 Blob，代码只按固定路径读取安装包内资源。

## 文件与依赖

- `formats.js` 负责识别。`media.js` 提供编程接口。`runtime.js` 负责按需加载组件和启动 Worker。`unpack.js` 处理带外层封装的文件。`ffmpeg-worker.js` 管理内存文件系统、音轨检查与转换。`zip.js` 分块打包。页面层由 `files.js`、`panel.js`、`panel.css`、`index.html` 和 `standalone.js` 组成。自编网页与模块代码采用 [AGPL-3.0](licenses/AGPL-3.0.txt)。
- [@ffmpeg/core 0.12.10](https://www.npmjs.com/package/@ffmpeg/core/v/0.12.10) 单线程版，保留发布包的 UMD JS 和 WASM，后者仅做 gzip 无损压缩。分发包声明 GPL-2.0-or-later，附 [GPL-3.0](licenses/GPL-3.0.txt)。[源代码与构建脚本](https://github.com/ffmpegwasm/ffmpeg.wasm) · [上游组件](https://ffmpegwasm.netlify.app/docs/overview/) · [FFmpeg](https://ffmpeg.org/)。
- [ncmdump-js 0.0.3](https://github.com/ant-cave/ncmdump-js) 的 `ncmdump.umd.min.js`，[MIT](licenses/ncmdump-js.txt)，包含 [aes-js](licenses/aes-js.txt) 与 [browser-id3-writer](licenses/browser-id3-writer.md)。仅调用本地解析。UC 文件参考[缓存格式说明](https://github.com/ganlvtech/netease-music-cache-decoder)。
- [@clamber_l/crypto 0.1.12](https://www.npmjs.com/package/@clamber_l/crypto/v/0.1.12)，Project Unlock Music 的 `dist/loader-inline.js` 原样重命名为 `vendor/um.js`。[MIT](licenses/um-mit.txt) · [Apache-2.0](licenses/um-apache.txt)。
- [fflate 0.8.2](https://github.com/101arrowz/fflate/tree/v0.8.2) 的 `umd/index.js` 原样重命名为 `vendor/fflate.js`。[MIT](licenses/fflate.txt)。
- 额外 APE 测试使用 [FFmpeg 的 sh3.ape 测试文件](https://samples.ffmpeg.org/monkeyaudio/)，仅用于开发验证，未打包。
