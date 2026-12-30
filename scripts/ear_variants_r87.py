#!/usr/bin/env python3
# ============================================================
# R87-dev · SOLO DESARROLLO VISUAL (no toca activos):
# compara 4 opciones de oreja para el cuy:
#   0 = R86 actual (levantada, referencia)
#   A = caída hacia ATRÁS (punta abajo-izquierda, hacia el cuello)
#   B = caída hacia ADELANTE (punta abajo-derecha, sobre la cara)
#   C = caída adelante apoyada en la frente
# La ranura se dibuja YA con el largo nuevo de R87 (52) para verla
# en contexto. Recorte de cabeza + moneda en tira 2x2.
# ============================================================
from PIL import Image, ImageDraw, ImageFont
import os

SRC = '/home/z/my-project/scripts/make_cuy_logo_r86.py'
src = open(SRC).read().split(
    '# ================================================================\n'
    '# Generación de todos los activos')[0]
# ranura con el LARGO NUEVO de R87 (52) para verla en contexto
src = src.replace('42 * s, 6.5 * s', '52 * s, 6.5 * s')
ns = {'__name__': 'r86core'}
exec(compile(src, 'r86core', 'exec'), ns)

gradient, leaf, draw_coin = ns['gradient'], ns['leaf'], ns['draw_coin']
bez3, bez2 = ns['bez3'], ns['bez2']
SEG, EYE = ns['PROFILE_SEGMENTS'], ns['EYE']
LEG1, LEG2 = ns['LEG1'], ns['LEG2']
WHITE, AQUA, DARK = ns['WHITE'], ns['AQUA'], ns['DARK']
COIN, SS = ns['COIN'], ns['SS']
CUY_CX, CUY_CY = ns['CUY_CX'], ns['CUY_CY']

# (nombre, oreja blanca (cx,cy,rx,ry,ang PIL), detalle aqua (...)
VARIANTS = [
    ('0 R86 actual',       (30, -92, 24, 18, -35), (28, -93, 13, 10, -35)),
    ('A caida atras',      (32, -89, 20, 13, 55),  (34.5, -92.5, 11.5, 8, 55)),
    ('B caida adelante',   (33, -87, 20, 13, -55), (36, -84, 11.5, 8, -55)),
    ('C frente caida',     (46, -81, 20, 13, -62), (49.5, -77.5, 11, 8, -62)),
]

tiles = []
for name, ew, ea in VARIANTS:
    img = gradient(512 * SS)
    X = lambda v: (CUY_CX + v) * SS
    Y = lambda v: (CUY_CY + v) * SS
    d = ImageDraw.Draw(img)
    for lx0, ly0, lx1, ly1, lr in (LEG1, LEG2):
        d.rounded_rectangle([X(lx0), Y(ly0), X(lx1), Y(ly1)],
                            radius=lr * SS, fill=WHITE)
    pts = []
    for fn, *ps in SEG:
        seg = fn(*ps)
        pts.extend((X(px), Y(py)) for px, py in seg[:-1])
    d.polygon(pts, fill=WHITE)
    leaf(img, X(ew[0]), Y(ew[1]), ew[2] * SS, ew[3] * SS, ew[4], WHITE)
    leaf(img, X(ea[0]), Y(ea[1]), ea[2] * SS, ea[3] * SS, ea[4], AQUA)
    d.ellipse([X(EYE[0]), Y(EYE[1]), X(EYE[2]), Y(EYE[3])], fill=DARK)
    mx, my, mr = COIN
    draw_coin(img, X(mx), Y(my), SS)
    c = img.crop((150 * SS, 110 * SS, 420 * SS, 300 * SS))
    c = c.resize((450, int(c.height * 450 / c.width)), Image.LANCZOS)
    tiles.append((name, c))

# tira 2x2 con etiqueta arriba de cada tile
W, H = tiles[0][1].size
BAR = 34
cell_w, cell_h = W, H + BAR
strip = Image.new('RGBA', (cell_w * 2, cell_h * 2), (255, 255, 255, 255))
try:
    font = ImageFont.truetype(
        '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 24)
except Exception:
    font = ImageFont.load_default()
dd = ImageDraw.Draw(strip)
for i, (name, tile) in enumerate(tiles):
    gx, gy = (i % 2) * cell_w, (i // 2) * cell_h
    dd.rectangle([gx, gy, gx + cell_w, gy + BAR], fill=(240, 240, 240, 255))
    dd.text((gx + 12, gy + 5), name, fill=(0, 0, 0, 255), font=font)
    strip.paste(tile, (gx, gy + BAR))
out = '/home/z/my-project/scripts/verify-r87/orejas-opciones.png'
os.makedirs(os.path.dirname(out), exist_ok=True)
strip.convert('RGB').save(out, optimize=True)
print('ok', out, strip.size)
