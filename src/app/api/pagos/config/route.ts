import { NextResponse } from 'next/server'
import { envFromFile } from '@/lib/pagos-env'
import { paypalConfigurado, paypalCreds, paypalUsdDePlan } from '@/lib/paypal'

// ESTADO DE LAS PASARELAS PARA EL CLIENTE (R156 — sustituye a /api/culqi/config).
//
// Esta app cobra SOLO con DLocal (tarjeta, Yape, PagoEfectivo) y PayPal aparte.
// El cliente solo recibe lo PÚBLICO: si las pasarelas están configuradas, el
// CLIENT ID de PayPal (público por diseño) y los precios en USD para PayPal.
// Las llaves SECRETAS (DLocal x_login/x_trans_key/secret, PayPal secret,
// webhook id) NUNCA salen del servidor.
//
// R145 · MODO EDICIÓN del dueño: resetEnabled SOLO si PRO_RESET_MODE=true
// en db/pagos-keys.env (o .env). En la app publicada esta variable no existe
// y NADA de los modos de prueba se muestra jamás.

export async function GET() {
  // DLocal: configurada cuando existen los TRES datos (x_login, x_trans_key,
  // secret). testMode según DLOCAL_ENV (default sandbox mientras se integra).
  const login = envFromFile('DLOCAL_X_LOGIN')
  const transKey = envFromFile('DLOCAL_X_TRANS_KEY')
  const secret = envFromFile('DLOCAL_SECRET_KEY')
  const entornoRaw = envFromFile('DLOCAL_ENV').trim().toLowerCase()
  const entorno = entornoRaw === 'production' ? 'production' : 'sandbox'

  // PayPal: estado + CLIENT ID público + precios en USD (PayPal no cobra en soles).
  const pp = paypalCreds()
  const paypal = {
    configured: paypalConfigurado(pp),
    clientId: pp.clientId,
    entorno: pp.entorno,
    usd: {
      mensual: paypalUsdDePlan('mensual'),
      anual: paypalUsdDePlan('anual'),
    },
  }

  return NextResponse.json({
    dlocal: {
      configured: Boolean(login && transKey && secret),
      publicOnly: Boolean(login && transKey && !secret),
      entorno,
    },
    paypal,
    // R145/R156 · interruptor de modo edición (dueño), ver comentario arriba.
    resetEnabled: ['true', '1', 'si', 'yes'].includes(envFromFile('PRO_RESET_MODE').toLowerCase()),
  })
}
