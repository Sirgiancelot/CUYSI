#!/usr/bin/env python3
# ============================================================
# TANDA 4 · 6 opciones SOLO CUY (versión corregida tras
# estudiar fotos reales de cuys andinos en la web).
# Correcciones clave vs tanda 3:
#  · SIN círculo blanco: cuy blanco directo sobre el degradado
#  · Perfil = UNA sola pieza continua (frente que baja en curva
#    al morro, sin bulto de cabeza -> ya no parece cerdo)
#  · Oreja en pétalo inclinado hacia atrás (como foto real)
#  · De frente: orejas que salen hacia los LADOS (no arriba)
#  · Detalles de color: ojos verde oscuro, nariz/oreja interna
#    aqua, monedas aqua encima (alcancía de cuy)
# Salida: download/logo-opcion-19..24-*.png + comparativa 4.
# ============================================================
from PIL import Image, ImageDraw, ImageFont
import numpy as np

OUT = '/home/z/my-project/download'
SS = 4
SOLES_FONT = '/home/z/my-project/src/app/fonts/Carlito-Bold.ttf'
REG_FONT = '/home/z/my-project/src/app/fonts/Carlito-Regular.ttf'

TOP = np.array([62, 201, 135], dtype=float)    # #3EC987
MID = np.array([20, 154, 91], dtype=float)     # #149A5B
BOT = np.array([6, 106, 60], dtype=float)      # #066A3C
WHITE = (255, 255, 255, 255)
AQUA = (63, 224, 198, 255)                     # #3FE0C6
AQUA_L = (124, 235, 216, 255)                  # aqua claro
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


def leaf(img, cx, cy, rx, ry, ang, fill):
    """Elipse rotada (pétalo/hoja) pegada con alpha sobre el lienzo."""
    rx, ry, cx, cy = int(rx), int(ry), int(cx), int(cy)
    pad = max(rx, ry) * 2
    lay = Image.new('RGBA', (2 * pad, 2 * pad), (0, 0, 0, 0))
    ld = ImageDraw.Draw(lay)
    ld.ellipse([pad - rx, pad - ry, pad + rx, pad + ry], fill=fill)
    lay = lay.rotate(ang, resample=Image.BICUBIC, center=(pad, pad))
    img.alpha_composite(lay, (cx - pad, cy - pad))


def bez3(p0, p1, p2, p3, n=28):
    """Curva cúbica de Bézier: lista de puntos."""
    pts = []
    for i in range(n + 1):
        t = i / n
        u = 1 - t
        x = u**3 * p0[0] + 3 * u**2 * t * p1[0] + 3 * u * t**2 * p2[0] + t**3 * p3[0]
        y = u**3 * p0[1] + 3 * u**2 * t * p1[1] + 3 * u * t**2 * p2[1] + t**3 * p3[1]
        pts.append((x, y))
    return pts


def bez2(p0, p1, p2, n=20):
    """Curva cuadrática de Bézier: lista de puntos."""
    pts = []
    for i in range(n + 1):
        t = i / n
        u = 1 - t
        x = u**2 * p0[0] + 2 * u * t * p1[0] + t**2 * p2[0]
        y = u**2 * p0[1] + 2 * u * t * p1[1] + t**2 * p2[1]
        pts.append((x, y))
    return pts


# Silueta del cuy de perfil (mirando a la derecha), tomada de las
# fotos reales: una sola pieza continua. Curvas cúbicas encadenadas.
PROFILE_SEGMENTS = [
    # lomo: trasero alto -> frente
    (bez3, (-108, -88), (-55, -102), (15, -96), (62, -76)),
    # frente que baja en curva (nariz romana) hasta la punta del morro
    (bez3, (62, -76), (95, -66), (120, -52), (140, -22)),
    # punta roma del morro que se arquea hacia abajo
    (bez2, (140, -22), (150, -8), (146, 6)),
    # bajo la nariz hacia la boca
    (bez2, (146, 6), (138, 16), (118, 22)),
    # barbilla con leve entrante (pecho)
    (bez2, (118, 22), (100, 34), (96, 52)),
    # pecho hacia las patitas
    (bez3, (96, 52), (94, 70), (92, 82), (86, 92)),
    # vientre
    (bez3, (86, 92), (70, 102), (20, 106), (-30, 104)),
    # curva del trasero (abajo)
    (bez3, (-30, 104), (-85, 100), (-120, 80), (-138, 30)),
    # redondez del trasero (atrás)
    (bez3, (-138, 30), (-148, -10), (-140, -55), (-108, -88)),
]
PROFILE_POINTS = []
for fn, *ps in PROFILE_SEGMENTS:
    pts = fn(*ps)
    PROFILE_POINTS.extend(pts[:-1])


def draw_cuy(d, img, cx, cy, s, slot=None, coins=(), mouth_coin=False):
    """Cuy de perfil blanco (cuerpo entero) con detalles de color.
    slot=(x0,y0,x1,y1) · coins=[(x,y,r,color), ...] · mouth_coin bool."""
    X = lambda x: cx + x * s
    Y = lambda y: cy + y * s
    # patitas delanteras muy cortas
    d.rounded_rectangle([X(46), Y(88), X(74), Y(108)], radius=10 * s, fill=WHITE)
    d.rounded_rectangle([X(78), Y(86), X(102), Y(102)], radius=9 * s, fill=WHITE)
    # cuerpo: UNA sola silueta continua (sin cabeza separada)
    d.polygon([(X(px), Y(py)) for px, py in PROFILE_POINTS], fill=WHITE)
    # oreja: pétalo inclinado hacia atrás, sobre la cabeza
    leaf(img, X(30), Y(-92), 30 * s, 15 * s, -35, WHITE)
    leaf(img, X(28), Y(-93), 17 * s, 7 * s, -35, AQUA)          # detalle aqua
    # ojo grande, adelante y arriba (junto a la curva de la frente)
    d.ellipse([X(90), Y(-46), X(110), Y(-26)], fill=DARK)
    # naricita en la punta del morro (si no lleva moneda en la boca)
    if not mouth_coin:
        d.ellipse([X(132), Y(-14), X(144), Y(-2)], fill=DARK)
    if slot:
        d.rounded_rectangle([X(slot[0]), Y(slot[1]), X(slot[2]), Y(slot[3])],
                            radius=9 * s, fill=DARK)
    for mx, my, mr, mc in coins:
        d.ellipse([X(mx - mr), Y(my - mr), X(mx + mr), Y(my + mr)], fill=mc)
    if mouth_coin:
        # moneda sostenida en la boca (tapa el morro)
        d.ellipse([X(124), Y(-32), X(176), Y(20)], fill=AQUA)


def draw_cuy_face(d, img, cx, cy, s, coin=None):
    """Rostro frontal de cuy blanco: cabeza ancha, orejas-pétalo que
    salen hacia los LADOS, ojos grandes oscuros y nariz aqua."""
    X = lambda x: cx + x * s
    Y = lambda y: cy + y * s
    # orejas-pétalo en las esquinas laterales (rasgo cuy, no gato)
    leaf(img, X(-66), Y(-80), 28 * s, 13 * s, -50, WHITE)
    leaf(img, X(-64), Y(-81), 16 * s, 6.5 * s, -50, AQUA)
    leaf(img, X(66), Y(-80), 28 * s, 13 * s, 50, WHITE)
    leaf(img, X(64), Y(-81), 16 * s, 6.5 * s, 50, AQUA)
    # cabeza ancha (cachetes)
    d.ellipse([X(-78), Y(-104), X(78), Y(0)], fill=WHITE)
    # ojos grandes, muy separados
    d.ellipse([X(-46), Y(-64), X(-22), Y(-40)], fill=DARK)
    d.ellipse([X(22), Y(-64), X(46), Y(-40)], fill=DARK)
    # naricita aqua
    d.ellipse([X(-12), Y(-31), X(12), Y(-13)], fill=AQUA)
    if coin:
        mx, my, mr, mc = coin
        d.ellipse([X(mx - mr), Y(my - mr), X(mx + mr), Y(my + mr)], fill=mc)


def draw_cuy_front(d, img, cx, cy, s, coin=None):
    """Cuy de frente, cuerpo entero sentado (blanco, detalles color)."""
    X = lambda x: cx + x * s
    Y = lambda y: cy + y * s
    # patitas delanteras juntas
    d.rounded_rectangle([X(-34), Y(96), X(-10), Y(124)], radius=10 * s, fill=WHITE)
    d.rounded_rectangle([X(10), Y(96), X(34), Y(124)], radius=10 * s, fill=WHITE)
    # orejas-pétalo en las esquinas laterales
    leaf(img, X(-66), Y(-80), 28 * s, 13 * s, -50, WHITE)
    leaf(img, X(-64), Y(-81), 16 * s, 6.5 * s, -50, AQUA)
    leaf(img, X(66), Y(-80), 28 * s, 13 * s, 50, WHITE)
    leaf(img, X(64), Y(-81), 16 * s, 6.5 * s, 50, AQUA)
    # cabeza ancha
    d.ellipse([X(-78), Y(-104), X(78), Y(0)], fill=WHITE)
    # cuerpo pera
    d.ellipse([X(-88), Y(-38), X(88), Y(118)], fill=WHITE)
    # ojos grandes
    d.ellipse([X(-46), Y(-64), X(-22), Y(-40)], fill=DARK)
    d.ellipse([X(22), Y(-64), X(46), Y(-40)], fill=DARK)
    # naricita aqua
    d.ellipse([X(-12), Y(-31), X(12), Y(-13)], fill=AQUA)
    # patitas sombreadas
    d.rounded_rectangle([X(-34), Y(96), X(-10), Y(124)], radius=10 * s, fill=WHITE)
    d.rounded_rectangle([X(10), Y(96), X(34), Y(124)], radius=10 * s, fill=WHITE)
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


# ---- 19 · Perfil · moneda cayendo a la ranura ----
def option_19():
    img = new_canvas()
    d = ImageDraw.Draw(img)
    draw_cuy(d, img, 256 * SS, 284 * SS, 1.0 * SS,
             slot=(-72, -82, 4, -64),
             coins=[(-38, -128, 30, AQUA)])
    finish(img, 'logo-opcion-19-cuy-perfil-ranura.png')


# ---- 20 · Perfil · moneda S/ apoyada en el lomo ----
def option_20():
    img = new_canvas()
    d = ImageDraw.Draw(img)
    draw_cuy(d, img, 256 * SS, 279 * SS, 1.0 * SS,
             coins=[(-42, -118, 34, AQUA)])
    s_text(d, round((256 - 42) * SS), round((279 - 118) * SS), 36 * SS, DARK)
    finish(img, 'logo-opcion-20-cuy-perfil-soles.png')


# ---- 21 · Perfil · moneda en la boca ----
def option_21():
    img = new_canvas()
    d = ImageDraw.Draw(img)
    draw_cuy(d, img, 242 * SS, 258 * SS, 0.95 * SS, mouth_coin=True)
    finish(img, 'logo-opcion-21-cuy-moneda-boca.png')


# ---- 22 · Rostro frontal · moneda encima ----
def option_22():
    img = new_canvas()
    d = ImageDraw.Draw(img)
    draw_cuy_face(d, img, 256 * SS, 353 * SS, 1.1 * SS,
                  coin=(0, -150, 26, AQUA))
    finish(img, 'logo-opcion-22-cuy-rostro-moneda.png')


# ---- 23 · Frontal cuerpo entero · moneda encima ----
def option_23():
    img = new_canvas()
    d = ImageDraw.Draw(img)
    draw_cuy_front(d, img, 256 * SS, 277 * SS, 0.85 * SS,
                   coin=(0, -150, 26, AQUA))
    finish(img, 'logo-opcion-23-cuy-frontal-entero.png')


# ---- 24 · Perfil · pila de monedas en el lomo ----
def option_24():
    img = new_canvas()
    d = ImageDraw.Draw(img)
    draw_cuy(d, img, 255 * SS, 301 * SS, 0.85 * SS,
             coins=[(-42, -114, 28, AQUA)])
    X = lambda v: 255 * SS + v * 0.85 * SS
    Y = lambda v: 301 * SS + v * 0.85 * SS
    d.ellipse([X(-67), Y(-176), X(-17), Y(-126)], fill=AQUA)   # 2ª
    d.ellipse([X(-66), Y(-211), X(-28), Y(-173)], fill=AQUA)   # 3ª
    finish(img, 'logo-opcion-24-cuy-perfil-pila.png')


option_19()
option_20()
option_21()
option_22()
option_23()
option_24()

# ============================================================
# Hoja comparativa 4
# ============================================================
BOLD23 = ImageFont.truetype(SOLES_FONT, 23)
BOLD30 = ImageFont.truetype(SOLES_FONT, 30)
REG17 = ImageFont.truetype(REG_FONT, 17)
BOLD20 = ImageFont.truetype(SOLES_FONT, 20)

OPTIONS = [
    ('logo-opcion-19-cuy-perfil-ranura.png', 'Perfil · ranura', 'Moneda cayendo a su ranura'),
    ('logo-opcion-20-cuy-perfil-soles.png', 'Perfil · S/', 'Moneda S/ apoyada en el lomo'),
    ('logo-opcion-21-cuy-moneda-boca.png', 'Moneda en la boca', 'Lleva su monedita con orgullo'),
    ('logo-opcion-22-cuy-rostro-moneda.png', 'Rostro · moneda', 'Moneda sobre su cabeza'),
    ('logo-opcion-23-cuy-frontal-entero.png', 'Frontal entero', 'Sentado, moneda encima'),
    ('logo-opcion-24-cuy-perfil-pila.png', 'Perfil · pila', 'Tres monedas apiladas'),
]

CW, CH, GAP, MARGIN = 340, 430, 28, 36
sheet = Image.new('RGBA', (MARGIN * 2 + CW * 3 + GAP * 2, 70 + CH * 2 + GAP + MARGIN), (247, 251, 248, 255))
sd = ImageDraw.Draw(sheet)
sd.text((sheet.width // 2, 34), 'Mi Billetera · tanda 4 · cuys blancos', font=BOLD30,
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
    sd.text((x0 + 34, y0 + 34), str(i + 19), font=BOLD20, fill=(255, 255, 255, 255), anchor='mm')
    sd.text((x0 + CW / 2, y0 + 330), title, font=BOLD23, fill=(20, 67, 43, 255), anchor='mm')
    sd.text((x0 + CW / 2, y0 + 362), sub, font=REG17, fill=(90, 122, 102, 255), anchor='mm')

sheet.convert('RGB').save(f'{OUT}/logo-opciones-comparacion-4.png', optimize=True)
print('ok logo-opciones-comparacion-4.png', sheet.size)
print('LISTO — 6 cuys blancos en', OUT)
