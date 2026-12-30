#!/usr/bin/env python3
# ============================================================
# R150 · ICONO DE INSTALACIÓN SIN RECORTES (pedido del usuario:
# «al instalar desde el link en el celular el icono se recorta
# con el recuadro que le da tras la instalación. elimina el
# fondo que sea transparente y que se vea el icono completo»).
#
# Diagnóstico medido: el arte del cuy ocupaba el 93 % del alto
# del PNG (icon-512.png: bbox 72,17 → 440,494). Los lanzadores
# de Android enmarcan el icono (círculo/squircle) y con el arte
# pegado a los bordes se recortan orejas y patitas.
#
# Solución: MISMO dibujo (se toma el PNG actual como maestro,
# no se toca ninguna forma), fondo 100 % transparente (ya lo era
# y se conserva) y el arte REDUCIDO y centrado:
#   · iconos «any»      : arte ≤ 78 % del alto y radio máx ≤ 0.44·N
#   · iconos «maskable» : radio máx ≤ 0.37·N (zona segura holgada)
# Se regeneran SOLO los 8 PNG de lanzador (192/512 × normal/
# brave × maskable/brave). NO se tocan favicon.ico, icon-32 ni
# apple-touch-icon (iOS recorta solo esquinas y ahí el arte a
# sangre es el estándar; un PNG transparente en iOS saldría
# sobre fondo negro).
# ============================================================
from PIL import Image, ImageDraw
import numpy as np
import os, shutil

ROOT = '/home/z/my-project'
ICONS = f'{ROOT}/public/icons'
VFY = f'{ROOT}/scripts/verify-r150'

MAESTRO = f'{ICONS}/icon-512.png'          # arte actual (ilustración del cuy)
ALTURA_ANY = 0.78                          # «any»: arte ≤ 78 % del alto
RADIO_ANY = 0.435                          # «any»: radio máx objetivo (límite verificación 0.44)
RADIO_MASKABLE = 0.365                     # «maskable»: objetivo (límite verificación 0.37)

# ---- 1) Maestro: recortar el arte a su caja real (fondo transparente) ----
im = Image.open(MAESTRO).convert('RGBA')
al = im.getchannel('A')
bbox = al.point(lambda a: 255 if a > 8 else 0).getbbox()
arte = im.crop(bbox)                        # arte puro, sin aire
aw, ah = arte.size
# Guardia: si el maestro ya viniera reducido (re-ejecución sobre salida),
# la re-reducción haría el icono minúsculo. El original ocupa ~93 % de alto.
if ah < 0.85 * im.width:
    raise SystemExit('ABORTADO: el maestro ya está reducido. Restaura los '
                     'iconos originales (git checkout -- public/icons/) y '
                     're-ejecuta sobre el arte grande.')
print(f'maestro: {im.size} → arte {aw}x{ah}')

# Radio máximo del arte respecto de SU centro (en px del maestro)
aa = np.asarray(arte.getchannel('A'))
ys, xs = np.where(aa > 8)
acy, acx = (ys.min() + ys.max()) / 2, (xs.min() + xs.max()) / 2
rad_master = np.sqrt((xs - acx) ** 2 + (ys - acy) ** 2).max()
print(f'radio máx del arte: {rad_master:.0f}px (de {ah/2:.0f} medio-alto)')

# Copia de seguridad para la comparación visual
os.makedirs(VFY, exist_ok=True)
for n in ('icon-512.png', 'icon-512-maskable.png'):
    dst = f'{VFY}/antes-{n}'
    if not os.path.exists(dst):
        shutil.copy2(f'{ICONS}/{n}', dst)


# ---- 2) Escalas por regla y render centrado sobre lienzo transparente ----
def escala_any(n):
    return min(ALTURA_ANY * n / ah, RADIO_ANY * n / rad_master)

def escala_maskable(n):
    return min(RADIO_MASKABLE * n / rad_master, ALTURA_ANY * n / ah)

def render(n, escala):
    s = escala(n)
    w, h = max(1, round(aw * s)), max(1, round(ah * s))
    art = arte.resize((w, h), Image.LANCZOS)
    img = Image.new('RGBA', (n, n), (0, 0, 0, 0))
    img.alpha_composite(art, ((n - w) // 2, (n - h) // 2))
    return img

REGLAS = (
    ('icon-{0}.png', escala_any),
    ('icon-{0}-maskable.png', escala_maskable),
    ('icon-{0}-brave.png', escala_any),
    ('icon-{0}-maskable-brave.png', escala_maskable),
)
for size in (512, 192):
    for nombre, regla in REGLAS:
        p = f'{ICONS}/{nombre.format(size)}'
        render(size, regla).save(p, optimize=True)
        print('ok', os.path.relpath(p, ROOT))


# ---- 3) Verificación dura ----
fallos = []
for size in (512, 192):
    for nombre, regla in REGLAS:
        p = f'{ICONS}/{nombre.format(size)}'
        im2 = Image.open(p).convert('RGBA')
        n_ = im2.width
        a2 = np.asarray(im2.getchannel('A'))
        ys2, xs2 = np.where(a2 > 8)
        margen_sup = ys2.min() / n_
        margen_inf = (n_ - 1 - ys2.max()) / n_
        cov_h = (ys2.max() - ys2.min() + 1) / n_
        cov_w = (xs2.max() - xs2.min() + 1) / n_
        c = (n_ - 1) / 2
        rad = np.sqrt((xs2 - c) ** 2 + (ys2 - c) ** 2).max()
        esquinas = all(a2[py, px] == 0 for py, px in ((0, 0), (0, n_-1), (n_-1, 0), (n_-1, n_-1)))
        limite = 0.37 if 'maskable' in nombre else 0.44
        ok = esquinas and rad <= limite * n_ + 1.5 and cov_h <= (ALTURA_ANY + 0.01) and margen_sup >= 0.10 and margen_inf >= 0.10
        print(f'{nombre.format(size)}: cobertura {cov_w*100:.0f}%x{cov_h*100:.0f}% '
              f'radio {rad/n_:.3f}·N (límite {limite}) margen sup/inf '
              f'{margen_sup*100:.0f}%/{margen_inf*100:.0f}% '
              f'{"OK" if ok else "FALLO"}')
        if not ok:
            fallos.append(nombre.format(size))


# ---- 4) Comparación visual: antes vs ahora, sin máscara y con el
#         marco circular del lanzador (recorte real de Android) ----
def en_marco(icono, n=360):
    """El lanzador encaja el PNG en un círculo del 72 % del recuadro
    (margen típico de Android) y recorta todo lo que sale."""
    marco = Image.new('RGBA', (n, n), (243, 244, 246, 255))
    d = ImageDraw.Draw(marco)
    r = int(n * 0.36)
    d.ellipse([n // 2 - r, n // 2 - r, n // 2 + r, n // 2 + r],
              fill=(255, 255, 255, 255))
    ic = icono.resize((n, n), Image.LANCZOS)
    mascara = Image.new('L', (n, n), 0)
    dm = ImageDraw.Draw(mascara)
    dm.ellipse([n // 2 - r, n // 2 - r, n // 2 + r, n // 2 + r], fill=255)
    ic.putalpha(Image.composite(ic.getchannel('A'), Image.new('L', (n, n), 0), mascara))
    marco.alpha_composite(ic, (0, 0))
    return marco

panel = Image.new('RGBA', (380 * 4 + 40, 380 + 60), (250, 250, 250, 255))
d2 = ImageDraw.Draw(panel)
PANELS = (
    (f'{VFY}/antes-icon-512.png', 'ANTES (93% alto, se recorta)'),
    (f'{ICONS}/icon-512.png', 'AHORA any (78%, sin recorte)'),
    (f'{VFY}/antes-icon-512-maskable.png', 'ANTES maskable'),
    (f'{ICONS}/icon-512-maskable.png', 'AHORA maskable (zona segura)'),
)
for i, (src, tag) in enumerate(PANELS):
    ic = Image.open(src).convert('RGBA')
    panel.alpha_composite(ic.resize((360, 360), Image.LANCZOS), (10 + i * 380, 40))
    d2.text((10 + i * 380, 16), tag, fill=(60, 60, 60, 255))
    marco = en_marco(ic)
    d2.ellipse([10 + i * 380 + 88, 128, 10 + i * 380 + 272, 312],
               outline=(200, 60, 60, 180), width=3)
    panel.alpha_composite(marco.resize((184, 184), Image.LANCZOS),
                          (10 + i * 380 + 88, 128))
panel.save(f'{VFY}/comparacion-r150.png', optimize=True)
print('ok scripts/verify-r150/comparacion-r150.png')

if fallos:
    print('FALLOS:', fallos)
    raise SystemExit(1)
print('LISTO — R150: fondo transparente, arte más pequeño y centrado, nada que recortar')
