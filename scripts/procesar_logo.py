"""Procesa el logo kawaii enderezado:
1. Quita fondo blanco y sombra gris (discriminando blanco cálido del cuy del blanco neutro del fondo)
2. Genera todos los tamaños de iconos para la PWA
3. Crea logo.svg de reemplazo con el arte nuevo embebido
"""
from PIL import Image, ImageDraw
import numpy as np
from scipy import ndimage
import os, base64, io

SRC = '/home/z/my-project/download/logo-opciones/logo-final-endorazado.png'
PUB = '/home/z/my-project/public'
ICO = os.path.join(PUB, 'icons')

img = Image.open(SRC).convert('RGB')
a = np.asarray(img).astype(np.int16)
R, G, B = a[..., 0], a[..., 1], a[..., 2]
V = a.max(axis=-1)
warm = R - B  # el blanco del cuy es cálido (R>B); el fondo/sombra son neutros

# Criterios de fondo removible: blanco neutro o gris neutro de sombra
bg_white = (V >= 238) & (np.abs(warm) <= 8) & (np.abs(G - (R + B) // 2) <= 6)
shadow = (V >= 190) & (V < 238) & (np.abs(warm) <= 6)
removable = bg_white | shadow

# Solo lo CONECTADO al borde cuenta como fondo (protege blancos internos)
lbl, n = ndimage.label(removable)
border_labels = set(np.unique(np.concatenate([lbl[0], lbl[-1], lbl[:, 0], lbl[:, -1]])))
border_labels.discard(0)
bg = np.isin(lbl, list(border_labels)) if border_labels else np.zeros_like(removable)

# Banda de borde: EROSIÓN de 2 px de la silueta para eliminar el borde
# contaminado (1-2 px de mezcla clara del arte original) + feather suave
band = ndimage.binary_dilation(bg, iterations=2) & ~bg
bg_px = a[bg]
bgcol = np.median(bg_px, axis=0)
body = ~bg
# disco de 4px para erosión isotrópica: el borde mezclado del arte mide 3-4 px
yy, xx = np.mgrid[-4:5, -4:5]
disk2 = (yy ** 2 + xx ** 2) <= 16
core = ndimage.binary_erosion(body, structure=disk2)
# feather: blur suave solo en la zona de transición (fuera del core)
alpha_hard = core.astype(np.float32) * 255.0
alpha_blur = ndimage.gaussian_filter(alpha_hard, 0.7)
alpha = np.where(core, 255.0, np.clip(alpha_blur, 0, 255))
alpha = alpha.astype(np.uint8)
rgb_out = np.asarray(img).copy()

# Recorte al contenido + margen, lienzo cuadrado
ys, xs = np.where(alpha > 8)
y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max()
content = Image.fromarray(np.dstack([rgb_out, alpha]).astype(np.uint8), 'RGBA').crop((x0, y0, x1 + 1, y1 + 1))

CW = max(content.size)
margin = int(CW * 0.02)
canvas_size = CW + margin * 2

def resize_premul(im, size):
    """Resize con alfa premultiplicada: evita el halo blanco del resize
    directo de RGBA (LANCZOS mezcla el RGB de los píxeles transparentes)."""
    arr = np.asarray(im).astype(np.float32)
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

master = Image.new('RGBA', (canvas_size, canvas_size), (0, 0, 0, 0))
master.paste(content, ((canvas_size - content.width) // 2, (canvas_size - content.height) // 2), content)
master = resize_premul(master, (1024, 1024))
master.save('/home/z/my-project/download/logo-opciones/logo-final-transparente.png', optimize=True)
print('master logo-final-transparente.png', master.size,
      os.path.getsize('/home/z/my-project/download/logo-opciones/logo-final-transparente.png') // 1024, 'KB')

def put(canvas_pct, size, bg_rgba=None):
    """Icono cuadrado: contenido ocupa canvas_pct del lienzo."""
    c = Image.new('RGBA', (1024, 1024), bg_rgba or (0, 0, 0, 0))
    inner = int(1024 * canvas_pct)
    z = resize_premul(master, (inner, inner))
    c.paste(z, ((1024 - inner) // 2, (1024 - inner) // 2), z)
    return resize_premul(c, (size, size))

# "any": el cuy llena el icono al 97%
for name, s in [('icon-192.png', 192), ('icon-512.png', 512)]:
    put(0.97, s).save(os.path.join(ICO, name), optimize=True)
# maskable: zona segura ~70%
put(0.72, 192).save(os.path.join(ICO, 'icon-192-maskable.png'), optimize=True)
put(0.72, 512).save(os.path.join(ICO, 'icon-512-maskable.png'), optimize=True)
# variantes brave = mismas imágenes
for src_n, dst_n in [('icon-192.png', 'icon-192-brave.png'), ('icon-512.png', 'icon-512-brave.png'),
                     ('icon-192-maskable.png', 'icon-192-maskable-brave.png'),
                     ('icon-512-maskable.png', 'icon-512-maskable-brave.png')]:
    Image.open(os.path.join(ICO, src_n)).save(os.path.join(ICO, dst_n), optimize=True)
# apple-touch: iOS necesita fondo opaco (blanco), sin esquinas
put(0.80, 180, (255, 255, 255, 255)).convert('RGB').save(os.path.join(ICO, 'apple-touch-icon.png'), optimize=True)
# icon-32 raíz y favicon multi-resolución
put(0.97, 32).save(os.path.join(PUB, 'icon-32.png'), optimize=True)
put(0.97, 48).save('/tmp/f48.png')
put(0.97, 32).save('/tmp/f32.png')
put(0.97, 16).save('/tmp/f16.png')
Image.open('/tmp/f16.png').save(os.path.join(PUB, 'favicon.ico'), format='ICO',
                                sizes=[(16, 16), (32, 32), (48, 48)], append_images=[Image.open('/tmp/f32.png'), Image.open('/tmp/f48.png')])

# logo.svg: envoltorio con el arte nuevo embebido (cualquier referencia externa sigue funcionando)
b512 = io.BytesIO()
put(0.97, 512).save(b512, format='PNG', optimize=True)
b64 = base64.b64encode(b512.getvalue()).decode()
svg = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">'
       f'<image href="data:image/png;base64,{b64}" width="512" height="512"/></svg>')
open(os.path.join(PUB, 'logo.svg'), 'w').write(svg)

# versión 256 para incrustar como data-URI en el componente (render instantáneo del splash)
b256 = io.BytesIO()
put(0.97, 256).save(b256, format='PNG', optimize=True)
print('png256 bytes:', b256.tell())
# intento de compactar con cuantización conservando alfa
q = put(0.97, 256).quantize(colors=256, method=Image.FASTOCTREE)
bq = io.BytesIO(); q.save(bq, format='PNG', optimize=True)
print('png256 quantized bytes:', bq.tell())
open('/tmp/logo-256-full.png', 'wb').write(b256.getvalue())
open('/tmp/logo-256-q.png', 'wb').write(bq.getvalue())

# Verificación: alfa presente y tamaño de contenido
chk = np.asarray(master)
print('alpha: Transp px: {:.1f} por ciento, contenido: {:.1f} por ciento del lienzo'.format(
    (chk[..., 3] == 0).mean() * 100, ((chk[..., 3] > 0).any(axis=1).mean() * ((chk[..., 3] > 0).any(axis=0).mean())) * 100))
for f in ['logo-app.png', 'icon-192.png', 'icon-512.png', 'icon-192-maskable.png', 'icon-512-maskable.png',
          'icon-192-brave.png', 'icon-512-brave.png', 'icon-192-maskable-brave.png', 'icon-512-maskable-brave.png',
          'apple-touch-icon.png']:
    p = os.path.join(ICO, f)
    print(f'{f}: {os.path.getsize(p)//1024} KB')
print('favicon.ico:', os.path.getsize(os.path.join(PUB, 'favicon.ico')) // 1024, 'KB')
print('icon-32.png:', os.path.getsize(os.path.join(PUB, 'icon-32.png')) // 1024, 'KB')
print('logo.svg:', os.path.getsize(os.path.join(PUB, 'logo.svg')) // 1024, 'KB')
