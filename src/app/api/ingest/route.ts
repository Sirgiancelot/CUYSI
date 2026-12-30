import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { maybeAutoCloudBackup } from '@/lib/cloud'

// INGESTA de datos desde aplicaciones conectadas (R142) — la conexión REAL
// entre las apps del usuario y este panel.
//
// Autenticación:  Authorization: Bearer mbk_…   (o cabecera X-API-Key)
// La llave se genera en POST /api/apps (ventana «Aplicaciones conectadas»
// del panel de análisis) y se valida contra el ajuste «connectedApps».
//
// POST /api/ingest
//   { kind: 'income'|'expense', amount: 25.9, description?: 'Venta pedido 12',
//     merchant?: 'Tienda San Martín', category?: 'Ventas', account?: 'Yape',
//     currency?: 'PEN', date?: '2026-11-29', paymentMethod?: 'movil' }
//   …o en lote: { movements: [ …hasta 50 movimientos… ] }
//   → crea movimientos REALES en la base del panel (cuentan en el saldo,
//     los gráficos y los registros) y devuelve sus ids.
//
// GET /api/ingest
//   → resumen + últimos 50 movimientos registrados por ESA app (para que la
//     app sincronice y confirme que la conexión está viva).

const KEY_SETTING = 'connectedApps'

interface MovIn {
  kind?: string
  amount?: number | string
  currency?: string
  description?: string
  note?: string
  merchant?: string
  category?: string
  account?: string
  date?: string
  paymentMethod?: string
}

interface AppRow { id: string; name: string; key: string; color: string; createdAt: string; lastSeen?: string; pushes?: number }

async function readApps(): Promise<AppRow[]> {
  try {
    const row = await db.setting.findUnique({ where: { key: KEY_SETTING } })
    const list = JSON.parse(row?.value ?? '[]') as AppRow[]
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

async function writeApps(list: AppRow[]): Promise<void> {
  const value = JSON.stringify(list)
  const existing = await db.setting.findUnique({ where: { key: KEY_SETTING } })
  if (existing) await db.setting.update({ where: { key: KEY_SETTING }, data: { value } })
  else await db.setting.create({ data: { key: KEY_SETTING, value } })
}

/** Fecha de hoy en la zona del usuario (Perú): 'yyyy-MM-dd'. */
function hoyLima(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' })
}

function llaveDe(req: NextRequest): string {
  const auth = req.headers.get('authorization') ?? ''
  if (auth.toLowerCase().startsWith('bearer ')) return auth.slice(7).trim()
  return (req.headers.get('x-api-key') ?? '').trim()
}

export async function GET(req: NextRequest) {
  const key = llaveDe(req)
  if (!key) return NextResponse.json({ error: 'Falta la llave de API (Authorization: Bearer mbk_…)' }, { status: 401 })
  const apps = await readApps()
  const app = apps.find((a) => a.key === key)
  if (!app) return NextResponse.json({ error: 'Llave de API no válida o revocada' }, { status: 401 })

  const rows = await db.transaction.findMany({
    where: { source: 'api', place: app.name },
    orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    take: 50,
    select: { id: true, kind: true, amount: true, currency: true, amountBase: true, date: true, note: true, merchant: true, place: true, createdAt: true },
  })
  const income = rows.filter((r) => r.kind === 'income').reduce((s, r) => s + r.amountBase, 0)
  const expense = rows.filter((r) => r.kind === 'expense').reduce((s, r) => s + r.amountBase, 0)
  return NextResponse.json({
    ok: true,
    app: { id: app.id, name: app.name },
    summary: { total: rows.length, income, expense },
    items: rows,
  })
}

export async function POST(req: NextRequest) {
  const key = llaveDe(req)
  if (!key) return NextResponse.json({ error: 'Falta la llave de API (Authorization: Bearer mbk_…)' }, { status: 401 })
  const apps = await readApps()
  const app = apps.find((a) => a.key === key)
  if (!app) return NextResponse.json({ error: 'Llave de API no válida o revocada' }, { status: 401 })

  let body: MovIn & { movements?: MovIn[] }
  try {
    body = (await req.json()) as typeof body
  } catch {
    return NextResponse.json({ error: 'Cuerpo inválido (JSON esperado)' }, { status: 400 })
  }
  const movimientos: MovIn[] = Array.isArray(body.movements) ? body.movements.slice(0, 50) : [body]
  if (movimientos.length === 0 || !movimientos[0]) {
    return NextResponse.json({ error: 'Nada que registrar' }, { status: 400 })
  }

  // Cuentas y categorías disponibles (se buscan por nombre; se crean si falta).
  const cuentas = await db.account.findMany({ select: { id: true, name: true, currency: true } })
  const categorias = await db.category.findMany({ select: { id: true, name: true, kind: true } })
  const hoy = hoyLima()

  let cuentaDeApp = cuentas.find((c) => c.name.toLowerCase() === `app · ${app.name.toLowerCase()}`)
  if (!cuentaDeApp) {
    cuentaDeApp = await db.account.create({
      data: {
        name: `App · ${app.name}`,
        type: 'digital',
        currency: 'PEN',
        color: app.color,
        icon: 'smartphone',
        institution: app.name,
      },
      select: { id: true, name: true, currency: true },
    })
    cuentas.push(cuentaDeApp)
  }

  const ids: string[] = []
  const errores: string[] = []

  for (const m of movimientos) {
    const kind = m.kind === 'income' ? 'income' : m.kind === 'expense' ? 'expense' : null
    const amount = Number(m.amount)
    if (!kind) { errores.push(`«${m.kind ?? ''}»: kind debe ser income o expense`); continue }
    if (!Number.isFinite(amount) || amount <= 0) { errores.push(`«${m.amount ?? ''}»: amount debe ser un número mayor que 0`); continue }
    const currency = String(m.currency ?? 'PEN').toUpperCase()
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(m.date ?? '')) ? String(m.date) : hoy
    if (date > hoyLima()) { errores.push(`«${m.date}»: la fecha no puede ser futura`); continue }

    // factor = 1 unidad de la moneda → soles (BASE). PEN = 1; otras: 1/rate
    // (Rate.rate guarda cuántas unidades de ESA moneda equivalen a 1 sol).
    let factor = 1
    if (currency !== 'PEN') {
      const r = await db.rate.findUnique({ where: { code: currency } })
      factor = r && r.rate > 0 ? 1 / r.rate : 1
    }
    const amountBase = amount * factor

    // Cuenta: la que pida por nombre; si no existe, la cuenta propia de la app.
    let cuenta = cuentaDeApp
    const pedido = String(m.account ?? '').trim().toLowerCase()
    if (pedido) {
      const hallada = cuentas.find((c) => c.name.toLowerCase() === pedido)
      if (hallada) cuenta = hallada
    }

    // Categoría: por nombre y tipo; si no existe se crea con color neutro.
    let categoryId: string | null = null
    const catPedido = String(m.category ?? '').trim().toLowerCase()
    if (catPedido) {
      const kindCat = kind === 'income' ? 'income' : 'expense'
      let cat = categorias.find((c) => c.name.toLowerCase() === catPedido && c.kind === kindCat)
      if (!cat) {
        cat = await db.category.create({ data: { name: String(m.category).trim().slice(0, 30), kind: kindCat, color: '#64748B', icon: 'tag' }, select: { id: true, name: true, kind: true } })
        categorias.push(cat)
      }
      categoryId = cat.id
    }

    const tx = await db.transaction.create({
      data: {
        kind,
        amount,
        currency,
        factor,
        amountBase,
        accountId: cuenta.id,
        categoryId,
        date,
        note: String(m.description ?? m.note ?? '').slice(0, 200),
        merchant: String(m.merchant ?? '').slice(0, 60),
        place: app.name, // origen: el nombre de la app que lo empujó
        source: 'api',
        paymentMethod: String(m.paymentMethod ?? 'movil').slice(0, 20),
      },
      select: { id: true },
    })
    ids.push(tx.id)
  }

  // Marca de vida de la app: última conexión y cuántos movimientos ha empujado.
  app.lastSeen = new Date().toISOString()
  app.pushes = (app.pushes ?? 0) + ids.length
  await writeApps(apps)
  if (ids.length > 0) void maybeAutoCloudBackup()

  if (ids.length === 0) {
    return NextResponse.json({ ok: false, error: 'Ningún movimiento válido', detalles: errores }, { status: 400 })
  }
  return NextResponse.json({ ok: true, inserted: ids.length, ids, errores: errores.length ? errores : undefined })
}
