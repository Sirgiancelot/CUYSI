#!/usr/bin/env python3
# ============================================================
# R89 · RANURA MÁS LARGA HACIA ATRÁS + OREJA UN POCO MÁS GRANDE
# (pedido del usuario):
#  · La RANURA se alarga 60 -> 70 creciendo por el lado de ATRÁS del
#    cuy (el contrario a la cara): el extremo derecho se queda donde
#    estaba (252) y el izquierdo avanza hasta 182 — el centro pasa de
#    coin_cx+8 a coin_cx+3 (217), casi centrado bajo la moneda.
#    Sigue COMPLETAMENTE visible bajo el canto (en x=182 el borde
#    inferior de la moneda está ~24 px más arriba).
#  · La OREJA es UN POCO MÁS GRANDE en la MISMA posición (E1 de la
#    sonda): aqua visible 18x12.5 en (57,-58) y respaldo blanco
#    19.5x14 en (57.5,-56), ambos a 100°. La base sigue pegada a la
#    coronilla (margen +1.2px) y NADA sobresale de la cabeza
#    (verificación dura integrada, min_gap +0.7px).
#  · Se conserva todo: moneda de oro inclinada con grosor y sombra,
#    lomo redondo sin esquina, ojo junto a la punta de la oreja.
# Paleta de la marca RUBÍ-NARANJA (la actual):
#  · Fondo #F4B95C -> #C05E10 -> #7A2D06 · ojo #3D1A05
#  · Interior de la oreja AQUA #3FE0C6 (es lo que cuelga visible).
# Salida (todo en /home/z/my-project/public):
#  · logo.svg (fuente única, misma geometría que los PNG)
#  · icons/icon-512.png · icon-192.png · icon-32.png (en public/)
#  · icons/icon-512-maskable.png · icon-192-maskable.png
#  · icons/apple-touch-icon.png · favicon.ico
#  · download/logo-r89-ranura-atras-oreja-mayor.png (vista 512)
#  · scripts/verify-r89/cabeza-r88-vs-r89.png (comparación zoom)
# ============================================================
from PIL import Image, ImageDraw, ImageFilter
import numpy as np
import os

ROOT = '/home/z/my-project'
OUT = f'{ROOT}/public'
ICONS = f'{ROOT}/public/icons'
DL = f'{ROOT}/download'
VFY = f'{ROOT}/scripts/verify-r89'
SS = 4  # supersampling para bordes suaves

# ---- Paleta ----------------------------------------------------
WHITE = (255, 255, 255, 255)
AQUA = (63, 224, 198, 255)          # #3FE0C6 · interior de la oreja
DARK = (61, 26, 5, 255)             # #3D1A05 · rubí oscuro (ojo y ranura)

# Degradado diagonal de la marca (rubí-naranja, 3 paradas)
TOP = np.array([244, 185, 92], dtype=float)   # #F4B95C
MID = np.array([192, 94, 16], dtype=float)    # #C05E10
BOT = np.array([122, 45, 6], dtype=float)     # #7A2D06

# Oro de la moneda
GOLD_FACE = (247, 188, 51, 255)     # #F7BC33 · cara base
GOLD_HI = (255, 226, 142, 255)      # #FFE28E · brillo superior
GOLD_SHADE = (222, 145, 20, 255)    # #DE9114 · sombra interior baja
GOLD_EDGE_D = (146, 94, 7, 255)     # #925E07 · canto oscuro (lejos)
GOLD_EDGE_M = (197, 135, 10, 255)   # #C5870A · canto medio
SHADOW = (61, 26, 5, 130)           # sombra sobre el lomo (translúcida)

# ---- Cuy: centro y escala en el espacio de diseño 512 ---------
# R98 · El cuy UN POCO MÁS GRANDE dentro de su recuadro (pedido del
#       usuario: «está muy pequeño dentro de su recuadro»): CUY_S 1.0 -> 1.2
#       desde el MISMO centro del arte, con CUY_CY 279 -> 282 para centrar.
#       MISMO cambio que el <g transform="translate(256 282) scale(1.2)
#       translate(-256 -279)"> del WalletGlyph (splash.tsx).
CUY_CX, CUY_CY, CUY_S = 256.0, 282.0, 1.2
COIN = (-42, -118, 34)   # centro relativo (dx,dy) y radio — MISMO PORTE
TILT = 18                # inclinación PIL (CCW) == SVG rotate(-18)
THICK = 6.0              # grosor visible del canto (px espacio 512)
SLOT_W = 70.0            # R89 · largo de la ranura (42->52->60->70)
SLOT_DX = 3.0            # R89 · centro de la ranura: coin_cx+3 (era +8):
                         #        crece hacia ATRÁS, el lado de la cara
                         #        (derecho) se queda donde estaba.
EYE = (90, -46, 110, -26)          # caja del ojo (relativa)
EAR_W = (57.5, -56, 19.5, 14, -100)     # respaldo blanco CAÍDO (ang PIL -100 == SVG rotate(100))
EAR_A = (57, -58, 18, 12.5, -100)       # interior aqua que CUELGA junto al ojo
LEG1 = (46, 88, 74, 108, 10)       # patita delantera 1
LEG2 = (78, 86, 102, 102, 9)       # patita delantera 2

# R88 (para la tira comparativa): oreja un tamaño menor
EAR_W_R88 = (57.5, -58, 17.5, 12.5, -100)
EAR_A_R88 = (57, -60, 16, 11, -100)


def gradient(size: int) -> Image.Image:
    """Degradado diagonal 135° (3 paradas) — el mismo campo de color
    que el linearGradient userSpaceOnUse del logo.svg."""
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


# Silueta continua del cuy (hombro redondo R86, sin esquina).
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
    """Elipse rotada (pétalo) compuesta con alpha. ang en grados PIL
    (positivo = antihorario)."""
    rx, ry, cx, cy = int(rx), int(ry), int(cx), int(cy)
    pad = max(rx, ry) * 2
    lay = Image.new('RGBA', (2 * pad, 2 * pad), (0, 0, 0, 0))
    ld = ImageDraw.Draw(lay)
    ld.ellipse([pad - rx, pad - ry, pad + rx, pad + ry], fill=fill)
    lay = lay.rotate(ang, resample=Image.BICUBIC, center=(pad, pad))
    img.alpha_composite(lay, (cx - pad, cy - pad))


def slot(img, cx, cy, w, h, r, ang, fill):
    """R86 · ranura de alcancía: rectángulo redondeado rotado."""
    pad = int(max(w, h) * 2) + 4
    lay = Image.new('RGBA', (2 * pad, 2 * pad), (0, 0, 0, 0))
    ld = ImageDraw.Draw(lay)
    ld.rounded_rectangle([pad - w / 2, pad - h / 2, pad + w / 2, pad + h / 2],
                         radius=r, fill=fill)
    lay = lay.rotate(ang, resample=Image.BICUBIC, center=(pad, pad))
    img.alpha_composite(lay, (int(cx) - pad, int(cy) - pad))


def draw_coin(img, cx, cy, s):
    """MONEDA DE ORO R85 + RANURA R86/R89: inclinada, grosor y sombra."""
    # 1) sombra suave del grosor sobre el lomo (asoma bajo el canto)
    #    (R86 · se conserva intacta; debajo va la ranura)
    pad = int(80 * s)
    sh = Image.new('RGBA', (2 * pad, 2 * pad), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sh)
    sd.ellipse([pad - 30 * s, pad - 9 * s, pad + 30 * s, pad + 9 * s],
               fill=SHADOW)
    sh = sh.filter(ImageFilter.GaussianBlur(max(1.0, 4.5 * s)))
    img.alpha_composite(sh, (int(cx + 14 * s) - pad, int(cy + 33 * s) - pad))
    # 1b) sombra de contacto apretada, pegada al canto
    sh2 = Image.new('RGBA', (2 * pad, 2 * pad), (0, 0, 0, 0))
    sd2 = ImageDraw.Draw(sh2)
    sd2.ellipse([pad - 18 * s, pad - 5 * s, pad + 18 * s, pad + 5 * s],
                fill=(61, 26, 5, 90))
    sh2 = sh2.filter(ImageFilter.GaussianBlur(max(1.0, 2.0 * s)))
    img.alpha_composite(sh2, (int(cx + 10 * s) - pad, int(cy + 27 * s) - pad))
    # 1c) R86 · RANURA de alcancía debajo de la moneda, en la zona
    #     de la sombra (la sombra NO se toca): R89 la alarga a 70
    #     creciendo hacia ATRÁS (el extremo de la cara se queda fijo).
    slot(img, cx + SLOT_DX * s, cy + 39 * s, SLOT_W * s, 6.5 * s,
         3.25 * s, 0, DARK)
    # 2) canto oscuro (el grosor, más lejos de la cara)
    leaf(img, cx + THICK * s, cy + THICK * 1.1 * s, 34 * s, 30 * s,
         TILT, GOLD_EDGE_D)
    # 3) canto medio (transición)
    leaf(img, cx + THICK * 0.45 * s, cy + THICK * 0.5 * s, 34 * s, 30 * s,
         TILT, GOLD_EDGE_M)
    # 4) cara dorada
    leaf(img, cx, cy, 34 * s, 30 * s, TILT, GOLD_FACE)
    # 5) sombra interior baja (volumen)
    leaf(img, cx + 3 * s, cy + 5 * s, 28 * s, 22 * s, TILT, GOLD_SHADE)
    # 6) brillo superior
    leaf(img, cx - 7 * s, cy - 9 * s, 16 * s, 10 * s, TILT + 6, GOLD_HI)


def draw_cuy(canvas: Image.Image, cx: float, cy: float, s: float,
             ear_w=EAR_W, ear_a=EAR_A):
    """El cuy blanco de perfil con la MONEDA DE ORO en el lomo.
    Sin punto en el hocico — el único punto oscuro es el ojo."""
    X = lambda v: cx + v * s
    Y = lambda v: cy + v * s
    d = ImageDraw.Draw(canvas)
    # patitas delanteras cortas (debajo del cuerpo)
    for lx0, ly0, lx1, ly1, lr in (LEG1, LEG2):
        d.rounded_rectangle([X(lx0), Y(ly0), X(lx1), Y(ly1)],
                            radius=lr * s, fill=WHITE)
    # cuerpo: UNA sola silueta continua
    pts = []
    for fn, *ps in PROFILE_SEGMENTS:
        seg = fn(*ps)
        pts.extend((X(px), Y(py)) for px, py in seg[:-1])
    d.polygon(pts, fill=WHITE)
    # oreja CAÍDA (R89 un poco más grande, misma posición): base pegada
    # a la coronilla, cae junto al ojo; NADA sobresale de la cabeza
    leaf(canvas, X(ear_w[0]), Y(ear_w[1]), ear_w[2] * s, ear_w[3] * s,
         ear_w[4], WHITE)
    leaf(canvas, X(ear_a[0]), Y(ear_a[1]), ear_a[2] * s, ear_a[3] * s,
         ear_a[4], AQUA)
    # ojo — el ÚNICO punto oscuro
    d.ellipse([X(EYE[0]), Y(EYE[1]), X(EYE[2]), Y(EYE[3])], fill=DARK)
    # moneda de oro inclinada con grosor y sombra
    mx, my, mr = COIN
    draw_coin(canvas, X(mx), Y(my), s)


def check_ear_inside():
    """R88/R89 · verificación DURA: el borde superior de la silueta CON
    orejas debe ser idéntico al borde superior SIN orejas en toda la
    franja x de la oreja — si un solo pixel asoma por encima del
    contorno de la cabeza, falla."""
    W = 512 * SS
    base = gradient(W)
    # cuerpo SIN orejas
    no_ear = base.copy()
    d = ImageDraw.Draw(no_ear)
    X = lambda v: 256 * SS + v * SS
    Y = lambda v: 279 * SS + v * SS
    for lx0, ly0, lx1, ly1, lr in (LEG1, LEG2):
        d.rounded_rectangle([X(lx0), Y(ly0), X(lx1), Y(ly1)],
                            radius=lr * SS, fill=WHITE)
    pts = []
    for fn, *ps in PROFILE_SEGMENTS:
        seg = fn(*ps)
        pts.extend((X(px), Y(py)) for px, py in seg[:-1])
    d.polygon(pts, fill=WHITE)
    # cuerpo CON orejas (misma función que genera los assets)
    with_ear = base.copy()
    draw_cuy(with_ear, 256 * SS, 279 * SS, 1.0 * SS)

    na = np.asarray(no_ear.convert('RGB')).astype(int)
    wa = np.asarray(with_ear.convert('RGB')).astype(int)
    whiteish = (na >= 248).all(axis=2), (wa >= 248).all(axis=2)
    x0, x1 = int(294 * SS), int(332 * SS)   # franja de la oreja (abs 512)
    tol = 2  # px de supersampling de tolerancia antialias
    worst = None
    for col in range(x0, x1):
        a = np.argmax(whiteish[0][:, col]) if whiteish[0][:, col].any() else -1
        b = np.argmax(whiteish[1][:, col]) if whiteish[1][:, col].any() else -1
        if a == -1 or b == -1:
            continue
        diff = a - b
        if diff < -tol:   # la oreja sube el borde (b < a) más allá del ruido
            worst = (col, a, b)
            break
    if worst is not None:
        col, a, b = worst
        print(f'FALLO: la oreja SOBRESALE en x512={col / SS:.1f}: '
              f'borde sin oreja y={a / SS:.1f} vs con oreja y={b / SS:.1f} '
              f'(sube {(a - b) / SS:.2f}px de diseño)')
        raise SystemExit(1)
    print(f'ok · oreja (19.5x14) 100% bajo el contorno de la cabeza '
          f'(franja x512 294..332, tol {tol}px)')


def head_zoom_strip():
    """Tira comparativa del head: R88 vs R89 (oreja un poco mayor)."""
    box = (280, 170, 380, 266)  # recorte en espacio 512
    def render(ear_w, ear_a):
        img = gradient(512 * SS)
        draw_cuy(img, 256 * SS, 279 * SS, 1.0 * SS, ear_w, ear_a)
        img.putalpha(rounded_mask(512 * SS, round(512 * SS * 112 / 512)))
        return img.resize((512, 512), Image.LANCZOS).crop(box)
    a = render(EAR_W_R88, EAR_A_R88)
    b = render(EAR_W, EAR_A)
    w, h = a.size
    strip = Image.new('RGBA', (w * 2 + 10, h), (255, 255, 255, 255))
    strip.paste(a, (0, 0))
    strip.paste(b, (w + 10, 0))
    strip = strip.resize((strip.width * 5, strip.height * 5), Image.LANCZOS)
    os.makedirs(VFY, exist_ok=True)
    strip.convert('RGB').save(f'{VFY}/cabeza-r88-vs-r89.png', optimize=True)
    print('ok scripts/verify-r89/cabeza-r88-vs-r89.png (izq R88 · der R89)')


def make_icon(size: int, out_path: str, cuy_scale: float, full_bleed: bool):
    """Icono: degradado a todo el lienzo + cuy. full_bleed=False aplica
    la máscara redondeada (esquinas transparentes)."""
    px = size * SS
    img = gradient(px)
    f = px / 512.0
    draw_cuy(img, CUY_CX * f, CUY_CY * f, CUY_S * cuy_scale * f)
    if not full_bleed:
        img.putalpha(rounded_mask(px, round(px * 112 / 512)))
    img = img.resize((size, size), Image.LANCZOS)
    img.save(out_path, optimize=True)
    print('ok', os.path.relpath(out_path, ROOT), img.size)


# ----------------------------------------------------------------
# logo.svg — MISMA geometría que el PNG (fuente única del logo).
# ----------------------------------------------------------------
def svg_body_d() -> str:
    """Contorno del cuerpo como path SVG en espacio de diseño 512."""
    X = lambda v: CUY_CX + v * CUY_S
    Y = lambda v: CUY_CY + v * CUY_S
    p0 = PROFILE_SEGMENTS[0][1]
    parts = [f'M{X(p0[0]):.1f} {Y(p0[1]):.1f}']
    for fn, *ps in PROFILE_SEGMENTS:
        if fn is bez3:
            a, b, c = ps[1], ps[2], ps[3]
            parts.append(f'C{X(a[0]):.1f} {Y(a[1]):.1f} {X(b[0]):.1f} '
                         f'{Y(b[1]):.1f} {X(c[0]):.1f} {Y(c[1]):.1f}')
        else:
            a, b = ps[1], ps[2]
            parts.append(f'Q{X(a[0]):.1f} {Y(a[1]):.1f} '
                         f'{X(b[0]):.1f} {Y(b[1]):.1f}')
    parts.append('Z')
    return ' '.join(parts)


def write_logo_svg(path: str):
    mx, my, mr = COIN
    coin_cx, coin_cy = CUY_CX + mx, CUY_CY + my
    eye_cx = CUY_CX + (EYE[0] + EYE[2]) / 2
    eye_cy = CUY_CY + (EYE[1] + EYE[3]) / 2
    eye_r = (EYE[2] - EYE[0]) / 2
    # PIL rotate(+TILT) == SVG rotate(-TILT)
    tilt = -TILT
    ear_svg = lambda spec: (f'<ellipse cx="{CUY_CX + spec[0]}" cy="{CUY_CY + spec[1]}" '
                            f'rx="{spec[2]}" ry="{spec[3]}" '
                            f'transform="rotate({-spec[4]} {CUY_CX + spec[0]} {CUY_CY + spec[1]})"')
    leg_svg = lambda lg: (f'<rect x="{CUY_CX + lg[0]}" y="{CUY_CY + lg[1]}" '
                          f'width="{lg[2] - lg[0]}" height="{lg[3] - lg[1]}" '
                          f'rx="{min(lg[4], (lg[3] - lg[1]) / 2)}"')
    coin = lambda dx, dy, fill, extra='': (
        f'<ellipse cx="{coin_cx + dx:.1f}" cy="{coin_cy + dy:.1f}" rx="{mr}" ry="30" '
        f'transform="rotate({tilt} {coin_cx + dx:.1f} {coin_cy + dy:.1f})"{extra} fill="{fill}"/>')
    shade_extra = ' opacity="0.35"'
    svg = (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">\n'
        '  <!-- Mi Billetera · R89: RANURA MÁS LARGA HACIA ATRÁS + OREJA\n'
        '       UN POCO MÁS GRANDE — la ranura crece 60 -> 70 por el lado\n'
        '       de atrás del cuy (el contrario a la cara): el extremo\n'
        '       derecho se queda en 252 y el izquierdo avanza hasta 182\n'
        '       (centro coin_cx+3). La oreja aqua visible pasa a 18x12.5\n'
        '       en la MISMA posición (blanco 19.5x14 detrás): base pegada\n'
        '       a la coronilla, nada sobresale de la cabeza, cae junto al\n'
        '       ojo. Moneda de oro con grosor y sombra intactas; lomo\n'
        '       redondo. Puntos oscuros: ojo y ranura. -->\n'
        '  <defs>\n'
        '    <linearGradient id="mb-bg" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="512" y2="512">\n'
        f'      <stop offset="0" stop-color="#{TOP.astype(int)[0]:02X}{TOP.astype(int)[1]:02X}{TOP.astype(int)[2]:02X}"/>\n'
        f'      <stop offset="0.45" stop-color="#{MID.astype(int)[0]:02X}{MID.astype(int)[1]:02X}{MID.astype(int)[2]:02X}"/>\n'
        f'      <stop offset="1" stop-color="#{BOT.astype(int)[0]:02X}{BOT.astype(int)[1]:02X}{BOT.astype(int)[2]:02X}"/>\n'
        '    </linearGradient>\n'
        '    <linearGradient id="mb-gold" gradientUnits="userSpaceOnUse" x1="188" y1="134" x2="240" y2="188">\n'
        '      <stop offset="0" stop-color="#FFE28E"/>\n'
        '      <stop offset="0.55" stop-color="#F7BC33"/>\n'
        '      <stop offset="1" stop-color="#DE9114"/>\n'
        '    </linearGradient>\n'
        '    <radialGradient id="mb-coin-shadow">\n'
        '      <stop offset="0" stop-color="#3D1A05" stop-opacity="0.5"/>\n'
        '      <stop offset="1" stop-color="#3D1A05" stop-opacity="0"/>\n'
        '    </radialGradient>\n'
        '  </defs>\n'
        '  <rect x="28" y="28" width="456" height="456" rx="104" fill="url(#mb-bg)"/>\n'
        f'  {leg_svg(LEG1)} fill="#FFFFFF"/>\n'
        f'  {leg_svg(LEG2)} fill="#FFFFFF"/>\n'
        f'  <path d="{svg_body_d()}" fill="#FFFFFF"/>\n'
        f'  {ear_svg(EAR_W)} fill="#FFFFFF"/>\n'
        f'  {ear_svg(EAR_A)} fill="#3FE0C6"/>\n'
        f'  <circle cx="{eye_cx:.1f}" cy="{eye_cy:.1f}" r="{eye_r:.1f}" fill="#3D1A05"/>\n'
        f'  <ellipse cx="{coin_cx + 14:.1f}" cy="{coin_cy + 33:.1f}" rx="30" ry="9" fill="url(#mb-coin-shadow)"/>\n'
        f'  <ellipse cx="{coin_cx + 10:.1f}" cy="{coin_cy + 27:.1f}" rx="18" ry="5" fill="url(#mb-coin-shadow)"/>\n'
        f'  <rect x="{coin_cx + SLOT_DX - SLOT_W / 2:.1f}" y="{coin_cy + 39 - 3.25:.1f}" width="{SLOT_W:.0f}" height="6.5" rx="3.25" fill="#3D1A05"/>\n'
        f'  {coin(THICK, THICK * 1.1, "#925E07")}\n'
        f'  {coin(THICK * 0.45, THICK * 0.5, "#C5870A")}\n'
        f'  {coin(0, 0, "url(#mb-gold)")}\n'
        f'  {coin(3, 5, "#DE9114", shade_extra)}\n'
        f'  <ellipse cx="{coin_cx - 7:.1f}" cy="{coin_cy - 9:.1f}" rx="16" ry="10" '
        f'transform="rotate({tilt + 6} {coin_cx - 7:.1f} {coin_cy - 9:.1f})" fill="#FFE28E" opacity="0.9"/>\n'
        '</svg>\n'
    )
    with open(path, 'w') as fh:
        fh.write(svg)
    print('ok', os.path.relpath(path, ROOT))


# ================================================================
# Generación de todos los activos
# ================================================================
os.makedirs(ICONS, exist_ok=True)
os.makedirs(DL, exist_ok=True)
os.makedirs(VFY, exist_ok=True)

# 0) verificación dura ANTES de escribir nada
check_ear_inside()

write_logo_svg(f'{OUT}/logo.svg')
make_icon(512, f'{ICONS}/icon-512.png', 1.00, full_bleed=False)
make_icon(192, f'{ICONS}/icon-192.png', 1.00, full_bleed=False)
make_icon(32, f'{OUT}/icon-32.png', 1.00, full_bleed=False)
make_icon(512, f'{ICONS}/icon-512-maskable.png', 0.92, full_bleed=True)
make_icon(192, f'{ICONS}/icon-192-maskable.png', 0.92, full_bleed=True)
make_icon(180, f'{ICONS}/apple-touch-icon.png', 0.96, full_bleed=True)

# favicon.ico (16/32/48) desde el máster
master = gradient(512 * SS)
draw_cuy(master, 256 * SS, 279 * SS, 1.0 * SS)
master.putalpha(rounded_mask(512 * SS, round(512 * SS * 112 / 512)))
master = master.resize((256, 256), Image.LANCZOS)
master.save(f'{OUT}/favicon.ico', sizes=[(16, 16), (32, 32), (48, 48)])
print('ok public/favicon.ico (16/32/48)')

# Vista previa 512 para verificación del usuario
prev = gradient(512 * SS)
draw_cuy(prev, 256 * SS, 279 * SS, 1.0 * SS)
prev.putalpha(rounded_mask(512 * SS, round(512 * SS * 112 / 512)))
prev.resize((512, 512), Image.LANCZOS).save(
    f'{DL}/logo-r89-ranura-atras-oreja-mayor.png', optimize=True)
print('ok download/logo-r89-ranura-atras-oreja-mayor.png')

# Tira comparativa de la cabeza (R88 vs R89)
head_zoom_strip()

print('LISTO — logo R89 (ranura 70 hacia atrás, oreja un poco mayor)')
