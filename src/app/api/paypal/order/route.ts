import { NextRequest, NextResponse } from 'next/server'
import { paypalCreds, paypalConfigurado, crearOrdenPayPal } from '@/lib/paypal'
import { centavosDePlan } from '@/lib/precios'

// POST /api/paypal/order  { plan: "mensual" | "anual" }
//
// Crea la orden de PayPal para el plan elegido. SEGURIDAD (obligatorio):
// el monto NUNCA llega del navegador — se calcula aquí desde
// PRECIOS_PRO (fuente única de precios) convertido a USD con la tasa del
// servidor, porque PayPal no cobra en soles.

export async function POST(req: NextRequest) {
  let body: { plan?: string }
  try {
    body = (await req.json()) as typeof body
  } catch {
    return NextResponse.json({ ok: false, error: 'Cuerpo inválido' }, { status: 400 })
  }

  const plan = String(body.plan ?? '')
  const centavos = centavosDePlan(plan)
  if (!centavos) {
    return NextResponse.json({ ok: false, error: 'Plan desconocido' }, { status: 400 })
  }

  const creds = paypalCreds()
  if (!paypalConfigurado(creds)) {
    return NextResponse.json(
      { ok: false, error: 'PayPal aún no está activado en el servidor: faltan las credenciales PAYPAL_CLIENT_ID y PAYPAL_CLIENT_SECRET.' },
      { status: 503 },
    )
  }

  try {
    const orden = await crearOrdenPayPal(
      plan,
      centavos,
      creds.tasa,
      plan === 'anual' ? 'Mi Billetera PRO - Plan anual' : 'Mi Billetera PRO - Plan mensual',
    )
    return NextResponse.json({ ok: true, orderId: orden.id, amountUsd: orden.amountUsd })
  } catch (err) {
    console.error('PAYPAL_ORDER_ERROR', err)
    const msg = err instanceof Error ? err.message : 'No se pudo iniciar el pago con PayPal. Inténtalo de nuevo en unos minutos.'
    return NextResponse.json({ ok: false, error: msg }, { status: 502 })
  }
}
