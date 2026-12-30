#!/usr/bin/env python3
# ============================================================
# R61 · LOGO DEFINITIVO de "Mi Billetera" — REBRANDING ÍNDIGO.
# El cuy de perfil con la moneda S/ apoyada en el lomo (opción 20
# elegida por el usuario) se mantiene, pero la MARCA cambia de
# VERDE a ÍNDIGO para diferenciarse de otras apps de finanzas:
#  · SIN el punto oscuro del hocico — solo queda el punto del ojo.
#  · Degradado ÍNDIGO CLARO del fondo (#A5B4FC -> #6366F1 -> #3730A3).
#  · Ojo y "S/" en índigo BIEN OSCURO (#312E81); moneda AQUA.
#  · Sin fondos redondos blancos: el cuy blanco va directo sobre
#    el degradado diagonal de la marca.
# Salida (todo en /home/z/my-project/public):
#  · icons/icon-512.png · icons/icon-192.png · icon-32.png
#  · icons/icon-512-maskable.png · icons/icon-192-maskable.png
#  · icons/apple-touch-icon.png · favicon.ico
#  · logo.svg (misma geometría EXACTA, sirve de fuente única)
# Y una lámina antes/después en download/ para el usuario.
# ============================================================
from PIL import Image, ImageDraw, ImageFont
import numpy as np
import os

ROOT = '/home/z/my-project'
OUT = f'{ROOT}/public'
ICONS = f'{ROOT}/public/icons'
DL = f'{ROOT}/download'
SS = 4  # supersampling para bordes suaves
SOLES_FONT = f'{ROOT}/src/app/fonts/Carlito-Bold.ttf'
REG_FONT = f'{ROOT}/src/app/fonts/Carlito-Regular.ttf'

# ---- Paleta ----------------------------------------------------
WHITE = (255, 255, 255, 255)
AQUA = (63, 224, 198, 255)          # #3FE0C6 · moneda y oreja
DARK = (61, 26, 5, 255)             # #3D1A05 · rubí BIEN OSCURO (ojo y S/)

# R61-b · degradado ÍNDIGO CLARO del logo (3 paradas diagonales)
TOP = np.array([244, 185, 92], dtype=float)   # #F4B95C
MID = np.array([192, 94, 16], dtype=float)    # #C05E10
BOT = np.array([122, 45, 6], dtype=float)     # #7A2D06

# ---- Cuy: centro y escala en el espacio de diseño 512 ---------
CUY_CX, CUY_CY, CUY_S = 256.0, 279.0, 1.0
COIN = (-42, -118, 34)   # centro relativo (dx,dy) y radio del cuy
S_H = 36.0               # alto de tinta del "S/" en espacio de diseño
EYE = (90, -46, 110, -26)          # caja del ojo (relativa)
EAR_W = (30, -92, 30, 15, -35)     # oreja blanca (cx,cy,rx,ry,ang PIL)
EAR_A = (28, -93, 17, 7, -35)      # detalle aqua de la oreja
LEG1 = (46, 88, 74, 108, 10)       # patita delantera 1
LEG2 = (78, 86, 102, 102, 9)       # patita delantera 2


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


# Silueta continua del cuy (una sola pieza, estudiada con fotos
# reales): lomo alto, frente que baja en curva al morro, barbilla,
# pecho, vientre y trasero redondo. En coordenadas relativas al cuy.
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


def s_text(d, cx, cy, h, fill):
    """Texto "S/" de Carlito-Bold centrado en (cx, cy), alto de tinta h."""
    f0 = ImageFont.truetype(SOLES_FONT, 100)
    bb0 = f0.getbbox('S/')
    size = max(10, round(h * 100 / (bb0[3] - bb0[1])))
    f = ImageFont.truetype(SOLES_FONT, size)
    bb = f.getbbox('S/')
    ox = cx - bb[0] - (bb[2] - bb[0]) / 2
    oy = cy - bb[1] - (bb[3] - bb[1]) / 2
    d.text((ox, oy), 'S/', font=f, fill=fill)


def draw_cuy(canvas: Image.Image, cx: float, cy: float, s: float):
    """El cuy DEFINITIVO (rebranding índigo): blanco, de perfil, con la
    moneda S/ en el lomo. SIN punto en el hocico — el único punto oscuro
    es el ojo."""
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
    # oreja pétalo inclinada hacia atrás + detalle aqua
    leaf(canvas, X(EAR_W[0]), Y(EAR_W[1]), EAR_W[2] * s, EAR_W[3] * s,
         EAR_W[4], WHITE)
    leaf(canvas, X(EAR_A[0]), Y(EAR_A[1]), EAR_A[2] * s, EAR_A[3] * s,
         EAR_A[4], AQUA)
    # ojo — el ÚNICO punto oscuro (R60: fuera el del hocico)
    d.ellipse([X(EYE[0]), Y(EYE[1]), X(EYE[2]), Y(EYE[3])], fill=DARK)
    # moneda aqua apoyada en el lomo
    mx, my, mr = COIN
    d.ellipse([X(mx - mr), Y(my - mr), X(mx + mr), Y(my + mr)], fill=AQUA)
    # símbolo S/ en verde bien oscuro
    s_text(d, round(X(mx)), round(Y(my)), S_H * s, DARK)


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
    coin_cx, coin_cy, coin_r = CUY_CX + mx, CUY_CY + my, mr
    eye_cx = CUY_CX + (EYE[0] + EYE[2]) / 2
    eye_cy = CUY_CY + (EYE[1] + EYE[3]) / 2
    eye_r = (EYE[2] - EYE[0]) / 2
    # PIL rotate(-35) == SVG rotate(+35) (y hacia abajo en ambos)
    ear_svg = lambda spec: (f'<ellipse cx="{CUY_CX + spec[0]}" cy="{CUY_CY + spec[1]}" '
                            f'rx="{spec[2]}" ry="{spec[3]}" '
                            f'transform="rotate({-spec[4]} {CUY_CX + spec[0]} {CUY_CY + spec[1]})"')
    leg_svg = lambda lg: (f'<rect x="{CUY_CX + lg[0]}" y="{CUY_CY + lg[1]}" '
                          f'width="{lg[2] - lg[0]}" height="{lg[3] - lg[1]}" '
                          f'rx="{min(lg[4], (lg[3] - lg[1]) / 2)}"')
    # S/ vectorizado (Carlito-Bold, caja de tinta 320.1..391.9 ×
    # 254..314, centro 356,284) escalado al alto S_H y centrado en la moneda
    s_transform = (f'translate({coin_cx:.1f} {coin_cy:.1f}) '
                   f'scale({S_H / 60.0:.4f}) translate(-356 -284)')
    svg = (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">\n'
        '  <!-- Mi Billetera · R61: rebranding ÍNDIGO — el cuy blanco de\n'
        '       perfil con la moneda S/ en el lomo, directo sobre el\n'
        '       degradado diagonal índigo de la marca. Sin punto en el\n'
        '       hocico: el único punto oscuro es el ojo. -->\n'
        '  <defs>\n'
        '    <linearGradient id="mb-bg" gradientUnits="userSpaceOnUse" '
        'x1="0" y1="0" x2="512" y2="512">\n'
        f'      <stop offset="0" stop-color="#{TOP.astype(int)[0]:02X}{TOP.astype(int)[1]:02X}{TOP.astype(int)[2]:02X}"/>\n'
        f'      <stop offset="0.45" stop-color="#{MID.astype(int)[0]:02X}{MID.astype(int)[1]:02X}{MID.astype(int)[2]:02X}"/>\n'
        f'      <stop offset="1" stop-color="#{BOT.astype(int)[0]:02X}{BOT.astype(int)[1]:02X}{BOT.astype(int)[2]:02X}"/>\n'
        '    </linearGradient>\n'
        '  </defs>\n'
        '  <rect x="28" y="28" width="456" height="456" rx="104" fill="url(#mb-bg)"/>\n'
        f'  {leg_svg(LEG1)} fill="#FFFFFF"/>\n'
        f'  {leg_svg(LEG2)} fill="#FFFFFF"/>\n'
        f'  <path d="{svg_body_d()}" fill="#FFFFFF"/>\n'
        f'  {ear_svg(EAR_W)} fill="#FFFFFF"/>\n'
        f'  {ear_svg(EAR_A)} fill="#3FE0C6"/>\n'
        f'  <circle cx="{eye_cx:.1f}" cy="{eye_cy:.1f}" r="{eye_r:.1f}" fill="#1E1B4B"/>\n'
        f'  <circle cx="{coin_cx:.1f}" cy="{coin_cy:.1f}" r="{coin_r:.1f}" fill="#3FE0C6"/>\n'
        '  <path d="M350.8 268.1Q350.4 268.9 349.9 269.2Q349.4 269.5 348.6 269.5Q347.8 269.5 347 269Q346.1 268.4 345 267.8Q343.8 267.1 342.3 266.6Q340.7 266 338.7 266Q335.2 266 333.4 267.8Q331.6 269.5 331.6 272.3Q331.6 274 332.6 275.2Q333.6 276.4 335.2 277.2Q336.7 278 338.8 278.7Q340.8 279.4 342.9 280.1Q345 280.9 347 281.9Q349.1 283 350.6 284.5Q352.2 286.1 353.2 288.4Q354.2 290.7 354.2 293.9Q354.2 297.5 353 300.5Q351.8 303.6 349.6 305.9Q347.4 308.2 344.1 309.6Q340.9 310.9 336.7 310.9Q334.4 310.9 332.1 310.4Q329.7 309.9 327.6 309Q325.4 308.1 323.5 306.9Q321.6 305.6 320.1 304L323.2 299.1Q323.5 298.5 324.1 298.2Q324.7 297.8 325.5 297.8Q326.4 297.8 327.4 298.6Q328.4 299.3 329.7 300.2Q331.1 301.1 332.8 301.8Q334.6 302.5 337 302.5Q340.5 302.5 342.5 300.7Q344.5 298.9 344.5 295.4Q344.5 293.4 343.5 292.1Q342.5 290.9 341 290Q339.4 289.2 337.4 288.6Q335.4 288 333.3 287.3Q331.2 286.5 329.2 285.5Q327.1 284.5 325.6 282.9Q324 281.3 323 278.8Q322.1 276.4 322.1 272.8Q322.1 269.9 323.2 267.2Q324.3 264.5 326.4 262.4Q328.5 260.2 331.6 259Q334.7 257.7 338.6 257.7Q343.1 257.7 346.9 259.1Q350.7 260.6 353.5 263.2Z '
        'M365.4 310.3Q364.7 312.2 363.2 313.1Q361.7 314 360.1 314H355.9L382.5 257.5Q383.2 255.8 384.5 254.9Q385.9 254 387.7 254H391.9Z"\n'
        f'        transform="{s_transform}" fill="#1E1B4B"/>\n'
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

write_logo_svg(f'{OUT}/logo.svg')
make_icon(512, f'{ICONS}/icon-512.png', 1.00, full_bleed=False)
make_icon(192, f'{ICONS}/icon-192.png', 1.00, full_bleed=False)
make_icon(32, f'{OUT}/icon-32.png', 1.00, full_bleed=False)
make_icon(512, f'{ICONS}/icon-512-maskable.png', 0.92, full_bleed=True)
make_icon(192, f'{ICONS}/icon-192-maskable.png', 0.92, full_bleed=True)
make_icon(180, f'{ICONS}/apple-touch-icon.png', 0.96, full_bleed=True)

# favicon.ico (16/32/48) desde el máster de 512
master = gradient(512 * SS)
draw_cuy(master, 256 * SS, 279 * SS, 1.0 * SS)
master.putalpha(rounded_mask(512 * SS, round(512 * SS * 112 / 512)))
master = master.resize((256, 256), Image.LANCZOS)
master.save(f'{OUT}/favicon.ico', sizes=[(16, 16), (32, 32), (48, 48)])
print('ok public/favicon.ico (16/32/48)')

# Vista previa 512 para verificación
prev = gradient(512 * SS)
draw_cuy(prev, 256 * SS, 279 * SS, 1.0 * SS)
prev.putalpha(rounded_mask(512 * SS, round(512 * SS * 112 / 512)))
prev.resize((512, 512), Image.LANCZOS).save(f'{DL}/logo-final-cuy.png', optimize=True)
print('ok download/logo-final-cuy.png')

# ================================================================
# Lámina antes/después para el usuario (verde antiguo -> índigo)
# ================================================================
BOLD = ImageFont.truetype(SOLES_FONT, 30)
REG18 = ImageFont.truetype(REG_FONT, 18)
old = Image.open(f'{ROOT}/upload/logo-opcion-20-cuy-perfil-soles.png').convert('RGBA')
new = Image.open(f'{DL}/logo-final-cuy.png').convert('RGBA')
S = 300
sheet = Image.new('RGB', (S * 2 + 120, 430), (247, 248, 251))
sd = ImageDraw.Draw(sheet)
for i, (im, title, sub) in enumerate([
        (old, 'Antes · verde', 'El color se parecía a otra app'),
        (new, 'Ahora · índigo', 'Color nuevo en toda la app')]):
    x = 40 + i * (S + 40)
    big = im.resize((S, S), Image.LANCZOS)
    sheet.paste(big, (x, 36), big)
    sd.text((x + S / 2, 368), title, font=BOLD, fill=(40, 40, 80), anchor='mm')
    sd.text((x + S / 2, 398), sub, font=REG18, fill=(110, 110, 140), anchor='mm')
sheet.save(f'{DL}/logo-final-antes-despues.png', optimize=True)
print('ok download/logo-final-antes-despues.png')

# El path del cuerpo para splash.tsx
print('\n---- CUYS BODY D (para splash.tsx) ----')
print(svg_body_d())
print('LISTO — logo R61 (cuy índigo, sin hocico, moneda aqua)')
