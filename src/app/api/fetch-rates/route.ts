import { NextResponse } from 'next/server'
import { db } from '@/lib/db'

// GET /api/fetch-rates -> actualiza las tasas de cambio con el servicio público
// open.er-api.com (base = moneda base del usuario). Si falla, la edición manual sigue disponible.
export async function GET() {
  try {
    const baseSetting = await db.setting.findUnique({ where: { key: 'baseCurrency' } })
    const base = baseSetting?.value || 'PEN'
    const res = await fetch(`https://open.er-api.com/v6/latest/${base}`, { cache: 'no-store' })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = await res.json()
    if (data.result !== 'success' || !data.rates) throw new Error('Respuesta inválida del servicio')
    const current = await db.rate.findMany()
    let updated = 0
    for (const r of current) {
      const newRate = data.rates[r.code]
      if (typeof newRate === 'number' && newRate > 0) {
        await db.rate.update({ where: { code: r.code }, data: { rate: newRate } })
        updated++
      }
    }
    return NextResponse.json({ ok: true, updated, base, date: data.time_last_update_utc ?? null })
  } catch (err) {
    console.error('RATES_ERROR', err)
    return NextResponse.json({ ok: false, error: 'No se pudo actualizar en línea. Puedes editar las tasas manualmente.' }, { status: 502 })
  }
}
