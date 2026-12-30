"""Genera los iconos MASKABLE de la PWA con margen de seguridad.

Android recorta el icono en un circulo/escuircle: si el logo llega al borde,
queda sin espacio alrededor. Windows/escritorio usan el icono «any» tal cual
(ya se ve con su margen natural). Solucion: lienzo con el degradado verde de
fondo y el logo original al 78% centrado — el margen queda SIEMPRE visible.
"""
from PIL import Image

SRC = 'public/icons/icon-512.png'

def gradient(size: int, c1, c2) -> Image.Image:
    """Degradado diagonal (esquina sup-izq -> inf-der), igual que el logo."""
    img = Image.new('RGBA', (size, size))
    px = img.load()
    for y in range(size):
        for x in range(size):
            t = (x + y) / (2 * (size - 1))
            px[x, y] = (
                round(c1[0] + (c2[0] - c1[0]) * t),
                round(c1[1] + (c2[1] - c1[1]) * t),
                round(c1[2] + (c2[2] - c1[2]) * t),
                255,
            )
    return img

def make_maskable(src_path: str, out_path: str, out_size: int, scale: float = 0.78):
    logo = Image.open(src_path).convert('RGBA')
    canvas = gradient(out_size, (0, 150, 76), (0, 121, 67))
    inner = round(out_size * scale)
    resized = logo.resize((inner, inner), Image.LANCZOS)
    off = (out_size - inner) // 2
    canvas.alpha_composite(resized, (off, off))
    canvas.save(out_path, optimize=True)
    print('ok', out_path, canvas.size)

make_maskable(SRC, 'public/icons/icon-512-maskable.png', 512)
make_maskable(SRC, 'public/icons/icon-192-maskable.png', 192)
