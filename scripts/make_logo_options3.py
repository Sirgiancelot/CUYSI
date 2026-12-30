#!/usr/bin/env python3
# ============================================================
# TANDA 3 · 6 opciones SOLO CUY para "Mi Billetera".
# Todas dentro del círculo blanco (insignia) sobre el degradado
# de marca, alternando:
#  · rostro frontal de cuy (cara con cachetes)
#  · cuerpo entero de perfil (loaf con morro roma)
#  · cuerpo entero de frente (sentado, ranura en la cabeza)
# y todas con moneda(s) aqua encima, estilo "alcancía de cuy".
# Salida: download/logo-opcion-13..18-*.png + comparativa 3.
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


def draw_cuy(d, cx, cy, s, body, slot=None, eye=None, nose=None, coin=None):
    """Cuy de perfil (cuerpo entero): un solo pan redondeado, morro roma
    que asoma por el borde derecho, orejita ovalada y patitas delanteras."""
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
    """Rostro frontal de cuy: cabeza ancha con cachetes, orejitas
    redonditas y juntas, ojos separados y naricita al centro."""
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


def draw_cuy_front(d, cx, cy, s, body, slot=None, eye_color=None,
                   nose_color=None, coin=None):
    """Cuy de frente, cuerpo entero sentado: cabeza ancha, dos orejas,
    cuerpo pera y patitas juntas. La ranura va sobre la cabeza."""
    X = lambda x: cx + x * s
    Y = lambda y: cy + y * s
    # patitas delanteras
    d.rounded_rectangle([X(-42), Y(84), X(-16), Y(118)], radius=10 * s, fill=body)
    d.rounded_rectangle([X(16), Y(84), X(42), Y(118)], radius=10 * s, fill=body)
    # orejas
    d.ellipse([X(-52), Y(-106), X(-16), Y(-70)], fill=body)
    d.ellipse([X(16), Y(-106), X(52), Y(-70)], fill=body)
    # cabeza
    d.ellipse([X(-70), Y(-83), X(70), Y(13)], fill=body)
    # cuerpo pera
    d.ellipse([X(-95), Y(-50), X(95), Y(110)], fill=body)
    if slot:
        d.rounded_rectangle([X(slot[0]), Y(slot[1]), X(slot[2]), Y(slot[3])],
                            radius=7 * s, fill=slot[4])
    if eye_color:
        d.ellipse([X(-38), Y(-50), X(-14), Y(-26)], fill=eye_color)
        d.ellipse([X(14), Y(-50), X(38), Y(-26)], fill=eye_color)
    if nose_color:
        d.ellipse([X(-11), Y(-24), X(11), Y(-4)], fill=nose_color)
    if coin:
        mx, my, mr, mc = coin
        d.ellipse([X(mx - mr), Y(my - mr), X(mx + mr), Y(my + mr)], fill=mc)


def badge_circle(d):
    X = lambda v: v * SS
    d.ellipse([X(106), X(106), X(406), X(406)], fill=WHITE)


def new_canvas():
    return gradient(512 * SS)


def finish(img, name):
    px = img.width
    img.putalpha(rounded_mask(px, round(px * 112 / 512)))
    out = img.resize((512, 512), Image.LANCZOS)
    out.save(f'{OUT}/{name}', optimize=True)
    print('ok', name)


# ---- 13 · Perfil cuerpo entero, moneda cayendo a la ranura ----
def option_13():
    img = new_canvas()
    d = ImageDraw.Draw(img)
    badge_circle(d)
    draw_cuy(d, 248 * SS, 274 * SS, 0.60 * SS, body=DARK,
             slot=(-64, -72, 12, -56, WHITE),
             eye=(92, -40, 9, WHITE),
             nose=(148, -26, 7, AQUA),
             coin=(-28, -126, 28, AQUA))
    finish(img, 'logo-opcion-13-cuy-perfil-ranura.png')


# ---- 14 · Perfil cuerpo entero, dos monedas apiladas en el lomo ----
def option_14():
    img = new_canvas()
    d = ImageDraw.Draw(img)
    badge_circle(d)
    draw_cuy(d, 248 * SS, 278 * SS, 0.58 * SS, body=DARK,
             eye=(92, -40, 9, WHITE),
             nose=(148, -26, 7, AQUA),
             coin=(-28, -106, 24, AQUA))
    # segunda moneda, más chica, encima de la primera
    X = lambda v: 248 * SS + v * 0.58 * SS
    Y = lambda v: 278 * SS + v * 0.58 * SS
    d.ellipse([X(-47), Y(-167), X(-13), Y(-133)], fill=AQUA)
    finish(img, 'logo-opcion-14-cuy-perfil-pila.png')


# ---- 15 · Rostro frontal con moneda flotando sobre la cabeza ----
def option_15():
    img = new_canvas()
    d = ImageDraw.Draw(img)
    badge_circle(d)
    draw_cuy_face(d, 256 * SS, 297 * SS, 1.0 * SS,
                  head=DARK, ear=DARK, eye=WHITE, nose=AQUA)
    X = lambda v: 256 * SS + v * 1.0 * SS
    Y = lambda v: 297 * SS + v * 1.0 * SS
    d.ellipse([X(-26), Y(-140), X(26), Y(-88)], fill=AQUA)
    finish(img, 'logo-opcion-15-cuy-rostro-moneda.png')


# ---- 16 · Cuerpo entero de frente, ranura en la cabeza ----
def option_16():
    img = new_canvas()
    d = ImageDraw.Draw(img)
    badge_circle(d)
    draw_cuy_front(d, 256 * SS, 272 * SS, 0.72 * SS, body=DARK,
                   slot=(-28, -74, 28, -60, WHITE),
                   eye_color=WHITE, nose_color=AQUA,
                   coin=(0, -138, 26, AQUA))
    finish(img, 'logo-opcion-16-cuy-frontal-ranura.png')


# ---- 17 · Perfil cuerpo entero con moneda grande S/ en el lomo ----
def option_17():
    img = new_canvas()
    d = ImageDraw.Draw(img)
    badge_circle(d)
    draw_cuy(d, 247 * SS, 271 * SS, 0.62 * SS, body=DARK,
             eye=(92, -40, 9, WHITE),
             nose=(148, -26, 7, AQUA),
             coin=(-28, -112, 32, AQUA))
    s_text(d, round((247 - 28 * 0.62) * SS), round((271 - 112 * 0.62) * SS),
           34 * 0.62 * SS, DARK)
    finish(img, 'logo-opcion-17-cuy-perfil-soles.png')


# ---- 18 · Rostro frontal con pila de monedas entre las orejas ----
def option_18():
    img = new_canvas()
    d = ImageDraw.Draw(img)
    badge_circle(d)
    draw_cuy_face(d, 256 * SS, 303 * SS, 0.95 * SS,
                  head=DARK, ear=DARK, eye=WHITE, nose=AQUA)
    X = lambda v: 256 * SS + v * 0.95 * SS
    Y = lambda v: 303 * SS + v * 0.95 * SS
    d.ellipse([X(-22), Y(-122), X(22), Y(-78)], fill=AQUA)   # moneda base
    d.ellipse([X(-16), Y(-156), X(16), Y(-124)], fill=AQUA)  # moneda chica encima
    finish(img, 'logo-opcion-18-cuy-rostro-pila.png')


option_13()
option_14()
option_15()
option_16()
option_17()
option_18()

# ============================================================
# Hoja comparativa 3: 6 tarjetas con icono grande, versiones
# pequeñas (48/32/20 px, legibilidad) y nombre.
# ============================================================
BOLD23 = ImageFont.truetype(SOLES_FONT, 23)
BOLD30 = ImageFont.truetype(SOLES_FONT, 30)
REG17 = ImageFont.truetype(REG_FONT, 17)
BOLD20 = ImageFont.truetype(SOLES_FONT, 20)

OPTIONS = [
    ('logo-opcion-13-cuy-perfil-ranura.png', 'Cuy perfil · ranura', 'Moneda cayendo a su ranura'),
    ('logo-opcion-14-cuy-perfil-pila.png', 'Cuy con pila', 'Dos monedas apiladas en el lomo'),
    ('logo-opcion-15-cuy-rostro-moneda.png', 'Rostro con moneda', 'Moneda flotando sobre su cabeza'),
    ('logo-opcion-16-cuy-frontal-ranura.png', 'Frontal · ranura', 'Ranura en la cabeza, moneda cayendo'),
    ('logo-opcion-17-cuy-perfil-soles.png', 'Perfil con S/', 'Moneda S/ apoyada en el lomo'),
    ('logo-opcion-18-cuy-rostro-pila.png', 'Rostro con pila', 'Dos monedas entre las orejas'),
]

CW, CH, GAP, MARGIN = 340, 430, 28, 36
sheet = Image.new('RGBA', (MARGIN * 2 + CW * 3 + GAP * 2, 70 + CH * 2 + GAP + MARGIN), (247, 251, 248, 255))
sd = ImageDraw.Draw(sheet)
sd.text((sheet.width // 2, 34), 'Mi Billetera · tanda 3 · solo cuys', font=BOLD30,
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
    sd.text((x0 + 34, y0 + 34), str(i + 13), font=BOLD20, fill=(255, 255, 255, 255), anchor='mm')
    sd.text((x0 + CW / 2, y0 + 330), title, font=BOLD23, fill=(20, 67, 43, 255), anchor='mm')
    sd.text((x0 + CW / 2, y0 + 362), sub, font=REG17, fill=(90, 122, 102, 255), anchor='mm')

sheet.convert('RGB').save(f'{OUT}/logo-opciones-comparacion-3.png', optimize=True)
print('ok logo-opciones-comparacion-3.png', sheet.size)
print('LISTO — 6 opciones de cuy en', OUT)
