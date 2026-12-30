// R146 · Instrumentación de arranque del servidor (Next.js la ejecuta UNA
// VEZ cuando el proceso arranca, antes de atender peticiones).
//
// Misión: vaciar LA COLA PERSISTENTE del panel central de pagos poco
// después de cada arranque. Así, si el proceso se reinició con eventos de
// pago pendientes (el servidor se cayó justo tras un cobro), la copia del
// evento llega al panel SOLA, sin esperar a que llegue un pago nuevo que
// la dispare. Nada se pierde: 3 reintentos + cola + reenvío en cada
// arranque y cada 5 minutos.

export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    try {
      const { programarCola, procesarCola } = await import('@/lib/panel-central')
      // Primer vaciado a los 10 s de arrancar (deja pasar el arranque frío).
      setTimeout(() => {
        void procesarCola().catch(() => {})
      }, 10_000)
      // Y además el temporizador recurrente de siempre (cada 5 minutos).
      programarCola()
    } catch (err) {
      console.error('INSTRUMENTACION_PANEL_ERROR', err)
    }
  }
}
