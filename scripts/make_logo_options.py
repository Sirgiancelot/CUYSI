#!/usr/bin/env python3
# ============================================================
# 6 OPCIONES de logo para "Mi Billetera" (R58 · propuesta de
# diseñador). Todos comparten la identidad de la app:
#  · fondo con el degradado verde de la marca (135°)
#  · esquinas redondeadas de icono (rx 112/512)
#  · acentos verde agua (billete/moneda) y verde bien oscuro
# Conceptos:
#  1. Chanchito alcancía   — silueta blanca + moneda aqua cayendo
#  2. Billetera con moneda — moneda aqua con "S/" asomando
#  3. Moneda-alcancía      — chanchito oscuro dentro de la moneda
#  4. Ahorro que crece     — pila de monedas + brote (hojas)
#  5. Chanchito insignia   — cara amigable en círculo blanco
#  6. Bolsa de ahorro      — bolsa clásica con "S/" grande
# Salida: download/logo-opcion-N-*.png (512) + hoja comparativa.
# ============================================================
from PIL import Image, ImageDraw, ImageFont
import numpy as np
import os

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
AQUA_L = (124, 235, 216, 255)                  # aqua claro
DARK = (5, 70, 41, 255)                        # #054629 verde bien oscuro
YELLOW = (255, 217, 79, 255)                   # #FFD94F
MID_T = (20, 154, 91, 255)                     # #149A5B (tupla para PIL)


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


def leaf(img, cx, cy, rx, ry, ang, fill):
    """Elipse rotada (hoja) pegada con alpha sobre el lienzo."""
    pad = max(rx, ry) * 2
    lay = Image.new('RGBA', (2 * pad, 2 * pad), (0, 0, 0, 0))
    ld = ImageDraw.Draw(lay)
    ld.ellipse([pad - rx, pad - ry, pad + rx, pad + ry], fill=fill)
    lay = lay.rotate(ang, resample=Image.BICUBIC, center=(pad, pad))
    img.alpha_composite(lay, (int(cx - pad), int(cy - pad)))


def draw_pig(d, cx, cy, s, body, slot=None, eye=None, coin=None):
    """Chanchito de perfil (mirando a la derecha), coords locales:
    cuerpo elipse rx120 ry85; hocico, oreja, patas y colita.
    slot=(x0,y0,x1,y1) color; eye=(x,y,r,color); coin=(x,y,r,color)."""
    X = lambda x: cx + x * s
    Y = lambda y: cy + y * s
    for lx0, lx1 in ((-52, -14), (58, 96)):                       # patas
        d.rounded_rectangle([X(lx0), Y(64), X(lx1), Y(112)], radius=13 * s, fill=body)
    d.arc([X(-150), Y(-48), X(-104), Y(8)], 250, 80,              # colita
          fill=body, width=max(1, round(13 * s)))
    d.ellipse([X(-120), Y(-85), X(120), Y(85)], fill=body)        # cuerpo
    d.polygon([(X(48), Y(-72)), (X(86), Y(-132)), (X(112), Y(-62))], fill=body)  # oreja
    d.rounded_rectangle([X(96), Y(-40), X(158), Y(24)], radius=30 * s, fill=body)  # hocico
    if slot:
        d.rounded_rectangle([X(slot[0]), Y(slot[1]), X(slot[2]), Y(slot[3])],
                            radius=9 * s, fill=slot[4])
    if eye:
        ex, ey, er, ec = eye
        d.ellipse([X(ex - er), Y(ey - er), X(ex + er), Y(ey + er)], fill=ec)
    if coin:
        mx, my, mr, mc = coin
        d.ellipse([X(mx - mr), Y(my - mr), X(mx + mr), Y(my + mr)], fill=mc)


def new_canvas():
    return gradient(512 * SS)


def finish(img, name):
    px = img.width
    img.putalpha(rounded_mask(px, round(px * 112 / 512)))
    out = img.resize((512, 512), Image.LANCZOS)
    out.save(f'{OUT}/{name}', optimize=True)
    print('ok', name)


# ---- Opción 1 · Chanchito alcancía (silueta blanca + moneda aqua) ----
def option_1():
    img = new_canvas()
    d = ImageDraw.Draw(img)
    draw_pig(d, 256 * SS, 272 * SS, 1.0 * SS,
             body=WHITE, slot=(-72, -96, 28, -78, DARK),
             eye=(71, -33, 9, DARK), coin=(-22, -142, 27, AQUA))
    finish(img, 'logo-opcion-1-chanchito-alcancia.png')


# ---- Opción 2 · Billetera con moneda "S/" ----
def option_2():
    img = new_canvas()
    d = ImageDraw.Draw(img)
    X = lambda v: v * SS
    # moneda detrás de la billetera
    d.ellipse([X(206), X(140), X(306), X(240)], fill=AQUA)
    s_text(d, X(256), X(190), 56 * SS, DARK)
    # cuerpo de la billetera
    d.rounded_rectangle([X(106), X(225), X(406), X(415)], radius=42 * SS, fill=WHITE)
    # costura aqua
    d.rounded_rectangle([X(106), X(288), X(406), X(298)], radius=5 * SS, fill=AQUA)
    # broche a la derecha
    d.rounded_rectangle([X(396), X(272), X(444), X(340)], radius=16 * SS, fill=WHITE)
    finish(img, 'logo-opcion-2-billetera-moneda.png')


# ---- Opción 3 · Moneda-alcancía (chanchito dentro de la moneda) ----
def option_3():
    img = new_canvas()
    d = ImageDraw.Draw(img)
    X = lambda v: v * SS
    d.ellipse([X(106), X(106), X(406), X(406)], fill=AQUA)             # moneda
    d.ellipse([X(138), X(138), X(374), X(374)], outline=WHITE, width=round(12 * SS))
    draw_pig(d, X(256), X(266), 0.62 * SS, body=DARK, eye=(71, -33, 9, WHITE))
    finish(img, 'logo-opcion-3-moneda-alcancia.png')


# ---- Opción 4 · Ahorro que crece (monedas apiladas + brote) ----
def option_4():
    img = new_canvas()
    d = ImageDraw.Draw(img)
    X = lambda v: v * SS
    d.ellipse([X(156), X(322), X(356), X(382)], fill=AQUA)             # moneda base
    d.ellipse([X(156), X(254), X(356), X(314)], fill=AQUA_L)           # moneda media
    d.ellipse([X(156), X(186), X(356), X(246)], fill=WHITE)            # moneda arriba
    d.rounded_rectangle([X(249), X(150), X(263), X(220)], radius=7 * SS, fill=WHITE)  # tallo
    leaf(img, 224 * SS, 154 * SS, 42 * SS, 16 * SS, -45, WHITE)        # hoja izq
    leaf(img, 288 * SS, 154 * SS, 42 * SS, 16 * SS, 45, WHITE)         # hoja der
    finish(img, 'logo-opcion-4-ahorro-que-crece.png')


# ---- Opción 5 · Chanchito insignia (cara en círculo blanco) ----
def option_5():
    img = new_canvas()
    d = ImageDraw.Draw(img)
    X = lambda v: v * SS
    d.ellipse([X(106), X(106), X(406), X(406)], fill=WHITE)            # insignia
    leaf(img, 208 * SS, 192 * SS, 30 * SS, 42 * SS, -20, DARK)         # oreja izq (redondeada)
    leaf(img, 304 * SS, 192 * SS, 30 * SS, 42 * SS, 20, DARK)          # oreja der (redondeada)
    d.ellipse([X(164), X(180), X(348), X(364)], fill=DARK)             # cabeza
    d.ellipse([X(210), X(240), X(234), X(264)], fill=WHITE)            # ojo izq
    d.ellipse([X(278), X(240), X(302), X(264)], fill=WHITE)            # ojo der
    d.ellipse([X(216), X(270), X(296), X(330)], fill=MID_T)            # hocico
    d.ellipse([X(235), X(289), X(249), X(311)], fill=WHITE)            # fosa izq
    d.ellipse([X(263), X(289), X(277), X(311)], fill=WHITE)            # fosa der
    finish(img, 'logo-opcion-5-chanchito-insignia.png')


# ---- Opción 6 · Bolsa de ahorro con "S/" ----
def option_6():
    img = new_canvas()
    d = ImageDraw.Draw(img)
    X = lambda v: v * SS
    d.polygon([(X(228), X(152)), (X(206), X(112)), (X(262), X(146))], fill=WHITE)  # orejita izq
    d.polygon([(X(284), X(152)), (X(306), X(112)), (X(250), X(146))], fill=WHITE)  # orejita der
    d.polygon([(X(190), X(230)), (X(322), X(230)), (X(268), X(158)), (X(244), X(158))], fill=WHITE)
    d.ellipse([X(138), X(192), X(374), X(428)], fill=WHITE)            # cuerpo de la bolsa
    d.rounded_rectangle([X(232), X(146), X(280), X(174)], radius=12 * SS, fill=WHITE)  # nudo
    s_text(d, X(256), X(320), 92 * SS, DARK)
    finish(img, 'logo-opcion-6-bolsa-de-ahorro.png')


option_1()
option_2()
option_3()
option_4()
option_5()
option_6()

# ============================================================
# Hoja comparativa: 6 tarjetas con icono grande, versiones
# pequeñas (48/32/20 px, legibilidad) y nombre.
# ============================================================
BOLD23 = ImageFont.truetype(SOLES_FONT, 23)
BOLD30 = ImageFont.truetype(SOLES_FONT, 30)
REG17 = ImageFont.truetype(REG_FONT, 17)
BOLD20 = ImageFont.truetype(SOLES_FONT, 20)

OPTIONS = [
    ('logo-opcion-1-chanchito-alcancia.png', 'Chanchito alcancía', 'Silueta blanca y moneda aqua'),
    ('logo-opcion-2-billetera-moneda.png', 'Billetera con moneda', 'Moneda S/ asomando'),
    ('logo-opcion-3-moneda-alcancia.png', 'Moneda-alcancía', 'Chanchito dentro de la moneda'),
    ('logo-opcion-4-ahorro-que-crece.png', 'Ahorro que crece', 'Monedas apiladas y brote'),
    ('logo-opcion-5-chanchito-insignia.png', 'Chanchito insignia', 'Cara amigable en círculo'),
    ('logo-opcion-6-bolsa-de-ahorro.png', 'Bolsa de ahorro', 'Bolsa clásica con S/ grande'),
]

CW, CH, GAP, MARGIN = 340, 430, 28, 36
sheet = Image.new('RGBA', (MARGIN * 2 + CW * 3 + GAP * 2, 70 + CH * 2 + GAP + MARGIN), (247, 251, 248, 255))
sd = ImageDraw.Draw(sheet)
sd.text((sheet.width // 2, 34), 'Mi Billetera · 6 opciones de logo', font=BOLD30,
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
    # versiones pequeñas (legibilidad)
    mx = x0 + 102
    for size in (48, 32, 20):
        mini = icon.resize((size, size), Image.LANCZOS)
        sheet.alpha_composite(mini, (mx, y0 + 274 - size // 2))
        mx += size + 18
    # chip de número
    sd.ellipse([x0 + 17, y0 + 17, x0 + 51, y0 + 51], fill=(6, 106, 60, 255))
    sd.text((x0 + 34, y0 + 34), str(i + 1), font=BOLD20, fill=(255, 255, 255, 255), anchor='mm')
    # nombres
    sd.text((x0 + CW / 2, y0 + 330), title, font=BOLD23, fill=(20, 67, 43, 255), anchor='mm')
    sd.text((x0 + CW / 2, y0 + 362), sub, font=REG17, fill=(90, 122, 102, 255), anchor='mm')

sheet.convert('RGB').save(f'{OUT}/logo-opciones-comparacion.png', optimize=True)
print('ok logo-opciones-comparacion.png', sheet.size)
print('LISTO — 6 opciones de logo en', OUT)
