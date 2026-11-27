"""ホーム画面用のアイコンを、プログラムで描いて作る（画像素材は使わない）。

  py -I tools/make_icons.py

assets/icons/ に icon-180.png（iPhone）、icon-192.png、icon-512.png、
icon-maskable-512.png（まわりに余白のある版）、favicon-32.png を作る。
"""

import math
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parent.parent / "assets" / "icons"
BG = (8, 4, 10)
RED = (225, 40, 75)
HI = (255, 200, 210)


def draw(size, pad=0.0):
    s = size * 4  # 大きく描いてから縮小し、線をなめらかにする
    img = Image.new("RGB", (s, s), BG)
    # 背景のぼんやりした赤い光
    glow = Image.new("RGB", (s, s), BG)
    gd = ImageDraw.Draw(glow)
    for i in range(30, 0, -1):
        r = s * 0.5 * i / 30
        c = int(70 * (1 - i / 30))
        gd.ellipse([s / 2 - r, s / 2 - r, s / 2 + r, s / 2 + r], fill=(BG[0] + c, BG[1], BG[2] + c // 3))
    img.paste(glow)

    layer = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    cx = cy = s / 2
    R = s * (0.42 - pad)
    w = max(2, int(s * 0.012))

    def circle(r, width=w):
        d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=RED, width=width)

    circle(R)
    circle(R * 0.86)
    circle(R * 0.42)
    # 目盛り
    for i in range(48):
        a = i / 48 * math.tau
        r2 = R * (0.92 if i % 4 == 0 else 0.89)
        d.line([cx + math.cos(a) * R * 0.86, cy + math.sin(a) * R * 0.86,
                cx + math.cos(a) * r2, cy + math.sin(a) * r2], fill=RED, width=max(1, w // 2))
    # 輪の上の文字（毎回同じ形）
    rnd = random.Random(7)
    for i in range(16):
        a = i / 16 * math.tau
        px, py = cx + math.cos(a) * R * 0.95, cy + math.sin(a) * R * 0.95
        k = R * 0.05
        for _ in range(2 + rnd.randint(0, 2)):
            x1, y1, x2, y2 = [rnd.uniform(-1, 1) * k for _ in range(4)]
            d.line([px + x1, py + y1, px + x2, py + y2], fill=RED, width=max(1, w // 2))
    # 六芒星
    for k in range(2):
        pts = []
        for i in range(3):
            a = i / 3 * math.tau + k * math.pi - math.pi / 2
            pts.append((cx + math.cos(a) * R * 0.84, cy + math.sin(a) * R * 0.84))
        d.polygon(pts, outline=RED, width=w)
    # 中心の眼
    d.ellipse([cx - R * 0.17, cy - R * 0.07, cx + R * 0.17, cy + R * 0.07], outline=HI, width=w)
    d.ellipse([cx - R * 0.045, cy - R * 0.045, cx + R * 0.045, cy + R * 0.045], fill=HI)

    # 光らせる（ぼかした線を重ねる）
    blur = layer.filter(ImageFilter.GaussianBlur(s * 0.012))
    img = Image.alpha_composite(img.convert("RGBA"), blur)
    img = Image.alpha_composite(img, blur)
    img = Image.alpha_composite(img, layer)
    return img.convert("RGB").resize((size, size), Image.LANCZOS)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    draw(180).save(OUT / "icon-180.png")
    draw(192).save(OUT / "icon-192.png")
    draw(512).save(OUT / "icon-512.png")
    draw(512, pad=0.1).save(OUT / "icon-maskable-512.png")
    draw(32).save(OUT / "favicon-32.png")
    print("アイコンを作りました:", OUT)


if __name__ == "__main__":
    main()
