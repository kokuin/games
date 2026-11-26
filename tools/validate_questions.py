"""問題データの点検（Claude Code が問題を作ったあとに実行する）。

  py -I tools/validate_questions.py          点検だけ
  py -I tools/validate_questions.py --format  点検して、ファイルの書式をそろえる

点検すること：IDの重複、必要な項目、4択の正解が選択肢にあるか、並べ替えの正解が
選択肢の並べかえになっているか、など。書式はチェック画面が保存する形（2字下げ）にそろえる。
"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
QDIR = ROOT / "data" / "questions"
SUBJECTS = {"eng", "math", "sci", "soc", "jpn"}
TYPES = {"choice", "input", "order"}
REQUIRED = ["id", "subject", "unit", "part", "level", "type", "question", "answer", "explanation", "checked"]


def main():
    fmt = "--format" in sys.argv
    files = json.loads((QDIR / "index.json").read_text(encoding="utf-8"))["files"]
    errors, seen, count = [], {}, 0
    per = {}
    for file in files:
        path = QDIR / file
        data = json.loads(path.read_text(encoding="utf-8"))
        for i, q in enumerate(data):
            count += 1
            where = f"{file} {q.get('id', f'#{i}')}"
            err = lambda m: errors.append(f"{where}: {m}")
            for k in REQUIRED:
                if k not in q:
                    err(f"{k} がない")
            if q.get("id") in seen:
                err(f"ID が {seen[q['id']]} と重複")
            seen[q.get("id")] = file
            if q.get("subject") not in SUBJECTS:
                err("subject が不正")
            if not isinstance(q.get("part"), int) or not 0 <= q["part"] <= 5:
                err("part は 0〜5")
            if q.get("level") not in (1, 2, 3):
                err("level は 1〜3")
            if q.get("checked") not in (True, False):
                err("checked は true/false")
            t = q.get("type")
            if t not in TYPES:
                err("type が不正")
            ch, ans = q.get("choices"), q.get("answer")
            if t == "choice":
                if not isinstance(ch, list) or len(ch) != 4:
                    err("4択は選択肢が4つ")
                elif len(set(ch)) != 4:
                    err("選択肢に同じものがある")
                elif ans not in ch:
                    err("正解が選択肢にない")
            if t == "order":
                if not isinstance(ans, list) or sorted(ans) != sorted(ch or []):
                    err("並べ替えの正解が選択肢の並べかえになっていない")
            if t == "input":
                if not (isinstance(ans, str) and ans) and not (isinstance(ans, list) and ans):
                    err("入力問題の正解が空")
            if not str(q.get("explanation", "")).strip():
                err("解説が空")
            key = (q.get("subject"), q.get("unit"))
            per[key] = per.get(key, 0) + 1
        if fmt:
            with open(path, "w", encoding="utf-8", newline="\n") as f:
                json.dump(data, f, ensure_ascii=False, indent=2)
                f.write("\n")

    for (s, u), n in sorted(per.items(), key=lambda x: (x[0][0] or "", x[0][1] or "")):
        print(f"  {s:5} {u}: {n}問")
    print(f"合計 {count} 問")
    if errors:
        print(f"\n問題点 {len(errors)} 件:")
        for e in errors:
            print("  - " + e)
        sys.exit(1)
    print("問題点なし")


if __name__ == "__main__":
    main()
