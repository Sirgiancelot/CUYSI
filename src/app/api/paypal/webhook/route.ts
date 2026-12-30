import { NextRequest, NextResponse } from 'next/server'
import { verificarFirmaWebhook, paypalCreds } from '@/lib/paypal'
import { pagoPorTxId, registrarPago } from '@/lib/pagos-registro'
import { enviarAlPanel } from '@/lib/panel-central'
import { solesDesdeUsd } from '@/lib/precios'

// POST /api/paypal/webhook
//
// Aviso (webhook) de PayPal. REGLA DE SEGURIDAD SIN EXCEPCIONES: ningún
// aviso se da por válido sin verificar su FIRMA contra PayPal
// (/v1/notifications/verify-webhook-signature con PAYPAL_WEBHOOK_ID).
// Sin webhook id configurado, se rechaza TODO aviso (400) y se registra.
//
// Eventos aceptados tras la verificación:
//  · PAYMENT.CAPTURE.COMPLETED -> si la captura no estaba registrada aún
//    (p. ej. el navegador se cerró antes de confirmar), se registra y se
//    envía la copia al panel central (method «PayPal», monto en soles con
//    la tasa del servidor). Si ya estaba registrada, no se repite nada.

export async function POST(req: NextRequest) {
  let cuerpo: Record<string, unknown>
  try {
    cuerpo = (await req.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ ok: false, error: 'Cuerpo inválido' }, { status: 400 })
  }

  const headers: Record<string, string> = {}
  req.headers.forEach((v, k) => { headers[k.toLowerCase()] = v })

  const firmaValida = await verificarFirmaWebhook(headers, cuerpo)
  if (!firmaValida) {
    console.error('PAYPAL_WEBHOOK_FIRMA_INVALIDA: aviso rechazado (firma no verificada o PAYPAL_WEBHOOK_ID sin configurar)')
    return NextResponse.json({ ok: false, error: 'Firma del aviso no verificada' }, { status: 400 })
  }

  const tipo = String(cuerpo.event_type ?? '')
  if (tipo !== 'PAYMENT.CAPTURE.COMPLETED') {
    // Otros avisos verificados: aceptados pero sin acción (se registran en log).
    console.log(`PAYPAL_WEBHOOK_OK · ${tipo} · sin acción`)
    return NextResponse.json({ ok: true })
  }

  try {
    const recurso = (cuerpo.resource ?? {}) as Record<string, unknown>
    const captureId = String(recurso.id ?? '')
    if (!captureId) return NextResponse.json({ ok: true })

    const previo = await pagoPorTxId(captureId)
    if (previo) {
      console.log(`PAYPAL_WEBHOOK_OK · captura ${captureId} ya registrada: no se repite`)
      return NextResponse.json({ ok: true, duplicate: true })
    }

    const amountUsd = Number((recurso.amount as { value?: string } | undefined)?.value ?? 0)
    const creds = paypalCreds()
    const amountPen = solesDesdeUsd(Number.isFinite(amountUsd) ? amountUsd : 0, creds.tasa)
    const paidRaw = String(recurso.create_time ?? '') || new Date().toISOString()
    const paidAt = Number.isNaN(Date.parse(paidRaw)) ? new Date().toISOString() : new Date(paidRaw).toISOString()
    // El plan quedó en custom_id al crear la orden (server-side).
    const plan = String(recurso.custom_id ?? '') || 'mensual'

    await registrarPago({
      txId: captureId,
      provider: 'paypal',
      method: 'PayPal',
      plan,
      amount: amountPen,
      currency: 'PEN',
      paidAt,
    })

    const correo = String((recurso.payer as Record<string, unknown> | undefined)?.email_address ?? '')
    void enviarAlPanel({
      txId: captureId,
      status: 'PAID',
      userEmail: correo,
      userName: '',
      plan,
      amount: amountPen,
      currency: 'PEN',
      method: 'PayPal',
      paidAt,
    }).catch(() => {})

    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('PAYPAL_WEBHOOK_ERROR', err)
    // PayPal reintenta si no responde 2xx: mejor responder ok y loguear.
    return NextResponse.json({ ok: true, procesado: false })
  }
}
