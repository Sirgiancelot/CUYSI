import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { restoreBackupPayload } from '@/lib/cloud'

// GET  /api/backup          -> respaldo completo en JSON (todas las tablas)
//                             ?photos=0 excluye las fotos de recibos (más liviano)
// POST /api/backup          -> restaurar un respaldo (borra y repuebla)
// El formato es el MISMO que usa el respaldo en la nube de la cuenta de Google
// (lib/cloud.ts), así archivo y nube son intercambiables.

type Row = Record<string, unknown>

export async function GET(req: NextRequest) {
  try {
    const withPhotos = req.nextUrl.searchParams.get('photos') !== '0'
    const out: Record<string, Row[]> = {}
    out.account = await db.account.findMany({ orderBy: { order: 'asc' } })
    out.category = await db.category.findMany({ orderBy: { createdAt: 'asc' } })
    out.transaction = await db.transaction.findMany({
      orderBy: { date: 'desc' },
      ...(withPhotos ? {} : {
        select: { id: true, kind: true, amount: true, currency: true, factor: true, amountBase: true, toAmount: true, toCurrency: true, accountId: true, toAccountId: true, categoryId: true, tagIds: true, date: true, note: true, merchant: true, paymentMethod: true, place: true, lat: true, lng: true, hasPhoto: true, source: true, plannedId: true, createdAt: true },
      }),
    })
    out.goal = await db.goal.findMany()
    out.goalContribution = await db.goalContribution.findMany()
    out.debt = await db.debt.findMany()
    out.debtPayment = await db.debtPayment.findMany()
    out.investment = await db.investment.findMany()
    out.budget = await db.budget.findMany()
    out.planned = await db.planned.findMany()
    out.rate = await db.rate.findMany()
    out.member = await db.member.findMany()
    out.sharedList = await db.sharedList.findMany()
    out.sharedItem = await db.sharedItem.findMany()
    out.template = await db.template.findMany()
    out.shoppingList = await db.shoppingList.findMany()
    out.shoppingItem = await db.shoppingItem.findMany()
    out.loyaltyCard = await db.loyaltyCard.findMany()
    out.warranty = await db.warranty.findMany()
    out.tag = await db.tag.findMany()
    out.rule = await db.rule.findMany()
    out.savedFilter = await db.savedFilter.findMany()
    const settingRows = await db.setting.findMany()
    const settings: Record<string, string> = {}
    for (const s of settingRows) {
      if (s.key === 'google_user_email' || s.key === 'cloud_auto_at') continue
      settings[s.key] = s.value
    }
    return NextResponse.json({ app: 'mi-wallet', version: 2, exportedAt: new Date().toISOString(), settings, ...out })
  } catch (err) {
    console.error('BACKUP_GET_ERROR', err)
    return NextResponse.json({ error: 'No se pudo generar el respaldo' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>
    const { counts } = await restoreBackupPayload(body)
    return NextResponse.json({ ok: true, counts })
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'No se pudo restaurar el respaldo'
    console.error('BACKUP_RESTORE_ERROR', err)
    return NextResponse.json({ error: msg.includes('Mi Billetera') || msg.includes('inválido') ? msg : 'No se pudo restaurar el respaldo' }, { status: 400 })
  }
}
