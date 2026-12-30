#!/usr/bin/env python3
# ============================================================
# R61-c · REVERSIÓN DEL DISEÑO EN PC.
# El usuario pidió: cambio de diseño+color SOLO móvil; en PC solo
# el color de MARCA (verde -> índigo). Esta vuelta deja:
#  · PC: exactamente el diseño anterior (acciones AZULES #1565C0,
#    píldora #CFE4F7, FAB azul, neutros 240/230) conservando el
#    índigo SOLO donde antes iba el verde de la marca.
#  · Móvil (<lg): conserva el paquete nuevo completo (índigo) con
#    variantes max-lg:.
#  · Paleta del selector de colores restaurada (#1565C0) — mi
#    script anterior la cambió por accidente.
# ============================================================
import pathlib

ROOT = pathlib.Path('/home/z/my-project')

# (archivo, [(viejo, nuevo), ...])
EDITS = {
    'src/components/app-shell.tsx': [
        # Píldora del menú (compartida PC/móvil): PC azul claro, móvil índigo
        ("active ? 'bg-[#E0E7FF] font-semibold text-slate-900 dark:bg-indigo-900/60 dark:text-indigo-50' : 'text-foreground/85 hover:bg-muted'",
         "active ? 'bg-[#CFE4F7] font-semibold text-slate-900 dark:bg-sky-900/60 dark:text-sky-50 max-lg:bg-[#E0E7FF] max-lg:dark:bg-indigo-900/60 max-lg:dark:text-indigo-50' : 'text-foreground/85 hover:bg-muted'"),
        # Ícono de fidelidad: paleta semántica, azul otra vez (ambos modos)
        ("{ key: 'loyalty', label: 'Tarjetas de fidelidad', icon: IdCard, color: '#6366F1' }",
         "{ key: 'loyalty', label: 'Tarjetas de fidelidad', icon: IdCard, color: '#1565C0' }"),
        # Chips del menú del FAB (aparece en PC y móvil): PC azul, móvil índigo
        ('<span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E0E7FF] dark:bg-indigo-900/60">',
         '<span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#CFE4F7] dark:bg-sky-900/60 max-lg:bg-[#E0E7FF] max-lg:dark:bg-indigo-900/60">'),
        ('<opt.icon className="h-4 w-4 text-[#6366F1] dark:text-indigo-300" />',
         '<opt.icon className="h-4 w-4 text-[#1565C0] dark:text-sky-300 max-lg:text-[#6366F1] max-lg:dark:text-indigo-300" />'),
        # FAB: PC azul (como antes), móvil índigo
        ('className="relative -top-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#6366F1] text-white shadow-xl shadow-indigo-900/30 ring-4 ring-white/70 transition-all hover:bg-[#4F46E5] active:scale-95 dark:ring-black/50"',
         'className="relative -top-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#1565C0] text-white shadow-xl shadow-blue-900/30 ring-4 ring-white/70 transition-all hover:bg-[#0D47A1] active:scale-95 max-lg:bg-[#6366F1] max-lg:hover:bg-[#4F46E5] max-lg:shadow-indigo-900/30 dark:ring-black/50"'),
        ('className="flex h-14 w-14 items-center justify-center rounded-full bg-[#6366F1] text-white shadow-xl shadow-indigo-900/30 ring-4 ring-white/70 transition-all hover:bg-[#4F46E5] active:scale-95 dark:ring-black/50"',
         'className="flex h-14 w-14 items-center justify-center rounded-full bg-[#1565C0] text-white shadow-xl shadow-blue-900/30 ring-4 ring-white/70 transition-all hover:bg-[#0D47A1] active:scale-95 max-lg:bg-[#6366F1] max-lg:hover:bg-[#4F46E5] max-lg:shadow-indigo-900/30 dark:ring-black/50"'),
    ],
    'src/components/calculator.tsx': [
        ("isOp || isEq ? 'bg-[#E0E7FF] text-[#312E81] hover:bg-[#c7d2fe] dark:bg-indigo-900/60 dark:text-indigo-200 dark:hover:bg-indigo-900' : 'bg-muted text-foreground hover:bg-accent'",
         "isOp || isEq ? 'bg-[#CFE4F7] text-[#0D47A1] hover:bg-[#b6d7f2] dark:bg-sky-900/60 dark:text-sky-200 dark:hover:bg-sky-900 max-lg:bg-[#E0E7FF] max-lg:text-[#312E81] max-lg:hover:bg-[#c7d2fe] max-lg:dark:bg-indigo-900/60 max-lg:dark:text-indigo-200 max-lg:dark:hover:bg-indigo-900' : 'bg-muted text-foreground hover:bg-accent'"),
    ],
    'src/components/tx-dialog.tsx': [
        ("recording ? 'bg-red-500 animate-pulse' : 'bg-[#6366F1] hover:bg-[#4F46E5]'",
         "recording ? 'bg-red-500 animate-pulse' : 'bg-[#1565C0] hover:bg-[#0D47A1] max-lg:bg-[#6366F1] max-lg:hover:bg-[#4F46E5]'"),
    ],
    'src/components/bank-connect.tsx': [
        ('text-[#6366F1]', 'text-[#1565C0] max-lg:text-[#6366F1]'),
        ('bg-[#6366F1] text-white hover:bg-[#4F46E5]',
         'bg-[#1565C0] text-white hover:bg-[#0D47A1] max-lg:bg-[#6366F1] max-lg:hover:bg-[#4F46E5]'),
        ('rounded-full bg-[#6366F1] text-white shadow-md',
         'rounded-full bg-[#1565C0] text-white shadow-md max-lg:bg-[#6366F1]'),
    ],
    'src/components/views/accounts.tsx': [
        ('text-sm font-semibold text-[#6366F1] dark:text-indigo-300',
         'text-sm font-semibold text-[#1565C0] dark:text-sky-300 max-lg:text-[#6366F1] max-lg:dark:text-indigo-300'),
    ],
    'src/components/views/lists.tsx': [
        ('bg-[#6366F1] text-white hover:bg-[#4F46E5]',
         'bg-[#1565C0] text-white hover:bg-[#0D47A1] max-lg:bg-[#6366F1] max-lg:hover:bg-[#4F46E5]'),
    ],
    'src/components/views/records.tsx': [
        ('bg-[#6366F1] text-white hover:bg-[#4F46E5]',
         'bg-[#1565C0] text-white hover:bg-[#0D47A1] max-lg:bg-[#6366F1] max-lg:hover:bg-[#4F46E5]'),
    ],
    'src/components/views/rates.tsx': [
        ('bg-[#6366F1] text-white hover:bg-[#4F46E5]',
         'bg-[#1565C0] text-white hover:bg-[#0D47A1] max-lg:bg-[#6366F1] max-lg:hover:bg-[#4F46E5]'),
    ],
    'src/components/views/assistant.tsx': [
        ("m.role === 'user' ? 'rounded-br-sm bg-[#6366F1] text-white' : 'rounded-bl-sm bg-card border'",
         "m.role === 'user' ? 'rounded-br-sm bg-[#1565C0] text-white max-lg:bg-[#6366F1]' : 'rounded-bl-sm bg-card border'"),
        ('className="bg-[#6366F1] text-white hover:bg-[#4F46E5]" aria-label="Enviar"',
         'className="bg-[#1565C0] text-white hover:bg-[#0D47A1] max-lg:bg-[#6366F1] max-lg:hover:bg-[#4F46E5]" aria-label="Enviar"'),
    ],
    # Paleta del selector de colores — restaurada en ambos modos
    'src/components/entity-dialogs.tsx': [
        ("useState('#6366F1')", "useState('#1565C0')"),
        ("setColor(editing?.color ?? '#6366F1')", "setColor(editing?.color ?? '#1565C0')"),
    ],
    'src/components/template-dialog.tsx': [
        ("const COLOR_CHOICES = ['#6366F1',", "const COLOR_CHOICES = ['#1565C0',"),
        ("useState<string>('#6366F1')", "useState<string>('#1565C0')"),
        ("setColor('#6366F1')", "setColor('#1565C0')"),
    ],
    # globals.css: neutros como antes (matiz 240/230); primario y
    # degradados de marca siguen ÍNDIGO (eso sí es "el color" para PC)
    'src/app/globals.css': [
        ('0.968 0.005 280', '0.968 0.005 240'),
        ('0.2 0.01 280', '0.2 0.01 240'),
        ('0.95 0.008 280', '0.95 0.008 240'),
        ('0.3 0.02 280', '0.3 0.02 240'),
        ('0.95 0.005 280', '0.95 0.005 240'),
        ('0.52 0.015 280', '0.52 0.015 240'),
        ('0.93 0.035 280', '0.93 0.035 240'),
        ('0.25 0.02 280', '0.25 0.02 240'),
        ('0.9 0.008 280', '0.9 0.008 240'),
        ('0.88 0.01 280', '0.88 0.01 240'),
        ('0.17 0.015 280', '0.17 0.015 240'),
        ('0.96 0.005 280', '0.96 0.005 240'),
        ('0.22 0.018 280', '0.22 0.018 240'),
        ('0.27 0.02 280', '0.27 0.02 240'),
        ('0.68 0.015 280', '0.68 0.015 240'),
        ('0.3 0.025 280', '0.3 0.025 240'),
        ('0.94 0.03 277', '0.94 0.03 230'),
        ('0.3 0.03 277', '0.3 0.03 230'),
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

# bump de caché PWA
sw = ROOT / 'public/sw.js'
t = sw.read_text(encoding='utf-8')
if 'v11-indigo-claro' in t:
    t = t.replace("'mi-billetera-v11-indigo-claro'", "'mi-billetera-v12-pc-azul-movil-indigo'")
    sw.write_text(t, encoding='utf-8')
    print('ok public/sw.js (cache -> v12)')
print('LISTO')
