from PIL import Image, ImageDraw
import os

# Hoja de verificación: master sobre tablero de ajedrez + iconos clave
def checker(size, cell=32):
    c = Image.new('RGB', (size, size), (255, 255, 255))
    d = ImageDraw.Draw(c)
    for y in range(0, size, cell):
        for x in range(0, size, cell):
            if (x // cell + y // cell) % 2:
                d.rectangle([x, y, x + cell - 1, y + cell - 1], fill=(225, 225, 225))
    return c

PUB = '/home/z/my-project/public'
sheet = Image.new('RGB', (1100, 420), (240, 240, 240))

# 1. Master sobre transparencia simulada
m = Image.open(PUB + '/icons/logo-app.png')
bg = checker(400)
bg.paste(m.resize((380, 380), Image.LANCZOS), (10, 10), m.resize((380, 380), Image.LANCZOS))
sheet.paste(bg, (10, 10))

# 2. icon-192
i192 = Image.open(PUB + '/icons/icon-192.png')
bg2 = checker(200, 16)
bg2.paste(i192, (5, 5), i192)
sheet.paste(bg2, (430, 110))

# 3. maskable-192 (simulando círculo de Android: relleno fondo blanco y recorte circular)
mk = Image.open(PUB + '/icons/icon-192-maskable.png').convert('RGBA')
circ = Image.new('RGBA', (200, 200), (0, 0, 0, 0))
circ.paste(mk, (5, 5), mk)
mask = Image.new('L', (200, 200), 0)
from PIL import ImageDraw as ID
ID.Draw(mask).ellipse([10, 10, 190, 190], fill=255)
out = Image.new('RGB', (200, 200), (240, 240, 240))
out.paste(circ, (0, 0), mask)
sheet.paste(out, (650, 110))

# 4. apple-touch (fondo blanco ya)
ap = Image.open(PUB + '/icons/apple-touch-icon.png').resize((180, 180))
sheet.paste(ap, (870, 125))

# 5. favicon 48/32/16 ampliados
fv = Image.open(PUB + '/favicon.ico')
frame = Image.new('RGBA', (256, 256), (0, 0, 0, 0))
for i, s in enumerate([64, 32, 16]):
    f = Image.open(PUB + '/favicon.ico')
    f.thumbnail((s, s), Image.LANCZOS)
    frame.paste(f, (10 + i * 85, 10), f)
bgf = checker(280, 14)
bgf.paste(frame, (0, 0), frame)
sheet.paste(bgf, (430, 10))

sheet.save('/tmp/verificacion-logos.png')
print('OK sheet')
print('favicon.ico bytes:', os.path.exists(PUB + '/favicon.ico') and os.path.getsize(PUB + '/favicon.ico'))
import struct
d = open(PUB + '/favicon.ico', 'rb').read()
print('ICO header:', d[:4].hex(), 'num imgs:', struct.unpack('<H', d[4:6])[0])
