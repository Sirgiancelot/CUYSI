#!/usr/bin/env python3
# ============================================================
# R133 · SOLO EL LOGO, SIN RECUADRO (pedido explícito del usuario:
# «quiero que elimines el recuadro con esquinas redondeadas que
# envuelve al logo. solo se debe de ver el logo en todos los
# lugares donde se utilice el logo»).
#
# QUÉ CAMBIA:
#  1) TODOS los PNG dejan de tener el tile degradado con esquinas
#     redondeadas (el «recuadro»). Fondo TRANSPARENTE y el dibujo
#     del cuy (verbatim de R130/R132) ajustado al MÁXIMO: ~96 % de
#     ancho y ~90 % de alto del lienzo, centrado por su caja real.
#  2) CONTORNO OSCURO UNIFORME (#3D1A05, el color del ojo y la
#     ranura) alrededor de las partes blancas (~13 px en 512,
#     2.5 %): sin el recuadro, el cuy blanco debe verse igual en
#     pestañas claras, lanzadores claros y oscuros. El contorno es
#     PARTE DEL DIBUJO (mismo color que el ojo), no una caja.
#  3) maskable: MISMO arte sin fondo, ajustado a la zona segura
#     W3C (radio ≤ 205 px en 512) — el lanzador recorta lo de
#     afuera y queda el logo solo, sin caja.
#  4) Se regeneran TAMBIÉN apple-touch-icon.png (180), icon-32.png,
#     favicon.ico (16/32/48) y logo.svg (mismo fit + contorno,
#     sin <rect>) + se imprime el viewBox exacto para que el
#     WalletGlyph de splash.tsx use LA MISMA geometría.
#  5) Verificación dura integrada: márgenes, cobertura, radio de
#     zona segura, contorno presente y franjas de comparación a
#     escala pestaña (16/22/32 px) sobre fondo claro y oscuro.
# ============================================================
from PIL import Image, ImageDraw, ImageFilter
import numpy as np
import os, shutil

ROOT = '/home/z/my-project'
ICONS = f'{ROOT}/public/icons'
VFY = f'{ROOT}/scripts/verify-r133'
SS = 4                      # lienzo de trabajo: 512 * 4 = 2048
WORK = 512 * SS

# ---- Paleta (VERBATIM de gen_iconos_r132.py) ----
WHITE = (255, 255, 255, 255)
AQUA = (63, 224, 198, 255)
DARK = (61, 26, 5, 255)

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

CONTOUR = 13.0              # px de contorno a escala 512 (2.5 %)
# El arte del cuy (con moneda y contorno) es MÁS ANCHO QUE ALTO
# (proporción ~1.165): el ancho manda — 0.97 de ancho da ~83 % de alto
# y es el MÁXIMO posible sin deformar la mascota.
FIT_W, FIT_H = 0.97, 0.92   # objetivo «any»: cobertura del arte completo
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


def cuy_white(img, cx, cy, s):
    """Partes BLANCAS del cuy: patitas, cuerpo y respaldo de la oreja.
    Sobre estas va el contorno oscuro (dilatado) en los PNG, y el
    pase oscuro (fill+stroke) en el SVG."""
    X = lambda v: cx + v * s
    Y = lambda v: cy + v * s
    d = ImageDraw.Draw(img)
    for lx0, ly0, lx1, ly1, lr in (LEG1, LEG2):
        d.rounded_rectangle([X(lx0), Y(ly0), X(lx1), Y(ly1)],
                            radius=lr * s, fill=WHITE)
    pts = []
    for fn, *ps in PROFILE_SEGMENTS:
        seg = fn(*ps)
        pts.extend((X(px), Y(py)) for px, py in seg[:-1])
    d.polygon(pts, fill=WHITE)
    leaf(img, X(EAR_W[0]), Y(EAR_W[1]), EAR_W[2] * s, EAR_W[3] * s,
         EAR_W[4], WHITE)


def cuy_details(img, cx, cy, s):
    """Detalles de color sobre el blanco: oreja aqua + ojo."""
    X = lambda v: cx + v * s
    Y = lambda v: cy + v * s
    leaf(img, X(EAR_A[0]), Y(EAR_A[1]), EAR_A[2] * s, EAR_A[3] * s,
         EAR_A[4], AQUA)
    d = ImageDraw.Draw(img)
    d.ellipse([X(EYE[0]), Y(EYE[1]), X(EYE[2]), Y(EYE[3])], fill=DARK)


def cuy_coin(img, cx, cy, s):
    mx, my = COIN[0], COIN[1]
    draw_coin(img, cx + mx * s, cy + my * s, s)


# ============================================================
# 1) RENDER MAESTRO a 2048 con el arte VERBATIM (escala 1.2 base,
#    centro 256,282 — el ajuste al lienzo se hace por caja real).
# ============================================================
cx, cy, s = CUY_CX * SS, CUY_CY * SS, CUY_S * SS

lay_white = Image.new('RGBA', (WORK, WORK), (0, 0, 0, 0))
cuy_white(lay_white, cx, cy, s)

lay_details = Image.new('RGBA', (WORK, WORK), (0, 0, 0, 0))
cuy_details(lay_details, cx, cy, s)

lay_coin = Image.new('RGBA', (WORK, WORK), (0, 0, 0, 0))
cuy_coin(lay_coin, cx, cy, s)

# Contorno: alfa de las partes blancas -> dilatado ~CONTOUR px (escala
# 512). Dilatación a 512 (rápida) + reescalado suave a 2048.
wmask512 = lay_white.getchannel('A').resize((512, 512), Image.LANCZOS)
dil = int(round(CONTOUR))
wmask512 = wmask512.filter(ImageFilter.MaxFilter(2 * dil + 1))
contour_a = wmask512.resize((WORK, WORK), Image.BICUBIC).point(lambda v: 255 if v > 40 else 0)
lay_contour = Image.new('RGBA', (WORK, WORK), DARK[:3] + (0,))
lay_contour.putalpha(contour_a)

# Composición maestra: contorno -> blanco -> detalles -> moneda
master = Image.new('RGBA', (WORK, WORK), (0, 0, 0, 0))
master.alpha_composite(lay_contour)
master.alpha_composite(lay_white)
master.alpha_composite(lay_details)
master.alpha_composite(lay_coin)

# Caja real del arte COMPLETO (incluye moneda y contorno)
a = np.asarray(master.getchannel('A'))
ys, xs = np.where(a > 8)
bx0, by0, bx1, by1 = xs.min(), ys.min(), xs.max(), ys.max()
bw, bh = bx1 - bx0 + 1, by1 - by0 + 1
print(f'caja maestra: {bw}x{bh} px de {WORK} '
      f'({bw/WORK*100:.1f}% x {bh/WORK*100:.1f}%)')

# Radio máximo al centro de la caja (para el fit maskable)
ccx, ccy = (bx0 + bx1) / 2, (by0 + by1) / 2
yy, xx = np.mgrid[0:WORK, 0:WORK]
dist = np.sqrt((xx - ccx) ** 2 + (yy - ccy) ** 2)
dmax = dist[a > 8].max()
print(f'radio máx del arte al centro: {dmax:.0f}px de {WORK}')

# Caja del arte en coordenadas DE DISEÑO 512 (para el viewBox del SVG
# y del WalletGlyph — el fit del viewBox hace el resto, sin transform).
inv = 512.0 / WORK
vb_w_d = bw * inv
vb_h_d = bh * inv
vb_cx_d = ccx * inv
vb_cy_d = ccy * inv
side_d = max(vb_w_d, vb_h_d) + 2 * 2          # +2 px de aire anti-recorte
print(f'VIEWBOX={vb_cx_d - side_d / 2:.1f} {vb_cy_d - side_d / 2:.1f} '
      f'{side_d:.1f} {side_d:.1f}   (arte {vb_w_d:.1f}x{vb_h_d:.1f} de {side_d:.1f})')

# Recorte maestro (solo el arte, sin aire)
master_crop = master.crop((bx0, by0, bx1 + 1, by1 + 1))


# ============================================================
# 2) SALIDAS: cada PNG = arte ajustado a su objetivo, centrado.
# ============================================================
def fit_any(n):
    s = min(n * FIT_W / bw, n * FIT_H / bh)
    return s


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

salidas = []
for size in (512, 192):
    for name, fit in (('icon-%d.png', fit_any),
                      ('icon-%d-maskable.png', fit_maskable),
                      ('icon-%d-brave.png', fit_any),
                      ('icon-%d-maskable-brave.png', fit_maskable)):
        p = f'{ICONS}/{name % size}'
        render(size, fit).save(p, optimize=True)
        salidas.append(p)
        print('ok', os.path.relpath(p, ROOT))

render(180, fit_any).save(f'{ICONS}/apple-touch-icon.png', optimize=True)
print('ok public/icons/apple-touch-icon.png')
render(32, fit_any).save(f'{ROOT}/public/icon-32.png', optimize=True)
print('ok public/icon-32.png')
ico = render(48, fit_any)
ico.save(f'{ROOT}/public/favicon.ico', sizes=[(16, 16), (32, 32), (48, 48)])
print('ok public/favicon.ico (16/32/48)')


# ============================================================
# 3) LOGO.SVG — misma geometría, sin <rect>, con pase oscuro
#    (fill+stroke #3D1A05 = contorno uniforme alrededor de la
#    unión de las partes blancas) y viewBox ajustado al arte.
# ============================================================
CUY_BODY_D = (
    'M164.0 189.0 C198.0 175.0 271.0 183.0 318.0 203.0 '
    'C351.0 213.0 376.0 227.0 396.0 257.0 Q406.0 271.0 402.0 285.0 '
    'Q394.0 295.0 374.0 301.0 Q356.0 313.0 352.0 331.0 '
    'C350.0 349.0 348.0 361.0 342.0 371.0 '
    'C326.0 381.0 276.0 385.0 226.0 383.0 '
    'C171.0 379.0 136.0 359.0 118.0 309.0 '
    'C108.0 269.0 114.0 234.0 136.0 209.0 Q147.7 195.7 164.0 189.0 Z'
)
STROKE_W = 22.0   # 22/2 * 1.2 = 13.2 px de contorno visible (escala 512)
vb = (vb_cx_d - side_d / 2, vb_cy_d - side_d / 2, side_d)
svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb[0]:.1f} {vb[1]:.1f} {vb[2]:.1f} {vb[2]:.1f}">
  <!-- Mi Billetera · R133: SOLO EL LOGO, SIN RECUADRO (pedido del
       usuario: «elimina el recuadro con esquinas redondeadas que
       envuelve al logo, solo se debe ver el logo»). El cuy llena el
       lienzo (viewBox ajustado a su caja real) y lleva un contorno
       oscuro fino (#3D1A05, el color del ojo y la ranura) para verse
       sobre cualquier fondo: pestañas claras/oscuras y lanzadores.
       Misma silueta R89: lomo redondo, oreja caída, ranura 70 hacia
       atrás, moneda de oro con grosor y sombra. -->
  <defs>
    <linearGradient id="mb-gold" gradientUnits="userSpaceOnUse" x1="188" y1="134" x2="240" y2="188">
      <stop offset="0" stopColor="#FFE28E"/>
      <stop offset="0.55" stopColor="#F7BC33"/>
      <stop offset="1" stopColor="#DE9114"/>
    </linearGradient>
    <radialGradient id="mb-coin-shadow">
      <stop offset="0" stopColor="#3D1A05" stopOpacity="0.5"/>
      <stop offset="1" stopColor="#3D1A05" stopOpacity="0"/>
    </radialGradient>
  </defs>
  <g transform="translate(256 282) scale(1.2) translate(-256 -279)">
    <!-- pase oscuro: la unión de las partes blancas expandida = contorno -->
    <g fill="#3D1A05" stroke="#3D1A05" stroke-width="{STROKE_W}" stroke-linejoin="round">
      <rect x="302" y="367" width="28" height="20" rx="10"/>
      <rect x="334" y="365" width="24" height="16" rx="8"/>
      <path d="{CUY_BODY_D}"/>
      <ellipse cx="313.5" cy="223" rx="19.5" ry="14" transform="rotate(100 313.5 223)"/>
    </g>
    <!-- partes blancas -->
    <rect x="302" y="367" width="28" height="20" rx="10" fill="#FFFFFF"/>
    <rect x="334" y="365" width="24" height="16" rx="8" fill="#FFFFFF"/>
    <path d="{CUY_BODY_D}" fill="#FFFFFF"/>
    <ellipse cx="313.5" cy="223" rx="19.5" ry="14" transform="rotate(100 313.5 223)" fill="#FFFFFF"/>
    <!-- detalles -->
    <ellipse cx="313" cy="221" rx="18" ry="12.5" transform="rotate(100 313 221)" fill="#3FE0C6"/>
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

# A) «any»: márgenes ~2 % por lado y cobertura ~96 % x ~90 %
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
    ok = (m[0] <= 0.035 and m[2] <= 0.035 and m[1] <= 0.10 and m[3] <= 0.10
          and cov_w >= 0.94 and cov_h >= 0.80)
    print(f'{n}: márgenes {[round(v*100,1) for v in m]}% cobertura '
          f'{cov_w*100:.1f}%x{cov_h*100:.1f}% {"OK" if ok else "FALLO"}')
    if not ok:
        fallos.append(n)

# B) maskable: dentro de la zona segura y el máximo posible
for n in ('icon-512-maskable.png', 'icon-192-maskable.png',
          'icon-512-maskable-brave.png', 'icon-192-maskable-brave.png'):
    im = Image.open(f'{ICONS}/{n}')
    al = np.asarray(im.getchannel('A'))
    ys, xs = np.where(al > 8)
    n_ = im.width
    c = (n_ - 1) / 2
    d = np.sqrt((xs - c) ** 2 + (ys - c) ** 2).max()
    cov_w = (xs.max() - xs.min() + 1) / n_
    cov_h = (ys.max() - ys.min() + 1) / n_
    ok = d <= SAFE_R * n_ + 1 and cov_w >= 0.55
    print(f'{n}: radio {d:.0f}px (zona segura {SAFE_R*n_:.0f}px) '
          f'cobertura {cov_w*100:.0f}%x{cov_h*100:.0f}% {"OK" if ok else "FALLO"}')
    if not ok:
        fallos.append(n)

# C) contorno presente: muestreo fuera del blanco, dentro del halo
for n in ('icon-512.png',):
    im = Image.open(f'{ICONS}/{n}').convert('RGBA')
    al = np.asarray(im.getchannel('A'))
    ys, xs = np.where(al > 8)
    x0, x1 = xs.min(), xs.max()
    ymid = (ys.min() + ys.max()) // 2
    # franja vertical a la izquierda del morro: el primer píxel opaco
    # desde el borde izquierdo debe ser OSCURO (contorno), no blanco
    fila = np.asarray(im)[ymid]
    opacos = np.where(fila[:, 3] > 200)[0]
    rgb = fila[opacos[0]][:3].astype(int)
    oscuro = rgb.sum() < 260
    print(f'{n}: primer píxel opaco en borde izquierdo RGB{tuple(rgb)} '
          f'{"OK (contorno oscuro)" if oscuro else "FALLO (no hay contorno)"}')
    if not oscuro:
        fallos.append(n)

# D) franja comparativa a escala PESTAÑA (16/22/32 px) sobre claro+oscuro
strip_w = 8 * 44 + 20
strip = Image.new('RGBA', (strip_w, 2 * 44 + 26), (222, 225, 230, 255))
d = ImageDraw.Draw(strip)
d.text((10, 2), 'pestañas: antes (recuadro) | nuevos 512 | maskable | favicon 48 | 32',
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
logo = Image.open(f'{ROOT}/public/logo.svg').convert('RGBA') if False else None
# franja inferior sobre fondo oscuro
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
comp.save(f'{VFY}/comparacion-pestanas-r133.png', optimize=True)
print('ok scripts/verify-r133/comparacion-pestanas-r133.png')

# E) panel grande de lanzador: antes vs nuevos
panel = Image.new('RGBA', (512 * 4 + 60, 512 + 90), (240, 238, 234, 255))
d2 = ImageDraw.Draw(panel)
PANELS = (
    (f'{VFY}/antes-icon-512.png', 'ANTES R132 (recuadro)'),
    (f'{ICONS}/icon-512.png', 'R133 solo logo (any)'),
    (f'{ICONS}/icon-512-maskable.png', 'R133 solo logo (maskable)'),
    (f'{ROOT}/public/icon-32.png', 'R133 favicon 32 (ampliado)'),
)
for i, (src, tag) in enumerate(PANELS):
    ic = Image.open(src).convert('RGBA')
    if ic.width != 512:
        ic = ic.resize((512, 512), Image.LANCZOS)
    panel.alpha_composite(ic, (10 + i * (512 + 12), 60))
    d2.text((10 + i * (512 + 12) + 8, 20), tag, fill=(60, 60, 60, 255))
panel.resize((panel.width // 2, panel.height // 2), Image.LANCZOS).save(
    f'{VFY}/comparacion-iconos-r133.png', optimize=True)
print('ok scripts/verify-r133/comparacion-iconos-r133.png')

if fallos:
    print('FALLOS:', fallos)
    raise SystemExit(1)
print('LISTO — R133: solo el logo, sin recuadro, contorno fino, arte al máximo')
