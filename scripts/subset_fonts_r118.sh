#!/bin/bash
# R118 · Subconjuntado de fuentes: solo latín + extensión + puntuación +
# moneda + flechas (la app es 100% español). Reduce Carlito (628/682 KB)
# y Nunito variable (277 KB) a un tamaño mínimo sin perder ningún glifo
# usado por la interfaz (ñ á é í ó ú ¿ ¡ ° – — … • → € $ « »).
set -e
cd /home/z/my-project
UNI="U+0020-024F,U+2000-206F,U+20A0-20BF,U+2190-2193"
mkdir -p /tmp/fonts-sub
for F in Carlito-Regular Carlito-Bold Nunito-Variable; do
  SRC="src/app/fonts/$F.ttf"
  OUT="/tmp/fonts-sub/$F.ttf"
  ORIG=$(stat -c%s "$SRC")
  python3 -m fontTools.subset "$SRC" \
    --unicodes="$UNI" \
    --layout-features='*' \
    --output-file="$OUT" >/dev/null 2>&1
  NEW=$(stat -c%s "$OUT")
  echo "$F: $ORIG -> $NEW bytes"
done
# Verificación: los glifos críticos siguen presentes y Nunito sigue variable
python3 - <<'EOF'
from fontTools.ttLib import TTFont
ok = True
for f in ['/tmp/fonts-sub/Carlito-Regular.ttf','/tmp/fonts-sub/Carlito-Bold.ttf','/tmp/fonts-sub/Nunito-Variable.ttf']:
    ft = TTFont(f)
    cmap = ft.getBestCmap()
    missing = [c for c in 'ñáéíóú¿¡°–—…•→€$«»ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789' if ord(c[0]) not in cmap]
    axes = [(a.axisTag, a.minValue, a.maxValue) for a in ft['fvar'].axes] if 'fvar' in ft else None
    print(f, 'faltantes:', missing or 'ninguno', 'axes:', axes)
    if missing: ok = False
raise SystemExit(0 if ok else 1)
EOF
echo "SUBSET_OK"
