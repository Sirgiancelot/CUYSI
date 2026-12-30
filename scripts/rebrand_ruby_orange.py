#!/usr/bin/env python3
# ============================================================
# R62 · REBRAND "NARANJA ORO RUBÍ" (un poco oscuro).
# El usuario pidió: color principal de TODA la app = naranja oro
# rubí oscurito. PC: SOLO color (diseño intacto). Móvil: además
# reorganizar el panel desplegable (grupos temáticos) y ajustar
# un poco las tarjetitas (eso se hace en edits aparte).
#
# Mapa verde -> naranja oro rubí (mismas relaciones de luminosidad):
#   gradient-brand        #3EC987/#149A5B/#066A3C -> #E9AE53/#C86E17/#8F3B10
#   gradient-brand-dark   #2AA66F/#0C7A46/#045932 -> #D1912F/#A85410/#7C2D08
#   --primary light/dark  oklch 163.2 / 162.5     -> oklch hue 48
#   logo/iconos           #4CDC94/#108F53/#02522D -> #F4B95C/#C05E10/#7A2D06
#   S/ + ojo              #054629                 -> #3D1A05 (rubí muy oscuro)
#   theme/manifest        #00693E / #0E8A50       -> #9A4A12 / #C86E17
#   bottom bar dark bg    #0C1712 (verdoso)       -> #1A120B (cálido)
#   splash blobs verdes   #46D68C/#0B8A4E/#7FE3AB -> #F5A54A/#A63F0E/#F7C97F
# ============================================================
import pathlib

ROOT = pathlib.Path('/home/z/my-project')

EDITS = {
    'src/app/globals.css': [
        # Degradados de marca
        ('linear-gradient(135deg, #3ec987 0%, #149a5b 45%, #066a3c 100%)',
         'linear-gradient(135deg, #e9ae53 0%, #c86e17 45%, #8f3b10 100%)'),
        ('linear-gradient(135deg, #2aa66f 0%, #0c7a46 55%, #045932 100%)',
         'linear-gradient(135deg, #d1912f 0%, #a85410 55%, #7c2d08 100%)'),
        # Primary / ring / chart-1 / sidebar (claro y oscuro)
        ('oklch(0.596 0.145 163.2)', 'oklch(0.605 0.155 48)'),
        ('oklch(0.7 0.17 162.5)', 'oklch(0.72 0.155 48)'),
        # Splash: lavados de fondo claros (verdosos -> cálidos)
        ('#f2fff8', '#fff8f0'),
        ('#fffbe6 0%', '#ffedd3 0%'),
        ('linear-gradient(160deg, #e9fbf0 0%, #f6fdef 50%, #fdfbe9 100%)',
         'linear-gradient(160deg, #fdf2e4 0%, #fcf4ea 50%, #fdf0dc 100%)'),
        # Manchas animadas verdes -> oro / rubí
        ('background: #46d68c;', 'background: #f5a54a;'),
        ('background: #0b8a4e;', 'background: #a63f0e;'),
        ('background: #7fe3ab;', 'background: #f7c97f;'),
        # Glow detrás del logo
        ('rgba(6, 106, 60, 0.45)', 'rgba(154, 74, 18, 0.45)'),
        ('rgba(6, 106, 60, 0.18)', 'rgba(154, 74, 18, 0.18)'),
        ('rgba(6, 106, 60, 0)', 'rgba(154, 74, 18, 0)'),
        # Comentarios de época verde
        ('R51: manchas GRANDES de verdes,', 'R51: manchas GRANDES de naranjas,'),
        ('verdes, amarillos y blancos que cubren', 'naranjas, dorados y blancos que cubren'),
        ('Glow verde (sombra del color de la app)', 'Glow naranja (sombra del color de la app)'),
    ],
    'src/app/layout.tsx': [
        ("themeColor: '#00693E',", "themeColor: '#9a4a12',"),
    ],
    'public/manifest.webmanifest': [
        ('"background_color": "#0E8A50",', '"background_color": "#C86E17",'),
        ('"theme_color": "#00693E",', '"theme_color": "#9A4A12",'),
    ],
    'src/components/splash.tsx': [
        # Degradado del logo (mismo campo que los iconos, un poco más intenso)
        ('<stop offset="0" stopColor="#4CDC94" />', '<stop offset="0" stopColor="#F4B95C" />'),
        ('<stop offset="0.45" stopColor="#108F53" />', '<stop offset="0.45" stopColor="#C05E10" />'),
        ('<stop offset="1" stopColor="#02522D" />', '<stop offset="1" stopColor="#7A2D06" />'),
        ('(#4CDC94 -> #108F53 -> #02522D)', '(#F4B95C -> #C05E10 -> #7A2D06)'),
        # Ojo y símbolo S/: verde muy oscuro -> rubí muy oscuro
        ("<circle cx=\"356\" cy=\"243\" r=\"10\" fill=\"#054629\" />",
         "<circle cx=\"356\" cy=\"243\" r=\"10\" fill=\"#3D1A05\" />"),
        ('fill="#054629"', 'fill="#3D1A05"'),
        # Sombra del logo
        ('rgba(6,106,60,0.40)', 'rgba(154,74,18,0.40)'),
        # Comentarios
        ('Fondo animado con verdes, amarillos y blancos', 'Fondo animado con naranjas, dorados y blancos'),
        ('moneda aqua apoyada en el lomo y símbolo "S/" en verde bien oscuro',
         'moneda aqua apoyada en el lomo y símbolo "S/" en rubí bien oscuro'),
        ('Detalles de color: oreja con interior aqua, moneda aqua',
         'Detalles de color: oreja con interior aqua, moneda aqua'),
        ('el glow verde suave como halo', 'el glow naranja suave como halo'),
    ],
    'src/components/app-shell.tsx': [
        # Barra inferior: fondo oscuro verdoso -> cálido
        ('dark:bg-[#0c1712]/55', 'dark:bg-[#1a120b]/55'),
        ('// Shell principal: cabecera verde con degradado, menú lateral con píldora azul',
         '// Shell principal: cabecera NARANJA ORO RUBÍ con degradado, menú lateral con píldora azul'),
        ('{/* Cabecera de perfil con degradado verde */}', '{/* Cabecera de perfil con degradado naranja oro rubí */}'),
        ('{/* Cabecera móvil con degradado verde. Orden pedido por el usuario:',
         '{/* Cabecera móvil con degradado naranja. Orden pedido por el usuario:'),
    ],
    'scripts/make_cuy_logo.py': [
        ('TOP = np.array([165, 180, 252], dtype=float)  # #A5B4FC',
         'TOP = np.array([244, 185, 92], dtype=float)   # #F4B95C'),
        ('MID = np.array([99, 102, 241], dtype=float)   # #6366F1',
         'MID = np.array([192, 94, 16], dtype=float)    # #C05E10'),
        ('BOT = np.array([55, 48, 163], dtype=float)    # #3730A3',
         'BOT = np.array([122, 45, 6], dtype=float)     # #7A2D06'),
    ],
}

for rel, pairs in EDITS.items():
    p = ROOT / rel
    txt = p.read_text(encoding='utf-8')
    orig = txt
    total = 0
    for a, b in pairs:
        n = txt.count(a)
        total += n
        txt = txt.replace(a, b)
    if txt != orig:
        p.write_text(txt, encoding='utf-8')
        print(f'ok {rel} ({total})')
    else:
        print(f'-- {rel} SIN CAMBIOS (revisar!)')

# DARK del ojo/S/ en make_cuy_logo.py (busca la línea DARK = ...)
mk = ROOT / 'scripts/make_cuy_logo.py'
t = mk.read_text(encoding='utf-8')
import re
m = re.search(r'^DARK\s*=\s*.*$', t, re.M)
if m and '61, 26, 5' not in m.group(0):
    t = t.replace(m.group(0), 'DARK = (61, 26, 5, 255)             # #3D1A05 · rubí BIEN OSCURO (ojo y S/)')
    mk.write_text(t, encoding='utf-8')
    print('ok scripts/make_cuy_logo.py DARK')

# Bump de caché PWA
sw = ROOT / 'public/sw.js'
t = sw.read_text(encoding='utf-8')
if "'mi-billetera-v13-verde-restaurado'" in t:
    t = t.replace("'mi-billetera-v13-verde-restaurado'", "'mi-billetera-v14-naranja-oro-rubi'")
    sw.write_text(t, encoding='utf-8')
    print('ok public/sw.js (cache -> v14-naranja-oro-rubi)')
print('LISTO')
