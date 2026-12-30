from PIL import Image, ImageDraw
import os

BASE = '/home/z/my-project/download/logo-opciones'
names = [
    ('diseno-1-alcancia.png', '1. Alcancia'),
    ('diseno-2-kawaii.png', '2. Kawaii'),
    ('diseno-3-perfil.png', '3. Perfil'),
    ('diseno-4-3d.png', '4. 3D Soft'),
    ('diseno-5-minimal.png', '5. Minimal'),
]

CELL = 420
LABEL_H = 46
cols, rows = 3, 2
W = cols * CELL + (cols + 1) * 20
H = rows * (CELL + LABEL_H) + (rows + 1) * 20

sheet = Image.new('RGB', (W, H), (245, 245, 245))
draw = ImageDraw.Draw(sheet)

for i, (fname, label) in enumerate(names):
    path = os.path.join(BASE, fname)
    img = Image.open(path).convert('RGB')
    img.thumbnail((CELL, CELL), Image.LANCZOS)
    r, c = divmod(i, cols)
    x = 20 + c * (CELL + 20) + (CELL - img.width) // 2
    y = 20 + r * (CELL + LABEL_H + 20)
    sheet.paste(img, (x, y))
    lx = 20 + c * (CELL + 20)
    ly = y + CELL + 6
    draw.text((lx + CELL // 2 - len(label) * 4, ly), label, fill=(40, 40, 40))

out = os.path.join(BASE, 'contacto-5-disenos.png')
sheet.save(out)
print('OK', out, sheet.size)
