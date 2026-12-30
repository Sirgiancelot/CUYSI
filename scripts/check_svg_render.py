#!/usr/bin/env python3
# ============================================================
# Verifica que logo.svg se vea IGUAL que el PNG del icono:
# renderiza public/logo.svg con cairosvg y lo pone lado a lado
# con download/logo-final-cuy.png, más un recorte del hocico.
# ============================================================
import cairosvg
from PIL import Image

cairosvg.svg2png(url='/home/z/my-project/public/logo.svg',
                 write_to='/tmp/logo_svg_render.png',
                 output_width=512, output_height=512)

svg = Image.open('/tmp/logo_svg_render.png').convert('RGBA')
png = Image.open('/home/z/my-project/download/logo-final-cuy.png').convert('RGBA')

# Lámina: SVG renderizado · PNG · recorte del morro (2x)
sheet = Image.new('RGB', (2 * 280 + 40 + 300, 330), (247, 251, 248))
sd = None
a = svg.resize((280, 280), Image.LANCZOS)
sheet.paste(a, (20, 20), a)
b = png.resize((280, 280), Image.LANCZOS)
sheet.paste(b, (340, 20), b)
# recorte del hocico (x 330..430, y 200..320) ampliado x2.4 del PNG
crop = png.crop((330, 200, 430, 320)).resize((240, 288), Image.LANCZOS)
sheet.paste(crop, (660, 16), crop)
sheet.save('/tmp/svg_vs_png.png')
print('ok /tmp/svg_vs_png.png')
