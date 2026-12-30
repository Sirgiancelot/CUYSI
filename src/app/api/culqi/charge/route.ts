import { NextRequest, NextResponse } from 'next/server'
import { culqiKeys } from '@/lib/culqi-env'
import { db } from '@/lib/db'
import { enviarAlPanel, soloDígitosFinales, type EstadoPago } from '@/lib/panel-central'
import { pagoPorToken, registrarPago } from '@/lib/pagos-registro'

// Cargo único de Culqi (API v2) para la suscripción PRO de Mi Billetera.
// El FRONTEND solo envía el token del checkout (Culqi.token.id), el plan y
// el correo: el MONTO REAL se decide aquí con constantes del servidor, así
// nadie puede manipular el precio desde el navegador.
//
// Plan mensual  -> S/ 22.00 -> 2200 centavos
// Plan anual    -> S/ 16.00 -> 1600 centavos
//
// POST /api/culqi/charge  { token: "tkn_...", plan: "mensual"|"anual", email }
//
// R143 · COPIA AL PANEL CENTRAL DE PAGOS: cuando Culqi responde (pagado,
// pendiente o rechazado) se envía en SEGUNDO PLANO una copia del evento a
// PANEL_CENTRAL_URL (POST + x-api-key). 3 reintentos + cola persistente:
// un fallo del panel jamás afecta la respuesta del pago al usuario.

const MONTOS: Record<string, number> = {
  mensual: 2200,
  anual: 1600,
}

interface RespCulqi {
  id?: string
  object?: string
  status?: string
  paid?: boolean
  email?: string
  amount?: number
  currency_code?: string
  creation_date?: number
  merchant_message?: string
  user_message?: string
  outcome?: { user_message?: string; merchant_message?: string; type?: string; code?: string }
  source?: {
    object?: string
    type?: string
    card_number?: string
    last_four?: string
    card_last4?: string
    last4?: string
    card_brand?: string
    phone_number?: string
    iin?: { card_brand?: string; card_type?: string }
  }
}

/** R146 · ¿Qué método usó el cliente? El panel central debe recibir
 *  «Tarjeta Visa», «Tarjeta Mastercard», «Tarjeta Amex», «Tarjeta Diners»
 *  o «Yape» según cómo pagó. Culqi marca los cargos de Yape con
 *  source.object = «yape» (y traen teléfono, no tarjeta); los de tarjeta
 *  traen la marca en source.iin.card_brand o source.card_brand. */
function métodoPago(json: RespCulqi): string {
  const src = (json.source ?? {}) as Record<string, unknown>
  const objeto = String(src.object ?? src.type ?? '').toLowerCase()
  if (objeto.includes('yape')) return 'Yape'
  const marca = String(json.source?.iin?.card_brand ?? json.source?.card_brand ?? '').trim()
  if (marca) {
    const normal = marca.toLowerCase()
    if (normal.includes('visa')) return 'Tarjeta Visa'
    if (normal.includes('master')) return 'Tarjeta Mastercard'
    if (normal.includes('amex') || normal.includes('american')) return 'Tarjeta Amex'
    if (normal.includes('diners')) return 'Tarjeta Diners'
    return `Tarjeta ${marca}`
  }
  // Sin marca pero con teléfono y sin datos de tarjeta: fue Yape igualmente.
  if (String(src.phone_number ?? '') !== '') return 'Yape'
  return 'Tarjeta'
}

/** Culqi (estado real: outcome.type / paid / status) -> estado estándar que
 *  entiende el panel central. Los cargos de Culqi NO traen «status» top-level:
 *  traen outcome.type («venta_exitosa», «venta_rechazada», …) y el booleano paid. */
function mapearEstado(json: RespCulqi, cargoOk?: boolean): EstadoPago {
  const tipo = (json.outcome?.type ?? json.status ?? '').toLowerCase()
  if (tipo.includes('exitosa') && tipo.includes('venta')) return 'PAID'
  if (tipo.includes('rechazada') || tipo.includes('fraude')) return 'FAILED'
  if (tipo.includes('cancelada') || tipo.includes('devolucion') || tipo.startsWith('rec.')) return 'REFUNDED'
  if (tipo.includes('pendiente') || tipo.includes('autoriz') && !tipo.includes('desautoriz')) return 'PENDING'
  if (typeof json.paid === 'boolean') return json.paid ? 'PAID' : 'FAILED'
  const s = tipo
  if (s === 'pagado') return 'PAID'
  if (s === 'pendiente') return 'PENDING'
  if (s === 'anulado') return 'REFUNDED'
  if (s === 'rechazado') return 'FAILED'
  return cargoOk ? 'PAID' : 'FAILED'
}

/** Marca de tiempo del pago en ISO. Culqi devuelve creation_date en
 *  MILISEGUNDOS (comprobado en sandbox: 1795957281749); si algún día viniera
 *  en segundos se multiplica. */
function fechaPago(epoch?: number): string {
  if (epoch && epoch > 0) {
    const ms = epoch >= 1_000_000_000_000 ? epoch : epoch * 1000
    const d = new Date(ms)
    if (!Number.isNaN(d.getTime())) return d.toISOString()
  }
  return new Date().toISOString()
}

/** Nombre del cliente tal como está en el perfil de la app (BD del panel). */
async function nombreCliente(): Promise<string> {
  try {
    const claves = await db.setting.findMany({
      where: { key: { in: ['profileName', 'profileLast'] } },
      select: { key: true, value: true },
    })
    const mapa = Object.fromEntries(claves.map((k) => [k.key, k.value]))
    const nombre = (mapa.profileName ?? '').trim()
    const apellido = (mapa.profileLast ?? '').trim()
    const efectivo = nombre === 'Mi Wallet' ? 'Mi Billetera' : nombre
    return [efectivo, apellido].filter(Boolean).join(' ')
  } catch {
    return ''
  }
}

/** Construye y dispara (sin bloquear) la copia del evento hacia el panel. */
function notificarPanel(json: RespCulqi, cargoOk: boolean, plan: string, email: string, montoCentavos: number): void {
  const evento = {
    txId: json.id ?? `culqi-fallido-${Date.now()}`,
    status: mapearEstado(json, cargoOk),
    userEmail: email || json.email || '',
    userName: '',
    plan,
    amount: Math.round(((json.amount ?? montoCentavos) / 100) * 100) / 100,
    currency: json.currency_code ?? 'PEN',
    method: métodoPago(json),
    paidAt: fechaPago(json.creation_date),
  }
  // cardLast4 SOLO si hay tarjeta identificada; jamás se envía un PAN completo
  // (soloDígitosFinales deja únicamente 4 dígitos).
  const ultimos4 = soloDígitosFinales(json.source?.last_four ?? json.source?.card_last4 ?? json.source?.last4 ?? json.source?.card_number)
  const eventoFinal = ultimos4 ? { ...evento, cardLast4: ultimos4 } : evento

  // El nombre se lee de la BD antes de enviar: todo corre en segundo plano.
  void (async () => {
    try {
      eventoFinal.userName = await nombreCliente()
    } catch { /* panel recibe nombre vacío */ }
    await enviarAlPanel(eventoFinal)
  })()
}

export async function POST(req: NextRequest) {
  const { secret } = culqiKeys()
  if (!secret) {
    return NextResponse.json(
      { ok: false, missingSecret: true, error: 'Falta la llave secreta de Culqi (CULQI_SECRET_KEY) en el servidor para confirmar el cobro' },
      { status: 503 },
    )
  }

  let body: { token?: string; plan?: string; email?: string }
  try {
    body = (await req.json()) as typeof body
  } catch {
    return NextResponse.json({ ok: false, error: 'Cuerpo inválido' }, { status: 400 })
  }

  const token = String(body.token ?? '').trim()
  const plan = String(body.plan ?? '')
  const email = String(body.email ?? '').trim()

  const amount = MONTOS[plan]
  if (!amount) {
    return NextResponse.json({ ok: false, error: 'Plan desconocido' }, { status: 400 })
  }
  if (!token || !token.startsWith('tkn_')) {
    return NextResponse.json({ ok: false, error: 'Token de pago inválido' }, { status: 400 })
  }
  if (!email.includes('@') || email.length > 200) {
    return NextResponse.json({ ok: false, error: 'Correo inválido para el recibo' }, { status: 400 })
  }

  // R146 · COBROS DUPLICADOS, jamás: si este MISMO token ya fue cobrado
  // (reintento por timeout de red, doble toque, recarga), se devuelve el
  // recibo original sin tocar a Culqi otra vez.
  const previo = await pagoPorToken(token)
  if (previo) {
    console.log(`CULQI_DUPLICADO_EVITADO · token ya cobrado devuelve recibo ${previo.txId}`)
    return NextResponse.json({
      ok: true,
      chargeId: previo.txId,
      duplicate: true,
      method: previo.method,
      amount: previo.amount,
      paidAt: previo.paidAt,
      plan: previo.plan,
    })
  }

  try {
    const res = await fetch('https://api.culqi.com/v2/charges', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secret}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount,
        currency_code: 'PEN',
        email,
        source_id: token,
        description: plan === 'anual' ? 'Mi Billetera PRO - Plan anual' : 'Mi Billetera PRO - Plan mensual',
        metadata: { app: 'mi-billetera', plan },
      }),
    })
    const json = (await res.json()) as RespCulqi
    if (!res.ok || (json.object !== 'charge' && !json.id)) {
      console.error('CULQI_CHARGE_ERROR', res.status, json.merchant_message ?? json.user_message ?? json)
      const msg = json.outcome?.user_message || json.user_message || json.merchant_message || 'El pago fue rechazado por Culqi'
      // Copia al panel central: pago RECHAZADO (FAILED). El panel debe saber
      // de los intentos rechazados para su resumen de ingresos.
      notificarPanel(json, false, plan, email, amount)
      return NextResponse.json({ ok: false, error: msg }, { status: 402 })
    }
    // Copia al panel central: pago CONFIRMADO por la pasarela (PAID / PENDING).
    notificarPanel(json, true, plan, email, amount)
    // R146 · Registro del pago ya procesado (idempotencia por token) y
    // respuesta ENRIQUECIDA para el recibo en pantalla (fecha, plan, monto,
    // método y número de operación).
    const ultimos4 = soloDígitosFinales(json.source?.last_four ?? json.source?.card_last4 ?? json.source?.last4 ?? json.source?.card_number)
    const paidAt = fechaPago(json.creation_date)
    const method = métodoPago(json)
    await registrarPago({
      txId: json.id ?? `culqi-${Date.now()}`,
      tokenId: token,
      provider: 'culqi',
      method,
      plan,
      amount: Math.round(((json.amount ?? amount) / 100) * 100) / 100,
      currency: json.currency_code ?? 'PEN',
      paidAt,
    })
    return NextResponse.json({ ok: true, chargeId: json.id, method, cardLast4: ultimos4, amount: Math.round(((json.amount ?? amount) / 100) * 100) / 100, paidAt, plan })
  } catch (err) {
    console.error('CULQI_FETCH_ERROR', err)
    // R146 · Sin culpar al internet del usuario: quien falló fue el contacto
    // servidor->Culqi. El token no se marca como usado y el usuario reintenta.
    return NextResponse.json({ ok: false, error: 'No pudimos contactar a Culqi para confirmar tu pago (corte temporal). Tu tarjeta NO fue cobrada: inténtalo de nuevo en unos minutos.' }, { status: 502 })
  }
}
