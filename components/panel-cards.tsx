'use client'

// ============================================================
// Selector de tarjetas del panel — estilo la app de referencia.
// 6 categorías: Perspectiva · Flujo de caja · Gastos · Crédito ·
// Informes · Activos. Cada tarjeta muestra datos REALES del hogar
// y se agrega o quita del panel con un toque. Todo 100% gratis:
// sin candados "Premium".
// ============================================================

import { useMemo, useState } from 'react'
import { useApp } from '@/lib/store'
import {
  computeDerived, addDays, advance, convert, daysBetween, fmtDate, formatMoney,
  monthKey, symbolOf, todayStr, FREQ_LABEL, ACCOUNT_TYPE_LABEL, type Rate,
} from '@/lib/finance'
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { Money, PctBar, DaysBadge } from '@/components/ui-bits'
import { cn } from '@/lib/utils'
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, BarChart, Bar, XAxis, YAxis, CartesianGrid, LineChart, Line, AreaChart, Area, Legend } from 'recharts'
import {
  TrendingUp, TrendingDown, X, Plus, Check, ChartPie, ChartLine, Wallet, CreditCard,
  ReceiptText, Gauge, House, Scale, Tags, Sparkles, LayoutGrid, Coins, Landmark,
  CalendarClock, Waves, PanelBottom,
} from 'lucide-react'

const COLORS = ['#10B981', '#3B82F6', '#F59E0B', '#EF4444', '#8B5CF6', '#14B8A6', '#F97316', '#EC4899', '#64748B', '#84CC16']

/* ---------- Catálogo ---------- */

export type PanelTab = 'saldo' | 'perspectiva' | 'caja' | 'gastos' | 'credito' | 'informes' | 'activos'

export const PANEL_TABS: { key: PanelTab; label: string }[] = [
  { key: 'saldo', label: 'Saldo' },
  { key: 'perspectiva', label: 'Perspectiva' },
  { key: 'caja', label: 'Flujo de caja' },
  { key: 'gastos', label: 'Gastos' },
  { key: 'credito', label: 'Crédito' },
  { key: 'informes', label: 'Informes' },
  { key: 'activos', label: 'Activos' },
]

interface CardMeta {
  id: string
  tab: PanelTab
  title: string
  question?: string
  desc: string
}

export const PANEL_CARDS: CardMeta[] = [
  { id: 'saldo-actual', tab: 'saldo', title: 'Saldo actual', question: '¿Cuánto tengo hoy?', desc: 'El saldo total de todas tus cuentas hoy, comparado con hace 30 días.' },
  { id: 'registros-recientes', tab: 'saldo', title: 'Resumen de registros recientes', question: '¿Qué moví últimamente?', desc: 'Tus movimientos más recientes de los últimos 30 días, con su total.' },
  { id: 'tendencia-saldo', tab: 'saldo', title: 'Tendencia del saldo', question: '¿Mi dinero crece o baja?', desc: 'Evolución diaria de tu saldo en los últimos 30 días con el cambio porcentual.' },
  { id: 'saldo-monedas', tab: 'saldo', title: 'Saldo por monedas', question: '¿Cuánto tengo en cada moneda?', desc: 'Tus saldos agrupados por moneda, convertidos a tu moneda base.' },
  { id: 'saldo-cuentas', tab: 'saldo', title: 'Saldo por cuentas', question: '¿Cómo se reparte mi dinero?', desc: 'El saldo de cada cuenta del hogar, de mayor a menor, en un solo vistazo.' },
  { id: 'pronostico-saldo', tab: 'perspectiva', title: 'Pronóstico de saldo', question: '¿Tendré dinero suficiente para pagar mis cuentas?', desc: 'Proyección a 30 días con tus ingresos previstos, tu gasto habitual y tus pagos programados.' },
  { id: 'proximos-pagos', tab: 'perspectiva', title: 'Próximos pagos planificados', question: '¿Qué se acerca?', desc: 'Tus pagos e ingresos programados de los próximos 30 días, con días restantes.' },
  { id: 'salud-financiera', tab: 'perspectiva', title: 'Salud financiera', question: '¿Cómo está mi economia?', desc: 'Puntuación 0-100 según tu tasa de ahorro, presupuestos y nivel de deuda, con consejos.' },
  { id: 'ritmo-gasto', tab: 'perspectiva', title: 'Ritmo de gasto', question: '¿Voy bien este mes?', desc: 'Comparación entre tu gasto diario habitual y lo que te queda por día hasta fin de mes.' },
  { id: 'flujo-caja', tab: 'caja', title: 'Flujo de caja', question: '¿Gasto demasiado?', desc: 'Movimientos, promedios diarios y totales de los últimos 30 días.' },
  { id: 'estructura-gastos', tab: 'gastos', title: 'Estructura de gastos', question: '¿A dónde va mi dinero?', desc: 'Distribución de tus gastos de los últimos 30 días por categoría.' },
  { id: 'gastos-categorias', tab: 'gastos', title: 'Gastos por categorías o etiquetas', question: '¿Qué pesa más?', desc: 'Ranking de gastos con cambio entre categorías y etiquetas (comercios).' },
  { id: 'deudas-recurrentes', tab: 'credito', title: 'Deudas recurrentes', question: '¿Cuánto pago cada mes?', desc: 'Pagos de deuda de los últimos 30 días: leasing, préstamos, hipoteca y tarjetas.' },
  { id: 'deuda-ingresos', tab: 'credito', title: 'Relación deuda-ingresos', question: '¿Mi deuda es sana?', desc: 'Porcentaje que representa tu deuda total frente a tus ingresos.' },
  { id: 'libro-ingresos', tab: 'informes', title: 'Libro de ingresos y gastos', question: '¿En qué va el periodo?', desc: 'Resumen del periodo con comparación contra el periodo anterior.' },
  { id: 'comparacion-periodos', tab: 'informes', title: 'Comparación de períodos', question: '¿Voy mejor o peor que antes?', desc: 'Gráfico de los últimos 30 días frente a los 30 previos y el mismo período del año pasado.' },
  { id: 'patrimonio', tab: 'activos', title: 'Patrimonio neto', question: '¿Cuánto tengo realmente?', desc: 'Composición de tus activos menos tus deudas, en un solo vistazo.' },
  { id: 'distribucion-activos', tab: 'activos', title: 'Distribución de activos', question: '¿Cómo se reparte mi dinero?', desc: 'Proporción de tus saldos por tipo de cuenta o activo.' },
  { id: 'activos-financieros', tab: 'activos', title: 'Activos financieros', question: '¿Qué porcentaje de mis activos está invertido?', desc: 'Proporción invertida frente a tu efectivo y cuentas, con el detalle por cuenta.' },
]

export const DEFAULT_PANEL_CARDS = ['saldo-actual', 'tendencia-saldo', 'estructura-gastos', 'deuda-ingresos', 'libro-ingresos']

function parsePanelCards(raw: string | undefined): string[] {
  try {
    const arr = JSON.parse(raw || '[]') as string[]
    if (Array.isArray(arr) && arr.length > 0) return arr.filter((id) => PANEL_CARDS.some((c) => c.id === id))
  } catch { /* ignorar */ }
  return DEFAULT_PANEL_CARDS
}

/* ---------- Estadísticas compartidas de 30 días ---------- */

function usePanelStats() {
  const { data } = useApp()
  const rates = (data?.rates ?? []) as Rate[]
  const base = data?.settings.baseCurrency || 'PEN'
  const today = todayStr()
  const derived = useMemo(() => (data ? computeDerived(data, today) : null), [data, today])

  return useMemo(() => {
    if (!data || !derived) return null
    const from30 = addDays(today, -29)
    const prevEnd = addDays(today, -30)
    const fromPrev = addDays(today, -59)
    const inRange = (d: string, a: string, b: string) => d >= a && d <= b

    let inc30 = 0, exp30 = 0, incPrev = 0, expPrev = 0, nInc = 0, nExp = 0
    const byCat = new Map<string, number>()
    const byMerchant = new Map<string, number>()
    for (const t of data.transactions) {
      if (t.kind === 'income') {
        if (inRange(t.date, from30, today)) { inc30 += t.amountBase; nInc++ }
        else if (inRange(t.date, fromPrev, prevEnd)) incPrev += t.amountBase
      } else if (t.kind === 'expense') {
        if (inRange(t.date, from30, today)) {
          exp30 += t.amountBase; nExp++
          const cat = data.categories.find((c) => c.id === t.categoryId)
          const name = cat?.parentId ? (data.categories.find((c) => c.id === cat.parentId)?.name ?? cat.name) : (cat?.name ?? 'Sin categoría')
          byCat.set(name, (byCat.get(name) ?? 0) + t.amountBase)
          const m = t.merchant.trim() || 'Otros'
          byMerchant.set(m, (byMerchant.get(m) ?? 0) + t.amountBase)
        } else if (inRange(t.date, fromPrev, prevEnd)) expPrev += t.amountBase
      }
    }
    const sortDesc = (m: Map<string, number>) => [...m.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)

    return {
      inc30, exp30, incPrev, expPrev, nInc, nExp,
      cats: sortDesc(byCat), merchants: sortDesc(byMerchant),
      totalDebt: derived.debtsOwedBase + derived.creditAccountsDebtBase,
      derived,
    }
  }, [data, derived, today])
}

/* ---------- Piezas visuales ---------- */

function DeltaBadge({ current, previous, label }: { current: number; previous: number; label?: string }) {
  if (previous <= 0) return null
  const delta = ((current - previous) / previous) * 100
  const up = delta > 0
  return (
    <span className={cn('flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold',
      up ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300' : 'bg-green-100 text-green-700 dark:bg-green-950/60 dark:text-green-300')}>
      {up ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
      {up ? '+' : ''}{delta.toFixed(0)}%{label ? ` ${label}` : ''}
    </span>
  )
}

function EmptyDonut({ text }: { text: string }) {
  return (
    <div className="flex flex-col items-center gap-1.5 py-6 text-center">
      <div className="flex h-20 w-20 items-center justify-center rounded-full border-8 border-muted">
        <ChartPie className="h-6 w-6 text-muted-foreground/40" />
      </div>
      <p className="text-xs text-muted-foreground">{text}</p>
    </div>
  )
}

/* ---------- Tarjetas individuales ---------- */

function FlujoCajaCard() {
  const { data } = useApp()
  const rates = (data?.rates ?? []) as Rate[]
  const base = data?.settings.baseCurrency || 'PEN'
  const s = usePanelStats()
  if (!s) return null
  const avgInc = s.inc30 / 30
  const avgExp = s.exp30 / 30
  const totalFlow = s.inc30 + s.exp30
  // Recuadros NUMERADOS (1, 2, 3) EN LÍNEA HORIZONTAL: Ingresos, Gastos y
  // Flujo de efectivo total caben los TRES en una sola línea a lo ancho del
  // celular, sin viñetas y sin apilarse en vertical.
  const items = [
    {
      n: 1,
      title: 'Ingresos',
      sub: `${s.nInc} mov.`,
      content: (
        <>
          <p className="break-words text-[0.8125rem] font-bold leading-tight text-green-600 dark:text-green-400"><Money amount={s.inc30} currency={base} /></p>
          <p className="break-words text-[0.5625rem] leading-tight text-muted-foreground"><Money amount={avgInc} currency={base} /> prom. diario</p>
        </>
      ),
    },
    {
      n: 2,
      title: 'Gastos',
      sub: `${s.nExp} mov.`,
      content: (
        <>
          <p className="break-words text-[0.8125rem] font-bold leading-tight text-red-600 dark:text-red-400"><Money amount={s.exp30} currency={base} /></p>
          <p className="break-words text-[0.5625rem] leading-tight text-muted-foreground"><Money amount={avgExp} currency={base} /> prom. diario</p>
        </>
      ),
    },
    {
      n: 3,
      title: 'Flujo total',
      sub: 'Flujo de efectivo · 30 días',
      content: <p className="break-words text-[0.8125rem] font-bold leading-tight tabular-nums"><Money amount={totalFlow} currency={base} /></p>,
    },
  ]
  return (
    <CardContent className="space-y-2.5">
      <div className="grid grid-cols-3 gap-1.5">
        {items.map((it) => (
          <div key={it.n} className="min-w-0 rounded-lg border bg-muted/40 p-1.5">
            <div className="flex items-start gap-1">
              <span
                aria-hidden
                className="flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[0.625rem] font-bold text-primary"
              >
                {it.n}
              </span>
              <p className="min-w-0 flex-1 break-words text-[0.625rem] font-semibold leading-tight text-muted-foreground">{it.title}</p>
            </div>
            <div className="mt-1">{it.content}</div>
            <p className="mt-0.5 break-words text-[0.5625rem] leading-tight text-muted-foreground/80">{it.sub}</p>
          </div>
        ))}
      </div>
      {s.inc30 > 0 && (
        <p className="text-xs text-muted-foreground">
          {s.exp30 > s.inc30
            ? `Gastaste ${formatMoney(s.exp30 - s.inc30, base, rates, { compact: true })} más de lo que ingresó en 30 días.`
            : `Vas en positivo: te quedó ${formatMoney(s.inc30 - s.exp30, base, rates, { compact: true })} libre en 30 días.`}
        </p>
      )}
    </CardContent>
  )
}

function EstructuraGastosCard() {
  const { data } = useApp()
  const rates = (data?.rates ?? []) as Rate[]
  const base = data?.settings.baseCurrency || 'PEN'
  const s = usePanelStats()
  const [more, setMore] = useState(false)
  if (!s) return null
  const total = s.exp30
  const donut = (more ? s.cats : s.cats.slice(0, 4))
  const top = s.cats[0]
  return (
    <CardContent>
      {total === 0 ? (
        <EmptyDonut text="Sin gastos en los últimos 30 días" />
      ) : (
        /* R139 · Círculo ARRIBA centrado y sus datos DEBAJO — el ancho completo
           queda para cada dato, así ninguna palabra se corta ni se sale. */
        <div className="flex flex-col items-center gap-3">
          <div className="relative h-32 w-32 shrink-0 sm:h-40 sm:w-40">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={s.cats.slice(0, 8)} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="92%" paddingAngle={2} strokeWidth={0}>
                  {s.cats.slice(0, 8).map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Tooltip formatter={(v) => formatMoney(Number(v), base, rates)} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-3 text-center">
              <p className="line-clamp-2 break-words text-[0.6875rem] leading-tight text-muted-foreground">{top?.name}</p>
              <p className="text-sm font-bold tabular-nums"><Money amount={top?.value ?? 0} currency={base} /></p>
            </div>
          </div>
          <div className="w-full min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <p className="text-xs text-muted-foreground">Últimos 30 días</p>
              <p className="text-2xl font-bold tabular-nums"><Money amount={total} currency={base} /></p>
            </div>
            <div className="mt-1 space-y-1.5">
              {donut.map((c, i) => (
                <div key={c.name}>
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
                      <span className="min-w-0 break-words">{c.name}</span>
                    </span>
                    <span className="shrink-0 tabular-nums text-muted-foreground"><Money amount={c.value} currency={base} /> · {Math.round((c.value / total) * 100)}%</span>
                  </div>
                  <PctBar className="mt-0.5" pct={(c.value / total) * 100} color={COLORS[i % COLORS.length]} />
                </div>
              ))}
            </div>
            {s.cats.length > 4 && (
              <Button variant="ghost" size="sm" className="mt-1 h-7 w-full text-xs text-muted-foreground" onClick={() => setMore((v) => !v)}>
                {more ? 'Mostrar menos' : `Mostrar más (${s.cats.length - 4})`}
              </Button>
            )}
          </div>
        </div>
      )}
    </CardContent>
  )
}

function GastosCategoriasCard() {
  const { data } = useApp()
  const rates = (data?.rates ?? []) as Rate[]
  const base = data?.settings.baseCurrency || 'PEN'
  const s = usePanelStats()
  const [mode, setMode] = useState<'cats' | 'tags'>('cats')
  if (!s) return null
  const rows = mode === 'cats' ? s.cats : s.merchants
  const total = rows.reduce((sum, r) => sum + r.value, 0)
  return (
    <CardContent>
      <div className="mb-3 inline-flex rounded-lg bg-muted p-0.5" role="group" aria-label="Modo de agrupación">
        {([['cats', 'Categorías'], ['tags', 'Etiquetas']] as const).map(([k, label]) => (
          <button key={k} onClick={() => setMode(k)} aria-pressed={mode === k}
            className={cn('rounded-md px-3 py-1.5 text-xs font-medium transition-colors', mode === k ? 'bg-card shadow-sm' : 'text-muted-foreground')}>
            {label}
          </button>
        ))}
      </div>
      {rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">Sin gastos en los últimos 30 días.</p>
      ) : (
        <div className="space-y-2">
          {rows.slice(0, 7).map((r, i) => (
            <div key={r.name}>
              <div className="flex items-center justify-between text-xs">
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
                  <span className="min-w-0 break-words font-medium">{r.name}</span>
                </span>
                <span className="shrink-0 tabular-nums text-muted-foreground"><Money amount={r.value} currency={base} /></span>
              </div>
              <PctBar className="mt-0.5" pct={total > 0 ? (r.value / total) * 100 : 0} color={COLORS[i % COLORS.length]} />
            </div>
          ))}
        </div>
      )}
      {mode === 'tags' && s.merchants.length === 0 && s.cats.length > 0 && (
        <p className="mt-2 text-xs text-muted-foreground">Consejo: escribe el comercio en el campo “Comercio” al registrar un gasto y aparecerá como etiqueta.</p>
      )}
    </CardContent>
  )
}

const DEBT_GROUPS: { key: string; label: string; types: string[]; words: string[] }[] = [
  { key: 'leasing', label: 'Leasing', types: [], words: ['leasing'] },
  { key: 'prestamos', label: 'Préstamos', types: ['prestamos'], words: ['prestam', 'préstam'] },
  { key: 'hipoteca', label: 'Hipoteca', types: ['hipoteca'], words: ['hipotec', 'casa', 'vivienda'] },
  { key: 'tarjetas', label: 'Tarjetas', types: ['tarjeta'], words: ['tarjeta'] },
]

function DeudasRecurrentesCard() {
  const { data } = useApp()
  const rates = (data?.rates ?? []) as Rate[]
  const base = data?.settings.baseCurrency || 'PEN'
  const today = todayStr()
  const s = usePanelStats()
  if (!data || !s) return null
  const from30 = addDays(today, -29)
  const amounts = DEBT_GROUPS.map((g) => {
    let sum = 0
    // pagos registrados en cuentas del tipo correspondiente (últimos 30 días)
    const accIds = data.accounts.filter((a) => g.types.includes(a.type)).map((a) => a.id)
    for (const t of data.transactions) {
      if (t.kind !== 'expense' || t.date < from30 || t.date > today) continue
      if (accIds.includes(t.accountId)) sum += t.amountBase
    }
    // pagos de deudas cuyo nombre coincide (últimos 30 días)
    const matchedDebts = data.debts.filter((d) => g.words.some((w) => d.name.toLowerCase().includes(w)) || g.types.includes(d.direction === 'owe' ? 'prestamos' : ''))
    for (const p of data.debtPayments) {
      if (p.date < from30 || p.date > today) continue
      if (matchedDebts.some((d) => d.id === p.debtId)) sum += convert(p.amount, p.currency, base, rates, base)
    }
    return { label: g.label, sum }
  })
  const total = amounts.reduce((acc, a) => acc + a.sum, 0)
  return (
    <CardContent className="space-y-2.5">
      {amounts.map((a) => (
        <div key={a.label} className="flex items-center justify-between rounded-lg bg-muted/60 px-3 py-2.5 text-sm">
          <span className="font-medium">{a.label}</span>
          <span className={cn('font-semibold tabular-nums', a.sum > 0 ? 'text-red-600 dark:text-red-400' : 'text-muted-foreground')}>
            <Money amount={a.sum} currency={base} />
          </span>
        </div>
      ))}
      <div className="flex items-center justify-between border-t pt-2 text-sm">
        <span className="font-medium">Total 30 días</span>
        <span className="font-bold tabular-nums"><Money amount={total} currency={base} /></span>
      </div>
      <p className="text-xs text-muted-foreground">Incluye gastos en cuentas de crédito y pagos de deuda registrados. Nombra tus deudas (“Préstamo auto”, “Hipoteca casa”) para agruparlas aquí.</p>
    </CardContent>
  )
}

function DeudaIngresosCard() {
  const { data } = useApp()
  const rates = (data?.rates ?? []) as Rate[]
  const base = data?.settings.baseCurrency || 'PEN'
  const s = usePanelStats()
  if (!s) return null
  const income = s.inc30
  const ratio = income > 0 ? Math.min(100, (s.totalDebt / income) * 100) : (s.totalDebt > 0 ? 100 : 0)
  const donutData = [
    { name: 'Deuda', value: s.totalDebt },
    { name: 'Ingresos 30d', value: income },
  ].filter((d) => d.value > 0)
  const verdict = ratio === 0 ? 'Sin deuda: excelente' : ratio <= 20 ? 'Nivel sano' : ratio <= 40 ? 'Nivel moderado' : 'Nivel alto'
  return (
    <CardContent>
      {donutData.length === 0 ? (
        <EmptyDonut text="Registra ingresos o deudas para ver la relación" />
      ) : (
        /* R139 · Círculo (dona) ARRIBA centrado y sus datos DEBAJO — sin
           columnas aplastadas, el texto siempre envuelve y nunca se corta. */
        <div className="flex flex-col items-center gap-3">
          <div className="relative h-32 w-32 shrink-0 sm:h-40 sm:w-40">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={donutData} dataKey="value" nameKey="name" innerRadius="60%" outerRadius="90%" paddingAngle={2} strokeWidth={0}>
                  {donutData.map((_, i) => <Cell key={i} fill={i === 0 ? '#EF4444' : '#10B981'} />)}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <p className={cn('text-xl font-bold sm:text-2xl', ratio > 40 ? 'text-red-600 dark:text-red-400' : ratio > 20 ? 'text-amber-600 dark:text-amber-400' : 'text-green-600 dark:text-green-400')}>{ratio.toFixed(0)}%</p>
            </div>
          </div>
          <div className="w-full min-w-0 space-y-2 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
              <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground"><span className="h-2.5 w-2.5 shrink-0 rounded-full bg-red-500" /> Deuda total</span>
              <span className="shrink-0 font-semibold tabular-nums"><Money amount={s.totalDebt} currency={base} /></span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
              <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground"><span className="h-2.5 w-2.5 shrink-0 rounded-full bg-green-500" /> Ingresos 30 días</span>
              <span className="shrink-0 font-semibold tabular-nums"><Money amount={income} currency={base} /></span>
            </div>
            <p className={cn('break-words rounded-lg px-2.5 py-1.5 text-xs font-semibold',
              ratio > 40 ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300' : ratio > 20 ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300' : 'bg-green-100 text-green-700 dark:bg-green-950/60 dark:text-green-300')}>
              {verdict}: lo ideal es deber menos de 2 meses de tus ingresos (≤ 20%).
            </p>
          </div>
        </div>
      )}
    </CardContent>
  )
}

function LibroIngresosCard() {
  const { data } = useApp()
  const base = data?.settings.baseCurrency || 'PEN'
  const s = usePanelStats()
  if (!s) return null
  const total = s.inc30 + s.exp30
  const prevTotal = s.incPrev + s.expPrev
  const top = s.cats[0]
  return (
    <CardContent className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-xs text-muted-foreground">Movido en 30 días</p>
          <p className="text-2xl font-bold"><Money amount={total} currency={base} /></p>
        </div>
        <DeltaBadge current={total} previous={prevTotal} label="vs 30 días previos" />
      </div>
      <div className="grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-lg bg-green-500/10 p-2.5">
          <p className="text-xs text-muted-foreground">Ingresos</p>
          <p className="font-semibold text-green-600 dark:text-green-400"><Money amount={s.inc30} currency={base} /></p>
        </div>
        <div className="rounded-lg bg-red-500/10 p-2.5">
          <p className="text-xs text-muted-foreground">Gastos</p>
          <p className="font-semibold text-red-600 dark:text-red-400"><Money amount={s.exp30} currency={base} /></p>
        </div>
      </div>
      {top && s.exp30 > 0 && (
        <div className="space-y-1.5">
          {s.cats.slice(0, 2).map((c) => (
            <div key={c.name} className="flex items-center justify-between text-xs">
              <span className="min-w-0 break-words text-muted-foreground">de las cuales {c.name}</span>
              <span className="shrink-0 font-semibold tabular-nums"><Money amount={c.value} currency={base} /></span>
            </div>
          ))}
        </div>
      )}
    </CardContent>
  )
}

function SaludFinancieraCard() {
  const { data } = useApp()
  const base = data?.settings.baseCurrency || 'PEN'
  const s = usePanelStats()
  if (!data || !s) return null
  const savingsRate = s.inc30 > 0 ? (s.inc30 - s.exp30) / s.inc30 : 0
  const pAhorro = Math.max(0, Math.min(40, Math.round(savingsRate * 80))) // 50% ahorro = tope
  const budgets = data.budgets
  const okBudgets = budgets.length === 0 ? 1 : budgets.filter((b) => {
    if (b.amount <= 0) return true
    let spent = 0
    const from = b.period === 'daily' ? todayStr() : b.period === 'weekly' ? addDays(todayStr(), -6) : monthKey(todayStr())
    for (const t of data.transactions) {
      if (t.kind !== 'expense') continue
      if (b.categoryId && t.categoryId !== b.categoryId) continue
      const inP = b.period === 'monthly' ? t.date.slice(0, 7) === from : t.date >= from
      if (inP) spent += t.amountBase
    }
    return spent <= b.amount
  }).length / budgets.length
  const pPresup = Math.round(okBudgets * 30)
  const pDeuda = s.inc30 > 0 ? Math.max(0, 30 - Math.min(30, (s.totalDebt / (s.inc30 * 2)) * 30)) : 15
  const score = Math.min(100, pAhorro + pPresup + Math.round(pDeuda))
  const tone = score >= 70 ? 'text-green-600 dark:text-green-400' : score >= 40 ? 'text-amber-600 dark:text-amber-400' : 'text-red-600 dark:text-red-400'
  const tips: string[] = []
  if (savingsRate < 0.1) tips.push('Intenta ahorrar al menos el 10% de tus ingresos.')
  if (budgets.length === 0) tips.push('Crea presupuestos para controlar categorías clave.')
  if (s.totalDebt > s.inc30 * 2) tips.push('Tu deuda supera 2 meses de ingresos: prioriza pagarla.')
  if (tips.length === 0) tips.push('Vas muy bien: mantén el ritmo y revisa tus metas cada mes.')
  return (
    <CardContent className="space-y-3">
      {/* R139 · Medidor (círculo) ARRIBA centrado y sus datos DEBAJO */}
      <div className="flex flex-col items-center gap-3">
        <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
          <svg viewBox="0 0 36 36" className="h-24 w-24 -rotate-90">
            <circle cx="18" cy="18" r="15.5" fill="none" className="stroke-muted" strokeWidth="4" />
            <circle cx="18" cy="18" r="15.5" fill="none" className={cn('stroke-current', tone)} strokeWidth="4" strokeLinecap="round" strokeDasharray={`${(score / 100) * 97.4} 97.4`} />
          </svg>
          <span className={cn('absolute text-xl font-bold', tone)}>{score}</span>
        </div>
        <div className="w-full min-w-0 space-y-1.5 text-sm">
          <div className="flex items-center justify-between text-xs"><span className="text-muted-foreground">Ahorro</span><span className="font-semibold">{pAhorro}/40</span></div>
          <div className="flex items-center justify-between text-xs"><span className="text-muted-foreground">Presupuestos</span><span className="font-semibold">{pPresup}/30</span></div>
          <div className="flex items-center justify-between text-xs"><span className="text-muted-foreground">Deuda</span><span className="font-semibold">{Math.round(pDeuda)}/30</span></div>
        </div>
      </div>
      <ul className="space-y-1.5">
        {tips.map((t) => (
          <li key={t} className="flex items-start gap-2 rounded-lg bg-muted/60 px-2.5 py-2 text-xs">
            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" /> {t}
          </li>
        ))}
      </ul>
    </CardContent>
  )
}

function RitmoGastoCard() {
  const { data } = useApp()
  const base = data?.settings.baseCurrency || 'PEN'
  const s = usePanelStats()
  if (!s) return null
  const today = new Date()
  const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate()
  const dayNow = today.getDate()
  const daysLeft = Math.max(1, daysInMonth - dayNow)
  const avgDaily = s.exp30 / 30
  const disponible = Math.max(0, s.derived.totalBalanceBase + s.inc30 - s.exp30)
  const sugerido = disponible / daysLeft
  const over = avgDaily > sugerido
  return (
    <CardContent className="space-y-3">
      <div className="grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-lg bg-muted/60 p-2.5">
          <p className="text-xs text-muted-foreground">Gasto diario habitual</p>
          <p className="mt-0.5 font-semibold"><Money amount={avgDaily} currency={base} /></p>
        </div>
        <div className={cn('rounded-lg p-2.5', over ? 'bg-amber-500/10' : 'bg-green-500/10')}>
          <p className="text-xs text-muted-foreground">Disponible por día ({daysLeft} días)</p>
          <p className={cn('mt-0.5 font-semibold', over ? 'text-amber-600 dark:text-amber-400' : 'text-green-600 dark:text-green-400')}><Money amount={sugerido} currency={base} /></p>
        </div>
      </div>
      <PctBar pct={sugerido > 0 ? Math.min(100, (avgDaily / sugerido) * 100) : 100} color={over ? '#F59E0B' : '#10B981'} />
      <p className="text-xs text-muted-foreground">
        {over
          ? `Estás gastando ${((avgDaily / Math.max(0.01, sugerido) - 1) * 100).toFixed(0)}% más rápido de lo sugerido para llegar a fin de mes.`
          : 'Tu ritmo de gasto va dentro de lo que te permite llegar tranquilo a fin de mes.'}
      </p>
    </CardContent>
  )
}

function PatrimonioCard() {
  const { data } = useApp()
  const base = data?.settings.baseCurrency || 'PEN'
  const s = usePanelStats()
  if (!s) return null
  const d = s.derived
  const activos = [
    { name: 'Cuentas', value: Math.max(0, d.totalBalanceBase), color: '#10B981' },
    { name: 'Inversiones', value: d.investmentsValueBase, color: '#8B5CF6' },
    { name: 'Metas', value: d.savingsBase, color: '#14B8A6' },
    { name: 'Por cobrar', value: d.debtsLendBase, color: '#3B82F6' },
  ]
  const deudas = d.debtsOwedBase + d.creditAccountsDebtBase
  const totalActivos = activos.reduce((acc, a) => acc + a.value, 0)
  return (
    <CardContent className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground">Patrimonio neto</p>
        <p className="text-2xl font-bold"><Money amount={d.netWorthBase} currency={base} /></p>
      </div>
      <div className="flex h-3 w-full overflow-hidden rounded-full bg-muted">
        {totalActivos > 0 && activos.filter((a) => a.value > 0).map((a) => (
          <div key={a.name} style={{ width: `${(a.value / totalActivos) * 100}%`, background: a.color }} />
        ))}
      </div>
      <div className="space-y-1.5 text-sm">
        {activos.filter((a) => a.value > 0).map((a) => (
          <div key={a.name} className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: a.color }} /> {a.name}</span>
            <span className="font-semibold tabular-nums"><Money amount={a.value} currency={base} /></span>
          </div>
        ))}
        <div className="flex items-center justify-between border-t pt-1.5 text-xs">
          <span className="flex items-center gap-1.5 text-muted-foreground"><span className="h-2.5 w-2.5 rounded-full bg-red-500" /> Deudas</span>
          <span className="font-semibold tabular-nums text-red-600 dark:text-red-400">− <Money amount={deudas} currency={base} /></span>
        </div>
      </div>
    </CardContent>
  )
}

function DistribucionActivosCard() {
  const { data } = useApp()
  const rates = (data?.rates ?? []) as Rate[]
  const base = data?.settings.baseCurrency || 'PEN'
  const s = usePanelStats()
  if (!data || !s) return null
  const byType = new Map<string, number>()
  for (const a of data.accounts) {
    const v = s.derived.accountBalancesBase[a.id]
    if (v <= 0) continue
    const label = ACCOUNT_TYPE_LABEL[a.type] ?? 'Otro'
    byType.set(label, (byType.get(label) ?? 0) + v)
  }
  const rows = [...byType.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)
  const total = rows.reduce((acc, r) => acc + r.value, 0)
  return (
    <CardContent>
      {rows.length === 0 ? (
        <EmptyDonut text="Sin saldos positivos todavía" />
      ) : (
        <div className="flex flex-col items-center gap-4">
          <div className="h-36 w-full max-w-[11.25rem] shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={rows.slice(0, 8)} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="88%" paddingAngle={2} strokeWidth={0}>
                  {rows.slice(0, 8).map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Tooltip formatter={(v) => formatMoney(Number(v), base, rates)} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="w-full min-w-0 space-y-1.5">
            {rows.slice(0, 6).map((r, i) => (
              <div key={r.name} className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs">
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
                  <span className="min-w-0 break-words">{r.name}</span>
                </span>
                <span className="shrink-0 tabular-nums text-muted-foreground"><Money amount={r.value} currency={base} /> · {Math.round((r.value / total) * 100)}%</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </CardContent>
  )
}

/* ---------- Tarjetas de saldo (pestaña Saldo) ---------- */

function BalanceDelta({ current, previous }: { current: number; previous: number }) {
  // sin % significativo si el punto de partida es 0 o negativo (el % se dispara)
  if (previous <= 0) return null
  const delta = ((current - previous) / Math.abs(previous)) * 100
  const up = delta >= 0
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold',
      up ? 'bg-green-100 text-green-700 dark:bg-green-950/60 dark:text-green-300' : 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300')}>
      {up ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
      {up ? '+' : ''}{delta.toFixed(0)}% vs hace 30 días
    </span>
  )
}

function SaldoActualCard() {
  const { data } = useApp()
  const base = data?.settings.baseCurrency || 'PEN'
  const s = usePanelStats()
  if (!s) return null
  const past = s.derived.totalBalanceBase - (s.inc30 - s.exp30)
  return (
    <CardContent className="space-y-2">
      <p className="text-xs text-muted-foreground">Hoy</p>
      <p className="text-3xl font-bold tracking-tight"><Money amount={s.derived.totalBalanceBase} currency={base} /></p>
      <BalanceDelta current={s.derived.totalBalanceBase} previous={past} />
      <p className="text-xs text-muted-foreground">
        Hace 30 días tu saldo era <Money amount={past} currency={base} className="font-semibold text-foreground" />.
      </p>
    </CardContent>
  )
}

function TendenciaSaldoCard() {
  const { data } = useApp()
  const base = data?.settings.baseCurrency || 'PEN'
  const today = todayStr()
  const s = usePanelStats()
  const series = useMemo(() => {
    if (!data || !s) return []
    const netByDay = new Map<string, number>()
    for (const t of data.transactions) {
      if (t.kind === 'transfer') continue // una transferencia no cambia el total consolidado
      const delta = t.kind === 'income' ? t.amountBase : -t.amountBase
      netByDay.set(t.date, (netByDay.get(t.date) ?? 0) + delta)
    }
    let bal = s.derived.totalBalanceBase
    const arr: { name: string; Saldo: number }[] = []
    for (let i = 0; i < 30; i++) {
      const d = addDays(today, -i)
      arr.push({ name: fmtDate(d), Saldo: Math.round(bal * 100) / 100 })
      bal -= netByDay.get(d) ?? 0
    }
    return arr.reverse()
  }, [data, s, today])
  if (!s || series.length === 0) return null
  const first = series[0].Saldo
  const last = series[series.length - 1].Saldo
  return (
    <CardContent className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">Hoy</p>
        <BalanceDelta current={last} previous={first} />
      </div>
      <p className="text-2xl font-bold tracking-tight"><Money amount={last} currency={base} /></p>
      <div className="h-40 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={series} margin={{ left: 0, right: 8, top: 6, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="name" tick={{ fontSize: 10 }} minTickGap={30} />
            <YAxis tick={{ fontSize: 10 }} width={56} tickFormatter={(v) => formatMoney(Number(v), base, [], { compact: true })} />
            <Tooltip formatter={(v) => formatMoney(Number(v), base)} />
            <Line type="monotone" dataKey="Saldo" stroke="#3B82F6" strokeWidth={2.5} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="text-xs text-muted-foreground">Evolución diaria de tu saldo consolidado en los últimos 30 días.</p>
    </CardContent>
  )
}

function SaldoMonedasCard() {
  const { data } = useApp()
  const rates = (data?.rates ?? []) as Rate[]
  const base = data?.settings.baseCurrency || 'PEN'
  const s = usePanelStats()
  if (!data || !s) return null
  const byCur = new Map<string, number>()
  for (const a of data.accounts) {
    const v = s.derived.accountBalances[a.id] ?? 0
    byCur.set(a.currency, (byCur.get(a.currency) ?? 0) + v)
  }
  const rows = [...byCur.entries()]
    .map(([code, raw]) => ({ code, raw, valueBase: convert(raw, code, base, rates, base) }))
    .sort((a, b) => Math.abs(b.valueBase) - Math.abs(a.valueBase))
  const maxAbs = Math.max(...rows.map((r) => Math.abs(r.valueBase)), 1)
  return (
    <CardContent className="space-y-3">
      <p className="text-xs text-muted-foreground">Total en {base}</p>
      <p className="text-2xl font-bold"><Money amount={s.derived.totalBalanceBase} currency={base} /></p>
      {rows.map((r) => (
        <div key={r.code}>
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium">{r.code}</span>
            <span className={cn('tabular-nums', r.raw < 0 ? 'text-red-600 dark:text-red-400' : 'text-muted-foreground')}>
              {symbolOf(r.code, rates)}{new Intl.NumberFormat('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(r.raw)}
            </span>
          </div>
          <PctBar className="mt-0.5" pct={(Math.abs(r.valueBase) / maxAbs) * 100} color="#3B82F6" />
        </div>
      ))}
      {rows.length === 1 && <p className="text-xs text-muted-foreground">Todas tus cuentas usan {rows[0].code}. Agrega una cuenta en otra moneda para comparar.</p>}
    </CardContent>
  )
}

function SaldoCuentasCard() {
  const { data } = useApp()
  const base = data?.settings.baseCurrency || 'PEN'
  const s = usePanelStats()
  if (!data || !s) return null
  const rows = data.accounts
    .map((a) => ({ id: a.id, name: a.name, color: a.color, value: s.derived.accountBalancesBase[a.id] ?? 0 }))
    .sort((a, b) => b.value - a.value)
  return (
    <CardContent className="space-y-2.5">
      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground">Total del hogar</p>
        <p className="text-xl font-bold"><Money amount={s.derived.totalBalanceBase} currency={base} /></p>
      </div>
      <div className="space-y-1.5">
        {rows.map((r) => (
          <div key={r.id} className="flex items-center justify-between text-sm">
            <span className="flex min-w-0 items-center gap-2">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: r.color }} />
              <span className="min-w-0 break-words">{r.name}</span>
            </span>
            <span className={cn('shrink-0 font-semibold tabular-nums', r.value < 0 && 'text-red-600 dark:text-red-400')}>
              <Money amount={r.value} currency={base} />
            </span>
          </div>
        ))}
      </div>
    </CardContent>
  )
}

/* ---------- Pronóstico y próximos pagos ---------- */

function PronosticoSaldoCard() {
  const { data } = useApp()
  const rates = (data?.rates ?? []) as Rate[]
  const base = data?.settings.baseCurrency || 'PEN'
  const today = todayStr()
  const s = usePanelStats()
  if (!data || !s) return null
  // Pagos e ingresos programados: expandir cada planificación dentro de los próximos 30 días
  const to = addDays(today, 30)
  let planInc = 0
  let planExp = 0
  for (const p of data.planned) {
    if (!p.active) continue
    let d = p.nextDate
    let guard = 0
    while (d <= to && guard < 120) {
      if (d >= today) {
        const amt = convert(p.amount, p.currency, base, rates, base)
        if (p.kind === 'expense') planExp += amt
        else planInc += amt
      }
      d = advance(d, p.frequency)
      guard++
    }
  }
  const gastosPrevistos = s.exp30 // ritmo de gasto de los últimos 30 días
  const inicial = s.derived.totalBalanceBase
  const final = inicial + planInc - planExp - gastosPrevistos
  const suficiente = final >= 0
  const bars = [
    { name: 'Saldo inicial', value: Math.round(inicial * 100) / 100, fill: '#3B82F6' },
    { name: 'Ingresos prev.', value: Math.round(planInc * 100) / 100, fill: '#10B981' },
    { name: 'Gastos prev.', value: Math.round(-gastosPrevistos * 100) / 100, fill: '#EF4444' },
    { name: 'Pagos progr.', value: Math.round(-planExp * 100) / 100, fill: '#EF4444' },
    { name: 'Saldo final', value: Math.round(final * 100) / 100, fill: final >= 0 ? '#10B981' : '#EF4444' },
  ]
  return (
    <CardContent className="space-y-3">
      <div>
        <p className="text-xs text-muted-foreground">Saldo proyectado en 30 días</p>
        <p className={cn('text-3xl font-bold tracking-tight', final < 0 ? 'text-red-600 dark:text-red-400' : 'text-green-600 dark:text-green-400')}>
          <Money amount={final} currency={base} />
        </p>
      </div>
      <div className="h-44 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={bars} layout="vertical" margin={{ left: 4, right: 12, top: 4, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" horizontal={false} />
            <XAxis type="number" tick={{ fontSize: 10 }} tickFormatter={(v) => formatMoney(Number(v), base, rates, { compact: true })} />
            <YAxis type="category" dataKey="name" width={78} tick={{ fontSize: 10.5 }} />
            <Tooltip formatter={(v) => formatMoney(Number(v), base, rates)} />
            <Bar dataKey="value" maxBarSize={16} radius={[0, 4, 4, 0]}>
              {bars.map((b, i) => <Cell key={i} fill={b.fill} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[0.6875rem] text-muted-foreground">
        <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-500" /> Positivo</span>
        <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-red-500" /> Negativo</span>
        <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-blue-500" /> Pronóstico</span>
      </div>
      <p className={cn('rounded-lg px-2.5 py-2 text-xs font-semibold',
        suficiente ? 'bg-green-100 text-green-700 dark:bg-green-950/60 dark:text-green-300' : 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300')}>
        {suficiente
          ? 'Sí: con tus ingresos previstos cubrirías tus pagos programados y tu gasto habitual.'
          : 'Ojo: según tu ritmo de gasto podrías quedarte sin fondos. Revisa los pagos programados o reduce gastos.'}
      </p>
      <p className="text-[0.6875rem] text-muted-foreground">
        Estimación: suma tus pagos planificados de los próximos 30 días ({formatMoney(planExp, base, rates, { compact: true })}) y tu gasto promedio diario ({formatMoney(s.exp30 / 30, base, rates, { compact: true })}). No es una promesa.
      </p>
    </CardContent>
  )
}

function ProximosPagosCard() {
  const { data, setView } = useApp()
  const today = todayStr()
  if (!data) return null
  const rows = data.planned
    .filter((p) => p.active && daysBetween(today, p.nextDate) >= 0 && daysBetween(today, p.nextDate) <= 30)
    .sort((a, b) => a.nextDate.localeCompare(b.nextDate))
    .slice(0, 6)
  return (
    <CardContent className="space-y-2">
      {rows.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-4 text-center">
          <CalendarClock className="h-8 w-8 text-muted-foreground/40" />
          <p className="text-sm text-muted-foreground">Sin pagos programados en los próximos 30 días.</p>
          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setView('planned')}>
            <Plus className="h-3.5 w-3.5" /> Crear pago planificado
          </Button>
        </div>
      ) : (
        <>
          {rows.map((p) => (
            <div key={p.id} className="flex items-center gap-2.5 rounded-lg bg-muted/50 px-2.5 py-2">
              <DaysBadge days={daysBetween(today, p.nextDate)} />
              <div className="min-w-0 flex-1">
                <p className="break-words text-sm font-medium leading-snug">{p.name}</p>
                <p className="text-[0.6875rem] text-muted-foreground">{FREQ_LABEL[p.frequency] ?? p.frequency} · {fmtDate(p.nextDate)}</p>
              </div>
              <span className={cn('shrink-0 text-sm font-semibold tabular-nums', p.kind === 'income' ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400')}>
                <Money amount={p.amount} currency={p.currency} />
              </span>
            </div>
          ))}
          <Button variant="ghost" size="sm" className="w-full text-xs text-muted-foreground" onClick={() => setView('planned')}>
            Ver todos los pagos planificados
          </Button>
        </>
      )}
    </CardContent>
  )
}

/* ---------- Tarjetas nuevas: registros recientes · comparación · activos financieros ---------- */

function RegistrosRecientesCard() {
  const { data } = useApp()
  const rates = (data?.rates ?? []) as Rate[]
  const base = data?.settings.baseCurrency || 'PEN'
  const today = todayStr()
  const [more, setMore] = useState(false)
  if (!data) return null
  const from30 = addDays(today, -29)
  const rows = [...data.transactions]
    .filter((t) => t.date >= from30 && t.date <= today && t.kind !== 'transfer')
    .sort((a, b) => b.date.localeCompare(a.date))
  const total = rows.reduce((s, t) => s + (t.kind === 'income' ? t.amountBase : -t.amountBase), 0)
  const dayLabel = (d: string) => (d === today ? 'Hoy' : d === addDays(today, -1) ? 'Ayer' : fmtDate(d))
  const shown = more ? rows.slice(0, 15) : rows.slice(0, 5)
  return (
    <CardContent className="space-y-2">
      <div className="flex items-center justify-between rounded-lg bg-muted/60 px-3 py-2 text-sm">
        <span className="font-medium">Neto de los últimos 30 días</span>
        <span className={cn('font-bold tabular-nums', total >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400')}>
          <Money amount={total} currency={base} />
        </span>
      </div>
      {shown.length === 0 ? (
        <p className="py-4 text-center text-sm text-muted-foreground">Sin movimientos en los últimos 30 días.</p>
      ) : (
        <div className="divide-y divide-border/60">
          {shown.map((t) => {
            const cat = data.categories.find((c) => c.id === t.categoryId)
            return (
              <div key={t.id} className="flex items-center gap-2.5 py-2">
                <span className="min-w-0 flex-1 break-words text-sm font-medium leading-snug">{t.merchant || cat?.name || 'Movimiento'}</span>
                <span className="shrink-0 text-[0.6875rem] text-muted-foreground">{dayLabel(t.date)}</span>
                <span className={cn('shrink-0 text-sm font-semibold tabular-nums', t.kind === 'income' ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400')}>
                  <Money amount={t.amountBase} currency={base} signed={t.kind === 'income'} />
                </span>
              </div>
            )
          })}
        </div>
      )}
      {rows.length > 5 && (
        <Button variant="ghost" size="sm" className="w-full text-xs text-muted-foreground" onClick={() => setMore((v) => !v)}>
          {more ? 'Mostrar menos' : `Mostrar más (${rows.length - 5})`}
        </Button>
      )}
    </CardContent>
  )
}

function ComparacionPeriodosCard() {
  const { data } = useApp()
  const rates = (data?.rates ?? []) as Rate[]
  const base = data?.settings.baseCurrency || 'PEN'
  const today = todayStr()
  const [metric, setMetric] = useState<'net' | 'exp' | 'inc'>('net')

  const chart = useMemo(() => {
    if (!data) return null
    const mk = (start: string) => {
      const map = new Map<string, { inc: number; exp: number }>()
      for (const t of data.transactions) {
        if (t.date < start || t.date >= addDays(start, 30)) continue
        const e = map.get(t.date) ?? { inc: 0, exp: 0 }
        if (t.kind === 'income') e.inc += t.amountBase
        else if (t.kind === 'expense') e.exp += t.amountBase
        map.set(t.date, e)
      }
      return map
    }
    const cur = mk(addDays(today, -29))
    const prev = mk(addDays(today, -59))
    const lastYear = mk(addDays(today, -364))
    const rows = Array.from({ length: 30 }, (_, i) => {
      const d = addDays(today, -29 + i)
      const c = cur.get(d) ?? { inc: 0, exp: 0 }
      const p = prev.get(addDays(d, -30)) ?? { inc: 0, exp: 0 }
      const y = lastYear.get(addDays(d, -335)) ?? { inc: 0, exp: 0 }
      const val = (e: { inc: number; exp: number }) => (metric === 'inc' ? e.inc : metric === 'exp' ? e.exp : e.inc - e.exp)
      return {
        day: fmtDate(d),
        Actual: Math.round(val(c) * 100) / 100,
        Anterior: Math.round(val(p) * 100) / 100,
        'Año pasado': Math.round(val(y) * 100) / 100,
      }
    })
    const sum = (m: Map<string, { inc: number; exp: number }>) => [...m.values()].reduce((s, e) => s + (metric === 'inc' ? e.inc : metric === 'exp' ? e.exp : e.inc - e.exp), 0)
    return { rows, cur: sum(cur), prev: sum(prev), year: sum(lastYear) }
  }, [data, today, metric])

  if (!data || !chart) return null

  const METRICS: [typeof metric, string][] = [['net', 'Flujo de caja'], ['exp', 'Gastos'], ['inc', 'Ingresos']]
  const color = metric === 'exp' ? '#EF4444' : '#3B82F6'
  const fmt = (v: number | string) => formatMoney(Number(v), base, rates, { compact: true })

  return (
    <CardContent className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Métrica a comparar">
        {METRICS.map(([k, label]) => (
          <button key={k} onClick={() => setMetric(k)} aria-pressed={metric === k}
            className={cn('rounded-full px-3 py-1 text-xs font-medium transition-colors', metric === k ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground')}>
            {label}
          </button>
        ))}
      </div>
      <div className="h-48 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chart.rows} margin={{ left: -12, right: 6, top: 6 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="day" tick={{ fontSize: 10 }} interval={9} />
            <YAxis tick={{ fontSize: 10 }} tickFormatter={(v) => formatMoney(Number(v), base, rates, { compact: true })} />
            <Tooltip formatter={fmt} labelStyle={{ fontSize: 11 }} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            <Area type="monotone" dataKey="Actual" stroke={color} fill={color} fillOpacity={0.18} strokeWidth={2} />
            <Area type="monotone" dataKey="Anterior" stroke="#94A3B8" fill="#94A3B8" fillOpacity={0.1} strokeWidth={1.5} strokeDasharray="5 3" />
            <Area type="monotone" dataKey="Año pasado" stroke="#C4B5FD" fill="#C4B5FD" fillOpacity={0.1} strokeWidth={1.5} strokeDasharray="2 3" />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div className="grid grid-cols-3 gap-2 text-center text-xs">
        <div className="rounded-lg bg-muted/60 p-2">
          <p className="text-muted-foreground">Actual (30d)</p>
          <p className="mt-0.5 font-bold tabular-nums"><Money amount={chart.cur} currency={base} /></p>
        </div>
        <div className="rounded-lg bg-muted/60 p-2">
          <p className="text-muted-foreground">Anterior</p>
          <p className="mt-0.5 font-semibold tabular-nums text-muted-foreground"><Money amount={chart.prev} currency={base} /></p>
        </div>
        <div className="rounded-lg bg-muted/60 p-2">
          <p className="text-muted-foreground">Año pasado</p>
          <p className="mt-0.5 font-semibold tabular-nums text-muted-foreground"><Money amount={chart.year} currency={base} /></p>
        </div>
      </div>
    </CardContent>
  )
}

function ActivosFinancierosCard() {
  const { data } = useApp()
  const rates = (data?.rates ?? []) as Rate[]
  const base = data?.settings.baseCurrency || 'PEN'
  const s = usePanelStats()
  if (!data || !s) return null
  const cash = Math.max(0, s.derived.totalBalanceBase)
  const inv = s.derived.investmentsValueBase
  const total = cash + inv
  const pct = total > 0 ? (inv / total) * 100 : 0
  const donut = [
    { name: 'Invertido', value: inv },
    { name: 'Efectivo y cuentas', value: cash },
  ].filter((d) => d.value > 0)
  const rows = [
    { name: 'INVERSIONES', amount: inv, color: '#8B5CF6' },
    ...[...data.accounts]
      .map((a) => ({ name: a.name, amount: Math.max(0, s.derived.accountBalancesBase[a.id] ?? 0), color: a.color }))
      .filter((r) => r.amount > 0)
      .sort((a, b) => b.amount - a.amount),
  ].filter((r) => r.amount > 0 || r.name === 'INVERSIONES')
  return (
    <CardContent className="space-y-3">
      {total <= 0 ? (
        <EmptyDonut text="Registra cuentas o inversiones para ver el porcentaje invertido" />
      ) : (
        <div className="flex flex-col items-center gap-4">
          <div className="relative h-36 w-full max-w-[11.25rem] shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={donut} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="90%" paddingAngle={2} strokeWidth={0}>
                  {donut.map((d, i) => <Cell key={i} fill={i === 0 ? '#8B5CF6' : '#10B981'} />)}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <p className="text-xl font-bold">{pct.toFixed(0)}%</p>
              <p className="text-[0.625rem] text-muted-foreground">invertido</p>
            </div>
          </div>
          <div className="w-full min-w-0 space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Activos financieros totales</span>
              <span className="font-bold tabular-nums"><Money amount={total} currency={base} /></span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Invertido</span>
              <span className="font-semibold tabular-nums text-purple-600 dark:text-purple-400"><Money amount={inv} currency={base} /></span>
            </div>
            <div className="overflow-hidden rounded-lg border">
              {rows.map((r, i) => (
                <div key={r.name + i} className="flex items-center justify-between gap-2 border-b px-2.5 py-1.5 text-xs last:border-b-0">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: r.color }} />
                    <span className="min-w-0 break-words font-medium uppercase leading-snug">{r.name}</span>
                  </span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">
                    {formatMoney(r.amount, base, rates, { compact: true })} · {total > 0 ? Math.round((r.amount / total) * 100) : 0}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </CardContent>
  )
}

function CardBody({ id }: { id: string }) {
  switch (id) {
    case 'saldo-actual': return <SaldoActualCard />
    case 'tendencia-saldo': return <TendenciaSaldoCard />
    case 'saldo-monedas': return <SaldoMonedasCard />
    case 'saldo-cuentas': return <SaldoCuentasCard />
    case 'pronostico-saldo': return <PronosticoSaldoCard />
    case 'proximos-pagos': return <ProximosPagosCard />
    case 'flujo-caja': return <FlujoCajaCard />
    case 'estructura-gastos': return <EstructuraGastosCard />
    case 'gastos-categorias': return <GastosCategoriasCard />
    case 'deudas-recurrentes': return <DeudasRecurrentesCard />
    case 'deuda-ingresos': return <DeudaIngresosCard />
    case 'libro-ingresos': return <LibroIngresosCard />
    case 'comparacion-periodos': return <ComparacionPeriodosCard />
    case 'activos-financieros': return <ActivosFinancierosCard />
    case 'registros-recientes': return <RegistrosRecientesCard />
    case 'salud-financiera': return <SaludFinancieraCard />
    case 'ritmo-gasto': return <RitmoGastoCard />
    case 'patrimonio': return <PatrimonioCard />
    case 'distribucion-activos': return <DistribucionActivosCard />
    default: return null
  }
}

const CARD_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  'saldo-actual': Wallet,
  'tendencia-saldo': ChartLine,
  'saldo-monedas': Coins,
  'saldo-cuentas': Landmark,
  'pronostico-saldo': Waves,
  'proximos-pagos': CalendarClock,
  'flujo-caja': Wallet,
  'estructura-gastos': ChartPie,
  'gastos-categorias': Tags,
  'deudas-recurrentes': CreditCard,
  'deuda-ingresos': Scale,
  'libro-ingresos': ReceiptText,
  'comparacion-periodos': ChartLine,
  'activos-financieros': TrendingUp,
  'registros-recientes': ReceiptText,
  'salud-financiera': Gauge,
  'ritmo-gasto': TrendingUp,
  'patrimonio': House,
  'distribucion-activos': Coins,
}

/* ---------- Tarjeta envuelta (panel) ---------- */

export function PanelCard({ id, onRemove, addToCuentas }: { id: string; onRemove?: () => void; addToCuentas?: { added: boolean; onToggle: () => void } }) {
  const meta = PANEL_CARDS.find((c) => c.id === id)
  const IconC = CARD_ICONS[id] ?? LayoutGrid
  if (!meta) return null
  return (
    <Card>
      <CardHeader className="pb-1">
        <CardTitle className="flex items-center gap-2 text-base">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10">
            <IconC className="h-4 w-4 text-primary" />
          </span>
          <span>
            {meta.title}
            {meta.question && <span className="block text-xs font-normal text-muted-foreground">{meta.question}</span>}
          </span>
        </CardTitle>
        {/* Botón de inicio ARRIBA en la ESQUINA SUPERIOR DERECHA de cada recuadro */}
        <CardAction className="flex shrink-0 items-center gap-0.5">
          {addToCuentas && (
            <Button
              variant="ghost"
              size="icon"
              disabled={addToCuentas.added}
              onClick={addToCuentas.added ? undefined : addToCuentas.onToggle}
              className={cn('h-7 w-7', addToCuentas.added ? 'text-emerald-600' : 'text-muted-foreground hover:text-primary')}
              aria-label={addToCuentas.added ? `${meta.title} ya está en la pestaña Cuentas` : `Añadir ${meta.title} a la pestaña Cuentas`}
              title={addToCuentas.added ? 'Ya está en Inicio → Cuentas. Para quitarla: Inicio → Cuentas → Tarjetas visuales → Editar' : 'Añadir a Inicio → Cuentas (parte inferior)'}
            >
              {addToCuentas.added ? <Check className="h-4 w-4" /> : <PanelBottom className="h-4 w-4" />}
            </Button>
          )}
          {onRemove && (
            <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-red-600" onClick={onRemove} aria-label={`Quitar ${meta.title} del panel`}>
              <X className="h-4 w-4" />
            </Button>
          )}
        </CardAction>
      </CardHeader>
      <CardBody id={id} />
    </Card>
  )
}

export function PanelCardsBoard({ cuentasSet, onToggleCuentas }: { cuentasSet?: Set<string>; onToggleCuentas?: (id: string) => void } = {}) {
  const { data } = useApp()
  const cards = parsePanelCards(data?.settings.panelCards)
  // En el Resumen no hay botón de eliminar: las tarjetas se quitan desde
  // «Selector de tarjetas». Aquí solo se pueden añadir al inicio (esquina sup. derecha).
  if (cards.length === 0) return null
  // R69 · En PC el tablero del Resumen también entra más por fila (3
  // columnas, 4 en pantallas muy anchas).
  // R77 · REJILLA AUTO-AJUSTABLE: el ancho mínimo (en REM) hace que al
  // bajar la escala entren MÁS tarjetas por fila y al subirla menos,
  // ocupando siempre todo el ancho; min(100%,…) evita desbordes.
  // R139 · Subimos el ancho mínimo a 16rem: con el nuevo layout vertical
  // (círculo arriba, datos abajo) cada dato respira y nada se aplasta.
  return (
    <div className="grid items-start gap-3 lg:grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] lg:gap-2.5">
      {cards.map((id) => (
        <PanelCard
          key={id}
          id={id}
          addToCuentas={cuentasSet && onToggleCuentas ? { added: cuentasSet.has(id), onToggle: () => onToggleCuentas(id) } : undefined}
        />
      ))}
    </div>
  )
}

/* ---------- Selector de tarjetas del panel ---------- */

function CatalogEntry({ meta, added, onToggle }: { meta: CardMeta; added: boolean; onToggle: () => void }) {
  const IconC = CARD_ICONS[meta.id] ?? LayoutGrid
  return (
    <div className="rounded-xl border p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="flex min-w-0 items-center gap-2 text-sm font-bold">
          <IconC className="h-4 w-4 shrink-0 text-primary" />
          <span className="min-w-0 break-words">{meta.title}</span>
        </p>
        <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[0.625rem] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">Gratis</span>
      </div>
      {meta.question && <p className="mb-1 text-xs font-medium text-muted-foreground">“{meta.question}”</p>}
      <p className="mb-2 text-xs text-muted-foreground">{meta.desc}</p>
      {/* Vista previa real de la tarjeta (sin interacción) */}
      <div className="relative max-h-72 overflow-hidden rounded-lg border bg-muted/30">
        <div className="pointer-events-none select-none opacity-95 [&>div]:rounded-none [&>div]:border-0 [&>div]:shadow-none">
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0 pb-1">
              <CardTitle className="flex items-center gap-2 text-base">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10">
                  <IconC className="h-4 w-4 text-primary" />
                </span>
                <span>
                  {meta.title}
                  {meta.question && <span className="block text-xs font-normal text-muted-foreground">{meta.question}</span>}
                </span>
              </CardTitle>
            </CardHeader>
            <CardBody id={meta.id} />
          </Card>
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-card to-transparent" />
      </div>
      <Button
        onClick={onToggle}
        variant={added ? 'secondary' : 'default'}
        className={cn('mt-2.5 w-full gap-2', added && 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-900/60')}
        aria-label={added ? `Quitar ${meta.title} del panel` : `Agregar ${meta.title} al panel`}
      >
        {added ? (<><Check className="h-4 w-4" /> Agregada al panel — quitar</>) : (<><Plus className="h-4 w-4" /> Agregar tarjeta al panel</>)}
      </Button>
    </div>
  )
}

export function PanelCardSelector({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { data, setSetting } = useApp()
  const cards = parsePanelCards(data?.settings.panelCards)
  const added = new Set(cards)

  function toggle(id: string) {
    // leer el estado más reciente (no el del render) para que toques rápidos no se pisen
    const cur = parsePanelCards(useApp.getState().data?.settings.panelCards)
    const next = cur.includes(id) ? cur.filter((c) => c !== id) : [...cur, id]
    useApp.setState((s) => (s.data ? { data: { ...s.data, settings: { ...s.data.settings, panelCards: JSON.stringify(next) } } } : s))
    void setSetting('panelCards', JSON.stringify(next))
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto scrollbar-thin sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><LayoutGrid className="h-5 w-5 text-primary" /> Selector de tarjetas del panel</DialogTitle>
          <DialogDescription>
            Elige qué tarjetas analíticas ver en Inicio &gt; Resumen. {cards.length} agregada{cards.length === 1 ? '' : 's'} · todo gratis, sin candados.
          </DialogDescription>
        </DialogHeader>
        <Tabs defaultValue="saldo">
          <TabsList className="h-9 w-full justify-start overflow-x-auto no-scrollbar">
            {PANEL_TABS.map((t) => (
              <TabsTrigger key={t.key} value={t.key} className="px-3 text-xs sm:text-sm">{t.label}</TabsTrigger>
            ))}
          </TabsList>
          {PANEL_TABS.map((t) => (
            <TabsContent key={t.key} value={t.key} className="mt-3 space-y-3">
              {PANEL_CARDS.filter((c) => c.tab === t.key).map((meta) => (
                <CatalogEntry key={meta.id} meta={meta} added={added.has(meta.id)} onToggle={() => toggle(meta.id)} />
              ))}
            </TabsContent>
          ))}
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
