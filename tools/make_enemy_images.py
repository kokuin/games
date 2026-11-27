# 敵の絵（PNG）を、iPhone向けに軽い WebP にそろえる。
# 使い方: py -I tools/make_enemy_images.py "元の絵のフォルダ" assets/enemies
# 透明な背景の絵は余白を切りつめて 540x720 以内、一枚絵は 600x800 以内にする。
import sys, os
from PIL import Image
src, dst = sys.argv[1], sys.argv[2]
os.makedirs(dst, exist_ok=True)
for f in sorted(os.listdir(src)):
    if not f.lower().endswith('.png'): continue
    n = f[:2]
    im = Image.open(os.path.join(src, f))
    if im.mode == 'RGBA':
        bb = im.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
        if bb:
            pad = 12
            bb = (max(0,bb[0]-pad), max(0,bb[1]-pad), min(im.width,bb[2]+pad), min(im.height,bb[3]+pad))
            im = im.crop(bb)
        im.thumbnail((540, 720), Image.LANCZOS)
        im.save(os.path.join(dst, f'e{n}.webp'), 'WEBP', quality=82, method=6)
    else:
        im = im.convert('RGB'); im.thumbnail((600, 800), Image.LANCZOS)
        im.save(os.path.join(dst, f'e{n}.webp'), 'WEBP', quality=78, method=6)
    print(f'e{n}.webp', im.size, os.path.getsize(os.path.join(dst, f'e{n}.webp'))//1024, 'KB')
