from PIL import Image, ImageDraw
import numpy as np
import os

PUB = '/home/z/my-project/public'

def resize_premul(im, size):
    """Simula el renderizado real (premultiplicado) al escalar."""
    arr = np.asarray(im.convert('RGBA')).astype(np.float32)
    alfa = arr[..., 3:] / 255.0
    prem = arr.copy()
    prem[..., :3] *= alfa
    r = Image.fromarray(np.clip(prem, 0, 255).astype(np.uint8), 'RGBA').resize(size, Image.LANCZOS)
    out = np.asarray(r).astype(np.float32)
    a2 = out[..., 3:] / 255.0
    with np.errstate(divide='ignore', invalid='ignore'):
        rgb = out[..., :3] / np.clip(a2, 1e-4, 1.0)
    out[..., :3] = np.clip(rgb, 0, 255)
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), 'RGBA')

def checker(size, cell=32):
    c = Image.new('RGB', (size, size), (255, 255, 255))
    d = ImageDraw.Draw(c)
    for y in range(0, size, cell):
        for x in range(0, size, cell):
            if (x // cell + y // cell) % 2:
                d.rectangle([x, y, x + cell - 1, y + cell - 1], fill=(228, 228, 228))
    return c

# Cuadrícula limpia: 1 fila x 5 columnas, sin solapamientos
CELL, GAP = 240, 24
W = 5 * CELL + 6 * GAP
H = CELL + 2 * GAP + 34
sheet = Image.new('RGB', (W, H), (250, 250, 250))
d = ImageDraw.Draw(sheet)

panels = []
# 1: icon-512 sobre tablero
i512 = resize_premul(Image.open(PUB + '/icons/icon-512.png'), (CELL, CELL))
panels.append(('icon-512', i512, 'checker'))
# 2: icon-192 sobre tablero
i192 = resize_premul(Image.open(PUB + '/icons/icon-192.png'), (CELL, CELL))
panels.append(('icon-192', i192, 'checker'))
# 3: maskable-512 recorte circular (como Android) — composite CORRECTO con alfa
mk = resize_premul(Image.open(PUB + '/icons/icon-512-maskable.png'), (CELL, CELL))
circ = Image.new('RGBA', (CELL, CELL), (0, 0, 0, 0))
circ.alpha_composite(mk)
mask = Image.new('L', (CELL, CELL), 0)
ImageDraw.Draw(mask).rounded_rectangle([6, 6, CELL - 6, CELL - 6], radius=52, fill=255)
base = Image.new('RGB', (CELL, CELL), (70, 70, 70))
base.paste(circ, (0, 0), mask)
panels.append(('maskable-512 (Android)', base, 'plain'))
# 4: apple-touch (fondo blanco)
ap = resize_premul(Image.open(PUB + '/icons/apple-touch-icon.png'), (CELL, CELL))
panels.append(('apple-touch-180', ap, 'plain'))
# 5: favicon 16/32/48 ampliados x4 sobre tablero
fr = checker(CELL, 24)
for i, s in enumerate([96, 64, 48]):
    f = Image.open(PUB + '/favicon.ico')  # abre la mayor almacenada (48)
    f.load()
    f = f.resize((s, s), Image.LANCZOS)
    x = 14 + (i * 76)
    fr.paste(f, (x, CELL // 2 - s // 2), f)
panels.append(('favicon 96/64/48 px', fr, 'plain'))

for idx, (label, im, mode) in enumerate(panels):
    x = GAP + idx * (CELL + GAP)
    y = GAP
    if mode == 'checker':
        bgp = checker(CELL, 20)
        bgp.paste(im, (0, 0), im)
        sheet.paste(bgp, (x, y))
    else:
        sheet.paste(im, (x, y))
    d.text((x + CELL // 2 - len(label) * 3.4, y + CELL + 8), label, fill=(40, 40, 40))

sheet.save('/tmp/verificacion-logos2.png')
print('OK', sheet.size)
