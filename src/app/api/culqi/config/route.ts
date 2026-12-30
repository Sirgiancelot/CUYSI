import { NextResponse } from 'next/server'
import { culqiKeys, envFromFile } from '@/lib/culqi-env'

// Estado de la pasarela Culqi para el cliente. La llave pública se lee del
// servidor en tiempo de ejecución (así basta reiniciar tras cambiar .env,
// sin reconstruir la app). culqiKeys() además recupera las llaves directo
// del archivo .env si el proceso no las trajo en el entorno.
export function GET() {
  const { publicKey, secret } = culqiKeys()
  return NextResponse.json({
    // Configuración completa: checkout Y cobro funcionan de extremo a extremo.
    configured: Boolean(publicKey && secret),
    publicKey: publicKey || null,
    // Solo llave pública: el checkout de Culqi abre y crea el token, pero el
    // cobro final requiere la llave secreta en el servidor.
    publicOnly: Boolean(publicKey && !secret),
    // R144 · MODO PRUEBAS de Culqi (llaves sk_test_ / pk_test_): los cobros
    // NO son dinero real, así que la app permite REINICIAR la suscripción
    // desde la ventana PRO para volver a probar el pago y la copia al panel
    // central tantas veces como se quiera. Con llaves reales (sk_live_) esto
    // viene en false y el reinicio no se ofrece.
    testMode: Boolean(
      (publicKey ?? '').startsWith('pk_test') || (secret ?? '').startsWith('sk_test'),
    ),
    // R145 · MODO EDICIÓN del dueño de la app: el botón «Reiniciar suscripción»
    // y todos los accesos de «modo de prueba» SOLO existen si el servidor tiene
    // PRO_RESET_MODE=true en su .env / db/culqi-keys.env. En la app publicada
    // para el cliente final esta variable NO existe -> NADA de esto se muestra
    // jamás (ni reinicio al gratuito, ni modos de prueba, ni avisos de llaves
    // de prueba). Es un interruptor del dueño, nunca del cliente.
    resetEnabled: ['true', '1', 'si', 'yes'].includes(envFromFile('PRO_RESET_MODE').toLowerCase()),
  })
}
