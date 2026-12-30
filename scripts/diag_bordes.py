"""Diagnóstico: muestrea píxeles del borde del cuy vs fondo para fijar umbrales."""
from PIL import Image
import numpy as np

SRC = '/home/z/my-project/download/logo-opciones/logo-final-endorazado.png'
a = np.asarray(Image.open(SRC).convert('RGB')).astype(np.int16)
H, W = a.shape[:2]

# Columna central y filas varias: recorrer desde el borde para ver la transición fondo->cuy
def transicion(fila, desde_izq=True):
    row = a[fila]
    seq = row if desde_izq else row[::-1]
    out = []
    for i in range(0, 500):
        r, g, b = seq[i]
        out.append(f'{i}:{r},{g},{b} w={r-b}')
    return out

def mostrar(fila, izq, n=22):
    t = transicion(fila, izq)
    # encuentra el primer pixel no blanco (delta > 8) y muestra contexto alrededor
    for i, s in enumerate(t):
        vals = s.split(':')[1].split(' ')[0]
        r, g, b = map(int, vals.split(','))
        if abs(r - 254) > 8 or abs(g - 254) > 8 or abs(b - 254) > 8:
            inicio = max(0, i - 6)
            print(f'  primer no-blanco en x={i}:')
            print('   ' + ' | '.join(t[inicio:i + n]))
            return
    print('  todo blanco en 500px')

print('--- fila 300 (centro vertical), desde la izquierda ---')
mostrar(300, True)
print('--- fila 300, desde la derecha ---')
mostrar(300, False)
print('--- fila 180 (cabeza), desde la izquierda ---')
mostrar(180, True)
print('--- fila 900 (pies, abajo), desde la izquierda ---')
mostrar(900, True)

# Estadísticas globales del fondo en las esquinas
corners = np.concatenate([a[:60, :60].reshape(-1, 3), a[:60, -60:].reshape(-1, 3),
                          a[-60:, :60].reshape(-1, 3), a[-60:, -60:].reshape(-1, 3)])
print('esquinas: mediana', np.median(corners, axis=0), 'p95 warm(R-B):', np.percentile(corners[:, 0] - corners[:, 2], 95))

# ¿Qué tan cálido es el halo? área arriba de la cabeza (fila 80-110, columnas centrales)
top = a[80:110, 420:600].reshape(-1, 3)
print('zona sobre la cabeza: mediana', np.median(top, axis=0), 'warm mediana:', np.median(top[:, 0] - top[:, 2]))

# Barriga (blanco interno) para comparar: centro del cuerpo ~ (512, 640)
belly = a[600:700, 460:560].reshape(-1, 3)
print('barriga: mediana', np.median(belly, axis=0), 'warm mediana:', np.median(belly[:, 0] - belly[:, 2]))
