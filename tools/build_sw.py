"""公開の前に実行する：オフライン用のファイル一覧と版番号を sw.js に書きこむ。

  py -I tools/build_sw.py

ゲームに必要なファイル（index.html、manifest.json、css、js、data、アイコン）を集め、
中身から版番号を作る。ファイルが1つでも変わると版番号が変わり、
iPhone で開いたときに「更新があります」と出るようになる。
"""

import hashlib
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PATTERNS = ["index.html", "manifest.json", "css/*.css", "js/*.js",
            "data/**/*.json", "data/**/*.txt", "assets/icons/*.png",
            "assets/enemies/*.webp", "assets/characters/*.webp"]


def main():
    files = []
    for pat in PATTERNS:
        files += [p for p in ROOT.glob(pat) if p.is_file()]
    files = sorted(set(files))
    h = hashlib.sha256()
    for p in files:
        h.update(p.relative_to(ROOT).as_posix().encode())
        h.update(p.read_bytes())
    version = h.hexdigest()[:10]
    paths = ["./"] + ["./" + p.relative_to(ROOT).as_posix() for p in files]

    sw = ROOT / "sw.js"
    text = sw.read_text(encoding="utf-8")
    block = ("// BUILD:START\n"
             f"const VERSION = '{version}';\n"
             f"const FILES = {json.dumps(paths, ensure_ascii=False, indent=2)};\n"
             "// BUILD:END")
    text = re.sub(r"// BUILD:START.*?// BUILD:END", lambda m: block, text, flags=re.S)
    with open(sw, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)
    print(f"sw.js を更新しました（版 {version}、ファイル {len(paths)} 個）")


if __name__ == "__main__":
    main()
