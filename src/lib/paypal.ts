import { envFromFile } from '@/lib/pagos-env'
import { usdDesdeCentavos, PRECIOS_PRO } from '@/lib/precios'

// PAYPAL CHECKOUT (R146) — helper SOLO DE SERVIDOR.
//
// Credenciales y configuración, SIEMPRE por variables de entorno (jamás
// escritas en el código; mismas reglas que las llaves de DLocal):
//   PAYPAL_CLIENT_ID        -> de tu cuenta PayPal Business (Apps & Credentials)
//   PAYPAL_CLIENT_SECRET    -> su «secret»
//   PAYPAL_ENV              -> 'sandbox' | 'live'  (default: sandbox)
//   PAYPAL_WEBHOOK_ID       -> id del webhook para verificar la firma de los avisos
//   PAYPAL_USD_PEN_RATE     -> soles por dólar (PayPal NO cobra en soles);
//                              con ese número el servidor convierte a PEN
//                              para el recibo y el panel central.
//
// Todas se leen con envFromFile (mismo mecanismo que DLocal: proces.env +
// respaldo en /home/z/my-project/db/pagos-keys.env, que sobrevive reinicios).
//
// Seguridad:
//  · El monto de CADA orden se calcula en el servidor desde PRECIOS_PRO
//    (src/lib/precios.ts): jamás se acepta un monto desde el navegador.
//  · Los webhooks se aceptan SOLO tras verificar su firma con
//    /v1/notifications/verify-webhook-signature (si PAYPAL_WEBHOOK_ID existe).
//  · El acceso usa OAuth client-credentials con token en caché (nunca llega
//    al navegador: solo el CLIENT ID es público por diseño de PayPal).

export interface PayPalCreds {
  clientId: string
  secret: string
  base: string
  entorno: 'sandbox' | 'live'
  webhookId: string
  tasa: number
}

export function paypalCreds(): PayPalCreds {
  const clientId = envFromFile('PAYPAL_CLIENT_ID').trim()
  const secret = envFromFile('PAYPAL_CLIENT_SECRET').trim()
  const entornoRaw = envFromFile('PAYPAL_ENV').trim().toLowerCase()
  const entorno: 'sandbox' | 'live' = entornoRaw === 'live' ? 'live' : 'sandbox'
  const base = entorno === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com'
  const webhookId = envFromFile('PAYPAL_WEBHOOK_ID').trim()
  const tasaRaw = Number(envFromFile('PAYPAL_USD_PEN_RATE').replace(',', '.'))
  const tasa = Number.isFinite(tasaRaw) && tasaRaw > 0 ? tasaRaw : 3.40
  return { clientId, secret, base, entorno, webhookId, tasa }
}

export function paypalConfigurado(creds?: PayPalCreds): boolean {
  const c = creds ?? paypalCreds()
  return Boolean(c.clientId && c.secret)
}

/** Precio aproximado en USD de un plan (PayPal NO cobra en soles): el cálculo
 *  vive en el servidor con la tasa PAYPAL_USD_PEN_RATE configurada. */
export function paypalUsdDePlan(plan: 'mensual' | 'anual'): string {
  const creds = paypalCreds()
  const precio = plan === 'anual' ? PRECIOS_PRO.anual : PRECIOS_PRO.mensual
  return usdDesdeCentavos(precio.centavos, creds.tasa)
}

/* ------------------------------------------------------------------ */
/* OAuth con caché (el token de PayPal dura horas)                     */
/* ------------------------------------------------------------------ */

let cacheToken: { valor: string; expiraEn: number } | null = null

async function tokenAcceso(creds: PayPalCreds): Promise<string> {
  if (cacheToken && cacheToken.expiraEn > Date.now() + 30_000) return cacheToken.valor
  const basic = Buffer.from(`${creds.clientId}:${creds.secret}`).toString('base64')
  const ctrl = new AbortController()
  const reloj = setTimeout(() => ctrl.abort(), 15_000)
  try {
    const res = await fetch(`${creds.base}/v1/oauth2/token`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basic}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
      signal: ctrl.signal,
    })
    if (!res.ok) {
      // Sin volcar credenciales al log: solo el código.
      console.error('PAYPAL_OAUTH_FAIL', res.status)
      throw new Error('PayPal rechazó el acceso con las credenciales configuradas en el servidor.')
    }
    const json = (await res.json()) as { access_token: string; expires_in: number }
    cacheToken = { valor: json.access_token, expiraEn: Date.now() + (json.expires_in ?? 3600) * 1000 }
    return cacheToken.valor
  } finally {
    clearTimeout(reloj)
  }
}

/* ------------------------------------------------------------------ */
/* Crear orden (monto calculado por el servidor) y capturar            */
/* ------------------------------------------------------------------ */

export interface OrdenCreada {
  id: string
  amountUsd: string
}

export async function crearOrdenPayPal(plan: string, centavos: number, tasa: number, descripcion: string): Promise<OrdenCreada> {
  const creds = paypalCreds()
  if (!paypalConfigurado(creds)) {
    throw new Error('PayPal aún no está configurado en el servidor (falta PAYPAL_CLIENT_ID y PAYPAL_CLIENT_SECRET).')
  }
  const amountUsd = usdDesdeCentavos(centavos, tasa)
  const token = await tokenAcceso(creds)
  const ctrl = new AbortController()
  const reloj = setTimeout(() => ctrl.abort(), 20_000)
  try {
    const res = await fetch(`${creds.base}/v2/checkout/orders`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        intent: 'CAPTURE',
        purchase_units: [
          {
            description: descripcion.slice(0, 127),
            custom_id: plan,
            amount: { currency_code: 'USD', value: amountUsd },
          },
        ],
      }),
      signal: ctrl.signal,
    })
    const json = (await res.json()) as { id?: string; message?: string; details?: { issue?: string }[] }
    if (!res.ok || !json.id) {
      console.error('PAYPAL_ORDER_FAIL', res.status, json.details?.[0]?.issue ?? json.message ?? '')
      throw new Error('No se pudo iniciar la orden de PayPal. Inténtalo de nuevo en unos minutos.')
    }
    return { id: json.id, amountUsd }
  } finally {
    clearTimeout(reloj)
  }
}

export interface CapturaResultado {
  captureId: string
  orderId: string
  estado: string
  amountUsd: number
  correoPagador: string
  paidAt: string
  plan?: string
}

/** Captura una orden aprobada por el usuario. Si PayPal responde que YA
 *  estaba capturada (doble clic / reintento), la consulta y devuelve su
 *  captura existente: jamás se intenta cobrar dos veces. */
export async function capturarOrdenPayPal(orderId: string): Promise<CapturaResultado> {
  const creds = paypalCreds()
  const token = await tokenAcceso(creds)

  const pedir = async (metodo: 'POST' | 'GET'): Promise<{ status: number; json: Record<string, unknown> }> => {
    const ctrl = new AbortController()
    const reloj = setTimeout(() => ctrl.abort(), 25_000)
    try {
      const res = await fetch(`${creds.base}/v2/checkout/orders/${encodeURIComponent(orderId)}${metodo === 'POST' ? '/capture' : ''}`, {
        method: metodo,
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: metodo === 'POST' ? JSON.stringify({}) : undefined,
        signal: ctrl.signal,
      })
      return { status: res.status, json: (await res.json()) as Record<string, unknown> }
    } finally {
      clearTimeout(reloj)
    }
  }

  let { status, json } = await pedir('POST')
  const detalle = (json.details as { issue?: string }[] | undefined)?.[0]?.issue ?? ''
  if (status === 400 && /ORDER_ALREADY_CAPTURED|DUPLICATE/i.test(detalle)) {
    // Ya capturada antes: leer su estado real (idempotencia).
    ({ json } = await pedir('GET'))
    status = 201
  }
  if (status !== 201 && status !== 200) {
    console.error('PAYPAL_CAPTURE_FAIL', status, detalle || JSON.stringify(json).slice(0, 200))
    if (/INSTRUMENT_DECLINED/i.test(detalle)) {
      throw new Error('PayPal rechazó el método de pago elegido. Vuelve a intentar el pago y elige otra tarjeta o medio dentro de PayPal.')
    }
    throw new Error('PayPal no pudo completar el cobro. Revisa tu cuenta de PayPal e inténtalo de nuevo.')
  }

  const estado = String(json.status ?? '')
  const unidades = (json.purchase_units as Record<string, unknown>[] | undefined) ?? []
  const pagos = (unidades[0]?.payments as Record<string, unknown> | undefined) ?? {}
  const capturas = (pagos.captures as Record<string, unknown>[] | undefined) ?? []
  const captura = capturas[0] ?? {}
  const payer = (json.payer as Record<string, unknown> | undefined) ?? {}
  const amountUsd = Number(captura.amount ? (captura.amount as { value?: string }).value ?? 0 : 0)
  const paidRaw = String(captura.create_time ?? '') || new Date().toISOString()
  const paidAt = Number.isNaN(Date.parse(paidRaw)) ? new Date().toISOString() : new Date(paidRaw).toISOString()

  return {
    captureId: String(captura.id ?? orderId),
    orderId,
    estado,
    amountUsd: Number.isFinite(amountUsd) ? amountUsd : 0,
    correoPagador: String(payer.email_address ?? ''),
    paidAt,
    plan: String(unidades[0]?.custom_id ?? ''),
  }
}

/* ------------------------------------------------------------------ */
/* Verificación de la FIRMA de los webhooks                            */
/* ------------------------------------------------------------------ */

/** Verifica la firma de un aviso de PayPal contra PAYPAL_WEBHOOK_ID.
 *  Devuelve true SOLO si PayPal responde SUCCESS. Sin webhook id configurado
 *  devuelve false (no se acepta ningún aviso sin verificación). */
export async function verificarFirmaWebhook(
  headers: Record<string, string>,
  cuerpo: Record<string, unknown>,
): Promise<boolean> {
  const creds = paypalCreds()
  if (!paypalConfigurado(creds) || !creds.webhookId) {
    console.warn('PAYPAL_WEBHOOK_SIN_VERIFICAR: falta PAYPAL_WEBHOOK_ID o credenciales')
    return false
  }
  const token = await tokenAcceso(creds)
  const ctrl = new AbortController()
  const reloj = setTimeout(() => ctrl.abort(), 15_000)
  try {
    const res = await fetch(`${creds.base}/v1/notifications/verify-webhook-signature`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        auth_algo: headers['paypal-auth-algo'] ?? '',
        cert_url: headers['paypal-cert-url'] ?? '',
        transmission_id: headers['paypal-transmission-id'] ?? '',
        transmission_sig: headers['paypal-transmission-sig'] ?? '',
        transmission_time: headers['paypal-transmission-time'] ?? '',
        webhook_id: creds.webhookId,
        webhook_event: cuerpo,
      }),
      signal: ctrl.signal,
    })
    if (!res.ok) return false
    const json = (await res.json()) as { verification_status?: string }
    return json.verification_status === 'SUCCESS'
  } finally {
    clearTimeout(reloj)
  }
}
