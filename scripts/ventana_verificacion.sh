#!/bin/bash
# R147 - Ventana de servidor vivo con verificacion externa end-to-end.
# El sandbox mata todo proceso al terminar cada llamada de herramienta;
# por eso el servidor corre DENTRO de esta llamada y la llamada se
# mantiene viva ~8.5 min para que el usuario abra la app en esa ventana.
set -u
mkdir -p /tmp/render
cd /home/z/my-project/.next/standalone

setsid env PORT=3000 HOSTNAME=0.0.0.0 nohup node server.js >> dev.log 2>&1 &
sleep 7
echo "=== LOCAL ==="
curl -s -o /dev/null -w "local_http=%{http_code}\n" --max-time 8 http://localhost:3000/

URL="https://preview-chat-6ef50b32-6526-41ae-aeb4-cb9ea8becae2.space-z.ai"
echo "=== EXTERNO (HTTP) ==="
curl -s -o /tmp/vroot.html -w "ext_app=%{http_code}\n" --max-time 25 "$URL/"
rg -o "<title>[^<]+</title>" /tmp/vroot.html | head -1
curl -s --max-time 25 "$URL/sw.js" | rg -o "mi-billetera-v[0-9]+-[a-z-]+" | head -1
curl -s --max-time 25 -o /dev/null -w "ext_api=%{http_code}\n" "$URL/api"

echo "=== EXTERNO (navegador real via agent-browser) ==="
agent-browser open "$URL/" >/dev/null 2>&1
sleep 6
agent-browser screenshot /tmp/render/ventana_app.png >/dev/null 2>&1
T=$(ls -la /tmp/render/ventana_app.png 2>/dev/null | awk '{print $5}')
echo "captura_guardada=${T:-FALLO} bytes"

echo "=== VENTANA VIVA (~7.5 min mas): abre la app AHORA ==="
sleep 455
echo "=== FIN DE VENTANA ==="
curl -s -o /dev/null -w "ultimo_check=%{http_code}\n" --max-time 5 http://localhost:3000/ 2>/dev/null
