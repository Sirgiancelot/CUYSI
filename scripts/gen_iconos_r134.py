#!/usr/bin/env python3
# ============================================================
# R134 · EL CUY DE LA FOTO: COLORES REALES, SIN LÍNEA OSCURA, AL
# MÁXIMO EN PESTAÑA Y BARRA DE TAREAS (pedido del usuario:
# «cambia los colores del cuy a los que tiene en la imagen, no
# quiero esa linea oscura alrededor del cuy. y quita completamente
# el recuadro con esquinas redondeadas y agranda este logo en el
# icono de las pestañas del navegador y en la barra de tareas»).
#
# COLORES MEDIDOS DE LA FOTO (upload/cuy.jpg, muestras reales):
#  · lomo/costado jengibre rojizo: #9D5825 (flank), #834512 (lomo
#    alto), #975018 (bajo)  → cuerpo base #A25A26 con luz #BC7038
#    en el lomo y sombra #7C4116 en el vientre/grupa.
#  · cara y pecho BLANCOS: hocico #E1D6D2, pecho #FBFCFB → blanco
#    cálido #FFF9F4 (mejor sobre el crema de la marca que el
#    blanco puro).
#  · manchas marrones alrededor de las orejas: #6B4226 → oreja
#    externa #8A4718, parche interno #5C3113.
#  · ojo y ranura: se mantienen oscuros de marca #3D1A05 (NO son
#    la línea del contorno: son los rasgos del dibujo).
#  · moneda de ORO intacta (R85, pedido vigente del usuario).
#
# QUÉ CAMBIA vs R133:
#  1) SIN contorno oscuro: se elimina el pase/dilatación #3D1A05
#     de los PNG y el pase fill+stroke del SVG. El cuerpo ya no es
#     blanco: es JENGIBRE, así que se ve solo en pestañas claras,
#     oscuras y lanzadores sin ningún borde.
#  2) BLAZE blanco de la foto: la cara (de la frente al hocico) y
#     el pecho pasan a blanco cálido + mancha del costado, TODO
#     recortado dentro de la silueta (clip) como en la foto.
#  3) Sin recuadro (R133 se mantiene): fondo transparente.
#  4) MÁS GRANDE: el arte pasa del 97 % al 99 % de ancho del PNG
#     (sin contorno la caja real es la del dibujo, así el logo
#     ocupa más pestaña/barra de tareas que nunca).
#  5) Se regeneran LOS 12 archivos: 8 iconos, apple-touch-icon,
#     icon-32, favicon.ico (16/32/48) y logo.svg (mismas formas,
#     nuevos colores, sin pase oscuro, viewBox ajustado) + se
#     imprime el viewBox para el WalletGlyph de splash.tsx.
#  6) Verificación dura: márgenes, cobertura, primer píxel del
#     borde = JENGIBRE (no oscuro = sin contorno), franjas de
#     pestaña sobre fondo claro y oscuro.
# ============================================================
from PIL import Image, ImageDraw, ImageFilter, ImageChops
import numpy as np
import os, shutil

ROOT = '/home/z/my-project'
ICONS = f'{ROOT}/public/icons'
VFY = f'{ROOT}/scripts/verify-r134'
SS = 4                      # lienzo de trabajo: 512 * 4 = 2048
WORK = 512 * SS

# ---- Paleta R134 (medida de la foto del cuy del usuario) ----
BODY      = (162, 90, 38, 255)     # #A25A26 jengibre base
BODY_LIGHT= (188, 112, 56, 255)    # #BC7038 luz del lomo
BODY_DARK = (124, 65, 22, 255)     # #7C4116 sombra vientre/grupa
EAR_OUT   = (138, 71, 24, 255)     # #8A4718 oreja externa
EAR_IN    = (92, 49, 19, 255)      # #5C3113 parche interno de la oreja
WHITE_FUR = (255, 249, 244, 255)   # #FFF9F4 blaze cara/pecho (cálido)
DARK      = (61, 26, 5, 255)       # #3D1A05 ojo + ranura (marca)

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

# Blaze blanco de la foto (coords de perfil del arte; se recortan
# con la silueta del cuerpo). La foto muestra: blaze de la FRENTE al
# hocico (pasa por encima del ojo), BARBILLA/pecho como babero
# grande, y mancha del costado:
BLAZE_FACE = (125, -25, 22, 16, -25)   # blaze estrecho entre la frente y el puente (el ojo queda sobre el pelaje)
BLAZE_MUZZLE = (140, 0, 15, 13, -28)   # nariz y boca blancas
BLAZE_NECK = (112, 8, 11, 13, -15)     # une cara y pecho (garganta)
BLAZE_CHEST = (92, 55, 20, 22, 15)     # babero redondeado del pecho (la foto)
BLAZE_FLANK = (-2, 44, 30, 22, 6)      # mancha blanca del costado
# Luz y sombra del pelaje (recortadas al cuerpo):
LIGHT_BACK = (-30, -52, 96, 44, -10)
DARK_BELLY = (40, 78, 110, 44, 4)

FIT_W, FIT_H = 0.99, 0.95   # objetivo «any»: el arte llena el PNG al máximo
SAFE_R = 0.40               # zona segura W3C maskable (radio = 0.40 * N)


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


def profile_points(cx, cy, s):
    pts = []
    for fn, *ps in PROFILE_SEGMENTS:
        seg = fn(*ps)
        pts.extend((cx + px * s, cy + py * s) for px, py in seg[:-1])
    return pts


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


def recortar_a_capa(shapes_layer, body_alpha):
    """Deja en shapes_layer SOLO lo que cae dentro de la silueta del
    cuerpo (clip como el clipPath del SVG)."""
    a = ImageChops.multiply(shapes_layer.getchannel('A'), body_alpha)
    out = shapes_layer.copy()
    out.putalpha(a)
    return out


# ============================================================
# 1) RENDER MAESTRO a 2048 (escala 1.2 base, centro 256,282)
# ============================================================
cx, cy, s = CUY_CX * SS, CUY_CY * SS, CUY_S * SS
X = lambda v: cx + v * s
Y = lambda v: cy + v * s

# Cuerpo: patitas (mismo jengibre del cuerpo, como en la foto) +
# silueta continua jengibre. ESTA capa define el clip de todo.
lay_body = Image.new('RGBA', (WORK, WORK), (0, 0, 0, 0))
d = ImageDraw.Draw(lay_body)
for lx0, ly0, lx1, ly1, lr in (LEG1, LEG2):
    d.rounded_rectangle([X(lx0), Y(ly0), X(lx1), Y(ly1)],
                        radius=lr * s, fill=BODY)
d.polygon(profile_points(cx, cy, s), fill=BODY)
body_alpha = lay_body.getchannel('A')

# Pelaje: luz en el lomo + sombra en el vientre, recortadas al cuerpo
lay_pelaje = Image.new('RGBA', (WORK, WORK), (0, 0, 0, 0))
leaf(lay_pelaje, X(LIGHT_BACK[0]), Y(LIGHT_BACK[1]),
     LIGHT_BACK[2] * s, LIGHT_BACK[3] * s, LIGHT_BACK[4], BODY_LIGHT)
leaf(lay_pelaje, X(DARK_BELLY[0]), Y(DARK_BELLY[1]),
     DARK_BELLY[2] * s, DARK_BELLY[3] * s, DARK_BELLY[4], BODY_DARK)
lay_pelaje = recortar_a_capa(lay_pelaje, body_alpha)

# Blaze blanco de la foto: cara + hocico + pecho + costado, SIEMPRE
# dentro de la silueta (sin contorno, el dibujo vive de estas manchas)
lay_blaze = Image.new('RGBA', (WORK, WORK), (0, 0, 0, 0))
for bx, by, brx, bry, bang in (BLAZE_FACE, BLAZE_MUZZLE, BLAZE_NECK,
                               BLAZE_CHEST, BLAZE_FLANK):
    leaf(lay_blaze, X(bx), Y(by), brx * s, bry * s, bang, WHITE_FUR)
lay_blaze = recortar_a_capa(lay_blaze, body_alpha)

# Oreja (externa más oscura + parche interior marrón, como la foto)
lay_oreja = Image.new('RGBA', (WORK, WORK), (0, 0, 0, 0))
leaf(lay_oreja, X(EAR_W[0]), Y(EAR_W[1]), EAR_W[2] * s, EAR_W[3] * s,
     EAR_W[4], EAR_OUT)
leaf(lay_oreja, X(EAR_A[0]), Y(EAR_A[1]), EAR_A[2] * s, EAR_A[3] * s,
     EAR_A[4], EAR_IN)

# Ojo (rasgo de marca, NO contorno)
lay_ojo = Image.new('RGBA', (WORK, WORK), (0, 0, 0, 0))
d = ImageDraw.Draw(lay_ojo)
d.ellipse([X(EYE[0]), Y(EYE[1]), X(EYE[2]), Y(EYE[3])], fill=DARK)

# Moneda de oro (intacta, R85)
lay_coin = Image.new('RGBA', (WORK, WORK), (0, 0, 0, 0))
draw_coin(lay_coin, cx + COIN[0] * s, cy + COIN[1] * s, s)

# Composición maestra: cuerpo -> pelaje -> blaze -> oreja -> ojo -> moneda
master = Image.new('RGBA', (WORK, WORK), (0, 0, 0, 0))
master.alpha_composite(lay_body)
master.alpha_composite(lay_pelaje)
master.alpha_composite(lay_blaze)
master.alpha_composite(lay_oreja)
master.alpha_composite(lay_ojo)
master.alpha_composite(lay_coin)

# Caja real del arte (sin contorno: es la caja del dibujo)
a = np.asarray(master.getchannel('A'))
ys, xs = np.where(a > 8)
bx0, by0, bx1, by1 = xs.min(), ys.min(), xs.max(), ys.max()
bw, bh = bx1 - bx0 + 1, by1 - by0 + 1
print(f'caja maestra: {bw}x{bh} px de {WORK} '
      f'({bw/WORK*100:.1f}% x {bh/WORK*100:.1f}%)')

ccx, ccy = (bx0 + bx1) / 2, (by0 + by1) / 2
yy, xx = np.mgrid[0:WORK, 0:WORK]
dist = np.sqrt((xx - ccx) ** 2 + (yy - ccy) ** 2)
dmax = dist[a > 8].max()
print(f'radio máx del arte al centro: {dmax:.0f}px de {WORK}')

inv = 512.0 / WORK
vb_w_d = bw * inv
vb_h_d = bh * inv
vb_cx_d = ccx * inv
vb_cy_d = ccy * inv
side_d = max(vb_w_d, vb_h_d) + 2 * 2          # +2 px de aire anti-recorte
VIEWBOX = (vb_cx_d - side_d / 2, vb_cy_d - side_d / 2, side_d)
print(f'VIEWBOX={VIEWBOX[0]:.1f} {VIEWBOX[1]:.1f} {VIEWBOX[2]:.1f} '
      f'{VIEWBOX[2]:.1f}   (arte {vb_w_d:.1f}x{vb_h_d:.1f} de {side_d:.1f})')

master_crop = master.crop((bx0, by0, bx1 + 1, by1 + 1))


# ============================================================
# 2) SALIDAS: cada PNG = arte ajustado a su objetivo, centrado
# ============================================================
def fit_any(n):
    return min(n * FIT_W / bw, n * FIT_H / bh)


def fit_maskable(n):
    s_any = fit_any(n)
    s_safe = (SAFE_R * n) / dmax
    return min(s_any, s_safe)


def render(n, fit):
    s = fit(n)
    w = max(1, int(round(bw * s)))
    h = max(1, int(round(bh * s)))
    art = master_crop.resize((w, h), Image.LANCZOS)
    img = Image.new('RGBA', (n, n), (0, 0, 0, 0))
    img.alpha_composite(art, ((n - w) // 2, (n - h) // 2))
    return img


os.makedirs(VFY, exist_ok=True)
for n in ('icon-512.png', 'icon-512-maskable.png', 'favicon.ico'):
    src = f'{ROOT}/public/{n}' if n == 'favicon.ico' else f'{ICONS}/{n}'
    dst = f'{VFY}/antes-{n}'
    if os.path.exists(src) and not os.path.exists(dst):
        shutil.copy2(src, dst)

for size in (512, 192):
    for name, fit in (('icon-%d.png', fit_any),
                      ('icon-%d-maskable.png', fit_maskable),
                      ('icon-%d-brave.png', fit_any),
                      ('icon-%d-maskable-brave.png', fit_maskable)):
        p = f'{ICONS}/{name % size}'
        render(size, fit).save(p, optimize=True)
        print('ok', os.path.relpath(p, ROOT))

render(180, fit_any).save(f'{ICONS}/apple-touch-icon.png', optimize=True)
print('ok public/icons/apple-touch-icon.png')
render(32, fit_any).save(f'{ROOT}/public/icon-32.png', optimize=True)
print('ok public/icon-32.png')
ico = render(48, fit_any)
ico.save(f'{ROOT}/public/favicon.ico', sizes=[(16, 16), (32, 32), (48, 48)])
print('ok public/favicon.ico (16/32/48)')


# ============================================================
# 3) LOGO.SVG — MISMA silueta que el PNG (la cadena de beziers del
#    perfil, convertida a coords internas del <g>: perfil + centro),
#    colores de la foto, SIN pase oscuro y SIN recuadro; blaze
#    blanco con clipPath del cuerpo; viewBox ajustado al arte real.
#    (El path viejo R89 tenía el pecho/mentón DISTINTO al del PNG y
#    el blaze caía raro: con este path, PNG y SVG son idénticos.)
# ============================================================
def inner_pt(vx, vy):
    return (256.0 + vx, 279.0 + vy)


_p0 = inner_pt(*PROFILE_SEGMENTS[0][1])
_d = [f'M{_p0[0]:.1f} {_p0[1]:.1f}']
for fn, *ps in PROFILE_SEGMENTS:
    if fn is bez3:
        # ps = (p0, c1, c2, p3): SVG C = c1 c2 p3 (p0 ya es el punto actual)
        (_, c1, c2, e) = ps
        A, B, C = inner_pt(*c1), inner_pt(*c2), inner_pt(*e)
        _d.append(f'C{A[0]:.1f} {A[1]:.1f} {B[0]:.1f} {B[1]:.1f} '
                  f'{C[0]:.1f} {C[1]:.1f}')
    else:
        # ps = (p0, c1, p2): SVG Q = c1 p2
        (_, c1, e) = ps
        A, C = inner_pt(*c1), inner_pt(*e)
        _d.append(f'Q{A[0]:.1f} {A[1]:.1f} {C[0]:.1f} {C[1]:.1f}')
_d.append('Z')
CUY_BODY_D = ' '.join(_d)
print('BODY_D=' + CUY_BODY_D)
# Coordenadas de perfil v -> coords internas del <g> (perfil + centro):
GX = lambda v: 256.0 + v
GY = lambda v: 279.0 + v
HEX = lambda c: '#%02X%02X%02X' % c[:3]

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="{VIEWBOX[0]:.1f} {VIEWBOX[1]:.1f} {VIEWBOX[2]:.1f} {VIEWBOX[2]:.1f}">
  <!-- Mi Billetera · R134: LOS COLORES DEL CUY DE LA FOTO (pedido del
       usuario: «cambia los colores del cuy a los que tiene en la imagen,
       no quiero esa linea oscura alrededor del cuy»). Lomo jengibre
       #A25A26 (medido de la foto), blaze blanco cálido #FFF9F4 en cara
       y pecho recortado a la silueta, oreja con parche marrón, moneda
       de oro intacta. SIN contorno oscuro y SIN recuadro: solo el
       dibujo, al 99 % del lienzo. -->
  <defs>
    <linearGradient id="mb-gold" gradientUnits="userSpaceOnUse" x1="188" y1="134" x2="240" y2="188">
      <stop offset="0" stop-color="#FFE28E"/>
      <stop offset="0.55" stop-color="#F7BC33"/>
      <stop offset="1" stop-color="#DE9114"/>
    </linearGradient>
    <radialGradient id="mb-coin-shadow">
      <stop offset="0" stop-color="#3D1A05" stop-opacity="0.5"/>
      <stop offset="1" stop-color="#3D1A05" stop-opacity="0"/>
    </radialGradient>
    <clipPath id="mb-cuerpo"><path d="{CUY_BODY_D}"/></clipPath>
  </defs>
  <g transform="translate(256 282) scale(1.2) translate(-256 -279)">
    <!-- patitas delanteras: jengibre como el cuerpo (la foto) -->
    <rect x="302" y="367" width="28" height="20" rx="10" fill="{HEX(BODY)}"/>
    <rect x="334" y="365" width="24" height="16" rx="8" fill="{HEX(BODY)}"/>
    <!-- cuerpo jengibre -->
    <path d="{CUY_BODY_D}" fill="{HEX(BODY)}"/>
    <!-- pelaje: luz del lomo + sombra del vientre, recortadas -->
    <g clip-path="url(#mb-cuerpo)">
      <ellipse cx="{GX(LIGHT_BACK[0]):.1f}" cy="{GY(LIGHT_BACK[1]):.1f}" rx="{LIGHT_BACK[2]}" ry="{LIGHT_BACK[3]}" transform="rotate({LIGHT_BACK[4]} {GX(LIGHT_BACK[0]):.1f} {GY(LIGHT_BACK[1]):.1f})" fill="{HEX(BODY_LIGHT)}"/>
      <ellipse cx="{GX(DARK_BELLY[0]):.1f}" cy="{GY(DARK_BELLY[1]):.1f}" rx="{DARK_BELLY[2]}" ry="{DARK_BELLY[3]}" transform="rotate({DARK_BELLY[4]} {GX(DARK_BELLY[0]):.1f} {GY(DARK_BELLY[1]):.1f})" fill="{HEX(BODY_DARK)}"/>
      <!-- blaze blanco de la foto: cara, hocico, pecho y costado -->
      <ellipse cx="{GX(BLAZE_FACE[0]):.1f}" cy="{GY(BLAZE_FACE[1]):.1f}" rx="{BLAZE_FACE[2]}" ry="{BLAZE_FACE[3]}" transform="rotate({BLAZE_FACE[4]} {GX(BLAZE_FACE[0]):.1f} {GY(BLAZE_FACE[1]):.1f})" fill="{HEX(WHITE_FUR)}"/>
      <ellipse cx="{GX(BLAZE_MUZZLE[0]):.1f}" cy="{GY(BLAZE_MUZZLE[1]):.1f}" rx="{BLAZE_MUZZLE[2]}" ry="{BLAZE_MUZZLE[3]}" transform="rotate({BLAZE_MUZZLE[4]} {GX(BLAZE_MUZZLE[0]):.1f} {GY(BLAZE_MUZZLE[1]):.1f})" fill="{HEX(WHITE_FUR)}"/>
      <ellipse cx="{GX(BLAZE_NECK[0]):.1f}" cy="{GY(BLAZE_NECK[1]):.1f}" rx="{BLAZE_NECK[2]}" ry="{BLAZE_NECK[3]}" transform="rotate({BLAZE_NECK[4]} {GX(BLAZE_NECK[0]):.1f} {GY(BLAZE_NECK[1]):.1f})" fill="{HEX(WHITE_FUR)}"/>
      <ellipse cx="{GX(BLAZE_CHEST[0]):.1f}" cy="{GY(BLAZE_CHEST[1]):.1f}" rx="{BLAZE_CHEST[2]}" ry="{BLAZE_CHEST[3]}" transform="rotate({BLAZE_CHEST[4]} {GX(BLAZE_CHEST[0]):.1f} {GY(BLAZE_CHEST[1]):.1f})" fill="{HEX(WHITE_FUR)}"/>
      <ellipse cx="{GX(BLAZE_FLANK[0]):.1f}" cy="{GY(BLAZE_FLANK[1]):.1f}" rx="{BLAZE_FLANK[2]}" ry="{BLAZE_FLANK[3]}" transform="rotate({BLAZE_FLANK[4]} {GX(BLAZE_FLANK[0]):.1f} {GY(BLAZE_FLANK[1]):.1f})" fill="{HEX(WHITE_FUR)}"/>
    </g>
    <!-- oreja caída: externa jengibre oscuro + parche marrón interior -->
    <ellipse cx="313.5" cy="223" rx="19.5" ry="14" transform="rotate(100 313.5 223)" fill="{HEX(EAR_OUT)}"/>
    <ellipse cx="313" cy="221" rx="18" ry="12.5" transform="rotate(100 313 221)" fill="{HEX(EAR_IN)}"/>
    <!-- rasgos de marca: ojo y ranura (no son contorno) -->
    <circle cx="356" cy="243" r="10" fill="#3D1A05"/>
    <ellipse cx="228" cy="194" rx="30" ry="9" fill="url(#mb-coin-shadow)"/>
    <ellipse cx="224" cy="188" rx="18" ry="5" fill="url(#mb-coin-shadow)"/>
    <rect x="182" y="196.75" width="70" height="6.5" rx="3.25" fill="#3D1A05"/>
    <ellipse cx="220" cy="167.6" rx="34" ry="30" transform="rotate(-18 220 167.6)" fill="#925E07"/>
    <ellipse cx="216.7" cy="164" rx="34" ry="30" transform="rotate(-18 216.7 164)" fill="#C5870A"/>
    <ellipse cx="214" cy="161" rx="34" ry="30" transform="rotate(-18 214 161)" fill="url(#mb-gold)"/>
    <ellipse cx="217" cy="166" rx="34" ry="30" transform="rotate(-18 217 166)" opacity="0.35" fill="#DE9114"/>
    <ellipse cx="207" cy="152" rx="16" ry="10" transform="rotate(-12 207 152)" fill="#FFE28E" opacity="0.9"/>
  </g>
</svg>
'''
with open(f'{ROOT}/public/logo.svg', 'w') as f:
    f.write(svg)
print('ok public/logo.svg')


# ============================================================
# 4) VERIFICACIÓN DURA
# ============================================================
fallos = []

# A) «any»: márgenes mínimos y cobertura máxima
for n in ('icon-512.png', 'icon-192.png',
          'icon-512-brave.png', 'icon-192-brave.png',
          'apple-touch-icon.png'):
    p = f'{ICONS}/{n}'
    im = Image.open(p)
    al = np.asarray(im.getchannel('A'))
    ys, xs = np.where(al > 8)
    w = im.width
    m = [xs.min() / w, ys.min() / w, (w - 1 - xs.max()) / w, (w - 1 - ys.max()) / w]
    cov_w = (xs.max() - xs.min() + 1) / w
    cov_h = (ys.max() - ys.min() + 1) / w
    ok = (m[0] <= 0.015 and m[2] <= 0.015 and m[1] <= 0.065 and m[3] <= 0.065
          and cov_w >= 0.97 and cov_h >= 0.83)
    print(f'{n}: márgenes {[round(v*100,1) for v in m]}% cobertura '
          f'{cov_w*100:.1f}%x{cov_h*100:.1f}% {"OK" if ok else "FALLO"}')
    if not ok:
        fallos.append(n)

# B) maskable: dentro de la zona segura
for n in ('icon-512-maskable.png', 'icon-192-maskable.png',
          'icon-512-maskable-brave.png', 'icon-192-maskable-brave.png'):
    im = Image.open(f'{ICONS}/{n}')
    al = np.asarray(im.getchannel('A'))
    ys, xs = np.where(al > 8)
    n_ = im.width
    c = (n_ - 1) / 2
    dd = np.sqrt((xs - c) ** 2 + (ys - c) ** 2).max()
    cov_w = (xs.max() - xs.min() + 1) / n_
    ok = dd <= SAFE_R * n_ + 1 and cov_w >= 0.55
    print(f'{n}: radio {dd:.0f}px (zona segura {SAFE_R*n_:.0f}px) '
          f'cobertura {cov_w*100:.0f}% {"OK" if ok else "FALLO"}')
    if not ok:
        fallos.append(n)

# C) SIN contorno: el primer píxel opaco del borde izquierdo debe ser
#    JENGIBRE (claro), nunca #3D1A05 (la línea oscura prohibida)
for n in ('icon-512.png',):
    im = Image.open(f'{ICONS}/{n}').convert('RGBA')
    fila = np.asarray(im)[(im.height) // 2]
    opacos = np.where(fila[:, 3] > 200)[0]
    rgb = fila[opacos[0]][:3].astype(int)
    suma = int(rgb.sum())
    jengibre = 300 < suma < 560 and rgb[0] > rgb[2]  # marrón cálido, no negro
    print(f'{n}: primer píxel del borde RGB{tuple(rgb)} '
          f'{"OK (jengibre, sin contorno)" if jengibre else "FALLO"}')
    if not jengibre:
        fallos.append(n)

# D) blaze blanco presente (mancha clara dentro del cuerpo)
im = Image.open(f'{ICONS}/icon-512.png').convert('RGBA')
arr = np.asarray(im).astype(int)
claros = ((arr[:, :, 0] > 235) & (arr[:, :, 1] > 230) & (arr[:, :, 2] > 220)
          & (arr[:, :, 3] > 200)).sum()
print(f'icon-512.png: píxeles de blaze blanco = {claros} '
      f'{"OK" if claros > 800 else "FALLO (sin blaze)"}')
if claros <= 800:
    fallos.append('blaze')

# E) franja comparativa a escala PESTAÑA sobre claro+oscuro
strip_w = 8 * 44 + 20
strip = Image.new('RGBA', (strip_w, 2 * 44 + 26), (222, 225, 230, 255))
dd = ImageDraw.Draw(strip)
dd.text((10, 2), 'antes R133 (contorno) | R134 512 | maskable | favicon 48 | 32 | 16',
        fill=(60, 60, 60, 255))
fuentes = (f'{VFY}/antes-icon-512.png', f'{ICONS}/icon-512.png',
           f'{ICONS}/icon-512-maskable.png')
x = 10
for src in fuentes:
    ic = Image.open(src).convert('RGBA').resize((32, 32), Image.LANCZOS)
    strip.alpha_composite(ic, (x, 18))
    x += 44
f48 = Image.open(f'{ROOT}/public/favicon.ico').convert('RGBA').resize((32, 32), Image.NEAREST)
strip.alpha_composite(f48, (x, 18)); x += 44
f32 = Image.open(f'{ROOT}/public/icon-32.png').convert('RGBA')
strip.alpha_composite(f32, (x, 18)); x += 44
f16 = Image.open(f'{ROOT}/public/favicon.ico')
f16.size = (16, 16)
f16 = f16.convert('RGBA').resize((32, 32), Image.NEAREST)
strip.alpha_composite(f16, (x, 18)); x += 44
strip2 = Image.new('RGBA', (strip_w, 44), (32, 33, 36, 255))
x = 10
for src in fuentes:
    ic = Image.open(src).convert('RGBA').resize((32, 32), Image.LANCZOS)
    strip2.alpha_composite(ic, (x, 6))
    x += 44
comp = Image.new('RGBA', (strip_w, strip.height + strip2.height), (255, 255, 255, 255))
comp.alpha_composite(strip, (0, 0))
comp.alpha_composite(strip2, (0, strip.height))
comp = comp.resize((comp.width * 4, comp.height * 4), Image.NEAREST)
comp.save(f'{VFY}/comparacion-pestanas-r134.png', optimize=True)
print('ok scripts/verify-r134/comparacion-pestanas-r134.png')

# F) panel grande: antes vs nuevos
panel = Image.new('RGBA', (512 * 3 + 40, 512 + 90), (240, 238, 234, 255))
d2 = ImageDraw.Draw(panel)
PANELS = (
    (f'{VFY}/antes-icon-512.png', 'ANTES R133 (contorno oscuro)'),
    (f'{ICONS}/icon-512.png', 'R134 color foto (any)'),
    (f'{ICONS}/icon-512-maskable.png', 'R134 color foto (maskable)'),
)
for i, (src, tag) in enumerate(PANELS):
    ic = Image.open(src).convert('RGBA')
    if ic.width != 512:
        ic = ic.resize((512, 512), Image.LANCZOS)
    panel.alpha_composite(ic, (10 + i * (512 + 12), 60))
    d2.text((10 + i * (512 + 12) + 8, 20), tag, fill=(60, 60, 60, 255))
panel.resize((panel.width // 2, panel.height // 2), Image.LANCZOS).save(
    f'{VFY}/comparacion-iconos-r134.png', optimize=True)
print('ok scripts/verify-r134/comparacion-iconos-r134.png')

if fallos:
    print('FALLOS:', fallos)
    raise SystemExit(1)
print('LISTO — R134: color de la foto, sin línea oscura, sin recuadro, arte al máximo')
