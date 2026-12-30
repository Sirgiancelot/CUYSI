import { NextResponse } from 'next/server'
import { db } from '@/lib/db'

// GET /api/data -> toda la data de la app (sin fotos: se cargan perezosamente vía /api/photo)
// Además: siembra datos iniciales la primera vez y procesa automatizaciones vencidas.

const DEFAULT_RATES = [
  { code: 'USD', rate: 0.267, symbol: '$' },
  { code: 'EUR', rate: 0.23, symbol: '€' },
  { code: 'CLP', rate: 253, symbol: 'CLP$' },
  { code: 'COP', rate: 1040, symbol: 'COL$' },
  { code: 'MXN', rate: 4.55, symbol: 'MX$' },
  { code: 'BRL', rate: 1.35, symbol: 'R$' },
  { code: 'ARS', rate: 300, symbol: 'AR$' },
]

const CATEGORY_SEED: { name: string; kind: string; icon: string; color: string; subs?: { name: string; icon: string }[] }[] = [
  { name: 'Alimentación', kind: 'expense', icon: 'shoppingcart', color: '#22C55E', subs: [{ name: 'Supermercado', icon: 'shoppingcart' }, { name: 'Delivery', icon: 'package' }, { name: 'Panadería', icon: 'cake' }, { name: 'Almuerzo', icon: 'utensils' }, { name: 'Desayuno', icon: 'coffee' }, { name: 'Cena', icon: 'utensils' }] },
  { name: 'Restaurantes', kind: 'expense', icon: 'utensils', color: '#F97316', subs: [{ name: 'Restaurante', icon: 'utensils' }, { name: 'Cafetería', icon: 'coffee' }] },
  { name: 'Transporte', kind: 'expense', icon: 'car', color: '#3B82F6', subs: [{ name: 'Taxi', icon: 'car' }, { name: 'Combustible', icon: 'fuel' }, { name: 'Pasajes', icon: 'bus' }, { name: 'Transporte público', icon: 'bus' }] },
  { name: 'Hogar', kind: 'expense', icon: 'home', color: '#8B5CF6', subs: [{ name: 'Alquiler', icon: 'home' }, { name: 'Mantenimiento', icon: 'wrench' }, { name: 'Limpieza', icon: 'washingmachine' }] },
  { name: 'Servicios', kind: 'expense', icon: 'lightbulb', color: '#EAB308', subs: [{ name: 'Luz', icon: 'lightbulb' }, { name: 'Agua', icon: 'droplets' }, { name: 'Internet', icon: 'wifi' }, { name: 'Teléfono', icon: 'smartphone' }, { name: 'Gas', icon: 'zap' }] },
  { name: 'Salud', kind: 'expense', icon: 'health', color: '#EF4444', subs: [{ name: 'Farmacia', icon: 'pill' }, { name: 'Consultas', icon: 'stethoscope' }, { name: 'Gimnasio', icon: 'dumbbell' }] },
  { name: 'Educación', kind: 'expense', icon: 'graduation', color: '#14B8A6', subs: [{ name: 'Colegio', icon: 'bookopen' }, { name: 'Cursos', icon: 'book' }, { name: 'Útiles', icon: 'package' }] },
  { name: 'Entretenimiento', kind: 'expense', icon: 'gamepad', color: '#EC4899', subs: [{ name: 'Streaming', icon: 'tv' }, { name: 'Cine', icon: 'popcorn' }, { name: 'Juegos', icon: 'gamepad' }] },
  { name: 'Compras', kind: 'expense', icon: 'shoppingbag', color: '#A855F7', subs: [{ name: 'Ropa', icon: 'shirt' }, { name: 'Tecnología', icon: 'laptop' }, { name: 'Belleza', icon: 'sparkles' }] },
  { name: 'Viajes', kind: 'expense', icon: 'plane', color: '#06B6D4' },
  { name: 'Mascotas', kind: 'expense', icon: 'paw', color: '#84CC16' },
  { name: 'Regalos', kind: 'expense', icon: 'gift', color: '#F43F5E' },
  { name: 'Seguros y bancos', kind: 'expense', icon: 'handshake', color: '#64748B' },
  { name: 'Otros gastos', kind: 'expense', icon: 'more', color: '#78716C' },
  { name: 'Sueldo', kind: 'income', icon: 'banknote', color: '#22C55E', subs: [{ name: 'Salario', icon: 'banknote' }, { name: 'Bonos', icon: 'coins' }] },
  { name: 'Negocio', kind: 'income', icon: 'briefcase', color: '#3B82F6', subs: [{ name: 'Ventas', icon: 'shoppingbag' }, { name: 'Servicios', icon: 'wrench' }] },
  { name: 'Inversiones', kind: 'income', icon: 'trendingup', color: '#14B8A6', subs: [{ name: 'Dividendos', icon: 'coins' }, { name: 'Intereses', icon: 'piggybank' }] },
  { name: 'Reembolsos', kind: 'income', icon: 'handcoins', color: '#06B6D4' },
  { name: 'Otros ingresos', kind: 'income', icon: 'more', color: '#78716C', subs: [{ name: 'Regalos', icon: 'gift' }] },
]

// Categorías añadidas después (según la app de referencia): se agregan sin
// duplicar a bases de datos existentes, conservando las que el usuario ya creó.
const EXTRA_CATEGORIES: { name: string; kind: string; icon: string; color: string; subs?: { name: string; icon: string }[] }[] = [
  { name: 'Vehículo', kind: 'expense', icon: 'car', color: '#EA580C', subs: [{ name: 'Combustible', icon: 'fuel' }, { name: 'Mantenimiento', icon: 'wrench' }, { name: 'SOAT y seguros', icon: 'shield' }, { name: 'Lavado', icon: 'droplets' }] },
  { name: 'Gastos financieros', kind: 'expense', icon: 'coins', color: '#64748B', subs: [{ name: 'Comisiones', icon: 'coins' }, { name: 'Impuestos', icon: 'banknote' }] },
]

// Subcategorías nuevas para categorías ya existentes
const EXTRA_SUBS: { parent: string; kind: string; subs: { name: string; icon: string }[] }[] = [
  { parent: 'Alimentación', kind: 'expense', subs: [{ name: 'Almuerzo', icon: 'utensils' }, { name: 'Desayuno', icon: 'coffee' }, { name: 'Cena', icon: 'utensils' }] },
  { parent: 'Transporte', kind: 'expense', subs: [{ name: 'Transporte público', icon: 'bus' }] },
]

function todayStr(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function advance(dateStr: string, frequency: string): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const mapM: Record<string, number> = { weekly: 0, biweekly: 0, monthly: 1, quarterly: 3, yearly: 12 }
  const mapD: Record<string, number> = { weekly: 7, biweekly: 14, monthly: 0, quarterly: 0, yearly: 0 }
  const addM = mapM[frequency] ?? 1
  const addD = mapD[frequency] ?? 0
  const dt = new Date(y, m - 1 + addM, Math.min(d, 28) + addD)
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
}

export async function GET() {
  try {
    // ---------- Siembra inicial (cero fricción: listo para registrar en segundos) ----------
    const settingsCount = await db.setting.count()
    if (settingsCount === 0) {
      await db.setting.createMany({
        data: [
          { key: 'baseCurrency', value: 'PEN' },
          { key: 'profileName', value: 'Mi Billetera' },
          { key: 'dashboardChart', value: 'barras' },
          { key: 'dashboardMetric', value: 'categoria' },
          { key: 'pinned', value: JSON.stringify(['ingresos', 'gastos', 'patrimonio', 'metas']) },
        ],
      })
    }
    if ((await db.category.count()) === 0) {
      for (const c of CATEGORY_SEED) {
        const created = await db.category.create({ data: { name: c.name, kind: c.kind, icon: c.icon, color: c.color } })
        if (c.subs) {
          for (const s of c.subs) {
            await db.category.create({ data: { name: s.name, kind: c.kind, icon: s.icon, color: c.color, parentId: created.id } })
          }
        }
      }
    }

    // ---------- Siembra aditiva: categorías nuevas sin duplicar ni borrar ----------
    const existingCats = await db.category.findMany()
    for (const c of EXTRA_CATEGORIES) {
      if (!existingCats.some((x) => x.name === c.name && !x.parentId)) {
        const created = await db.category.create({ data: { name: c.name, kind: c.kind, icon: c.icon, color: c.color } })
        if (c.subs) {
          for (const s of c.subs) {
            await db.category.create({ data: { name: s.name, kind: c.kind, icon: s.icon, color: c.color, parentId: created.id } })
          }
        }
      } else {
        const parent = existingCats.find((x) => x.name === c.name && !x.parentId)
        if (parent) {
          for (const s of c.subs ?? []) {
            if (!existingCats.some((x) => x.name === s.name && x.parentId === parent.id)) {
              await db.category.create({ data: { name: s.name, kind: c.kind, icon: s.icon, color: parent.color, parentId: parent.id } })
            }
          }
        }
      }
    }
    for (const e of EXTRA_SUBS) {
      const parent = existingCats.find((x) => x.name === e.parent && !x.parentId)
      if (parent) {
        for (const s of e.subs) {
          if (!existingCats.some((x) => x.name === s.name && x.parentId === parent.id)) {
            await db.category.create({ data: { name: s.name, kind: e.kind, icon: s.icon, color: parent.color, parentId: parent.id } })
          }
        }
      }
    }
    if ((await db.rate.count()) === 0) {
      await db.rate.createMany({ data: DEFAULT_RATES })
    }
    if ((await db.account.count()) === 0) {
      await db.account.createMany({
        data: [
          { name: 'Efectivo', type: 'efectivo', currency: 'PEN', icon: 'wallet', color: '#10B981', order: 0 },
          { name: 'Banco principal', type: 'banco', currency: 'PEN', icon: 'bank', color: '#3B82F6', order: 1 },
          { name: 'Ahorros USD', type: 'banco', currency: 'USD', initialBalance: 0, icon: 'piggybank', color: '#F59E0B', order: 2 },
        ],
      })
    }

    // ---------- Cuenta Yape (BCP): se crea UNA SOLA VEZ (R151) ----------
    // Antes: si no había ninguna cuenta con «yape» en el nombre se volvía a
    // crear EN CADA /api/data — por eso, cuando el usuario borraba Yape,
    // la cuenta reaparecía al recargar. Ahora: la primera vez se guarda la
    // bandera «yapeSeeded»; si el usuario la borra, JAMÁS vuelve sola.
    {
      const yapeFlag = await db.setting.findUnique({ where: { key: 'yapeSeeded' } })
      if (!yapeFlag) {
        const allAccounts = await db.account.findMany()
        if (!allAccounts.some((a) => /yape/i.test(a.name))) {
          const baseSetting = await db.setting.findUnique({ where: { key: 'baseCurrency' } })
          const bc = baseSetting?.value ?? 'PEN'
          await db.account.create({
            data: {
              name: 'Yape (BCP)',
              type: 'digital',
              currency: bc,
              icon: 'smartphone',
              color: '#742384',
              institution: 'BCP',
              order: allAccounts.length,
            },
          })
        }
        await db.setting.create({ data: { key: 'yapeSeeded', value: '1' } })
      }
    }
    if ((await db.member.count()) === 0) {
      await db.member.create({ data: { name: 'Yo', color: '#10B981', role: 'admin' } })
    }

    // ---------- Automatización: programados con auto-registro ----------
    const today = todayStr()
    const autoPlanned = await db.planned.findMany({ where: { active: true, nextDate: { lte: today } } })
    for (const p of autoPlanned) {
      if (!p.autoRegister) continue
      let guard = 0
      let next = p.nextDate
      while (next <= today && guard < 366) {
        await db.transaction.create({
          data: {
            kind: p.kind, amount: p.amount, currency: p.currency, factor: p.factor,
            amountBase: p.currency === 'PEN' ? p.amount : p.amount * p.factor,
            accountId: p.accountId, categoryId: p.categoryId, date: next,
            note: p.note, merchant: p.name, source: 'programado', plannedId: p.id,
          },
        })
        next = advance(next, p.frequency)
        guard++
      }
      await db.planned.update({ where: { id: p.id }, data: { nextDate: next } })
    }

    // ---------- Automatización: aportes programados de metas ----------
    const autoContribs = await db.goalContribution.findMany({ where: { scheduled: true, nextDate: { lte: today } } })
    for (const c of autoContribs) {
      let guard = 0
      let next = c.nextDate as string
      while (next <= today && guard < 366) {
        await db.goalContribution.create({
          data: { goalId: c.goalId, amount: c.amount, currency: c.currency, date: next, note: 'Aporte programado', scheduled: false, frequency: c.frequency, nextDate: null },
        })
        next = advance(next, c.frequency ?? 'monthly')
        guard++
      }
      await db.goalContribution.update({ where: { id: c.id }, data: { nextDate: next } })
    }

    // ---------- Carga ----------
    const [accounts, categories, transactions, goals, contributions, debts, debtPayments, investments, budgets, planned, rates, members, sharedLists, sharedItems, templates, shoppingLists, shoppingItems, loyaltyCards, warranties, tags, rules, savedFilters, settingsRows] = await Promise.all([
      db.account.findMany({ orderBy: [{ order: 'asc' }, { createdAt: 'asc' }] }),
      db.category.findMany({ orderBy: { createdAt: 'asc' } }),
      db.transaction.findMany({ orderBy: [{ date: 'desc' }, { createdAt: 'desc' }], select: { id: true, kind: true, amount: true, currency: true, factor: true, amountBase: true, toAmount: true, toCurrency: true, accountId: true, toAccountId: true, categoryId: true, tagIds: true, date: true, note: true, merchant: true, paymentMethod: true, place: true, lat: true, lng: true, hasPhoto: true, source: true, plannedId: true } }),
      db.goal.findMany({ orderBy: { createdAt: 'asc' } }),
      db.goalContribution.findMany({ orderBy: { date: 'desc' } }),
      db.debt.findMany({ orderBy: { createdAt: 'asc' } }),
      db.debtPayment.findMany({ orderBy: { date: 'desc' } }),
      db.investment.findMany({ orderBy: { createdAt: 'asc' } }),
      db.budget.findMany({ orderBy: { createdAt: 'asc' } }),
      db.planned.findMany({ orderBy: { nextDate: 'asc' } }),
      db.rate.findMany({ orderBy: { code: 'asc' } }),
      db.member.findMany({ orderBy: { createdAt: 'asc' } }),
      db.sharedList.findMany({ orderBy: { createdAt: 'asc' } }),
      db.sharedItem.findMany({ orderBy: { createdAt: 'asc' } }),
      db.template.findMany({ orderBy: [{ timesUsed: 'desc' }, { createdAt: 'asc' }] }),
      db.shoppingList.findMany({ orderBy: { createdAt: 'asc' } }),
      db.shoppingItem.findMany({ orderBy: { createdAt: 'asc' } }),
      db.loyaltyCard.findMany({ orderBy: { createdAt: 'asc' } }),
      db.warranty.findMany({ orderBy: { createdAt: 'asc' } }),
      db.tag.findMany({ orderBy: { createdAt: 'asc' } }),
      db.rule.findMany({ orderBy: { createdAt: 'asc' } }),
      db.savedFilter.findMany({ orderBy: { createdAt: 'asc' } }),
      db.setting.findMany(),
    ])
    const settings: Record<string, string> = {}
    settingsRows.forEach((s) => { settings[s.key] = s.value })

    return NextResponse.json({ accounts, categories, transactions, goals, contributions, debts, debtPayments, investments, budgets, planned, rates, members, sharedLists, sharedItems, templates, shoppingLists, shoppingItems, loyaltyCards, warranties, tags, rules, savedFilters, settings })
  } catch (err) {
    console.error('DATA_ERROR', err)
    return NextResponse.json({ error: 'No se pudo cargar los datos' }, { status: 500 })
  }
}
