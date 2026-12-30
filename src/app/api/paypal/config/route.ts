import { NextResponse } from 'next/server'
import { paypalCreds, paypalConfigurado } from '@/lib/paypal'
import { PRECIOS_PRO, usdDesdeCentavos } from '@/lib/precios'

// GET /api/paypal/config
// Estado de PayPal para la pantalla de pago. SOLO datos públicos:
//  · clientId es público por diseño de PayPal (va en la URL del SDK).
//  · usd son los precios aproximados en dólares, calculados aquí (servidor)
//    con la tasa configurada; PayPal no cobra en soles.
//  · Si no hay credenciales, configured=false y la pantalla muestra el
//    aviso «PayPal se activa al guardar credenciales».
export function GET() {
  const creds = paypalCreds()
  const configured = paypalConfigurado(creds)
  return NextResponse.json({
    configured,
    clientId: configured ? creds.clientId : null,
    entorno: creds.entorno,
    tasa: creds.tasa,
    usd: {
      mensual: usdDesdeCentavos(PRECIOS_PRO.mensual.centavos, creds.tasa),
      anual: usdDesdeCentavos(PRECIOS_PRO.anual.centavos, creds.tasa),
    },
  })
}
