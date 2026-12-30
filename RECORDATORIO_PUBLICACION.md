# RECORDATORIO PERMANENTE · ANTES DE PUBLICAR LA APP (R145/R156)

> Compromiso con giancarlo: **SIEMPRE** que hablemos de terminar la app,
> publicarla o entregarla al cliente, debo recordar esta lista.
> El usuario da la orden explícita cuando llega el momento; YO ejecuto entonces.

## Estado actual (2026-12-19, tras R156)
- La instancia de pruebas tiene el flag `PRO_RESET_MODE=true` ACTIVO
  (en `/home/z/my-project/db/pagos-keys.env`, línea `PRO_RESET_MODE=true`).
- Gracias a ese flag se ven en la ventana PRO: «Reiniciar suscripción (modo
  de prueba DLocal)», «Salir del modo de prueba», «Activar modo de prueba» y
  los avisos de pasarela sin configurar. Esas pantallas SOLO existen para
  poder repetir pruebas de pago sin cobrar dinero real.
- La pasarela desde R156 es DLOCAL (tarjeta, Yape, PagoEfectivo) + PayPal
  aparte. Culqi se ELIMINÓ por completo del proyecto.

## AL PUBLICAR (cuando giancarlo dé la orden) — checklist
1. **Quitar la línea `PRO_RESET_MODE=true`** de `/home/z/my-project/db/pagos-keys.env`.
   (Es «esa línea» que hay que quitar al publicar.)
2. **Reiniciar el servidor** (el lector del .env cachea: sin reinicio no aplica):
   `pkill -f "next dev"; pkill -f "bun run dev"` → arrancar de nuevo con
   `cd /home/z/my-project && setsid nohup bun run dev >/dev/null 2>&1 < /dev/null &`.
3. **Cambiar DLocal de SANDBOX a PRODUCCIÓN**: en `db/pagos-keys.env` poner
   las llaves reales (`DLOCAL_X_LOGIN`, `DLOCAL_X_TRANS_KEY`, `DLOCAL_SECRET_KEY`
   de producción) y `DLOCAL_ENV=production`. Igual para PayPal:
   `PAYPAL_ENV=live` con las credenciales live.
4. Verificar en `GET /api/pagos/config` que devuelva:
   `resetEnabled: false` y `dlocal.entorno: "production"` → el cliente final
   NO ve ningún botón de reinicio, modo de prueba o aviso de llaves. Es un
   candado del servidor, no del cliente: aunque manipule el navegador no
   puede activarlo.

## Si hay que volver a probar pagos después de publicar
- Volver a añadir `PRO_RESET_MODE=true` al archivo, reiniciar y (si aplica)
  volver a `DLOCAL_ENV=sandbox`. Confirmar que el cliente no esté usando la
  app en ese momento.

## Por qué es seguro
- El botón de reinicio jamás se renderiza sin el flag: la UI depende de
  `resetEnabled` que viene del servidor (`/api/pagos/config`), y ese solo es
  true si la línea existe en el .env del servidor.
- Verificado en navegador (R145): con el flag activo el botón aparece y
  funciona (reinicio en 2 pasos); el flujo de pago completo funciona por la
  UI real y el panel central recibe la copia del evento.
