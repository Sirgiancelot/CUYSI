#!/usr/bin/env python3
# ============================================================
# R61-b · Índigo "un poquito más claro" (un paso en la escala).
#   primario   #4F46E5 (indigo-600) -> #6366F1 (indigo-500)
#   hover      #4338CA (indigo-700) -> #4F46E5 (indigo-600)
#   degradado  #818CF8/#4F46E5/#312E81 -> #A5B4FC/#6366F1/#3730A3
#   tinta ojo y S/  #1E1B4B -> #312E81
#   azul viejo bank-connect #1565C0 -> #6366F1 (unificar)
#   texto calculadora #0D47A1 -> #312E81 (tinta oscura índigo)
# Los azules SEMÁNTICOS (info, transferencias, patrimonio) no se tocan.
# ============================================================
import pathlib

ROOT = pathlib.Path('/home/z/my-project')

# Orden importa: primero el primario, luego el hover, luego el resto.
REPL = [
    ('#4F46E5', '#6366F1'),
    ('#4f46e5', '#6366f1'),
    ('#4338CA', '#4F46E5'),
    ('#4338ca', '#4f46e5'),
    ('#818CF8', '#A5B4FC'),
    ('#818cf8', '#a5b4fc'),
    ('#312E81', '#3730A3'),
    ('#312e81', '#3730a3'),
    ('#1E1B4B', '#312E81'),
    ('#1e1b4b', '#312e81'),
    ('#1565C0', '#6366F1'),
    ('#1565c0', '#6366f1'),
    ('text-[#0D47A1]', 'text-[#312E81]'),
    ('hover:bg-[#0D47A1]', 'hover:bg-[#4F46E5]'),
    # oklch del primario claro en globals.css (indigo-600 -> indigo-500)
    ('0.511 0.262 276.97', '0.585 0.233 277.12'),
]

TARGETS = list((ROOT / 'src').rglob('*.tsx')) + \
          list((ROOT / 'src').rglob('*.css')) + \
          [ROOT / 'public/manifest.webmanifest']

for p in TARGETS:
    txt = p.read_text(encoding='utf-8')
    orig = txt
    n = 0
    for a, b in REPL:
        n += txt.count(a)
        txt = txt.replace(a, b)
    if txt != orig:
        p.write_text(txt, encoding='utf-8')
        print(f'ok {p.relative_to(ROOT)} ({n} cambios)')

# sw.js: bump de caché para que PWA recoja íconos y colores nuevos
sw = ROOT / 'public/sw.js'
txt = sw.read_text(encoding='utf-8')
if 'v10-brand-indigo' in txt:
    txt = txt.replace("'mi-billetera-v10-brand-indigo'", "'mi-billetera-v11-indigo-claro'")
    sw.write_text(txt, encoding='utf-8')
    print('ok public/sw.js (cache -> v11-indigo-claro)')
print('LISTO')
