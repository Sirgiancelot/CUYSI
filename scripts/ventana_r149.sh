#!/bin/bash
# R149 - Ventana de verificacion de la pantalla de pago renovada.
# 1) Arranca bun dev (este entorno no tiene standalone).
# 2) Verifica /api/culqi/config y /api/paypal/config.
# 3) Confirma que la COLA DEL PANEL se vacia con la nueva PANEL_API_KEY.
# 4) Verifica URL externa + version del SW (v104).
# 5) Navegador real (agent-browser): abre la pantalla de pago en
#    escritorio y movil y toma capturas.
# Todo dentro de UNA llamada: el sandbox mata los procesos al terminar.
set -u
mkdir -p /tmp/render
cd /home/z/my-project

echo "=== 1. ARRANQUE (bun dev) ==="
setsid nohup bun run dev >/home/z/my-project/dev-r149.log 2>&1 < /dev/null &
code="000"
for i in $(seq 1 60); do
  code=$(curl -s -o /dev/null -w "%{http_code}" --max-time 5 http://localhost:3000/ 2>/dev/null)
  [ "$code" = "200" ] && break
  sleep 2
done
echo "local_http=$code (intentos=$i)"

echo "=== 2. PASARELAS ==="
echo -n "culqi/config: "; curl -s --max-time 20 http://localhost:3000/api/culqi/config; echo
echo -n "paypal/config: "; curl -s --max-time 20 http://localhost:3000/api/paypal/config; echo

echo "=== 3. COLA DEL PANEL (instrumentacion la vacia a los 10 s del arranque) ==="
sleep 16
grep -a -E "PANEL_CENTRAL_OK|PANEL_CENTRAL_INTENTO|PANEL_CENTRAL_EN_COLA|PANEL_CENTRAL_COLA|PANEL_CENTRAL_SKIP" dev-r149.log | tail -15
echo "(fin de lineas del panel)"

echo "=== 4. EXTERNO ==="
URL="https://preview-chat-6ef50b32-6526-41ae-aeb4-cb9ea8becae2.space-z.ai"
curl -s --max-time 25 "$URL/sw.js" | grep -o -m1 "mi-billetera-v[0-9]*-[a-z-]*" || echo "sw: sin respuesta"
curl -s -o /dev/null -w "ext_app=%{http_code}\n" --max-time 25 "$URL/"

echo "=== 5. NAVEGADOR REAL · ESCRITORIO ==="
agent-browser open "$URL/" >/dev/null 2>&1
sleep 9
agent-browser screenshot /tmp/render/r149_1_app.png >/dev/null 2>&1
agent-browser click "text=Otros" >/dev/null 2>&1
sleep 1.2
agent-browser click "text=Suscripción PRO" >/dev/null 2>&1
sleep 3.5
agent-browser screenshot /tmp/render/r149_2_pago_desktop.png >/dev/null 2>&1
# Scroll DENTRO del dialogo para ver la parte baja (metodos, total, botones)
agent-browser eval "var d=document.querySelector('[role=\"dialog\"]'); if(d){d.scrollTop=700;}" >/dev/null 2>&1
sleep 1
agent-browser screenshot /tmp/render/r149_3_pago_desktop_abajo.png >/dev/null 2>&1

echo "=== 6. NAVEGADOR REAL · MOVIL (390x844) ==="
agent-browser set viewport 390 844 >/dev/null 2>&1
sleep 1.5
agent-browser eval "var d=document.querySelector('[role=\"dialog\"]'); if(d){d.scrollTop=0;}" >/dev/null 2>&1
sleep 1
agent-browser screenshot /tmp/render/r149_4_pago_movil.png >/dev/null 2>&1
agent-browser eval "var d=document.querySelector('[role=\"dialog\"]'); if(d){d.scrollTop=9999;}" >/dev/null 2>&1
sleep 1
agent-browser screenshot /tmp/render/r149_5_pago_movil_abajo.png >/dev/null 2>&1
agent-browser close >/dev/null 2>&1

ls -la /tmp/render/r149_*.png 2>/dev/null | awk '{print $9, $5"B"}'

echo "=== 7. VENTANA VIVA (~3.5 min mas): prueba la app AHORA ==="
sleep 210
echo "=== FIN DE VENTANA ==="
curl -s -o /dev/null -w "ultimo_check=%{http_code}\n" --max-time 5 http://localhost:3000/ 2>/dev/null
