"""Local static launcher. Python 3.9+, no third-party packages."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import webbrowser

ROOT = Path(__file__).resolve().parent


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".mjs": "text/javascript",
        ".js": "text/javascript",
        ".wasm": "application/wasm",
        ".onnx": "application/octet-stream",
        ".ogg": "audio/ogg",
    }

    def send_head(self):
        path = Path(self.translate_path(self.path)).resolve()
        if (self.headers.get("Host") != f"127.0.0.1:{self.server.server_port}"
                or not path.is_relative_to(ROOT)
                or any(s.startswith(".") for s in path.relative_to(ROOT).parts)):
            self.send_error(403)
            return None
        return super().send_head()

    def list_directory(self, path):
        self.send_error(404)
        return None

    def log_message(self, fmt, *args):
        pass


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--no-browser", action="store_true")
    parser.add_argument("--port", type=int, default=0)
    args = parser.parse_args()
    with ThreadingHTTPServer(("127.0.0.1", args.port),
                             partial(Handler, directory=str(ROOT))) as server:
        url = f"http://127.0.0.1:{server.server_port}/"
        print("Toneprint  " + url, flush=True)
        print("Keep this window open. Press Ctrl+C to stop.", flush=True)
        if not args.no_browser:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
