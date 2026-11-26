"""問題チェック画面用の小さなサーバー（「問題チェック.bat」から起動）。

ゲームのフォルダを配信しつつ、チェック画面で押した「OK」「要修正」を
data/questions/ の問題ファイルに書きこむ。このパソコンの中（127.0.0.1）からしか使えない。
書きかえるのは、問題の checked と note だけ。
"""

import json
import os
import sys
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
QDIR = (ROOT / "data" / "questions").resolve()
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8001
LOCK = threading.Lock()


def load_index():
    with open(QDIR / "index.json", encoding="utf-8") as f:
        return json.load(f)["files"]


def write_json(path, data):
    tmp = path.with_suffix(".tmp")
    with open(tmp, "w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")
    os.replace(tmp, path)


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, fmt, *args):
        pass  # 画面を静かにしておく

    def send_json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/api/ping":
            return self.send_json(200, {"ok": True})
        return super().do_GET()

    def do_POST(self):
        if self.path != "/api/review":
            return self.send_json(404, {"error": "not found"})
        try:
            n = int(self.headers.get("Content-Length", "0"))
            if n > 20000:
                return self.send_json(413, {"error": "too large"})
            req = json.loads(self.rfile.read(n).decode("utf-8"))
            file, qid, status = req.get("file"), req.get("id"), req.get("status")
            note = str(req.get("note", ""))[:500]
        except Exception:
            return self.send_json(400, {"error": "bad request"})

        if status not in ("ok", "fix", "reset") or file not in load_index():
            return self.send_json(400, {"error": "bad file or status"})
        path = (QDIR / file).resolve()
        if QDIR not in path.parents:
            return self.send_json(400, {"error": "bad path"})

        with LOCK:
            with open(path, encoding="utf-8") as f:
                data = json.load(f)
            q = next((x for x in data if x.get("id") == qid), None)
            if q is None:
                return self.send_json(404, {"error": "question not found"})
            if status == "ok":
                q["checked"] = True
                q.pop("note", None)
            elif status == "fix":
                q["checked"] = False
                q["note"] = note
            else:
                q["checked"] = False
                q.pop("note", None)
            write_json(path, data)
        return self.send_json(200, {"ok": True, "checked": q["checked"], "note": q.get("note")})


if __name__ == "__main__":
    server = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    print(f"  問題チェック画面： http://localhost:{PORT}/tools/check.html")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
