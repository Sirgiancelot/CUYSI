import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { withZaiHeal } from '@/lib/zai-config'

// POST /api/assistant { messages: [{role, content}] }
// El asistente analiza los datos REALES registrados en la app y responde en español.

function todayStr(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

async function buildContext(): Promise<string> {
  const [accounts, categories, transactions, goals, contributions, debts, debtPayments, investments, budgets, rates, settingsRows] = await Promise.all([
    db.account.findMany(),
    db.category.findMany(),
    db.transaction.findMany({ orderBy: [{ date: 'desc' }], take: 400, select: { amount: true, amountBase: true, currency: true, kind: true, date: true, merchant: true, categoryId: true, accountId: true } }),
    db.goal.findMany(),
    db.goalContribution.findMany(),
    db.debt.findMany(),
    db.debtPayment.findMany(),
    db.investment.findMany(),
    db.budget.findMany(),
    db.rate.findMany(),
    db.setting.findMany(),
  ])
  const settings: Record<string, string> = {}
  settingsRows.forEach((s) => { settings[s.key] = s.value })
  const base = settings.baseCurrency || 'PEN'
  const fmt = (n: number) => `${base} ${n.toFixed(2)}`
  const sym = (c: string) => (c === base ? base : c)

  const today = todayStr()
  const mKey = today.slice(0, 7)
  const accName = (id: string) => accounts.find((a) => a.id === id)?.name ?? '?'
  const catName = (id: string | null) => (id ? categories.find((c) => c.id === id)?.name : 'Sin categoría') ?? 'Sin categoría'

  // balances por cuenta
  const balances: Record<string, number> = {}
  accounts.forEach((a) => { balances[a.id] = a.initialBalance })
  for (const t of transactions.slice().reverse()) {
    const acc = accounts.find((a) => a.id === t.accountId)
    if (!acc) continue
    if (acc.currency === t.currency) {
      if (t.kind === 'expense') balances[acc.id] -= t.amount
      else if (t.kind === 'income') balances[acc.id] += t.amount
    } else {
      const rate = rates.find((r) => r.code === t.currency)?.rate
      const inAcc = rate ? t.amount / rate : t.amountBase
      if (t.kind === 'expense') balances[acc.id] -= inAcc
      else if (t.kind === 'income') balances[acc.id] += inAcc
    }
  }
  const balLines = accounts.map((a) => `- ${a.name} (${sym(a.currency)}): ${fmt(a.currency === base ? balances[a.id] : balances[a.id] / (rates.find((r) => r.code === a.currency)?.rate || 1))}`).join('\n')

  const monthTx = transactions.filter((t) => t.date.startsWith(mKey))
  const income = monthTx.filter((t) => t.kind === 'income').reduce((s, t) => s + t.amountBase, 0)
  const expense = monthTx.filter((t) => t.kind === 'expense').reduce((s, t) => s + t.amountBase, 0)

  const byCat: Record<string, number> = {}
  monthTx.filter((t) => t.kind === 'expense').forEach((t) => { byCat[t.categoryId ?? 'x'] = (byCat[t.categoryId ?? 'x'] ?? 0) + t.amountBase })
  const topCats = Object.entries(byCat).sort((a, b) => b[1] - a[1]).slice(0, 6)
    .map(([id, v]) => `- ${catName(id)}: ${fmt(v)}`).join('\n') || '- (sin gastos este mes)'

  const budgetLines = budgets.map((b) => {
    let spent = 0
    if (b.period === 'monthly') spent = monthTx.filter((t) => t.kind === 'expense' && (!b.categoryId || t.categoryId === b.categoryId)).reduce((s, t) => s + t.amountBase, 0)
    else if (b.period === 'daily') {
      const dayTx = transactions.filter((t) => t.kind === 'expense' && t.date === today && (!b.categoryId || t.categoryId === b.categoryId))
      spent = dayTx.reduce((s, t) => s + t.amountBase, 0)
    } else {
      // semana: lunes actual
      const [y, m, d] = today.split('-').map(Number)
      const dt = new Date(y, m - 1, d)
      const dow = (dt.getDay() + 6) % 7
      const mon = new Date(y, m - 1, d - dow)
      const from = `${mon.getFullYear()}-${String(mon.getMonth() + 1).padStart(2, '0')}-${String(mon.getDate()).padStart(2, '0')}`
      spent = transactions.filter((t) => t.kind === 'expense' && t.date >= from && t.date <= today && (!b.categoryId || t.categoryId === b.categoryId)).reduce((s, t) => s + t.amountBase, 0)
    }
    const lim = b.currency === base ? b.amount : b.amount / (rates.find((r) => r.code === b.currency)?.rate || 1)
    return `- ${b.name || catName(b.categoryId)} (${b.period === 'daily' ? 'diario' : b.period === 'weekly' ? 'semanal' : 'mensual'}): gastado ${fmt(spent)} / límite ${fmt(lim)}`
  }).join('\n') || '- (sin presupuestos)'

  const goalLines = goals.map((g) => {
    const saved = contributions.filter((c) => c.goalId === g.id).reduce((s, c) => s + c.amount, 0)
    return `- ${g.name}: ${fmt(saved)} de ${sym(g.currency)} ${g.target} (${Math.round((saved / Math.max(1, g.target)) * 100)}%)`
  }).join('\n') || '- (sin metas)'

  const debtLines = debts.map((d) => {
    const paid = debtPayments.filter((p) => p.debtId === d.id).reduce((s, p) => s + p.amount, 0)
    const dir = d.direction === 'owe' ? 'YO debo' : 'ME deben'
    return `- ${d.name} (${dir} a ${d.counterparty || '—'}): total ${sym(d.currency)} ${d.principal}, pagado ${paid.toFixed(2)}, saldo ${(d.principal - paid).toFixed(2)}, ${d.installments} cuotas, interés ${d.interestRate}%`
  }).join('\n') || '- (sin deudas)'

  const invValue = investments.reduce((s, i) => s + i.quantity * i.currentPrice, 0)
  const invCost = investments.reduce((s, i) => s + i.quantity * i.buyPrice, 0)
  const invLines = investments.map((i) => `- ${i.name} (${i.kind}): ${i.quantity} u. × ${sym(i.currency)}${i.currentPrice} = ${fmt(i.currency === base ? i.quantity * i.currentPrice : (i.quantity * i.currentPrice) / (rates.find((r) => r.code === i.currency)?.rate || 1))}`).join('\n') || '- (sin inversiones)'

  const recent = transactions.slice(0, 12).map((t) => {
    const sign = t.kind === 'income' ? '+' : t.kind === 'expense' ? '-' : '=>'
    return `- ${t.date} ${t.merchant || '—'} ${sign}${sym(t.currency)}${t.amount.toFixed(2)} [${catName(t.categoryId)} · ${accName(t.accountId)}]`
  }).join('\n')

  const [y, m] = mKey.split('-').map(Number)

  return `DATOS REALES DEL HOGAR (hoy es ${today}):
- Moneda base: ${base}. Mes actual: ${MESES[m - 1]} ${y}.
- Saldos de cuentas:
${balLines}
- Ingresos de ${MESES[m - 1]}: ${fmt(income)} | Gastos de ${MESES[m - 1]}: ${fmt(expense)} | Balance: ${fmt(income - expense)}
- Gastos por categoría este mes:
${topCats}
- Presupuestos:
${budgetLines}
- Metas de ahorro:
${goalLines}
- Deudas y préstamos:
${debtLines}
- Inversiones (costo ${fmt(invCost)}, valor actual ${fmt(invValue)}):
${invLines}
- Últimas transacciones:
${recent}`
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const messages: { role: 'user' | 'assistant'; content: string }[] = Array.isArray(body.messages) ? body.messages.slice(-8) : []
    const question = messages[messages.length - 1]?.content ?? ''
    if (!question.trim()) return NextResponse.json({ error: 'Escribe una consulta' }, { status: 400 })

    const context = await buildContext()
    const system = `Eres el Asistente Financiero de una app de finanzas del hogar. Analizas los datos REALES que te doy y respondes SIEMPRE en español, claro y sin jerga contable. Reglas:
- Usa cifras concretas de los datos (montos, categorías, porcentajes).
- Máximo ~180 palabras; usa viñetas cortas cuando ayude.
- Da 1-3 consejos accionables y realistas (no genéricos).
- Si no hay datos suficientes, dilo y sugiere qué registrar.
- Nunca inventes datos que no estén en el contexto.
- No pidas disculpas por ser una IA; actúa como asesor personal.

${context}`

    // R153 · withZaiHeal: si las credenciales del SDK quedaron viejas o
    // ausentes (401 «missing X-Token»), se autocuran y se reintenta solo.
    interface ChatShape {
      choices?: { message?: { content?: string } }[]
    }
    type CreateFn = (args: Record<string, unknown>, _opts?: unknown) => Promise<ChatShape>
    const completion = await withZaiHeal<ChatShape>(async (zai) =>
      ((zai.chat.completions.create as unknown as CreateFn)({
        messages: [
          { role: 'assistant', content: system },
          ...messages,
        ],
        thinking: { type: 'disabled' },
      })), 'ASISTENTE')
    const reply = completion.choices?.[0]?.message?.content?.trim()
    if (!reply) throw new Error('Respuesta vacía del modelo')
    return NextResponse.json({ reply })
  } catch (err) {
    console.error('ASSISTANT_ERROR', err)
    return NextResponse.json({ error: 'El asistente no está disponible en este momento. Inténtalo de nuevo.' }, { status: 500 })
  }
}
