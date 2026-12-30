import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { maybeAutoCloudBackup } from '@/lib/cloud'

// CRUD genérico para todas las entidades de la app.
// GET    /api/[resource]          -> lista
// POST   /api/[resource]          -> crear (body = payload)
// PUT    /api/[resource]          -> actualizar (body incluye id; settings usa key)
// DELETE /api/[resource]?id=...   -> eliminar
// Tras cada cambio de datos se lanza el AUTO-RESPALDO en la nube (si hay sesión
// de Google activa y pasaron ≥60 s desde el último, ver lib/cloud.ts).

 
type AnyDelegate = {
  findMany: (args?: any) => Promise<any[]>
  create: (args: { data: any }) => Promise<any>
  update: (args: { where: any; data: any }) => Promise<any>
  delete: (args: { where: any }) => Promise<any>
}

const MODELS: Record<string, { delegate: string; idKey?: string }> = {
  accounts: { delegate: 'account' },
  categories: { delegate: 'category' },
  transactions: { delegate: 'transaction' },
  goals: { delegate: 'goal' },
  contributions: { delegate: 'goalContribution' },
  debts: { delegate: 'debt' },
  debtPayments: { delegate: 'debtPayment' },
  investments: { delegate: 'investment' },
  budgets: { delegate: 'budget' },
  planned: { delegate: 'planned' },
  rates: { delegate: 'rate' },
  members: { delegate: 'member' },
  sharedLists: { delegate: 'sharedList' },
  sharedItems: { delegate: 'sharedItem' },
  templates: { delegate: 'template' },
  shoppingLists: { delegate: 'shoppingList' },
  shoppingItems: { delegate: 'shoppingItem' },
  loyaltyCards: { delegate: 'loyaltyCard' },
  warranties: { delegate: 'warranty' },
  tags: { delegate: 'tag' },
  rules: { delegate: 'rule' },
  savedFilters: { delegate: 'savedFilter' },
  settings: { delegate: 'setting', idKey: 'key' },
}

function getDelegate(resource: string): AnyDelegate | null {
  const def = MODELS[resource]
  if (!def) return null
  return (db as unknown as Record<string, AnyDelegate>)[def.delegate]
}

// R136 · MODO GRATUITO: las entidades de «Ahorro y deudas», «Organización»
// y «Familia y ayuda» SOLO se escriben con la suscripción PRO vigente. Se
// puede seguir leyendo (GET), pero crear/editar/borrar responde 403 con
// código pro_required mientras no haya un proExpiresAt futuro en ajustes.
const PRO_GATED_RESOURCES = new Set([
  'goals', 'contributions', 'debts', 'debtPayments', 'budgets', 'planned',
  'shoppingLists', 'shoppingItems', 'warranties', 'loyaltyCards',
  'members', 'sharedLists', 'sharedItems',
])

async function proActivo(): Promise<boolean> {
  try {
    const row = await db.setting.findUnique({ where: { key: 'proExpiresAt' } })
    const t = row?.value ? Date.parse(row.value) : NaN
    return Number.isFinite(t) && t > Date.now()
  } catch {
    return false
  }
}

async function rechazarSiProBloqueado(resource: string): Promise<NextResponse | null> {
  if (!PRO_GATED_RESOURCES.has(resource)) return null
  if (await proActivo()) return null
  return NextResponse.json(
    { error: 'Esta sección es PRO: en el modo gratuito solo se puede ver y leer.', code: 'pro_required' },
    { status: 403 },
  )
}

const NO_PHOTO_SELECT = { id: true, kind: true, amount: true, currency: true, factor: true, amountBase: true, toAmount: true, toCurrency: true, accountId: true, toAccountId: true, categoryId: true, tagIds: true, date: true, note: true, merchant: true, paymentMethod: true, place: true, lat: true, lng: true, hasPhoto: true, source: true, plannedId: true, createdAt: true }

/**
 * Motor de reglas automáticas: asigna categoría según palabras clave del
 * concepto o la nota (como "Reglas automáticas" de la app de referencia).
 * Se aplica al crear y al actualizar si el movimiento quedó sin categoría.
 */
async function applyAutoRules(resource: string, data: any, isUpdate: boolean, existingId?: string): Promise<any> {
  if (resource !== 'transactions') return data
  if (data.kind === 'transfer') return data
  if (isUpdate) {
    // si el usuario eligió categoría en la edición, no se toca
    if (data.categoryId !== undefined && data.categoryId !== null && data.categoryId !== '') return data
    // si el movimiento ya tenía categoría guardada, tampoco
    const existing = existingId ? await db.transaction.findUnique({ where: { id: existingId }, select: { categoryId: true } }) : null
    if (existing?.categoryId) return data
  } else if (data.categoryId != null && data.categoryId !== '') {
    return data
  }
  const rules = await db.rule.findMany({ where: { active: true } })
  if (rules.length === 0) return data
  const merchant = String(data.merchant ?? '').toLowerCase()
  const note = String(data.note ?? '').toLowerCase()
  const kind = String(data.kind ?? 'expense')
  for (const r of rules) {
    if (r.kind !== 'any' && r.kind !== kind) continue
    const kw = r.keyword.toLowerCase().trim()
    if (!kw) continue
    const hit = r.field === 'merchant' ? merchant.includes(kw) : r.field === 'note' ? note.includes(kw) : merchant.includes(kw) || note.includes(kw)
    if (hit) {
      data.categoryId = r.categoryId
      await db.rule.update({ where: { id: r.id }, data: { timesApplied: { increment: 1 } } })
      break
    }
  }
  return data
}

function sanitize(resource: string, data: any): any {
  const d = { ...data }
  // hasPhoto se deriva automáticamente
  if (resource === 'transactions') {
    if (d.photo !== undefined) {
      d.hasPhoto = !!d.photo
    }
    if (d.amountBase === undefined && d.amount !== undefined) {
      d.amountBase = d.currency === 'PEN' ? Number(d.amount) : Number(d.amount) * Number(d.factor ?? 1)
    }
    delete d.__client
  }
  // campos numéricos
  for (const k of ['amount', 'initialBalance', 'factor', 'amountBase', 'toAmount', 'target', 'principal', 'interestRate', 'quantity', 'buyPrice', 'currentPrice', 'rate', 'remindDays', 'installments', 'paymentDay', 'order', 'timesUsed', 'creditLimit', 'minBalance', 'maxBalance', 'qty', 'unitPrice', 'durationMonths', 'price', 'lat', 'lng']) {
    if (d[k] !== undefined && d[k] !== null && d[k] !== '') d[k] = Number(d[k])
  }
  return d
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ resource: string }> }) {
  const { resource } = await params
  const delegate = getDelegate(resource)
  if (!delegate) return NextResponse.json({ error: 'Recurso desconocido' }, { status: 404 })
  const where = resource === 'transactions' ? {} : undefined
  const rows = await delegate.findMany(where ? { where, select: NO_PHOTO_SELECT } : undefined)
  return NextResponse.json({ items: rows })
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ resource: string }> }) {
  const { resource } = await params
  const delegate = getDelegate(resource)
  if (!delegate) return NextResponse.json({ error: 'Recurso desconocido' }, { status: 404 })
  const bloqueo = await rechazarSiProBloqueado(resource)
  if (bloqueo) return bloqueo
  try {
    const body = await req.json()
    const payload = await applyAutoRules(resource, sanitize(resource, body), false)
    const created = await delegate.create({ data: payload })
    void maybeAutoCloudBackup()
    return NextResponse.json({ item: created })
  } catch (err) {
    console.error('CREATE_ERROR', resource, err)
    return NextResponse.json({ error: 'No se pudo crear el registro' }, { status: 400 })
  }
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ resource: string }> }) {
  const { resource } = await params
  const delegate = getDelegate(resource)
  const def = MODELS[resource]
  if (!delegate || !def) return NextResponse.json({ error: 'Recurso desconocido' }, { status: 404 })
  // Los ajustes (settings) siempre se pueden escribir: allí vive el estado
  // de la propia suscripción PRO.
  const bloqueo = resource === 'settings' ? null : await rechazarSiProBloqueado(resource)
  if (bloqueo) return bloqueo
  try {
    const body = await req.json()
    if (resource === 'settings') {
      const { key, value } = body
      const settingDb = (db as unknown as { setting: { findUnique: (a: any) => Promise<any>; update: (a: any) => Promise<any>; create: (a: any) => Promise<any> } }).setting
      const existing = await settingDb.findUnique({ where: { key } })
      const saved = existing
        ? await settingDb.update({ where: { key }, data: { value } })
        : await settingDb.create({ data: { key, value } })
      void maybeAutoCloudBackup()
      return NextResponse.json({ item: saved })
    }
    const idKey = def.idKey ?? 'id'
    const data = sanitize(resource, body)
    delete data[idKey]
    const finalData = await applyAutoRules(resource, data, true, body[idKey])
    const updated = await delegate.update({ where: { [idKey]: body[idKey] }, data: finalData })
    void maybeAutoCloudBackup()
    return NextResponse.json({ item: updated })
  } catch (err) {
    console.error('UPDATE_ERROR', resource, err)
    return NextResponse.json({ error: 'No se pudo actualizar el registro' }, { status: 400 })
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ resource: string }> }) {
  const { resource } = await params
  const delegate = getDelegate(resource)
  const def = MODELS[resource]
  if (!delegate || !def) return NextResponse.json({ error: 'Recurso desconocido' }, { status: 404 })
  const bloqueo = await rechazarSiProBloqueado(resource)
  if (bloqueo) return bloqueo
  try {
    const id = req.nextUrl.searchParams.get('id')
    if (!id) return NextResponse.json({ error: 'Falta el id' }, { status: 400 })
    const idKey = def.idKey ?? 'id'
    await delegate.delete({ where: { [idKey]: id } })
    void maybeAutoCloudBackup()
    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('DELETE_ERROR', resource, err)
    return NextResponse.json({ error: 'No se pudo eliminar el registro' }, { status: 400 })
  }
}
