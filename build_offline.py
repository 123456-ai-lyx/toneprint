"""Build self-contained Toneprint HTML with the same workers used by the static site."""
from pathlib import Path
from argparse import ArgumentParser
import base64
import gzip
import html
import re


ROOT = Path(__file__).resolve().parent
MEDIA = ROOT/'media' if (ROOT/'media/runtime.js').is_file() else ROOT
TYPES = {'.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm',
         '.onnx': 'application/octet-stream', '.ogg': 'audio/ogg', '.json': 'application/json',
         '.gz': 'application/wasm', '.html': 'text/html;charset=utf-8'}


def read(path):
    return path.read_text(encoding='utf-8')


def encode(data):
    return base64.b64encode(data).decode('ascii')


def pack(path):
    name = path.relative_to(ROOT).as_posix()
    if MEDIA == ROOT:
        name = 'media/' + name
    data = path.read_bytes()
    if path.suffix != '.gz':
        data = gzip.compress(data, compresslevel=5, mtime=0)
    return (f'<script type="application/octet-stream" id="packed-{name}" '
            f'data-mime="{TYPES[path.suffix]}">{encode(data)}</script>')


def resources(media_only):
    media = MEDIA
    for name in ['formats.js', 'unpack.js', 'ffmpeg-worker.js', 'zip.js']:
        yield media/name
    yield from sorted(p for p in (media/'vendor').iterdir() if p.suffix in TYPES)
    if not media_only:
        yield ROOT/'engine.js'
        yield ROOT/'formats.html'
        for folder in ('assets', 'demo', 'models'):
            yield from sorted(p for p in (ROOT/folder).iterdir() if p.suffix in TYPES)


def notices(media_only):
    dirs = [MEDIA] if media_only else [ROOT, MEDIA]
    paths, seen = [], set()
    for directory in dirs:
        paths.append(directory/'README.md')
        for path in sorted((directory/'licenses').glob('*')):
            if path.is_file() and path.name not in seen:
                seen.add(path.name)
                paths.append(path)
    parent = MEDIA if media_only else ROOT
    body = '\n\n'.join(p.relative_to(parent).as_posix() + '\n' + read(p) for p in paths)
    return ('<details class="tp-licenses"><summary>离线版说明、源码索引与许可</summary><pre>'
            + html.escape(body) + '</pre></details>')


def build(media_only, target):
    directory = MEDIA if media_only else ROOT
    page = read(directory/'index.html')
    icon = 'data:image/svg+xml;base64,' + encode((directory/'mark.svg').read_bytes())
    page = page.replace('"mark.svg"', '"' + icon + '"')
    page = page.replace('<head>', '<head>\n<meta id="portable-flag" name="toneprint" content="1.2">')
    page = page.replace('本机处理 · V1.2', '单文件离线版 · V1.2')
    page = re.sub(r'<link rel="stylesheet" href="([^"]+)">',
                  lambda m: '<style>\n' + read(directory/m[1]) + '\n</style>', page)
    page = re.sub(r'<a class="source-link" [^>]*>[^<]*</a>', lambda _: notices(media_only), page)
    page = re.sub(r'需要单独使用时可打开<a class="standalone-link".*?</a>。', '格式工具无需加载曲风模型。', page)
    page = page.replace('href="formats.html"', 'id="offlineFormats" hidden')
    sources = []

    def inline(match):
        script = read(directory/match[1])
        if '</script' in script.lower():
            raise ValueError('Unsafe script block in ' + match[1])
        sources.append('<script>\n' + script + '\n</script>')
        return ''

    page = re.sub(r'<script src="([^"]+)" defer></script>', inline, page)
    if not sources or 'src="runtime.js"' in page or '<script src=' in page:
        raise ValueError('Unexpected script layout')
    before, after = page.split('</body>')
    with target.open('w', encoding='utf-8', newline='\n') as f:
        f.write(before)
        for path in resources(media_only):
            f.write(pack(path) + '\n')
        f.write('\n'.join(sources))
        f.write('\n</body>' + after)
    print('Offline HTML bytes:', target.stat().st_size)


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path)
    parser.add_argument('--media-only', action='store_true', help='Package just the format tool, without models.')
    args = parser.parse_args()
    args.media_only = args.media_only or MEDIA == ROOT
    output = args.output or ROOT/('音纹格式工具.html' if args.media_only else '音纹曲风分析器.html')
    if output.suffix.lower() != '.html' or output.resolve() in {
        path.resolve() for path in (ROOT/'index.html', MEDIA/'index.html', MEDIA/'check.html', ROOT/'formats.html')
    }:
        parser.error('Choose a separate HTML file.')
    build(args.media_only, output)
