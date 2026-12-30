#!/usr/bin/env python3
# ============================================================
# TANDA 2 · 6 nuevas opciones de logo para "Mi Billetera"
# (el usuario no quedó convencido con la primera tanda).
# Novedades: entra el CUY (roedor andino) en dos variantes,
# y conceptos más minimalistas: moneda S/, la ranura,
# billetera geométrica y brote de ahorro.
# Misma identidad: degradado verde de marca, esquinas rx 112,
# aqua para el dinero, verde oscuro para la tinta.
# Salida: download/logo-opcion-7..12-*.png + comparativa 2.
# ============================================================
from PIL import Image, ImageDraw, ImageFont
import numpy as np

OUT = '/home/z/my-project/download'
SS = 4
SOLES_FONT = '/home/z/my-project/src/app/fonts/Carlito-Bold.ttf'
REG_FONT = '/home/z/my-project/src/app/fonts/Carlito-Regular.ttf'

# Paleta de la app
TOP = np.array([62, 201, 135], dtype=float)    # #3EC987
MID = np.array([20, 154, 91], dtype=float)     # #149A5B
BOT = np.array([6, 106, 60], dtype=float)      # #066A3C
WHITE = (255, 255, 255, 255)
AQUA = (63, 224, 198, 255)                     # #3FE0C6
DARK = (5, 70, 41, 255)                        # #054629
# Paleta hoja (R57): centro claro amarillento -> borde verde
LEAF_STOPS = [(0.0, (237, 243, 200)), (0.55, (203, 226, 155)), (1.0, (140, 185, 101))]


def gradient(size: int) -> Image.Image:
    """Degradado diagonal 135° de la marca (3 paradas)."""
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


def radial_gradient(size: int, stops, r_frac: float = 0.55) -> Image.Image:
    """Degradado radial (estilo hoja R57): centro claro -> borde oscuro."""
    cx = cy = (size - 1) / 2
    y, x = np.mgrid[0:size, 0:size]
    r = np.sqrt((x - cx) ** 2 + (y - cy) ** 2) / (size * r_frac)
    t = np.clip(r, 0, 1)
    img = np.zeros((size, size, 3), dtype=np.uint8)
    pos = [s[0] for s in stops]
    for c in range(3):
        vals = [s[1][c] for s in stops]
        img[..., c] = np.interp(t, pos, vals).astype(np.uint8)
    return Image.fromarray(img).convert('RGBA')


def rounded_mask(size: int, radius: int) -> Image.Image:
    m = Image.new('L', (size, size), 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, size - 1, size - 1], radius=radius, fill=255)
    return m


def s_text(d, cx, cy, h, fill):
    """Texto "S/" de Carlito-Bold centrado en (cx, cy) con alto de tinta h."""
    f0 = ImageFont.truetype(SOLES_FONT, 100)
    bb0 = f0.getbbox('S/')
    size = max(10, round(h * 100 / (bb0[3] - bb0[1])))
    f = ImageFont.truetype(SOLES_FONT, size)
    bb = f.getbbox('S/')
    ox = cx - bb[0] - (bb[2] - bb[0]) / 2
    oy = cy - bb[1] - (bb[3] - bb[1]) / 2
    d.text((ox, oy), 'S/', font=f, fill=fill)


def leaf(img, cx, cy, rx, ry, ang, fill):
    """Elipse rotada (hoja) pegada con alpha sobre el lienzo."""
    pad = max(rx, ry) * 2
    lay = Image.new('RGBA', (2 * pad, 2 * pad), (0, 0, 0, 0))
    ld = ImageDraw.Draw(lay)
    ld.ellipse([pad - rx, pad - ry, pad + rx, pad + ry], fill=fill)
    lay = lay.rotate(ang, resample=Image.BICUBIC, center=(pad, pad))
    img.alpha_composite(lay, (int(cx - pad), int(cy - pad)))


def draw_cuy(d, cx, cy, s, body, slot=None, eye=None, nose=None, coin=None):
    """Cuy (roedor andino) de perfil mirando a la derecha. Coordenadas
    locales (x hacia la derecha, y hacia abajo):
      · cuerpo 'pera' redondo (trasero alto), sin cola
      · cabeza roma fundida al frente, orejita redonda arriba
      · patitas delanteras juntas (sentado)
    slot=(x0,y0,x1,y1,color) · eye=(x,y,r,color)
    nose=(x,y,r,color) · coin=(x,y,r,color)."""
    X = lambda x: cx + x * s
    Y = lambda y: cy + y * s
    # patitas delanteras
    d.rounded_rectangle([X(52), Y(44), X(80), Y(94)], radius=11 * s, fill=body)
    d.rounded_rectangle([X(84), Y(42), X(108), Y(88)], radius=10 * s, fill=body)
    # cuerpo-loza redondo (una sola pieza, sin cabeza separada)
    d.ellipse([X(-130), Y(-90), X(130), Y(92)], fill=body)
    # morro roma que asoma por el borde derecho
    d.ellipse([X(98), Y(-52), X(158), Y(8)], fill=body)
    # orejita ovalada sobre el lomo, hacia el frente
    d.ellipse([X(64), Y(-93), X(112), Y(-59)], fill=body)
    if slot:
        d.rounded_rectangle([X(slot[0]), Y(slot[1]), X(slot[2]), Y(slot[3])],
                            radius=8 * s, fill=slot[4])
    if eye:
        ex, ey, er, ec = eye
        d.ellipse([X(ex - er), Y(ey - er), X(ex + er), Y(ey + er)], fill=ec)
    if nose:
        nx, ny, nr, nc = nose
        d.ellipse([X(nx - nr), Y(ny - nr), X(nx + nr), Y(ny + nr)], fill=nc)
    if coin:
        mx, my, mr, mc = coin
        d.ellipse([X(mx - mr), Y(my - mr), X(mx + mr), Y(my + mr)], fill=mc)


def draw_cuy_face(d, cx, cy, s, head, ear, eye, nose):
    """Cara frontal de cuy: cabeza con cachetes, dos orejas arriba."""
    X = lambda x: cx + x * s
    Y = lambda y: cy + y * s
    # orejas redonditas arriba, juntas (proporción de cuy)
    d.ellipse([X(-50), Y(-80), X(-18), Y(-48)], fill=ear)
    d.ellipse([X(18), Y(-80), X(50), Y(-48)], fill=ear)
    # cabeza ancha con cachetes
    d.ellipse([X(-82), Y(-58), X(82), Y(58)], fill=head)
    # ojos
    d.ellipse([X(-41), Y(-25), X(-19), Y(-3)], fill=eye)
    d.ellipse([X(19), Y(-25), X(41), Y(-3)], fill=eye)
    # naricita
    d.ellipse([X(-12), Y(13), X(12), Y(35)], fill=nose)


def new_canvas():
    return gradient(512 * SS)


def leaf_canvas():
    return radial_gradient(512 * SS, LEAF_STOPS, 0.55)


def finish(img, name):
    px = img.width
    img.putalpha(rounded_mask(px, round(px * 112 / 512)))
    out = img.resize((512, 512), Image.LANCZOS)
    out.save(f'{OUT}/{name}', optimize=True)
    print('ok', name)


# ---- Opción 7 · Cuy alcancía (silueta blanca + moneda aqua) ----
def option_7():
    img = new_canvas()
    d = ImageDraw.Draw(img)
    draw_cuy(d, 242 * SS, 286 * SS, 1.0 * SS, body=WHITE,
             slot=(-64, -72, 12, -56, DARK),
             eye=(92, -40, 9, DARK),
             nose=(148, -26, 7, DARK),
             coin=(-28, -126, 28, AQUA))
    finish(img, 'logo-opcion-7-cuy-alcancia.png')


# ---- Opción 8 · Cuy insignia (cara frontal en círculo blanco) ----
def option_8():
    img = new_canvas()
    d = ImageDraw.Draw(img)
    X = lambda v: v * SS
    d.ellipse([X(106), X(106), X(406), X(406)], fill=WHITE)
    draw_cuy_face(d, X(256), X(269), 1.16 * SS,
                  head=DARK, ear=DARK, eye=WHITE, nose=AQUA)
    finish(img, 'logo-opcion-8-cuy-insignia.png')


# ---- Opción 9 · Moneda de soles (S/ blanco sobre verde oscuro) ----
def option_9():
    img = new_canvas()
    d = ImageDraw.Draw(img)
    X = lambda v: v * SS
    d.ellipse([X(108), X(108), X(404), X(404)], fill=DARK)
    d.ellipse([X(136), X(136), X(376), X(376)], outline=AQUA, width=round(10 * SS))
    s_text(d, X(256), X(262), 112 * SS, WHITE)
    finish(img, 'logo-opcion-9-moneda-soles.png')


# ---- Opción 10 · La ranura (moneda entrando a la alcancía) ----
def option_10():
    img = leaf_canvas()
    d = ImageDraw.Draw(img)
    X = lambda v: v * SS
    d.ellipse([X(106), X(106), X(406), X(406)], fill=WHITE)
    d.ellipse([X(212), X(174), X(300), X(262)], fill=AQUA)      # moneda entrando
    d.rounded_rectangle([X(176), X(240), X(336), X(268)], radius=14 * SS, fill=DARK)
    finish(img, 'logo-opcion-10-la-ranura.png')


# ---- Opción 11 · Billetera minimal (moneda S/ asomando) ----
def option_11():
    img = new_canvas()
    d = ImageDraw.Draw(img)
    X = lambda v: v * SS
    d.ellipse([X(206), X(126), X(306), X(226)], fill=AQUA)      # moneda detrás
    s_text(d, X(256), X(170), 56 * SS, DARK)
    d.rounded_rectangle([X(112), X(216), X(400), X(404)], radius=44 * SS, fill=WHITE)
    d.rounded_rectangle([X(398), X(262), X(452), X(330)], radius=18 * SS, fill=WHITE)
    d.ellipse([X(416), X(286), X(436), X(306)], fill=AQUA)      # punto del broche
    finish(img, 'logo-opcion-11-billetera-minimal.png')


# ---- Opción 12 · Brote de ahorro (moneda que florece) ----
def option_12():
    img = leaf_canvas()
    d = ImageDraw.Draw(img)
    X = lambda v: v * SS
    d.rounded_rectangle([X(250), X(118), X(262), X(210)], radius=6 * SS, fill=DARK)
    leaf(img, 218 * SS, 132 * SS, 40 * SS, 15 * SS, -48, DARK)
    leaf(img, 294 * SS, 132 * SS, 42 * SS, 15 * SS, 48, DARK)
    d.ellipse([X(136), X(186), X(376), X(426)], fill=AQUA)      # moneda grande
    d.ellipse([X(158), X(208), X(354), X(404)], outline=WHITE, width=round(9 * SS))
    s_text(d, X(256), X(310), 88 * SS, DARK)
    finish(img, 'logo-opcion-12-brote-de-ahorro.png')


option_7()
option_8()
option_9()
option_10()
option_11()
option_12()

# ============================================================
# Hoja comparativa 2: 6 tarjetas con icono grande, versiones
# pequeñas (48/32/20 px, legibilidad) y nombre.
# ============================================================
BOLD23 = ImageFont.truetype(SOLES_FONT, 23)
BOLD30 = ImageFont.truetype(SOLES_FONT, 30)
REG17 = ImageFont.truetype(REG_FONT, 17)
BOLD20 = ImageFont.truetype(SOLES_FONT, 20)

OPTIONS = [
    ('logo-opcion-7-cuy-alcancia.png', 'Cuy alcancía', 'Roedor andino con moneda aqua'),
    ('logo-opcion-8-cuy-insignia.png', 'Cuy insignia', 'Cara de cuy en círculo blanco'),
    ('logo-opcion-9-moneda-soles.png', 'Moneda de soles', 'S/ blanco sobre verde oscuro'),
    ('logo-opcion-10-la-ranura.png', 'La ranura', 'Moneda entrando a la alcancía'),
    ('logo-opcion-11-billetera-minimal.png', 'Billetera minimal', 'Moneda S/ asomando'),
    ('logo-opcion-12-brote-de-ahorro.png', 'Brote de ahorro', 'Moneda que florece'),
]

CW, CH, GAP, MARGIN = 340, 430, 28, 36
sheet = Image.new('RGBA', (MARGIN * 2 + CW * 3 + GAP * 2, 70 + CH * 2 + GAP + MARGIN), (247, 251, 248, 255))
sd = ImageDraw.Draw(sheet)
sd.text((sheet.width // 2, 34), 'Mi Billetera · tanda 2 · 6 nuevas opciones', font=BOLD30,
        fill=(20, 67, 43, 255), anchor='mm')

for i, (fname, title, sub) in enumerate(OPTIONS):
    col, row = i % 3, i // 3
    x0 = MARGIN + col * (CW + GAP)
    y0 = 70 + row * (CH + GAP)
    sd.rounded_rectangle([x0, y0, x0 + CW, y0 + CH], radius=24,
                         fill=(255, 255, 255, 255), outline=(223, 237, 227, 255), width=2)
    icon = Image.open(f'{OUT}/{fname}').convert('RGBA')
    big = icon.resize((200, 200), Image.LANCZOS)
    sheet.alpha_composite(big, (x0 + 70, y0 + 22))
    mx = x0 + 102
    for size in (48, 32, 20):
        mini = icon.resize((size, size), Image.LANCZOS)
        sheet.alpha_composite(mini, (mx, y0 + 274 - size // 2))
        mx += size + 18
    sd.ellipse([x0 + 17, y0 + 17, x0 + 51, y0 + 51], fill=(6, 106, 60, 255))
    sd.text((x0 + 34, y0 + 34), str(i + 7), font=BOLD20, fill=(255, 255, 255, 255), anchor='mm')
    sd.text((x0 + CW / 2, y0 + 330), title, font=BOLD23, fill=(20, 67, 43, 255), anchor='mm')
    sd.text((x0 + CW / 2, y0 + 362), sub, font=REG17, fill=(90, 122, 102, 255), anchor='mm')

sheet.convert('RGB').save(f'{OUT}/logo-opciones-comparacion-2.png', optimize=True)
print('ok logo-opciones-comparacion-2.png', sheet.size)
print('LISTO — 6 nuevas opciones de logo en', OUT)
