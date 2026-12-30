#!/usr/bin/env python3
# ============================================================
# Extrae el contorno del texto "S/" (símbolo del sol peruano)
# desde Carlito-Bold (la fuente de la app) y lo convierte a un
# path SVG en el espacio de diseño 512 del logo.
# La caja de tinta se CENTRA en (356, 284) — la posición del
# broche de la billetera — con un alto de 60 px ("un poquito
# más grande" que el chanchito anterior).
# El mismo contorno lo dibuja make_icons.py con PIL usando la
# MISMA fuente, así iconos PNG y logo.svg quedan idénticos.
# Si se quiere otro tamaño/posición, ajustar CX, CY, H y copiar
# el resultado a SOLES_PATH_D / SOLES_X / SOLES_Y / SOLES_H.
# ============================================================
from fontTools.ttLib import TTFont
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.svgPathPen import SVGPathPen

FONT = '/home/z/my-project/src/app/fonts/Carlito-Bold.ttf'
TEXT = 'S/'
CX, CY, H = 356.0, 284.0, 60.0   # centro del broche y alto del símbolo

font = TTFont(FONT)
cmap = font.getBestCmap()
gs = font.getGlyphSet()
hmtx = font['hmtx']

# Colocar los glifos por avances (el par "S/" no necesita kerning)
x = 0.0
placed = []
for ch in TEXT:
    g = cmap[ord(ch)]
    placed.append((g, x))
    x += hmtx[g][0]

# Caja de tinta combinada (unidades de fuente, eje Y hacia arriba)
minx = miny = float('inf')
maxx = maxy = float('-inf')
for g, gx in placed:
    bp = BoundsPen(gs)
    gs[g].draw(bp)
    if bp.bounds is None:
        continue
    x0, y0, x1, y1 = bp.bounds
    minx = min(minx, x0 + gx)
    maxx = max(maxx, x1 + gx)
    miny = min(miny, y0)
    maxy = max(maxy, y1)
bw, bh = maxx - minx, maxy - miny

s = H / bh
w = bw * s
left = CX - w / 2
top = CY - H / 2
print(f'ink box design: x {left:.1f}..{left + w:.1f}  y {top:.1f}..{top + H:.1f}  (w={w:.1f} h={H:.1f})')
print(f'upm={font["head"].unitsPerEm}  ink w/bh en unidades: {bw:.0f}/{bh:.0f}')

# Path SVG por glifo: x' = left + (fx + gx - minx)*s ; y' = top + (maxy - fy)*s
parts = []
for g, gx in placed:
    t = (s, 0.0, 0.0, -s, left + (gx - minx) * s, top + maxy * s)
    pen = SVGPathPen(gs, ntos=lambda v: f'{v:.1f}'.rstrip('0').rstrip('.'))
    tp = TransformPen(pen, t)
    gs[g].draw(tp)
    parts.append(pen.getCommands())
d = ' '.join(parts)
print('--- d ---')
print(d)
