#!/usr/bin/env python3
# ============================================================
# Genera los iconos PWA de "Mi Billetera" (R57): logo con
# degradados de colores de la app —
#  · Billetera VERDE que se degrada de forma SUTIL a un verde más
#    claro (#149A5B -> #3EC987, sin blanco ni amarillo).
#  · Recuadro redondeado (fondo del logo) con degradado RADIAL:
#    verde más OSCURO en el borde (#8CB965) que se aclara hacia el
#    centro, donde el verde claro es AMARILLENTO, verde hoja como
#    hojas tiernas (#EDF3C8 al centro).
#  · EN VEZ del chanchito, el SÍMBOLO DE SOLES "S/" — contorno real
#    de Carlito-Bold vectorizado (scripts/extract_s_path.py) — en
#    verde BIEN OSCURO (#054629), un poquito más grande.
#  · UN billete MÁS ANCHO, SIN línea de marco y un pelín más
#    metido (solo asoma el borde superior).
#  · icon-192.png / icon-512.png / icon-32.png -> degradado verde
#    de la app con esquinas redondeadas (transparentes) + recuadro
#  · icon-192-maskable.png / -512-             -> fondo PLENO (Android recorta)
#  · apple-touch-icon.png (180)                -> fondo pleno (iOS redondea solo)
#  · favicon.ico (16/32/48)                    -> pestañas del navegador
#  · icon-32.png                               -> favicon secundario
#  · public/logo.svg                           -> MISMA geometría (fuente única)
# El glifo es el RECUADRO completo (cuadrado), así que el centrado
# es directo; 88 % en los normales y 78 % en los maskable
# manteniendo la zona segura de Android.
# ============================================================
from PIL import Image, ImageDraw, ImageFont
import numpy as np
import os

OUT = '/home/z/my-project/public'
ICONS = '/home/z/my-project/public/icons'
SS = 4  # supersample para bordes suaves

# Colores del degradado de la app (gradient-brand + splash blobs)
TOP = np.array([62, 201, 135], dtype=float)      # #3EC987
MID = np.array([20, 154, 91], dtype=float)       # #149A5B
BOT = np.array([6, 106, 60], dtype=float)        # #066A3C
WHITE = (255, 255, 255, 255)
AQUA = (63, 224, 198, 255)                        # #3FE0C6 billete

# R57 · colores del logo
BODY_FROM = (20, 154, 91)        # #149A5B · verde (inicio del degradado)
BODY_TO = (62, 201, 135)         # #3EC987 · verde más claro (fin, sutil)
LEAF_CENTER = (237, 243, 200)    # #EDF3C8 · verde hoja claro amarillento (centro)
LEAF_MID = (203, 226, 155)       # #CBE29B · hoja tierna (parada media)
LEAF_EDGE = (140, 185, 101)      # #8CB965 · verde más oscuro en el borde
LEAF_STOPS = [(0.0, LEAF_CENTER), (0.55, LEAF_MID), (1.0, LEAF_EDGE)]
SOLES_DARK = (5, 70, 41, 255)    # #054629 · S/ en verde BIEN OSCURO

# --- Geometría del glifo en espacio de diseño 512 (igual que logo.svg) ---
CARD = (28, 28, 484, 484, 104)     # recuadro del logo: radial hoja -> claro
BILL = (166, 140, 346, 240, 16)    # billete MÁS ANCHO, un pelín más metido
BODY = (104, 182, 408, 386, 44)    # cuerpo de la billetera (tapa el billete)
GLYPH = (28.0, 28.0, 484.0, 484.0)  # caja del glifo = el recuadro completo

# --- Símbolo S/ de soles (en vez del broche) -------------------
# Contorno "S/" de Carlito-Bold vectorizado con fontTools y centrado
# en el broche (356, 284); caja de tinta en espacio de diseño.
# SOLES_PATH_D es EXACTAMENTE el path que va al logo.svg.
SOLES_FONT = '/home/z/my-project/src/app/fonts/Carlito-Bold.ttf'
SOLES_TEXT = 'S/'
SOLES_X, SOLES_Y, SOLES_H = 320.1, 254.0, 60.0
SOLES_PATH_D = (
    'M350.8 268.1Q350.4 268.9 349.9 269.2Q349.4 269.5 348.6 269.5Q347.8 269.5 347 269Q346.1 268.4 345 267.8Q343.8 267.1 342.3 266.6Q340.7 266 338.7 266Q335.2 266 333.4 267.8Q331.6 269.5 331.6 272.3Q331.6 274 332.6 275.2Q333.6 276.4 335.2 277.2Q336.7 278 338.8 278.7Q340.8 279.4 342.9 280.1Q345 280.9 347 281.9Q349.1 283 350.6 284.5Q352.2 286.1 353.2 288.4Q354.2 290.7 354.2 293.9Q354.2 297.5 353 300.5Q351.8 303.6 349.6 305.9Q347.4 308.2 344.1 309.6Q340.9 310.9 336.7 310.9Q334.4 310.9 332.1 310.4Q329.7 309.9 327.6 309Q325.4 308.1 323.5 306.9Q321.6 305.6 320.1 304L323.2 299.1Q323.5 298.5 324.1 298.2Q324.7 297.8 325.5 297.8Q326.4 297.8 327.4 298.6Q328.4 299.3 329.7 300.2Q331.1 301.1 332.8 301.8Q334.6 302.5 337 302.5Q340.5 302.5 342.5 300.7Q344.5 298.9 344.5 295.4Q344.5 293.4 343.5 292.1Q342.5 290.9 341 290Q339.4 289.2 337.4 288.6Q335.4 288 333.3 287.3Q331.2 286.5 329.2 285.5Q327.1 284.5 325.6 282.9Q324 281.3 323 278.8Q322.1 276.4 322.1 272.8Q322.1 269.9 323.2 267.2Q324.3 264.5 326.4 262.4Q328.5 260.2 331.6 259Q334.7 257.7 338.6 257.7Q343.1 257.7 346.9 259.1Q350.7 260.6 353.5 263.2Z '
    'M365.4 310.3Q364.7 312.2 363.2 313.1Q361.7 314 360.1 314H355.9L382.5 257.5Q383.2 255.8 384.5 254.9Q385.9 254 387.7 254H391.9Z'
)


def gradient(size: int) -> Image.Image:
    """Degradado diagonal 135° igual al de la app (3 paradas)."""
    x = np.linspace(0, 1, size)
    xx, yy = np.meshgrid(x, x)
    t = np.clip((xx + yy) / 2, 0, 1)
    img = np.zeros((size, size, 3), dtype=np.uint8)
    m1 = t <= 0.45
    m2 = t > 0.45
    t1 = np.clip(t / 0.45, 0, 1)
    t2 = np.clip((t - 0.45) / 0.55, 0, 1)
    for c in range(3):
        img[..., c][m1] = (TOP[c] + (MID[c] - TOP[c]) * t1[m1]).astype(np.uint8)
        img[..., c][m2] = (MID[c] + (BOT[c] - MID[c]) * t2[m2]).astype(np.uint8)
    return Image.fromarray(img).convert('RGBA')


def rounded_mask(size: int, radius: int) -> Image.Image:
    m = Image.new('L', (size, size), 0)
    d = ImageDraw.Draw(m)
    d.rounded_rectangle([0, 0, size - 1, size - 1], radius=radius, fill=255)
    return m


def diag_gradient(w: int, h: int, stops) -> Image.Image:
    """Degradado diagonal (arriba-izq -> abajo-der) con N paradas.
    stops = [(offset 0..1, color RGBA), ...] ordenadas por offset."""
    xs = np.linspace(0, 1, max(w, 2))
    ys = np.linspace(0, 1, max(h, 2))
    xx, yy = np.meshgrid(xs, ys)
    t = np.clip((xx + yy) / 2, 0, 1).ravel()
    offs = [s[0] for s in stops]
    img = np.zeros((t.size, 3), dtype=float)
    for c in range(3):
        img[:, c] = np.interp(t, offs, [s[1][c] for s in stops])
    img = img.reshape(h, w, 3)
    alpha = np.full((h, w, 1), 255, dtype=np.uint8)
    out = np.concatenate([img.astype(np.uint8), alpha], axis=2)
    return Image.fromarray(out, 'RGBA')


def radial_gradient(w: int, h: int, stops, r_frac: float) -> Image.Image:
    """Degradado RADIAL con N paradas: la primera al centro y la última
    hacia el borde (r_frac = fracción del ancho a la que llega el
    degradado; 0.55 => el color del borde se alcanza casi en el borde
    del recuadro). stops = [(offset 0..1, color RGB), ...]."""
    xs = np.linspace(-0.5, 0.5, max(w, 2))
    ys = np.linspace(-0.5, 0.5, max(h, 2))
    xx, yy = np.meshgrid(xs, ys)
    t = np.clip(np.sqrt(xx * xx + yy * yy) / r_frac, 0, 1).ravel()
    offs = [s[0] for s in stops]
    img = np.zeros((t.size, 3), dtype=float)
    for c in range(3):
        img[:, c] = np.interp(t, offs, [s[1][c] for s in stops])
    img = img.reshape(h, w, 3)
    alpha = np.full((h, w, 1), 255, dtype=np.uint8)
    out = np.concatenate([img.astype(np.uint8), alpha], axis=2)
    return Image.fromarray(out, 'RGBA')


def rounded_mask_wh(w: int, h: int, radius: int) -> Image.Image:
    m = Image.new('L', (w, h), 0)
    d = ImageDraw.Draw(m)
    d.rounded_rectangle([0, 0, w - 1, h - 1], radius=radius, fill=255)
    return m


def draw_glyph(canvas: Image.Image, glyph_h: int):
    """Dibuja el glifo centrado, con alto total del RECUADRO = glyph_h px."""
    W = canvas.width
    bx0, by0, bx1, by1 = GLYPH
    gw, gh = bx1 - bx0, by1 - by0
    f = glyph_h / gh  # design -> px
    ox = (W - gw * f) / 2 - bx0 * f
    oy = (W - glyph_h) / 2 - by0 * f
    d = ImageDraw.Draw(canvas)

    def radial_rr(spec, stops, r_frac):
        """Rectángulo redondeado con degradado radial propio (como el
        radialGradient del logo.svg)."""
        x0, y0, x1, y1, r = spec
        w = max(1, round((x1 - x0) * f))
        h = max(1, round((y1 - y0) * f))
        tile = radial_gradient(w, h, stops, r_frac)
        mask = rounded_mask_wh(w, h, max(1, round(r * f)))
        canvas.paste(tile, (round(ox + x0 * f), round(oy + y0 * f)), mask)

    def diag_rr(spec, stops):
        """Rectángulo redondeado con degradado diagonal propio (como el
        linearGradient del logo.svg)."""
        x0, y0, x1, y1, r = spec
        w = max(1, round((x1 - x0) * f))
        h = max(1, round((y1 - y0) * f))
        tile = diag_gradient(w, h, stops)
        mask = rounded_mask_wh(w, h, max(1, round(r * f)))
        canvas.paste(tile, (round(ox + x0 * f), round(oy + y0 * f)), mask)

    def rr(spec, fill):
        x0, y0, x1, y1, r = spec
        d.rounded_rectangle(
            [ox + x0 * f, oy + y0 * f, ox + x1 * f, oy + y1 * f],
            radius=r * f, fill=fill,
        )

    # recuadro radial (fondo) -> billete (detrás) -> billetera verde
    radial_rr(CARD, LEAF_STOPS, 0.55)   # oscuro en el borde, hoja clara al centro
    rr(BILL, AQUA)                       # SIN línea de marco
    diag_rr(BODY, [(0.0, BODY_FROM), (1.0, BODY_TO)])  # verde -> claro SUTIL

    # Símbolo de soles "S/" EN VEZ del broche: se dibuja con la MISMA
    # fuente de la app (Carlito-Bold) y la misma caja de tinta que el
    # contorno SOLES_PATH_D que va al logo.svg, así PNG y SVG son idénticos
    target_h = SOLES_H * f
    size = max(8, round(target_h * 1.45))
    font = ImageFont.truetype(SOLES_FONT, size)
    bb = font.getbbox(SOLES_TEXT)
    size = max(8, round(size * target_h / max(1, bb[3] - bb[1])))
    font = ImageFont.truetype(SOLES_FONT, size)
    bb = font.getbbox(SOLES_TEXT)
    d.text((ox + SOLES_X * f - bb[0], oy + SOLES_Y * f - bb[1]),
           SOLES_TEXT, font=font, fill=SOLES_DARK)


def write_logo_svg(path: str):
    """Escribe public/logo.svg con EXACTAMENTE la misma geometría,
    degradados y símbolo S/ que dibuja draw_glyph (fuente única)."""
    svg = (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">\n'
        '  <!-- Mi Billetera · R57: fondo radial verde hoja — más oscuro\n'
        '       en el borde, verde claro amarillento al centro; billetera\n'
        '       verde con degradado SUTIL a verde más claro; billete más\n'
        '       ancho SIN marco y más metido; símbolo de soles "S/" en\n'
        '       verde bien oscuro en vez del broche -->\n'
        '  <defs>\n'
        '    <radialGradient id="mb-card" cx="0.5" cy="0.5" r="0.55">\n'
        '      <stop offset="0" stop-color="#EDF3C8"/>\n'
        '      <stop offset="0.55" stop-color="#CBE29B"/>\n'
        '      <stop offset="1" stop-color="#8CB965"/>\n'
        '    </radialGradient>\n'
        '    <linearGradient id="mb-body" x1="0" y1="0" x2="1" y2="1">\n'
        '      <stop offset="0" stop-color="#149A5B"/>\n'
        '      <stop offset="1" stop-color="#3EC987"/>\n'
        '    </linearGradient>\n'
        '  </defs>\n'
        f'  <rect x="{CARD[0]}" y="{CARD[1]}" width="{CARD[2] - CARD[0]}" height="{CARD[3] - CARD[1]}" rx="{CARD[4]}" fill="url(#mb-card)" />\n'
        f'  <rect x="{BILL[0]}" y="{BILL[1]}" width="{BILL[2] - BILL[0]}" height="{BILL[3] - BILL[1]}" rx="{BILL[4]}" fill="#3FE0C6" />\n'
        f'  <rect x="{BODY[0]}" y="{BODY[1]}" width="{BODY[2] - BODY[0]}" height="{BODY[3] - BODY[1]}" rx="{BODY[4]}" fill="url(#mb-body)" />\n'
        f'  <path d="{SOLES_PATH_D}" fill="#054629" />\n'
        '</svg>\n'
    )
    with open(path, 'w') as fh:
        fh.write(svg)
    print('ok', os.path.relpath(path, '/home/z/my-project'))


def make_icon(size: int, out_path: str, glyph_frac: float, full_bleed: bool):
    """Icono completo: fondo degradado + glifo. full_bleed=False aplica
    esquinas redondeadas transparentes (estilo pestaña)."""
    px = size * SS
    img = gradient(px)
    draw_glyph(img, round(size * SS * glyph_frac))
    if not full_bleed:
        img.putalpha(rounded_mask(px, round(px * 112 / 512)))
    img = img.resize((size, size), Image.LANCZOS)
    img.save(out_path, optimize=True)
    print('ok', os.path.relpath(out_path, '/home/z/my-project'), img.size)


write_logo_svg(f'{OUT}/logo.svg')

# ---- Iconos regulares (fondo con esquinas redondeadas) ----
make_icon(512, f'{ICONS}/icon-512.png', 0.88, full_bleed=False)
make_icon(192, f'{ICONS}/icon-192.png', 0.88, full_bleed=False)
make_icon(32, f'{OUT}/icon-32.png', 0.88, full_bleed=False)

# ---- Maskable (fondo PLENO: Android recorta el contorno) ----
make_icon(512, f'{ICONS}/icon-512-maskable.png', 0.78, full_bleed=True)
make_icon(192, f'{ICONS}/icon-192-maskable.png', 0.78, full_bleed=True)

# ---- Apple touch (fondo pleno; iOS redondea por su cuenta) ----
make_icon(180, f'{ICONS}/apple-touch-icon.png', 0.80, full_bleed=True)

# ---- favicon.ico (16/32/48) desde el dibujo de 512 ----
master = gradient(512 * SS)
draw_glyph(master, round(512 * SS * 0.88))
master.putalpha(rounded_mask(512 * SS, round(512 * SS * 112 / 512)))
master = master.resize((256, 256), Image.LANCZOS)
master.save(f'{OUT}/favicon.ico', sizes=[(16, 16), (32, 32), (48, 48)])
print('ok public/favicon.ico (16/32/48)')
print('LISTO — logo R57: billetera verde->verde más claro (sutil), fondo')
print('radial verde hoja (oscuro al borde) y símbolo S/ de soles oscuro')
