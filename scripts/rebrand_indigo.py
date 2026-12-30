#!/usr/bin/env python3
# ============================================================
# R61 · Rebranding verde -> ÍNDIGO.
# Reemplaza el azul de acción (#1565C0 / #0D47A1 / #CFE4F7 y
# sus variantes dark sky-*) por el nuevo índigo primario en
# los archivos de acción (FAB, micrófono, botones, chat).
# Los azules SEMÁNTICOS (info, patrimonio, avatar) no se tocan.
# ============================================================
import pathlib

FILES = [
    'src/components/app-shell.tsx',
    'src/components/calculator.tsx',
    'src/components/tx-dialog.tsx',
    'src/components/views/records.tsx',
    'src/components/views/accounts.tsx',
    'src/components/views/lists.tsx',
    'src/components/views/assistant.tsx',
    'src/components/views/rates.tsx',
]

REPL = [
    ('bg-[#CFE4F7]', 'bg-[#E0E7FF]'),
    ('#b6d7f2', '#c7d2fe'),
    ('text-[#1565C0]', 'text-[#4F46E5]'),
    ('bg-[#1565C0]', 'bg-[#4F46E5]'),
    ('hover:bg-[#0D47A1]', 'hover:bg-[#4338CA]'),
    ('dark:bg-sky-900/60', 'dark:bg-indigo-900/60'),
    ('dark:hover:bg-sky-900', 'dark:hover:bg-indigo-900'),
    ('dark:bg-sky-900', 'dark:bg-indigo-900'),
    ('dark:text-sky-300', 'dark:text-indigo-300'),
    ('dark:text-sky-200', 'dark:text-indigo-200'),
    ('dark:text-sky-50', 'dark:text-indigo-50'),
    ('shadow-blue-900/30', 'shadow-indigo-900/30'),
]

ROOT = pathlib.Path('/home/z/my-project')
for rel in FILES:
    p = ROOT / rel
    txt = p.read_text(encoding='utf-8')
    orig = txt
    for a, b in REPL:
        txt = txt.replace(a, b)
    if txt != orig:
        p.write_text(txt, encoding='utf-8')
        n = sum(orig.count(a) for a, _ in REPL)
        print(f'ok {rel} ({n} cambios)')
    else:
        print(f'-- {rel} sin cambios')
print('LISTO')
