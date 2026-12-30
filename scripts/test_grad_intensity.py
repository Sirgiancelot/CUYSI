#!/usr/bin/env python3
# ============================================================
# R60 · Prueba de intensidad del degradado del logo-cuy.
# Genera 4 variantes del diseño final (opción 20 SIN punto del
# hocico) para elegir cuánto "un poquito" se intensifica.
# Salida: /tmp/grad-test/grad-0..3.png + comparación lado a lado.
# ============================================================
from PIL import Image, ImageDraw, ImageFont
import numpy as np
import os

SS = 4
SOLES_FONT = '/home/z/my-project/src/app/fonts/Carlito-Bold.ttf'
OUT = '/tmp/grad-test'
os.makedirs(OUT, exist_ok=True)

WHITE = (255, 255, 255, 255)
AQUA = (63, 224, 198, 255)
DARK = (5, 70, 41, 255)

# Variantes de degradado (TOP, MID, BOT)
GRADS = [
    ('grad-0-actual', (62, 201, 135), (20, 154, 91), (6, 106, 60)),   # actual
    ('grad-1-suave', (69, 210, 141), (18, 149, 88), (4, 94, 52)),     # +12 %
    ('grad-2-medio', (76, 220, 148), (16, 143, 83), (2, 82, 45)),     # +25 %
    ('grad-3-fuerte', (84, 231, 156), (14, 137, 79), (1, 70, 38)),    # +40 %
]


def gradient(size, top, mid, bot):
    x = np.linspace(0, 1, size)
    xx, yy = np.meshgrid(x, x)
    t = np.clip((xx + yy) / 2, 0, 1)
    img = np.zeros((size, size, 3), dtype=np.uint8)
    m1 = t <= 0.45
    t1 = np.clip(t / 0.45, 0, 1)
    t2 = np.clip((t - 0.45) / 0.55, 0, 1)
    for c in range(3):
        img[..., c][m1] = (top[c] + (mid[c] - top[c]) * t1[m1]).astype(np.uint8)
        img[..., c][~m1] = (mid[c] + (bot[c] - mid[c]) * t2[~m1]).astype(np.uint8)
    return Image.fromarray(img).convert('RGBA')


def bez3(p0, p1, p2, p3, n=28):
    pts = []
    for i in range(n + 1):
        t = i / n
        u = 1 - t
        x = u**3 * p0[0] + 3 * u**2 * t * p1[0] + 3 * u * t**2 * p2[0] + t**3 * p3[0]
        y = u**3 * p0[1] + 3 * u**2 * t * p1[1] + 3 * u * t**2 * p2[1] + t**3 * p3[1]
        pts.append((x, y))
    return pts


def bez2(p0, p1, p2, n=20):
    pts = []
    for i in range(n + 1):
        t = i / n
        u = 1 - t
        x = u**2 * p0[0] + 2 * u * t * p1[0] + t**2 * p2[0]
        y = u**2 * p0[1] + 2 * u * t * p1[1] + t**2 * p2[1]
        pts.append((x, y))
    return pts


PROFILE_SEGMENTS = [
    (bez3, (-108, -88), (-55, -102), (15, -96), (62, -76)),
    (bez3, (62, -76), (95, -66), (120, -52), (140, -22)),
    (bez2, (140, -22), (150, -8), (146, 6)),
    (bez2, (146, 6), (138, 16), (118, 22)),
    (bez2, (118, 22), (100, 34), (96, 52)),
    (bez3, (96, 52), (94, 70), (92, 82), (86, 92)),
    (bez3, (86, 92), (70, 102), (20, 106), (-30, 104)),
    (bez3, (-30, 104), (-85, 100), (-120, 80), (-138, 30)),
    (bez3, (-138, 30), (-148, -10), (-140, -55), (-108, -88)),
]
PROFILE_POINTS = []
for fn, *ps in PROFILE_SEGMENTS:
    pts = fn(*ps)
    PROFILE_POINTS.extend(pts[:-1])


def leaf(img, cx, cy, rx, ry, ang, fill):
    rx, ry, cx, cy = int(rx), int(ry), int(cx), int(cy)
    pad = max(rx, ry) * 2
    lay = Image.new('RGBA', (2 * pad, 2 * pad), (0, 0, 0, 0))
    ld = ImageDraw.Draw(lay)
    ld.ellipse([pad - rx, pad - ry, pad + rx, pad + ry], fill=fill)
    lay = lay.rotate(ang, resample=Image.BICUBIC, center=(pad, pad))
    img.alpha_composite(lay, (cx - pad, cy - pad))


def s_text(d, cx, cy, h, fill):
    f0 = ImageFont.truetype(SOLES_FONT, 100)
    bb0 = f0.getbbox('S/')
    size = max(10, round(h * 100 / (bb0[3] - bb0[1])))
    f = ImageFont.truetype(SOLES_FONT, size)
    bb = f.getbbox('S/')
    ox = cx - bb[0] - (bb[2] - bb[0]) / 2
    oy = cy - bb[1] - (bb[3] - bb[1]) / 2
    d.text((ox, oy), 'S/', font=f, fill=fill)


def cuy_final(d, img, cx, cy, s):
    """Cuy opción 20 SIN el punto oscuro del hocico (solo el ojo)."""
    X = lambda x: cx + x * s
    Y = lambda y: cy + y * s
    d.rounded_rectangle([X(46), Y(88), X(74), Y(108)], radius=10 * s, fill=WHITE)
    d.rounded_rectangle([X(78), Y(86), X(102), Y(102)], radius=9 * s, fill=WHITE)
    d.polygon([(X(px), Y(py)) for px, py in PROFILE_POINTS], fill=WHITE)
    leaf(img, X(30), Y(-92), 30 * s, 15 * s, -35, WHITE)
    leaf(img, X(28), Y(-93), 17 * s, 7 * s, -35, AQUA)
    d.ellipse([X(90), Y(-46), X(110), Y(-26)], fill=DARK)   # SOLO el ojo
    d.ellipse([X(-76), Y(-152), X(-8), Y(-84)], fill=AQUA)  # moneda
    s_text(d, round(cx - 42 * s), round(cy - 118 * s), 36 * s, DARK)


for i, (name, top, mid, bot) in enumerate(GRADS):
    img = gradient(512 * SS, top, mid, bot)
    d = ImageDraw.Draw(img)
    cuy_final(d, img, 256 * SS, 279 * SS, 1.0 * SS)
    img.putalpha(Image.new('L', img.size, 0).point(lambda v: 255))
    img.convert('RGB').resize((512, 512), Image.LANCZOS).save(f'{OUT}/{name}.png')
    print('ok', name)

# Lámina comparativa horizontal
BOLD = ImageFont.truetype(SOLES_FONT, 26)
labels = ['0 · actual', '1 · suave', '2 · medio', '3 · fuerte']
sheet = Image.new('RGB', (4 * 260 + 40, 330), (247, 251, 248))
sd = ImageDraw.Draw(sheet)
for i, (name, *_r) in enumerate(GRADS):
    ic = Image.open(f'{OUT}/{name}.png').resize((220, 220), Image.LANCZOS)
    x = 20 + i * 260
    sheet.paste(ic, (x, 24))
    sd.text((x + 110, 272), labels[i], font=BOLD, fill=(20, 67, 43), anchor='mm')
sheet.save(f'{OUT}/comparacion.png')
print('ok comparacion.png')
