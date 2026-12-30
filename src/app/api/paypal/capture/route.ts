import { NextRequest, NextResponse } from 'next/server'
import { paypalCreds, capturarOrdenPayPal } from '@/lib/paypal'
import { pagoPorTxId, registrarPago } from '@/lib/pagos-registro'
import { enviarAlPanel } from '@/lib/panel-central'
import { solesDesdeUsd } from '@/lib/precios'

// POST /api/paypal/capture  { orderId, plan }
//
// Captura la orden que el usuario aprobó en los botones oficiales de PayPal.
//  · IDEMPOTENCIA: si esa orden ya fue capturada y registrada, se devuelve
//    el recibo original sin volver a capturar (cero cobros duplicados).
//  · El monto en SOLES que se reporta al panel central se calcula en el
//    servidor con PAYPAL_USD_PEN_RATE sobre el monto USD que PayPal capturó.
//  · La respuesta del cobro viene directo de la API de PayPal vía HTTPS con
//    la llave secreta: el navegador jamás confirma un pago por su cuenta.

export async function POST(req: NextRequest) {
  let body: { orderId?: string; plan?: string }
  try {
    body = (await req.json()) as typeof body
  } catch {
    return NextResponse.json({ ok: false, error: 'Cuerpo inválido' }, { status: 400 })
  }

  const orderId = String(body.orderId ?? '').trim()
  const plan = String(body.plan ?? '')
  if (!orderId || orderId.length > 40 || !/^[\w-]+$/.test(orderId)) {
    return NextResponse.json({ ok: false, error: 'Orden de PayPal inválida' }, { status: 400 })
  }
  if (!['mensual', 'anual'].includes(plan)) {
    return NextResponse.json({ ok: false, error: 'Plan desconocido' }, { status: 400 })
  }

  // Ya capturada y registrada antes (reintento / doble aprobación): recibo original.
  const previo = await pagoPorTxId(orderId)
  if (previo) {
    console.log(`PAYPAL_DUPLICADO_EVITADO · orden ${orderId} ya procesada devuelve recibo ${previo.txId}`)
    return NextResponse.json({
      ok: true,
      duplicate: true,
      captureId: previo.txId,
      amountUsd: 0,
      amountPen: previo.amount,
      paidAt: previo.paidAt,
      plan: previo.plan,
      method: 'PayPal',
    })
  }

  try {
    const cap = await capturarOrdenPayPal(orderId)
    const creds = paypalCreds()
    const amountPen = solesDesdeUsd(cap.amountUsd, creds.tasa)
    const paidAt = cap.paidAt
    const captureId = cap.captureId

    // Si PayPal devolvió la orden ya capturada con otra captureId, el
    // registro por orderId evita duplicados igualmente.
    const previaCapture = await pagoPorTxId(captureId)
    if (!previaCapture) {
      await registrarPago({
        txId: captureId,
        provider: 'paypal',
        method: 'PayPal',
        plan,
        amount: amountPen,
        currency: 'PEN',
        paidAt,
      })
      // Copia al panel central: method «PayPal» y monto convertido a soles.
      void enviarAlPanel({
        txId: captureId,
        status: cap.estado === 'COMPLETED' ? 'PAID' : 'PENDING',
        userEmail: cap.correoPagador,
        userName: '',
        plan,
        amount: amountPen,
        currency: 'PEN',
        method: 'PayPal',
        paidAt,
      }).catch(() => {})
    }

    return NextResponse.json({
      ok: true,
      captureId,
      amountUsd: cap.amountUsd,
      amountPen,
      payerEmail: cap.correoPagador,
      paidAt,
      plan,
      method: 'PayPal',
    })
  } catch (err) {
    console.error('PAYPAL_CAPTURE_ERROR', err)
    const msg = err instanceof Error ? err.message : 'PayPal no pudo completar el cobro. Inténtalo de nuevo en unos minutos.'
    return NextResponse.json({ ok: false, error: msg }, { status: 402 })
  }
}
