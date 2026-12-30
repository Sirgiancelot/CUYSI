#!/bin/bash
# R149b - Ventana de verificacion v2.
#  · MATA el servidor viejo (tiene la PANEL_API_KEY antigua cacheada) y
#    arranca uno nuevo: la instrumentacion vacia la cola a los 10 s con la
#    llave NUEVA y los 3 eventos atascados deben entregarse al panel.
#  · Navegador real: abre la pantalla de pago con clics JS evaluados
#    (diagnostico visible) en escritorio y movil.
set -u
mkdir -p /tmp/render
cd /home/z/my-project

echo "=== 0. MATAR SERVIDOR VIEJO ==="
pkill -f "next dev" 2>/dev/null; pkill -f "bun run dev" 2>/dev/null
sleep 3
for i in $(seq 1 15); do
  pgrep -f "next-server" >/dev/null 2>&1 || break
  sleep 1
done
echo "puerto libre: $(curl -s -o /dev/null -w '%{http_code}' --max-time 3 http://localhost:3000/ 2>/dev/null || echo 'sin respuesta (bien)')"

echo "=== 1. ARRANQUE LIMPIO (bun dev, log propio) ==="
setsid nohup bun run dev >/home/z/my-project/dev-r149b.log 2>&1 < /dev/null &
code="000"
for i in $(seq 1 60); do
  code=$(curl -s -o /dev/null -w "%{http_code}" --max-time 5 http://localhost:3000/ 2>/dev/null)
  [ "$code" = "200" ] && break
  sleep 2
done
echo "local_http=$code (intentos=$i)"

echo "=== 2. COLA DEL PANEL (a los 10 s del arranque usa la llave NUEVA) ==="
sleep 18
grep -a -E "PANEL_CENTRAL_OK|PANEL_CENTRAL_INTENTO|PANEL_CENTRAL_EN_COLA|PANEL_CENTRAL_COLA|PANEL_CENTRAL_SKIP" dev-r149b.log | tail -12
echo "(fin de lineas del panel)"

echo "=== 3. PASARELAS ==="
echo -n "culqi/config: "; curl -s --max-time 20 http://localhost:3000/api/culqi/config; echo
echo -n "paypal/config: "; curl -s --max-time 20 http://localhost:3000/api/paypal/config; echo

echo "=== 4. NAVEGADOR REAL · ESCRITORIO ==="
URL="https://preview-chat-6ef50b32-6526-41ae-aeb4-cb9ea8becae2.space-z.ai"
agent-browser open "$URL/" >/dev/null 2>&1
sleep 9
agent-browser screenshot /tmp/render/r149_1_app.png >/dev/null 2>&1
# Abrir "Otros" y "Suscripción PRO" con clic JS evaluado (mas fiable que text=)
agent-browser eval "var b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim().startsWith('Otros')); if(b){b.click();} 'otros:'+(!!b)" 2>&1 | tail -1
sleep 1.5
agent-browser eval "var b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='Suscripción PRO'); if(b){b.click();} 'pro:'+(!!b)" 2>&1 | tail -1
sleep 4
agent-browser eval "'dialogo:'+!!document.querySelector('[role=\"dialog\"]')" 2>&1 | tail -1
agent-browser screenshot /tmp/render/r149_2_pago_desktop.png >/dev/null 2>&1
agent-browser eval "var d=document.querySelector('[role=\"dialog\"]'); if(d){d.scrollTop=700;} 'scrolled'" >/dev/null 2>&1
sleep 1
agent-browser screenshot /tmp/render/r149_3_pago_desktop_abajo.png >/dev/null 2>&1

echo "=== 5. NAVEGADOR REAL · MOVIL (390x844) ==="
agent-browser set viewport 390 844 >/dev/null 2>&1
sleep 2
agent-browser eval "var d=document.querySelector('[role=\"dialog\"]'); if(d){d.scrollTop=0;} 'top'" >/dev/null 2>&1
sleep 1
agent-browser screenshot /tmp/render/r149_4_pago_movil.png >/dev/null 2>&1
agent-browser eval "var d=document.querySelector('[role=\"dialog\"]'); if(d){d.scrollTop=9999;} 'bottom'" >/dev/null 2>&1
sleep 1
agent-browser screenshot /tmp/render/r149_5_pago_movil_abajo.png >/dev/null 2>&1
agent-browser close >/dev/null 2>&1

ls -la /tmp/render/r149_*.png 2>/dev/null | awk '{print $9, $5"B"}'

echo "=== 6. VENTANA VIVA (~3 min mas): prueba la app AHORA ==="
sleep 180
echo "=== FIN DE VENTANA ==="
curl -s -o /dev/null -w "ultimo_check=%{http_code}\n" --max-time 5 http://localhost:3000/ 2>/dev/null
