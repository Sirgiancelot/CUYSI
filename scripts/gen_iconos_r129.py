#!/usr/bin/env python3
# ============================================================
# R129 · ICONO A PLENO SANGRADO Y CUY GRANDE EN LA BARRA DE TAREAS
# (usuario: «el icono de la barra de tareas es demasiado pequeño,
# no haz hecho nada» — incluso después de R128 con el tile al 96 %).
#
# CAUSA: R128 dejó un margen fino de ~2 % por lado y el cuy dentro del
# tile ocupa ~70 % del ancho: en la barra de tareas el dibujo del cuy
# sigue viéndose menor que el arte de las demás apps (que llenan su
# icono). Y el PNG que muestra la barra SOLO cambia al reinstalar:
# Brave hornea el icono al crear el acceso directo — si no se quitó y
# volvió a añadir, se sigue viendo el icono VIEJO.
#
# CURA (llenar el espacio del todo):
#  · «any»: tile al 100 % del lienzo (PLENO SANGRADO; el único
#    recorte son las esquinas redondeadas) y cuy 1.15 (antes 1.00):
#    el cuy pasa de ~67 % a ~80 % del ancho del PNG — tile y dibujo
#    llenan su espacio como en las demás apps.
#  · «maskable»: cuy 0.80 — el máximo ya validado por R123 dentro de
#    la zona segura (radio ≤ 205 px de 512); sin cambios.
#  · Los iconos R123 de los demás navegadores (icon-192/512.png y
#    sus maskable), apple-touch-icon, favicon.ico y logo.svg: NO se
#    tocan (petición R124 vigente). El manifest-brave NO cambia
#    (mismas rutas); el bump del SW (v79) refresca las copias.
#
# El dibujo del cuy se copia VERBATIM de gen_iconos_r124.py /
# gen_iconos_r123.py (fuente única: make_cuy_logo_r89.py).
# ============================================================
from PIL import Image, ImageDraw, ImageFilter
import numpy as np
import os, shutil

ROOT = '/home/z/my-project'
ICONS = f'{ROOT}/public/icons'
VFY = f'{ROOT}/scripts/verify-r129'
SS = 4

# ---- Paleta (VERBATIM de make_cuy_logo_r89.py / gen_iconos_r123.py) ----
WHITE = (255, 255, 255, 255)
AQUA = (63, 224, 198, 255)
DARK = (61, 26, 5, 255)

TOP = np.array([244, 185, 92], dtype=float)   # #F4B95C
MID = np.array([192, 94, 16], dtype=float)    # #C05E10
BOT = np.array([122, 45, 6], dtype=float)     # #7A2D06

GOLD_FACE = (247, 188, 51, 255)
GOLD_HI = (255, 226, 142, 255)
GOLD_SHADE = (222, 145, 20, 255)
GOLD_EDGE_D = (146, 94, 7, 255)
GOLD_EDGE_M = (197, 135, 10, 255)
SHADOW = (61, 26, 5, 130)

CUY_CX, CUY_CY, CUY_S = 256.0, 282.0, 1.2
COIN = (-42, -118, 34)
TILT = 18
THICK = 6.0
SLOT_W = 70.0
SLOT_DX = 3.0
EYE = (90, -46, 110, -26)
EAR_W = (57.5, -56, 19.5, 14, -100)
EAR_A = (57, -58, 18, 12.5, -100)
LEG1 = (46, 88, 74, 108, 10)
LEG2 = (78, 86, 102, 102, 9)

MARCO_BRAVE = 1.0          # any: 0.96 -> 1.0 (PLENO SANGRADO; solo recortan las esquinas)
CUY_ANY_BRAVE = 1.15       # any: cuy 1.00 -> 1.15 (~80% del ancho del PNG, como las demás apps)
CUY_MASKABLE_BRAVE = 0.80  # maskable: sin cambios (máximo validado R123, zona segura)


def gradient(size: int) -> Image.Image:
    x = np.linspace(0, 1, size)
    xx, yy = np.meshgrid(x, x)
    t = np.clip((xx + yy) / 2, 0, 1)
    img = np.zeros((size, size, 3), dtype=np.uint8)
    m1 = t <= 0.45
    t1 = np.clip(t / 0.45, 0, 1)
    t2 = np.clip((t - 0.45) / 0.55, 0, 1)
    for c in range(3):
        img[..., c][m1] = (TOP[c] + (MID[c] - TOP[c]) * t1[m1]).astype(np.uint8)
        img[..., c][~m1] = (MID[c] + (BOT[c] - MID[c]) * t2[~m1]).astype(np.uint8)
    return Image.fromarray(img).convert('RGBA')


def rounded_mask(size: int, radius: int) -> Image.Image:
    m = Image.new('L', (size, size), 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, size - 1, size - 1],
                                        radius=radius, fill=255)
    return m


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
    (bez3, (-92, -90), (-58, -104), (15, -96), (62, -76)),
    (bez3, (62, -76), (95, -66), (120, -52), (140, -22)),
    (bez2, (140, -22), (150, -8), (146, 6)),
    (bez2, (146, 6), (138, 16), (118, 22)),
    (bez2, (118, 22), (100, 34), (96, 52)),
    (bez3, (96, 52), (94, 70), (92, 82), (86, 92)),
    (bez3, (86, 92), (70, 102), (20, 106), (-30, 104)),
    (bez3, (-30, 104), (-85, 100), (-120, 80), (-138, 30)),
    (bez3, (-138, 30), (-148, -10), (-142, -45), (-120, -70)),
    (bez2, (-120, -70), (-108.3, -83.3), (-92, -90)),
]


def leaf(img, cx, cy, rx, ry, ang, fill):
    rx, ry, cx, cy = int(rx), int(ry), int(cx), int(cy)
    pad = max(rx, ry) * 2
    lay = Image.new('RGBA', (2 * pad, 2 * pad), (0, 0, 0, 0))
    ld = ImageDraw.Draw(lay)
    ld.ellipse([pad - rx, pad - ry, pad + rx, pad + ry], fill=fill)
    lay = lay.rotate(ang, resample=Image.BICUBIC, center=(pad, pad))
    img.alpha_composite(lay, (cx - pad, cy - pad))


def slot(img, cx, cy, w, h, r, ang, fill):
    pad = int(max(w, h) * 2) + 4
    lay = Image.new('RGBA', (2 * pad, 2 * pad), (0, 0, 0, 0))
    ld = ImageDraw.Draw(lay)
    ld.rounded_rectangle([pad - w / 2, pad - h / 2, pad + w / 2, pad + h / 2],
                         radius=r, fill=fill)
    lay = lay.rotate(ang, resample=Image.BICUBIC, center=(pad, pad))
    img.alpha_composite(lay, (int(cx) - pad, int(cy) - pad))


def draw_coin(img, cx, cy, s):
    pad = int(80 * s)
    sh = Image.new('RGBA', (2 * pad, 2 * pad), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sh)
    sd.ellipse([pad - 30 * s, pad - 9 * s, pad + 30 * s, pad + 9 * s],
               fill=SHADOW)
    sh = sh.filter(ImageFilter.GaussianBlur(max(1.0, 4.5 * s)))
    img.alpha_composite(sh, (int(cx + 14 * s) - pad, int(cy + 33 * s) - pad))
    sh2 = Image.new('RGBA', (2 * pad, 2 * pad), (0, 0, 0, 0))
    sd2 = ImageDraw.Draw(sh2)
    sd2.ellipse([pad - 18 * s, pad - 5 * s, pad + 18 * s, pad + 5 * s],
                fill=(61, 26, 5, 90))
    sh2 = sh2.filter(ImageFilter.GaussianBlur(max(1.0, 2.0 * s)))
    img.alpha_composite(sh2, (int(cx + 10 * s) - pad, int(cy + 27 * s) - pad))
    slot(img, cx + SLOT_DX * s, cy + 39 * s, SLOT_W * s, 6.5 * s,
         3.25 * s, 0, DARK)
    leaf(img, cx + THICK * s, cy + THICK * 1.1 * s, 34 * s, 30 * s,
         TILT, GOLD_EDGE_D)
    leaf(img, cx + THICK * 0.45 * s, cy + THICK * 0.5 * s, 34 * s, 30 * s,
         TILT, GOLD_EDGE_M)
    leaf(img, cx, cy, 34 * s, 30 * s, TILT, GOLD_FACE)
    leaf(img, cx + 3 * s, cy + 5 * s, 28 * s, 22 * s, TILT, GOLD_SHADE)
    leaf(img, cx - 7 * s, cy - 9 * s, 16 * s, 10 * s, TILT + 6, GOLD_HI)


def draw_cuy(canvas: Image.Image, cx: float, cy: float, s: float,
             ear_w=EAR_W, ear_a=EAR_A):
    X = lambda v: cx + v * s
    Y = lambda v: cy + v * s
    d = ImageDraw.Draw(canvas)
    for lx0, ly0, lx1, ly1, lr in (LEG1, LEG2):
        d.rounded_rectangle([X(lx0), Y(ly0), X(lx1), Y(ly1)],
                            radius=lr * s, fill=WHITE)
    pts = []
    for fn, *ps in PROFILE_SEGMENTS:
        seg = fn(*ps)
        pts.extend((X(px), Y(py)) for px, py in seg[:-1])
    d.polygon(pts, fill=WHITE)
    leaf(canvas, X(ear_w[0]), Y(ear_w[1]), ear_w[2] * s, ear_w[3] * s,
         ear_w[4], WHITE)
    leaf(canvas, X(ear_a[0]), Y(ear_a[1]), ear_a[2] * s, ear_a[3] * s,
         ear_a[4], AQUA)
    d.ellipse([X(EYE[0]), Y(EYE[1]), X(EYE[2]), Y(EYE[3])], fill=DARK)
    mx, my, mr = COIN
    draw_coin(canvas, X(mx), Y(my), s)


def make_icon(size: int, out_path: str, cuy_scale: float, full_bleed: bool,
              marco: float = 1.0):
    px = size * SS
    if full_bleed:
        img = gradient(px)
        f = px / 512.0
        draw_cuy(img, CUY_CX * f, CUY_CY * f, CUY_S * cuy_scale * f)
    else:
        T = round(px * marco)
        tile = gradient(T)
        f = T / 512.0
        draw_cuy(tile, CUY_CX * f, CUY_CY * f, CUY_S * cuy_scale * f)
        tile.putalpha(rounded_mask(T, round(T * 112 / 512)))
        img = Image.new('RGBA', (px, px), (0, 0, 0, 0))
        img.alpha_composite(tile, ((px - T) // 2, (px - T) // 2))
    img = img.resize((size, size), Image.LANCZOS)
    img.save(out_path, optimize=True)
    print('ok', os.path.relpath(out_path, ROOT), img.size)


os.makedirs(VFY, exist_ok=True)

# 0) copia ANTES para la comparativa (solo si aún no existe: al reintentar
#    los PNG ya son los nuevos y la copia guardada es la valiosa)
for n in ('icon-512-brave.png', 'icon-512-maskable-brave.png'):
    dst = f'{VFY}/antes-{n}'
    if not os.path.exists(dst):
        shutil.copy2(f'{ICONS}/{n}', dst)

# 1) regenerar SOLO las 4 variantes Brave (R123 y demás intocados)
make_icon(512, f'{ICONS}/icon-512-brave.png', CUY_ANY_BRAVE, full_bleed=False,
          marco=MARCO_BRAVE)
make_icon(192, f'{ICONS}/icon-192-brave.png', CUY_ANY_BRAVE, full_bleed=False,
          marco=MARCO_BRAVE)
make_icon(512, f'{ICONS}/icon-512-maskable-brave.png', CUY_MASKABLE_BRAVE,
          full_bleed=True)
make_icon(192, f'{ICONS}/icon-192-maskable-brave.png', CUY_MASKABLE_BRAVE,
          full_bleed=True)

# ================================================================
# Verificación dura integrada
# ================================================================
fallos = []

# A) «any»: margen transparente por lado = (1 - 1.0) / 2 = 0 %
#    (pleno sangrado; solo quedan transparentes las esquinas)
for n, esperado in (('icon-512-brave.png', MARCO_BRAVE),
                    ('icon-192-brave.png', MARCO_BRAVE)):
    im = Image.open(f'{ICONS}/{n}')
    a = np.asarray(im.getchannel('A'))
    ys, xs = np.where(a > 8)
    w = im.width
    m = [xs.min() / w, ys.min() / w, (w - 1 - xs.max()) / w, (w - 1 - ys.max()) / w]
    ok = all(abs(v - (1 - esperado) / 2) < 0.03 for v in m)
    print(f'{n}: márgenes {[round(v*100, 1) for v in m]}% '
          f'(esperado ~{(1-esperado)*50:.1f}%) {"OK" if ok else "FALLO"}')
    if not ok:
        fallos.append(n)

# A2) «any»: el cuy (contenido) debe llenar ~80 % del ancho del PNG.
#    Solo se miran píxeles TOTALMENTE opacos: en las esquinas el alpha
#    parcial deja RGB indefinido tras el reescalado y dispararía falsos
#    positivos contra el degradado puro.
for n in ('icon-512-brave.png', 'icon-192-brave.png'):
    im = Image.open(f'{ICONS}/{n}')
    alfa = np.asarray(im.getchannel('A'))
    ref = np.asarray(gradient(im.width).convert('RGB')).astype(int)
    a = np.asarray(im.convert('RGB')).astype(int)
    err = np.abs(a - ref).sum(axis=2)
    fg = (err > 60) & (alfa == 255)
    xs = np.where(fg.any(axis=0))[0]
    ys = np.where(fg.any(axis=1))[0]
    cov_w = (xs.max() - xs.min() + 1) / im.width
    cov_h = (ys.max() - ys.min() + 1) / im.width
    ok = 0.74 <= cov_w <= 0.86 and 0.60 <= cov_h <= 0.78
    print(f'{n}: cuy {cov_w*100:.1f}%x{cov_h*100:.1f}% del PNG '
          f'(objetivo ~80%x~69%) {"OK" if ok else "FALLO"}')
    if not ok:
        fallos.append(n)

# B) maskable: opaco, contenido en zona segura (r ≤ 205 px en 512)
for n, s_px in (('icon-512-maskable-brave.png', 512),
                ('icon-192-maskable-brave.png', 192)):
    im = Image.open(f'{ICONS}/{n}').convert('RGB')
    a = np.asarray(im).astype(int)
    alfa = np.asarray(Image.open(f'{ICONS}/{n}').getchannel('A'))
    if alfa.min() != 255:
        fallos.append(f'{n}: alpha {alfa.min()} (debe ser opaco)')
    ref = np.asarray(gradient(s_px).convert('RGB')).astype(int)
    err = np.abs(a - ref).sum(axis=2)
    fg = err > 25
    ys, xs = np.where(fg)
    c = (s_px - 1) / 2
    dist = np.sqrt((xs - c) ** 2 + (ys - c) ** 2)
    cov_w = (xs.max() - xs.min() + 1) / s_px
    cov_h = (ys.max() - ys.min() + 1) / s_px
    ok = dist.max() <= 0.40 * s_px + 1
    print(f'{n}: contenido {cov_w*100:.0f}%x{cov_h*100:.0f}%  radio máx '
          f'{dist.max():.0f}px (zona segura {0.40*s_px:.0f}px) '
          f'{"OK" if ok else "FALLO"}')
    if not ok:
        fallos.append(n)

# C) comparativa sobre fondo de lanzador: ANTES 0.96+cuy1.00 / AHORA pleno+cuy1.15 / otros 0.80
lanzador = Image.new('RGBA', (512 * 3 + 40, 512 + 90), (240, 238, 234, 255))
d = ImageDraw.Draw(lanzador)
for i, (src, tag) in enumerate((
        (f'{VFY}/antes-icon-512-brave.png', 'ANTES Brave (0.96, cuy 1.00)'),
        (f'{ICONS}/icon-512-brave.png', 'AHORA Brave (pleno + cuy 1.15)'),
        (f'{ICONS}/icon-512.png', 'Otros navegadores (0.80, intocado)'))):
    ic = Image.open(src).convert('RGBA')
    lanzador.alpha_composite(ic, (10 + i * (512 + 10), 60))
    d.text((10 + i * (512 + 10) + 8, 20), tag, fill=(60, 60, 60, 255))
lanzador.resize((lanzador.width // 2, lanzador.height // 2),
                Image.LANCZOS).save(f'{VFY}/comparacion-brave.png', optimize=True)
print('ok scripts/verify-r129/comparacion-brave.png')

if fallos:
    print('FALLOS:', fallos)
    raise SystemExit(1)
print('LISTO — iconos Brave R129 a pleno sangrado con cuy grande y en zona segura')
