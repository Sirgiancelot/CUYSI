"""Analiza píxeles del icon-512-maskable compuesto sobre fondo oscuro:
localiza exactamente dónde vive el halo claro."""
from PIL import Image
import numpy as np

P = '/home/z/my-project/public/icons/icon-512-maskable.png'
im = Image.open(P).convert('RGBA')
arr = np.asarray(im).astype(np.float32)
H, W = arr.shape[:2]

# Composite correcto sobre gris oscuro (70,70,70)
a = arr[..., 3:] / 255.0
comp = arr[..., :3] * a + np.array([70.0, 70.0, 70.0]) * (1 - a)

# Buscar fila con el cuy al centro (fila ~ mitad)
mid = H // 2
row = comp[mid]
print(f'--- fila {mid}: escaneo desde la izquierda, primeros 60 px no-gris ---')
xs = []
for x in range(W):
    r, g, b = row[x]
    if abs(r - 70) > 6 or abs(g - 70) > 6 or abs(b - 70) > 6:
        xs.append(x)
if xs:
    x0 = xs[0]
    print(' | '.join(f'x{x0+i}: {int(row[x0+i][0])},{int(row[x0+i][1])},{int(row[x0+i][2])} a={int(arr[mid, x0+i][3])}' for i in range(16)))

# Y desde la derecha
xs = []
for x in range(W - 1, -1, -1):
    r, g, b = row[x]
    if abs(r - 70) > 6 or abs(g - 70) > 6 or abs(b - 70) > 6:
        xs.append(x)
if xs:
    x0 = xs[0]
    print(f'--- derecha (x={x0}) ---')
    print(' | '.join(f'x{x0-i}: {int(row[x0-i][0])},{int(row[x0-i][1])},{int(row[x0-i][2])} a={int(arr[mid, x0-i][3])}' for i in range(16)))

# Conteo global: píxeles claros (luma>180) con alfa semi (30-220) = halo potencial
luma = comp.mean(axis=-1)
semi = (arr[..., 3] > 25) & (arr[..., 3] < 225)
halo = semi & (luma > 175)
print(f'píxeles semi-transparentes claros (halo potencial): {halo.sum()}')
# ¿dónde están? bounding box
ys, xs2 = np.where(halo)
if len(ys):
    print(f'distribución: y[{ys.min()}-{ys.max()}] x[{xs2.min()}-{xs2.max()}], centro x~{int(xs2.mean())} y~{int(ys.mean())}')
