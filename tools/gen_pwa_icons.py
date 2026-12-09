#!/usr/bin/env python3
"""生成 PWA 图标集：深底 + 金色圆角印章 + 白色「拙」字。

无外部图片依赖，可复现。字体优先微软雅黑粗体（Windows），缺失时回退黑体/系统默认。
输出：docs/icons/app-192.png / app-512.png / app-maskable-512.png /
      apple-touch-icon.png(180) / icon-32.png / favicon.ico
用法：python tools/gen_pwa_icons.py
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'docs' / 'icons'
OUT.mkdir(parents=True, exist_ok=True)

BG = (15, 19, 24)        # #0f1318 深底
GOLD = (216, 166, 87)    # #d8a657 印章金
INK = (18, 23, 28)       # 印章内深色字

FONT_CANDIDATES = [
    'C:/Windows/Fonts/msyhbd.ttc',
    'C:/Windows/Fonts/simhei.ttf',
    'C:/Windows/Fonts/msyh.ttc',
    'C:/Windows/Fonts/simsun.ttc',
]


def load_font(size):
    for p in FONT_CANDIDATES:
        if Path(p).exists():
            try:
                return ImageFont.truetype(p, size)
            except OSError:
                continue
    return ImageFont.load_default()


def draw_icon(size, maskable=False):
    img = Image.new('RGB', (size, size), BG)
    d = ImageDraw.Draw(img)
    # maskable 图标需把安全区留大（内容缩到中央 ~70%），普通图标 ~78%
    seal_ratio = 0.70 if maskable else 0.78
    s = int(size * seal_ratio)
    x0 = (size - s) // 2
    y0 = (size - s) // 2
    r = int(s * 0.22)
    d.rounded_rectangle([x0, y0, x0 + s, y0 + s], radius=r, fill=GOLD)
    # 「拙」字居中
    font = load_font(int(s * 0.62))
    text = '拙'
    bbox = d.textbbox((0, 0), text, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    tx = x0 + (s - tw) / 2 - bbox[0]
    ty = y0 + (s - th) / 2 - bbox[1] - int(s * 0.01)
    d.text((tx, ty), text, font=font, fill=INK)
    return img


def main():
    specs = [
        ('app-192.png', 192, False),
        ('app-512.png', 512, False),
        ('app-maskable-512.png', 512, True),
        ('apple-touch-icon.png', 180, False),
        ('icon-32.png', 32, False),
    ]
    for name, size, maskable in specs:
        img = draw_icon(size, maskable)
        img.save(OUT / name, 'PNG', optimize=True)
        print(name, size, (OUT / name).stat().st_size, 'bytes')
    # favicon.ico 含多尺寸
    icons = [draw_icon(s, False) for s in (16, 32, 48)]
    icons[0].save(OUT / 'favicon.ico', format='ICO', sizes=[(16, 16), (32, 32), (48, 48)])
    print('favicon.ico', (OUT / 'favicon.ico').stat().st_size, 'bytes')


if __name__ == '__main__':
    main()
