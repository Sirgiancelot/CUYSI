'use client'

// Estadísticas con sub-secciones como en la app de referencia:
// Saldo · Perspectiva · Flujo de caja · Gastos · Crédito · Informes · Activos.
// Todo se calcula con los datos reales del hogar (sin datos inventados).
import { useMemo, useState } from 'react'
import { useApp } from '@/lib/store'
import { toast } from 'sonner'
import { computeDerived, convert, daysBetween, addMonths, fmtDate, formatMoney, monthKey, monthLabel, todayStr, warrantyStatus, FREQ_LABEL, type Rate, type AppData } from '@/lib/finance'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Button } from '@/components/ui/button'
import { Money, PctBar, EmptyState } from '@/components/ui-bits'
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  PieChart, Pie, Cell, LineChart, Line, ComposedChart, AreaChart, Area, ReferenceLine,
} from 'recharts'
import {
  TrendingUp, TrendingDown, Store, PiggyBank, Wallet, Landmark, Lightbulb,
  FileText, Activity, Waves, ChartPie, CreditCard, ShieldCheck, HandCoins, Download,
  ArrowUpRight, ArrowDownRight, CalendarClock, Target, CalendarDays,
} from 'lucide-react'
import { cn } from '@/lib/utils'

const COLORS = ['#10B981', '#3B82F6', '#F59E0B', '#EF4444', '#8B5CF6', '#14B8A6', '#F97316', '#EC4899', '#06B6D4', '#84CC16', '#A855F7', '#64748B']

const SECTIONS = [
  { key: 'saldo', label: 'Saldo', icon: Activity },
  { key: 'perspectiva', label: 'Perspectiva', icon: Lightbulb },
  { key: 'flujo', label: 'Flujo de caja', icon: Waves },
  { key: 'gastos', label: 'Gastos', icon: ChartPie },
  { key: 'credito', label: 'Crédito', icon: CreditCard },
  { key: 'informes', label: 'Informes', icon: FileText },
  { key: 'activos', label: 'Activos', icon: Landmark },
] as const

type SectionKey = (typeof SECTIONS)[number]['key']

// R108: periodos reales del selector superior (1 mes · 3 meses · 6 meses · 1 año)
type RangeKey = '1' | '3' | '6' | '12'
const RANGE_MONTHS: Record<RangeKey, number> = { '1': 1, '3': 3, '6': 6, '12': 12 }
const RANGE_DAYS: Record<RangeKey, number> = { '1': 30, '3': 90, '6': 180, '12': 365 }
const RANGE_LABEL: Record<RangeKey, string> = { '1': '1 mes', '3': '3 meses', '6': '6 meses', '12': '1 año' }
const RANGE_TICK: Record<RangeKey, number> = { '1': 3, '3': 13, '6': 29, '12': 60 }

function monthsBack(n: number, from: string): string[] {
  const [y, m] = from.split('-').map(Number)
  const list: string[] = []
  for (let i = n - 1; i >= 0; i--) {
    const dt = new Date(y, m - 1 - i, 1)
    list.push(`${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`)
  }
  return list
}

function lastMonths(n: number): string[] {
  const d = new Date()
  const list: string[] = []
  for (let i = n - 1; i >= 0; i--) {
    const dt = new Date(d.getFullYear(), d.getMonth() - i, 1)
    list.push(`${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`)
  }
  return list
}

// ---------- Helpers a nivel de módulo (referencias estables para useMemo) ----------

function monthTx(d: AppData, mk: string) { return d.transactions.filter((t) => monthKey(t.date) === mk) }
function sumIncome(txs: { kind: string; amountBase: number }[]) { return txs.filter((t) => t.kind === 'income').reduce((s, t) => s + t.amountBase, 0) }
function sumExpense(txs: { kind: string; amountBase: number }[]) { return txs.filter((t) => t.kind === 'expense').reduce((s, t) => s + t.amountBase, 0) }
function fmtMoney(n: number, base: string, rates: Rate[]) { return formatMoney(n, base, rates) }
function pctChange(cur: number, prev: number) { return prev > 0 ? ((cur - prev) / prev) * 100 : cur > 0 ? 100 : 0 }

export function StatsView() {
  const { data } = useApp()
  const rates = (data?.rates ?? []) as Rate[]
  const base = data?.settings.baseCurrency || 'PEN'
  const today = todayStr()
  const [section, setSection] = useState<SectionKey>('saldo')
  const [range, setRange] = useState<RangeKey>('6')
  const [informeGran, setInformeGran] = useState<'diario' | 'mensual' | 'anual'>('mensual')

  const derived = useMemo(() => (data ? computeDerived(data, today) : null), [data, today])
  const months = useMemo(() => lastMonths(RANGE_MONTHS[range]), [range])
  // Ventana anterior equivalente (para comparar periodo vs periodo anterior)
  const prevMonths = useMemo(() => monthsBack(RANGE_MONTHS[range], addMonths(today, -RANGE_MONTHS[range])), [range, today])
  // Primer día (incluido) del periodo seleccionado, p. ej. 3 meses → día 1 del mes -2
  const rangeFrom = months[0] + '-01'

  // Ingresos y gastos del PERIODO completo vs el periodo anterior equivalente
  const period = useMemo(() => {
    if (!data) return { inc: 0, exp: 0, prevInc: 0, prevExp: 0 }
    const sum = (mks: string[]) => {
      let inc = 0
      let exp = 0
      for (const mk of mks) {
        for (const t of monthTx(data, mk)) {
          if (t.kind === 'income') inc += t.amountBase
          else if (t.kind === 'expense') exp += t.amountBase
        }
      }
      return { inc, exp }
    }
    const cur = sum(months)
    const prev = sum(prevMonths)
    return { inc: cur.inc, exp: cur.exp, prevInc: prev.inc, prevExp: prev.exp }
  }, [data, months, prevMonths])

  // Movimientos dentro del periodo seleccionado (gastos por categoría, comercios, semana)
  const rangeTx = useMemo(() => {
    if (!data) return []
    return data.transactions.filter((t) => t.date >= rangeFrom && t.date <= today)
  }, [data, rangeFrom, today])

  const fmt = (n: number) => fmtMoney(n, base, rates) // solo para JSX

  const curMk = monthKey(today)
  const curExpense = data ? sumExpense(monthTx(data, curMk)) : 0

  const hasTx = (data?.transactions.length ?? 0) > 0

  // ---------- Serie de saldo total diario (según el periodo del selector) ----------
  const balanceSeries = useMemo(() => {
    if (!data) return []
    const days = RANGE_DAYS[range]
    // R108: el mes va 0-indexado en Date (antes new Date(...split) desplazaba la serie UN MES)
    const [ty, tm, td] = today.split('-').map(Number)
    const start = new Date(ty, tm - 1, td)
    start.setDate(start.getDate() - (days - 1))
    const startStr = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`
    let running = 0
    for (const a of data.accounts) running += convert(a.initialBalance, a.currency, base, rates, base)
    const sorted = [...data.transactions].filter((t) => t.date < startStr).sort((a, b) => a.date.localeCompare(b.date))
    for (const t of sorted) {
      if (t.kind === 'income') running += t.amountBase
      else if (t.kind === 'expense') running -= t.amountBase
      else if (t.kind === 'transfer') {
        running -= t.amountBase
        if (t.toAccountId && t.toAmount != null) running += convert(t.toAmount, t.toCurrency ?? 'PEN', base, rates, base)
      }
    }
    const out: { name: string; Saldo: number }[] = [{ name: fmtDate(startStr), Saldo: Math.round(running * 100) / 100 }]
    // índice por fecha: evita recorrer TODAS las transacciones por cada día
    const byDate = new Map<string, typeof data.transactions>()
    for (const t of data.transactions) {
      const arr = byDate.get(t.date)
      if (arr) arr.push(t)
      else byDate.set(t.date, [t])
    }
    for (let i = 0; i < days; i++) {
      const d = new Date(start)
      d.setDate(start.getDate() + i)
      const ds = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      for (const t of byDate.get(ds) ?? []) {
        if (t.kind === 'income') running += t.amountBase
        else if (t.kind === 'expense') running -= t.amountBase
        else if (t.kind === 'transfer') {
          running -= t.amountBase
          if (t.toAccountId && t.toAmount != null) running += convert(t.toAmount, t.toCurrency ?? 'PEN', base, rates, base)
        }
      }
      out.push({ name: `${d.getDate()}/${d.getMonth() + 1}`, Saldo: Math.round(running * 100) / 100 })
    }
    return out
  }, [data, base, rates, today, range])

  // ---------- Flujo de caja mensual ----------
  const flowData = useMemo(() => {
    if (!data) return []
    return months.map((mk) => {
      const txs = monthTx(data, mk)
      const income = sumIncome(txs)
      const expense = sumExpense(txs)
      return { name: monthLabel(mk), Ingresos: Math.round(income * 100) / 100, Gastos: Math.round(expense * 100) / 100, Balance: Math.round((income - expense) * 100) / 100 }
    })
     
  }, [data, months])

  const flowCumulative = useMemo(() => {
    const out: { name: string; Ingresos: number; Gastos: number; Balance: number; Acumulado: number }[] = []
    let acc = 0
    for (const m of flowData) {
      acc += m.Balance
      out.push({ name: m.name, Ingresos: m.Ingresos, Gastos: m.Gastos, Balance: m.Balance, Acumulado: Math.round(acc * 100) / 100 })
    }
    return out
  }, [flowData])

  // Próximos N días (según el periodo) con pagos planificados activos
  const plannedProjection = useMemo(() => {
    let income = 0, expense = 0
    if (!data) return { income, expense }
    const horizon = RANGE_DAYS[range]
    for (const p of data.planned) {
      if (!p.active) continue
      let d = p.nextDate
      let guard = 0
      const freqDays = p.frequency === 'weekly' ? 7 : p.frequency === 'biweekly' ? 14 : p.frequency === 'quarterly' ? 91 : p.frequency === 'yearly' ? 365 : 30
      while (daysBetween(today, d) <= horizon && guard < 90) {
        const amountBase = p.currency === base ? p.amount : p.amount * p.factor
        if (daysBetween(today, d) >= 0) {
          if (p.kind === 'income') income += amountBase
          else expense += amountBase
        }
        if (freqDays > horizon) break
        // avanza por aproximación de días para la proyección
        const [y, m, dd] = d.split('-').map(Number)
        const dt = new Date(y, m - 1, dd + freqDays)
        d = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
        guard++
      }
    }
    return { income, expense }
     
  }, [data, base, today, range])

  // ---------- Gastos: TODO el periodo del selector (R108) ----------
  const gastoCats = useMemo(() => {
    if (!data) return []
    const byCat: Record<string, number> = {}
    for (const t of rangeTx) {
      if (t.kind !== 'expense') continue
      const name = data.categories.find((c) => c.id === t.categoryId)?.name ?? 'Sin categoría'
      byCat[name] = (byCat[name] ?? 0) + t.amountBase
    }
    return Object.entries(byCat).map(([name, value]) => ({ name, value: Math.round(value * 100) / 100 })).sort((a, b) => b.value - a.value)
     
  }, [data, rangeTx])

  const gastoPrevCats = useMemo(() => {
    if (!data) return {}
    const byCat: Record<string, number> = {}
    for (const mk of prevMonths) {
      for (const t of monthTx(data, mk)) {
        if (t.kind !== 'expense') continue
        const name = data.categories.find((c) => c.id === t.categoryId)?.name ?? 'Sin categoría'
        byCat[name] = (byCat[name] ?? 0) + t.amountBase
      }
    }
    return byCat
     
  }, [data, prevMonths])

  const gastoTopMerchants = useMemo(() => {
    if (!data) return []
    const map: Record<string, { total: number; count: number }> = {}
    for (const t of rangeTx) {
      if (t.kind !== 'expense') continue
      const key = t.merchant || 'Varios'
      map[key] = map[key] ?? { total: 0, count: 0 }
      map[key].total += t.amountBase
      map[key].count++
    }
    return Object.entries(map).sort((a, b) => b[1].total - a[1].total).slice(0, 8)
     
  }, [data, rangeTx])

  // ---------- Gastos por día de la semana (dimension semanal del periodo) ----------
  const gastoPorDia = useMemo(() => {
    const names = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
    const totals = new Array(7).fill(0)
    for (const t of rangeTx) {
      if (t.kind !== 'expense') continue
      const [y, m, d] = t.date.split('-').map(Number)
      const wd = new Date(y, m - 1, d).getDay() // 0 = domingo
      totals[(wd + 6) % 7] += t.amountBase // lunes primero
    }
    return names.map((name, i) => ({ name, Gasto: Math.round(totals[i] * 100) / 100 }))
  }, [rangeTx])

  // ---------- Informes: diario · mensual · anual (R108) ----------
  const informeRows = useMemo(() => {
    if (!data) return []
    return months.map((mk) => {
      const income = sumIncome(monthTx(data, mk))
      const expense = sumExpense(monthTx(data, mk))
      const net = income - expense
      return { key: mk, label: monthLabel(mk, true), income, expense, net, rate: income > 0 ? (net / income) * 100 : 0 }
    })
     
  }, [data, months])

  // Diario: una fila por día, últimos 31 días
  const informeDiario = useMemo(() => {
    if (!data) return []
    const [y, m, dd] = today.split('-').map(Number)
    const out: { key: string; label: string; income: number; expense: number; net: number; rate: number }[] = []
    for (let i = 30; i >= 0; i--) {
      const dt = new Date(y, m - 1, dd - i)
      const ds = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
      const txs = data.transactions.filter((t) => t.date === ds)
      const income = sumIncome(txs)
      const expense = sumExpense(txs)
      const net = income - expense
      out.push({ key: ds, label: fmtDate(ds), income, expense, net, rate: income > 0 ? (net / income) * 100 : 0 })
    }
    return out
  }, [data, today])

  // Anual: una fila por año (toda la historia)
  const informeAnual = useMemo(() => {
    if (!data) return []
    const map = new Map<string, { income: number; expense: number }>()
    for (const t of data.transactions) {
      const yr = t.date.slice(0, 4)
      const e = map.get(yr) ?? { income: 0, expense: 0 }
      if (t.kind === 'income') e.income += t.amountBase
      else if (t.kind === 'expense') e.expense += t.amountBase
      map.set(yr, e)
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([yr, e]) => {
      const net = e.income - e.expense
      return { key: yr, label: yr, income: e.income, expense: e.expense, net, rate: e.income > 0 ? (net / e.income) * 100 : 0 }
    })
  }, [data])

  // ---------- Perspectiva: ideas del PERIODO seleccionado (R108) ----------
  const insights = useMemo(() => {
    if (!data) return []
    const out: { icon: 'up' | 'down' | 'info'; title: string; body: string }[] = []
    const incPct = pctChange(period.inc, period.prevInc)
    const expPct = pctChange(period.exp, period.prevExp)
    if (period.prevInc > 0 || period.inc > 0) {
      out.push({
        icon: incPct >= 0 ? 'up' : 'down',
        title: `Tus ingresos ${incPct >= 0 ? 'subieron' : 'bajaron'} ${Math.abs(Math.round(incPct))}%`,
        body: `${fmtMoney(period.inc, base, rates)} en ${RANGE_LABEL[range]} vs ${fmtMoney(period.prevInc, base, rates)} en el periodo anterior.`,
      })
    }
    if (period.prevExp > 0 || period.exp > 0) {
      out.push({
        icon: expPct <= 0 ? 'up' : 'down',
        title: `Tus gastos ${expPct <= 0 ? 'bajaron' : 'subieron'} ${Math.abs(Math.round(expPct))}%`,
        body: `${fmtMoney(period.exp, base, rates)} en ${RANGE_LABEL[range]} vs ${fmtMoney(period.prevExp, base, rates)} en el periodo anterior.`,
      })
    }
    const [y, m] = curMk.split('-').map(Number)
    const daysInMonth = new Date(y, m, 0).getDate()
    const dayOfMonth = Number(today.split('-')[2])
    const dailyAvg = curExpense / Math.max(1, dayOfMonth)
    const projection = dailyAvg * daysInMonth
    out.push({
      icon: 'info',
      title: 'Proyección de fin de mes',
      body: `Gastas en promedio ${fmtMoney(dailyAvg, base, rates)} al día; si sigues así cerrarás el mes en ≈ ${fmtMoney(projection, base, rates)}.`,
    })
    if (gastoCats.length > 0) {
      out.push({
        icon: 'info',
        title: `Tu mayor gasto del periodo: ${gastoCats[0].name}`,
        body: `${fmtMoney(gastoCats[0].value, base, rates)} en ${RANGE_LABEL[range]}, el ${Math.round((gastoCats[0].value / Math.max(1, period.exp)) * 100)}% del total.`,
      })
    }
    const savingsRate = period.inc > 0 ? ((period.inc - period.exp) / period.inc) * 100 : 0
    out.push({
      icon: savingsRate >= 20 ? 'up' : savingsRate >= 0 ? 'info' : 'down',
      title: `Tasa de ahorro del periodo: ${Math.round(savingsRate)}%`,
      body: savingsRate >= 20 ? 'Excelente: estás ahorrando más de un quinto de lo que ingresa.' : savingsRate >= 0 ? 'Estás en positivo; intenta superar el 20% para un colchón sólido.' : 'En este periodo gastas más de lo que ingresa; revisa tus categorías.',
    })
    const biggest = [...rangeTx].filter((t) => t.kind === 'expense').sort((a, b) => b.amountBase - a.amountBase)[0]
    if (biggest) {
      out.push({
        icon: 'info',
        title: `Tu movimiento más grande de ${RANGE_LABEL[range]}`,
        body: `${fmtMoney(biggest.amountBase, base, rates)} en ${biggest.merchant || data.categories.find((c) => c.id === biggest.categoryId)?.name || 'gasto'} el ${fmtDate(biggest.date)}.`,
      })
    }
    return out
     
  }, [data, base, rates, period, gastoCats, curExpense, curMk, today, range, rangeTx])

  if (!data || !derived) return null

  // ---------- Saldo: cambio dentro del periodo seleccionado (R108) ----------
  const saldoStart = balanceSeries[0]?.Saldo ?? 0
  const saldoEnd = balanceSeries[balanceSeries.length - 1]?.Saldo ?? 0
  const saldoDelta = Math.round((saldoEnd - saldoStart) * 100) / 100
  const saldoPct = saldoStart !== 0 ? (saldoDelta / Math.abs(saldoStart)) * 100 : saldoDelta > 0 ? 100 : 0

  // ---------- Informes: filas según la granularidad elegida ----------
  const informeData = informeGran === 'diario' ? informeDiario : informeGran === 'anual' ? informeAnual : informeRows
  const infTotalInc = informeData.reduce((s, r) => s + r.income, 0)
  const infTotalExp = informeData.reduce((s, r) => s + r.expense, 0)

  function exportInforme() {
    const head = informeGran === 'diario' ? 'Fecha' : informeGran === 'anual' ? 'Año' : 'Mes'
    const lines = [`${head},Ingresos,Gastos,Balance,Tasa de ahorro %`]
    for (const r of informeData) {
      lines.push(`"${r.label}",${r.income.toFixed(2)},${r.expense.toFixed(2)},${r.net.toFixed(2)},${r.rate.toFixed(1)}`)
    }
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `informe-${informeGran}-mi-wallet.csv`
    a.click()
    URL.revokeObjectURL(url)
    toast.success(`Informe ${informeGran} CSV descargado`)
  }

  // ---------- Crédito ----------
  const creditAccounts = data.accounts.filter((a) => a.type === 'tarjeta' || a.type === 'sobregiro')
  const creditRows = creditAccounts.map((a) => {
    const bal = derived.accountBalances[a.id] ?? 0
    const debt = Math.max(0, -bal)
    const limit = a.creditLimit ?? 0
    return { a, debt, limit, usedPct: limit > 0 ? (debt / limit) * 100 : null, available: Math.max(0, limit + bal) }
  })

  // Actividad de crédito DENTRO del periodo seleccionado (R108)
  const creditIds = new Set(creditAccounts.map((a) => a.id))
  const cardExpenseRange = data.transactions.reduce(
    (s, t) => (t.kind === 'expense' && creditIds.has(t.accountId) && t.date >= rangeFrom && t.date <= today ? s + t.amountBase : s),
    0,
  )
  const debtPaidRange = data.debtPayments
    .filter((p) => p.date >= rangeFrom && p.date <= today)
    .reduce((s, p) => s + convert(p.amount, p.currency, base, rates, base), 0)

  // ---------- Activos ----------
  // Las deudas de tarjetas (saldos negativos) ya están dentro de totalBalanceBase:
  // se suman de vuelta para presentar "Activos brutos" y restarlas como pasivo.
  const activos = derived.totalBalanceBase + derived.creditAccountsDebtBase + derived.investmentsValueBase + derived.debtsLendBase + derived.savingsBase
  const pasivos = derived.debtsOwedBase + derived.creditAccountsDebtBase
  const activosChart = [
    { name: 'Cuentas', value: Math.round(derived.totalBalanceBase * 100) / 100 },
    { name: 'Inversiones', value: Math.round(derived.investmentsValueBase * 100) / 100 },
    { name: 'Metas de ahorro', value: Math.round(derived.savingsBase * 100) / 100 },
    { name: 'Por cobrar', value: Math.round(derived.debtsLendBase * 100) / 100 },
  ].filter((x) => x.value > 0)
  const pasivosChart = [
    { name: 'Deudas', value: Math.round(derived.debtsOwedBase * 100) / 100 },
    { name: 'Tarjetas y crédito', value: Math.round(derived.creditAccountsDebtBase * 100) / 100 },
  ].filter((x) => x.value > 0)

  const totalIncome = flowData.reduce((s, m) => s + m.Ingresos, 0)
  const totalExpense = flowData.reduce((s, m) => s + m.Gastos, 0)
  const hasAny = totalIncome > 0 || totalExpense > 0

  return (
    <div className="space-y-4">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Estadísticas</h1>
        <Tabs value={range} onValueChange={(v) => setRange(v as typeof range)}>
          <TabsList>
            <TabsTrigger value="1">1M</TabsTrigger>
            <TabsTrigger value="3">3M</TabsTrigger>
            <TabsTrigger value="6">6M</TabsTrigger>
            <TabsTrigger value="12">1A</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* Sub-secciones estilo app de referencia */}
      <Tabs value={section} onValueChange={(v) => setSection(v as SectionKey)}>
        <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1">
          {SECTIONS.map((s) => (
            <TabsTrigger key={s.key} value={s.key} className="gap-1.5 text-xs sm:text-sm">
              <s.icon className="h-3.5 w-3.5" /> {s.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {!hasTx && (section === 'saldo' || section === 'perspectiva' || section === 'flujo' || section === 'gastos' || section === 'informes') ? (
        <EmptyState title="Sin datos estadísticos todavía" hint="Registra movimientos y aquí verás comparativas mensuales, distribución de gastos y tus comercios frecuentes." />
      ) : (
        <>
          {/* ==================== SALDO ==================== */}
          {section === 'saldo' && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <Card className="py-3">
                  <CardContent className="px-4">
                    <p className="text-xs text-muted-foreground">Saldo hoy</p>
                    <p className="mt-0.5 text-lg font-bold"><Money amount={derived.totalBalanceBase} currency={base} /></p>
                  </CardContent>
                </Card>
                <Card className="py-3">
                  <CardContent className="px-4">
                    <p className="text-xs text-muted-foreground">Al inicio del periodo</p>
                    <p className="mt-0.5 text-lg font-bold">{fmt(saldoStart)}</p>
                  </CardContent>
                </Card>
                <Card className="py-3">
                  <CardContent className="px-4">
                    <p className="text-xs text-muted-foreground">Cambio · {RANGE_LABEL[range]}</p>
                    <p className={cn('mt-0.5 text-lg font-bold', saldoDelta >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400')}>
                      {saldoDelta >= 0 ? '+' : ''}{fmt(saldoDelta)}{saldoStart > 0 ? ` (${Math.round(saldoPct)}%)` : ''}
                    </p>
                  </CardContent>
                </Card>
              </div>
              <Card>
                <CardHeader className="pb-1"><CardTitle className="text-base">Evolución de tu saldo total ({RANGE_DAYS[range]} días · {RANGE_LABEL[range]})</CardTitle></CardHeader>
                <CardContent>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={balanceSeries} margin={{ left: 0, right: 8 }}>
                        <defs>
                          <linearGradient id="saldoGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#14B8A6" stopOpacity={0.35} />
                            <stop offset="100%" stopColor="#14B8A6" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={RANGE_TICK[range]} />
                        <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => formatMoney(Number(v), base, rates, { compact: true })} />
                        <Tooltip formatter={(v) => fmt(Number(v))} />
                        <Area type="monotone" dataKey="Saldo" stroke="#14B8A6" strokeWidth={2.5} fill="url(#saldoGrad)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-1"><CardTitle className="text-base">Saldo por cuenta</CardTitle></CardHeader>
                <CardContent className="px-4">
                  <div className="divide-y">
                    {data.accounts.filter((a) => !a.archived).map((a) => (
                      <div key={a.id} className="flex items-center justify-between py-2 text-sm">
                        <span className="font-medium">{a.name}</span>
                        <Money amount={derived.accountBalances[a.id] ?? 0} currency={a.currency} className="font-semibold" />
                      </div>
                    ))}
                    <div className="flex items-center justify-between py-2.5 text-sm font-bold">
                      <span>Total</span>
                      <Money amount={derived.totalBalanceBase} currency={base} />
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {/* ==================== PERSPECTIVA ==================== */}
          {section === 'perspectiva' && (
            <div className="space-y-3">
              <div className="grid gap-3 grid-cols-1 sm:grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] lg:grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),1fr))]">
                <Card className="py-3">
                  <CardContent className="px-4">
                    <p className="text-xs text-muted-foreground">Ingresos · {RANGE_LABEL[range]}</p>
                    <p className="mt-0.5 text-lg font-bold text-green-600 dark:text-green-400"><Money amount={period.inc} currency={base} /></p>
                    {period.prevInc > 0 && (
                      <p className={cn('mt-0.5 flex items-center gap-1 text-xs font-medium', period.inc >= period.prevInc ? 'text-green-600' : 'text-red-600')}>
                        {period.inc >= period.prevInc ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
                        {Math.abs(Math.round(pctChange(period.inc, period.prevInc)))}% vs periodo anterior
                      </p>
                    )}
                  </CardContent>
                </Card>
                <Card className="py-3">
                  <CardContent className="px-4">
                    <p className="text-xs text-muted-foreground">Gastos · {RANGE_LABEL[range]}</p>
                    <p className="mt-0.5 text-lg font-bold text-red-600 dark:text-red-400"><Money amount={period.exp} currency={base} /></p>
                    {period.prevExp > 0 && (
                      <p className={cn('mt-0.5 flex items-center gap-1 text-xs font-medium', period.exp <= period.prevExp ? 'text-green-600' : 'text-red-600')}>
                        {period.exp <= period.prevExp ? <ArrowDownRight className="h-3 w-3" /> : <ArrowUpRight className="h-3 w-3" />}
                        {Math.abs(Math.round(pctChange(period.exp, period.prevExp)))}% vs periodo anterior
                      </p>
                    )}
                  </CardContent>
                </Card>
                <Card className="py-3">
                  <CardContent className="px-4">
                    <p className="text-xs text-muted-foreground">Tasa de ahorro del periodo</p>
                    <p className={cn('mt-0.5 text-lg font-bold', period.inc - period.exp >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400')}>
                      {period.inc > 0 ? `${Math.round(((period.inc - period.exp) / period.inc) * 100)}%` : '—'}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">Balance: {fmt(period.inc - period.exp)}</p>
                  </CardContent>
                </Card>
              </div>
              <Card>
                <CardHeader className="pb-1"><CardTitle className="flex items-center gap-2 text-base"><Lightbulb className="h-5 w-5 text-amber-500" /> Perspectiva de tus finanzas</CardTitle></CardHeader>
                <CardContent className="px-4">
                  {insights.length === 0 ? (
                    <p className="py-6 text-center text-sm text-muted-foreground">Registra movimientos por al menos dos meses para ver perspectivas.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {insights.map((ins, i) => (
                        <div key={i} className="flex items-start gap-3 rounded-xl border p-3">
                          <span className={cn('mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full',
                            ins.icon === 'up' ? 'bg-green-100 text-green-600 dark:bg-green-950 dark:text-green-300' :
                            ins.icon === 'down' ? 'bg-red-100 text-red-600 dark:bg-red-950 dark:text-red-300' :
                            'bg-sky-100 text-sky-600 dark:bg-sky-950 dark:text-sky-300')}>
                            {ins.icon === 'up' ? <TrendingUp className="h-4 w-4" /> : ins.icon === 'down' ? <TrendingDown className="h-4 w-4" /> : <Lightbulb className="h-4 w-4" />}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold">{ins.title}</p>
                            <p className="text-xs text-muted-foreground">{ins.body}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}

          {/* ==================== FLUJO DE CAJA ==================== */}
          {section === 'flujo' && (
            <div className="space-y-4">
              {!hasAny ? (
                <EmptyState title="Sin flujo de caja todavía" hint="Registra ingresos y gastos para ver tu flujo mensual y acumulado." />
              ) : (
                <>
                  <Card>
                    <CardHeader className="pb-1"><CardTitle className="text-base">Ingresos, gastos y balance por mes ({RANGE_LABEL[range]})</CardTitle></CardHeader>
                    <CardContent>
                      <div className="h-64 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <ComposedChart data={flowData} margin={{ left: 0, right: 8 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} />
                            <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                            <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => formatMoney(Number(v), base, rates, { compact: true })} />
                            <Tooltip formatter={(v) => fmt(Number(v))} />
                            <Legend wrapperStyle={{ fontSize: 12 }} />
                            <Bar dataKey="Ingresos" fill="#10B981" radius={[4, 4, 0, 0]} maxBarSize={26} />
                            <Bar dataKey="Gastos" fill="#EF4444" radius={[4, 4, 0, 0]} maxBarSize={26} />
                            <Line type="monotone" dataKey="Balance" stroke="#3B82F6" strokeWidth={2.5} dot={{ r: 3 }} />
                          </ComposedChart>
                        </ResponsiveContainer>
                      </div>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader className="pb-1"><CardTitle className="text-base">Flujo acumulado ({RANGE_LABEL[range]})</CardTitle></CardHeader>
                    <CardContent>
                      <div className="h-56 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={flowCumulative} margin={{ left: 0, right: 8 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} />
                            <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                            <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => formatMoney(Number(v), base, rates, { compact: true })} />
                            <Tooltip formatter={(v) => fmt(Number(v))} />
                            <ReferenceLine y={0} stroke="#94A3B8" strokeDasharray="4 4" />
                            <Line type="monotone" dataKey="Acumulado" stroke="#8B5CF6" strokeWidth={2.5} dot={{ r: 3 }} />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader className="pb-1">
                      <CardTitle className="flex items-center gap-2 text-base"><CalendarClock className="h-5 w-5 text-amber-500" /> Próximos {RANGE_DAYS[range]} días (pagos planificados)</CardTitle>
                    </CardHeader>
                    <CardContent className="px-4">
                      {plannedProjection.income === 0 && plannedProjection.expense === 0 ? (
                        <p className="py-4 text-center text-sm text-muted-foreground">Sin pagos planificados en los próximos {RANGE_DAYS[range]} días. Programa ingresos y gastos en “Pagos planificados”.</p>
                      ) : (
                        <div className="grid grid-cols-2 gap-3">
                          <div className="rounded-xl border p-3">
                            <p className="text-xs text-muted-foreground">Entradas esperadas</p>
                            <p className="mt-0.5 text-lg font-bold text-green-600 dark:text-green-400"><Money amount={plannedProjection.income} currency={base} /></p>
                          </div>
                          <div className="rounded-xl border p-3">
                            <p className="text-xs text-muted-foreground">Salidas esperadas</p>
                            <p className="mt-0.5 text-lg font-bold text-red-600 dark:text-red-400"><Money amount={plannedProjection.expense} currency={base} /></p>
                          </div>
                          <div className="col-span-2 rounded-xl bg-muted p-3 text-sm">
                            Flujo neto esperado: <span className={cn('font-bold', plannedProjection.income - plannedProjection.expense >= 0 ? 'text-green-600' : 'text-red-600')}>
                              {fmt(plannedProjection.income - plannedProjection.expense)}
                            </span>
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </>
              )}
            </div>
          )}

          {/* ==================== GASTOS ==================== */}
          {section === 'gastos' && (
            <div className="space-y-4">
              <h2 className="text-sm font-semibold text-muted-foreground">Periodo: {RANGE_LABEL[range]} · cambia el periodo arriba (1M · 3M · 6M · 1A)</h2>
              {period.exp === 0 && gastoCats.length === 0 ? (
                <EmptyState title={`Sin gastos en ${RANGE_LABEL[range]}`} hint="Cambia el periodo arriba o registra gastos para ver la distribución." />
              ) : (
                <>
                  <div className="grid gap-4 lg:grid-cols-[repeat(auto-fit,minmax(min(100%,24rem),1fr))]">
                    <Card>
                      <CardHeader className="pb-1"><CardTitle className="text-base">Gastos por categoría · {RANGE_LABEL[range]}</CardTitle></CardHeader>
                      <CardContent>
                        {gastoCats.length === 0 ? (
                          <p className="py-8 text-center text-sm text-muted-foreground">Sin gastos en el periodo.</p>
                        ) : (
                          <div className="h-60 w-full">
                            <ResponsiveContainer width="100%" height="100%">
                              <PieChart>
                                <Pie data={gastoCats} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="85%" paddingAngle={2}>
                                  {gastoCats.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                                </Pie>
                                <Tooltip formatter={(v) => fmt(Number(v))} />
                                <Legend wrapperStyle={{ fontSize: 11 }} />
                              </PieChart>
                            </ResponsiveContainer>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                    <Card>
                      <CardHeader className="pb-1"><CardTitle className="text-base">Comparación con el periodo anterior</CardTitle></CardHeader>
                      <CardContent className="px-4">
                        {gastoCats.length === 0 ? (
                          <p className="py-8 text-center text-sm text-muted-foreground">Sin gastos en el periodo.</p>
                        ) : (
                          <div className="divide-y">
                            {gastoCats.slice(0, 7).map((c) => {
                              const prev = gastoPrevCats[c.name] ?? 0
                              const diff = c.value - prev
                              const pct = prev > 0 ? (diff / prev) * 100 : null
                              return (
                                <div key={c.name} className="flex items-center gap-2 py-2 text-sm">
                                  <span className="min-w-0 flex-1 truncate font-medium">{c.name}</span>
                                  <span className="tabular text-muted-foreground">{fmt(c.value)}</span>
                                  {pct != null ? (
                                    <span className={cn('flex w-20 justify-end gap-0.5 text-xs font-semibold', diff <= 0 ? 'text-green-600' : 'text-red-600')}>
                                      {diff <= 0 ? <ArrowDownRight className="h-3 w-3" /> : <ArrowUpRight className="h-3 w-3" />}
                                      {Math.abs(Math.round(pct))}%
                                    </span>
                                  ) : <span className="w-20 text-right text-xs text-muted-foreground">nuevo</span>}
                                </div>
                              )
                            })}
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  </div>
                  <Card>
                    <CardHeader className="pb-1"><CardTitle className="flex items-center gap-2 text-base"><Store className="h-5 w-5 text-muted-foreground" /> Comercios con más gasto · {RANGE_LABEL[range]}</CardTitle></CardHeader>
                    <CardContent className="px-4">
                      {gastoTopMerchants.length === 0 ? (
                        <p className="py-6 text-center text-sm text-muted-foreground">Sin comercios en el periodo.</p>
                      ) : (
                        <div className="divide-y">
                          {gastoTopMerchants.map(([name, { total, count }], i) => {
                            const max = gastoTopMerchants[0][1].total
                            return (
                              <div key={name} className="flex items-center gap-3 py-2">
                                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-muted text-xs font-bold">{i + 1}</span>
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center justify-between text-sm">
                                    <span className="truncate font-medium">{name}</span>
                                    <span className="tabular font-semibold">{fmt(total)}</span>
                                  </div>
                                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                                    <div className="h-full rounded-full bg-primary/70" style={{ width: `${(total / Math.max(1, max)) * 100}%` }} />
                                  </div>
                                </div>
                                <span className="text-xs text-muted-foreground">{count} mov.</span>
                              </div>
                            )
                          })}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader className="pb-1"><CardTitle className="flex items-center gap-2 text-base"><CalendarDays className="h-5 w-5 text-muted-foreground" /> Gastos por día de la semana · {RANGE_LABEL[range]}</CardTitle></CardHeader>
                    <CardContent className="px-4">
                      <div className="h-48">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={gastoPorDia} margin={{ left: 0, right: 8 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} />
                            <XAxis dataKey="name" tickLine={false} axisLine={false} fontSize={12} />
                            <YAxis hide />
                            <Tooltip formatter={(v: number | string) => fmt(Number(v))} />
                            <Bar dataKey="Gasto" fill="#EF4444" radius={[6, 6, 0, 0]} maxBarSize={42} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </CardContent>
                  </Card>
                </>
              )}
            </div>
          )}

          {/* ==================== CRÉDITO ==================== */}
          {section === 'credito' && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <Card className="py-3">
                  <CardContent className="px-4">
                    <p className="text-xs text-muted-foreground">Deuda en tarjetas</p>
                    <p className="mt-0.5 text-lg font-bold text-red-600 dark:text-red-400"><Money amount={derived.creditAccountsDebtBase} currency={base} /></p>
                  </CardContent>
                </Card>
                <Card className="py-3">
                  <CardContent className="px-4">
                    <p className="text-xs text-muted-foreground">Préstamos e hipoteca</p>
                    <p className="mt-0.5 text-lg font-bold text-red-600 dark:text-red-400"><Money amount={derived.debtsOwedBase} currency={base} /></p>
                  </CardContent>
                </Card>
                <Card className="py-3">
                  <CardContent className="px-4">
                    <p className="text-xs text-muted-foreground">Me deben</p>
                    <p className="mt-0.5 text-lg font-bold text-green-600 dark:text-green-400"><Money amount={derived.debtsLendBase} currency={base} /></p>
                  </CardContent>
                </Card>
              </div>
              {/* Actividad de crédito del periodo (R108): cambia con el selector superior */}
              <div className="grid grid-cols-2 gap-3">
                <Card className="py-3">
                  <CardContent className="px-4">
                    <p className="text-xs text-muted-foreground">Gasto con tarjetas · {RANGE_LABEL[range]}</p>
                    <p className="mt-0.5 text-lg font-bold text-red-600 dark:text-red-400">{fmt(cardExpenseRange)}</p>
                  </CardContent>
                </Card>
                <Card className="py-3">
                  <CardContent className="px-4">
                    <p className="text-xs text-muted-foreground">Pagos a deudas · {RANGE_LABEL[range]}</p>
                    <p className="mt-0.5 text-lg font-bold text-green-600 dark:text-green-400">{fmt(debtPaidRange)}</p>
                  </CardContent>
                </Card>
              </div>
              {creditRows.length > 0 && (
                <Card>
                  <CardHeader className="pb-1"><CardTitle className="text-base">Uso de tus tarjetas de crédito</CardTitle></CardHeader>
                  <CardContent className="space-y-4 px-4">
                    {creditRows.map(({ a, debt, limit, usedPct, available }) => (
                      <div key={a.id}>
                        <div className="flex items-center justify-between text-sm">
                          <span className="font-medium">{a.name}</span>
                          <span className="tabular text-muted-foreground">
                            <Money amount={debt} currency={a.currency} /> {limit > 0 ? <>de <Money amount={limit} currency={a.currency} /></> : 'usados'}
                          </span>
                        </div>
                        {usedPct != null ? (
                          <>
                            <PctBar className="mt-1.5" pct={usedPct} />
                            <p className="mt-1 text-xs text-muted-foreground">
                              {Math.round(usedPct)}% del límite usado · disponible <Money amount={available} currency={a.currency} />
                            </p>
                          </>
                        ) : (
                          <p className="mt-1 text-xs text-muted-foreground">Sin límite configurado · disponible <Money amount={available} currency={a.currency} /></p>
                        )}
                      </div>
                    ))}
                    <p className="text-xs text-muted-foreground"> Consejo: mantén el uso por debajo del 30% para cuidar tu historial crediticio.</p>
                  </CardContent>
                </Card>
              )}
              {data.debts.length > 0 && (
                <Card>
                  <CardHeader className="pb-1"><CardTitle className="text-base">Resumen de deudas</CardTitle></CardHeader>
                  <CardContent className="px-4">
                    <div className="divide-y">
                      {data.debts.map((d) => {
                        const paid = data.debtPayments.filter((p) => p.debtId === d.id).reduce((s, p) => s + p.amount, 0)
                        const remaining = Math.max(0, d.principal - paid)
                        const paidRange = data.debtPayments
                          .filter((p) => p.debtId === d.id && p.date >= rangeFrom && p.date <= today)
                          .reduce((s, p) => s + convert(p.amount, p.currency, base, rates, base), 0)
                        return (
                          <div key={d.id} className="py-2 text-sm">
                            <div className="flex items-center justify-between">
                              <span className="font-medium">{d.name}</span>
                              <Money amount={remaining} currency={d.currency} className="font-semibold" />
                            </div>
                            <PctBar className="mt-1.5" pct={d.principal > 0 ? (paid / d.principal) * 100 : 0} />
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              Pagado {fmt(paid)} de {fmt(d.principal)} · {d.direction === 'owe' ? 'yo debo' : 'me deben'}{d.interestRate > 0 ? ` · ${d.interestRate}% anual` : ''}{paidRange > 0 ? ` · en ${RANGE_LABEL[range]}: ${fmt(paidRange)}` : ''}
                            </p>
                          </div>
                        )
                      })}
                    </div>
                  </CardContent>
                </Card>
              )}
              {creditRows.length === 0 && data.debts.length === 0 && (
                <EmptyState title="Sin crédito ni deudas registradas" hint="Cuando registres tarjetas de crédito, préstamos o deudas, aquí verás su uso y avance de pago." />
              )}
            </div>
          )}

          {/* ==================== INFORMES ==================== */}
          {section === 'informes' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-muted-foreground">
                  {informeGran === 'diario' ? 'Informe diario (últimos 31 días)' : informeGran === 'anual' ? 'Informe anual (por año)' : `Informe mensual (${RANGE_LABEL[range]})`}
                </h2>
                <Button variant="outline" size="sm" onClick={exportInforme} className="gap-1.5">
                  <Download className="h-3.5 w-3.5" /> Exportar CSV
                </Button>
              </div>
              {/* Granularidad del informe: diario · mensual · anual (R108) */}
              <Tabs value={informeGran} onValueChange={(v) => setInformeGran(v as typeof informeGran)}>
                <TabsList>
                  <TabsTrigger value="diario">Diario</TabsTrigger>
                  <TabsTrigger value="mensual">Mensual</TabsTrigger>
                  <TabsTrigger value="anual">Anual</TabsTrigger>
                </TabsList>
              </Tabs>
              <Card>
                <CardContent className="px-0 pb-0">
                  <div className="overflow-x-auto scrollbar-thin">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b text-left text-xs text-muted-foreground">
                          <th className="px-4 py-2.5 font-medium">{informeGran === 'diario' ? 'Fecha' : informeGran === 'anual' ? 'Año' : 'Mes'}</th>
                          <th className="px-4 py-2.5 text-right font-medium">Ingresos</th>
                          <th className="px-4 py-2.5 text-right font-medium">Gastos</th>
                          <th className="px-4 py-2.5 text-right font-medium">Balance</th>
                          <th className="px-4 py-2.5 text-right font-medium">Ahorro</th>
                        </tr>
                      </thead>
                      <tbody>
                        {informeData.map((r) => (
                          <tr key={r.key} className="border-b last:border-0">
                            <td className="px-4 py-2.5 font-medium">{r.label}</td>
                            <td className="px-4 py-2.5 text-right tabular text-green-600 dark:text-green-400">{r.income > 0 ? fmt(r.income) : '—'}</td>
                            <td className="px-4 py-2.5 text-right tabular text-red-600 dark:text-red-400">{r.expense > 0 ? fmt(r.expense) : '—'}</td>
                            <td className={cn('px-4 py-2.5 text-right tabular font-semibold', r.net >= 0 ? 'text-foreground' : 'text-red-600')}>{fmt(r.net)}</td>
                            <td className="px-4 py-2.5 text-right tabular text-muted-foreground">{r.income > 0 ? `${Math.round(r.rate)}%` : '—'}</td>
                          </tr>
                        ))}
                        <tr className="bg-muted/50 font-bold">
                          <td className="px-4 py-2.5">{informeGran === 'diario' ? 'Total 31 días' : informeGran === 'anual' ? 'Total general' : `Total · ${RANGE_LABEL[range]}`}</td>
                          <td className="px-4 py-2.5 text-right tabular text-green-600 dark:text-green-400">{fmt(infTotalInc)}</td>
                          <td className="px-4 py-2.5 text-right tabular text-red-600 dark:text-red-400">{fmt(infTotalExp)}</td>
                          <td className={cn('px-4 py-2.5 text-right tabular', infTotalInc - infTotalExp >= 0 ? 'text-foreground' : 'text-red-600')}>{fmt(infTotalInc - infTotalExp)}</td>
                          <td className="px-4 py-2.5 text-right tabular text-muted-foreground">{infTotalInc > 0 ? `${Math.round(((infTotalInc - infTotalExp) / infTotalInc) * 100)}%` : '—'}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {/* ==================== ACTIVOS ==================== */}
          {section === 'activos' && (
            <div className="space-y-4">
              <Card>
                <CardHeader className="pb-1"><CardTitle className="text-base">Patrimonio neto</CardTitle></CardHeader>
                <CardContent className="space-y-3 px-4">
                  <div className="flex items-end justify-between">
                    <div>
                      <p className="text-xs text-muted-foreground">Activos − Pasivos</p>
                      <p className={cn('text-3xl font-bold tracking-tight', derived.netWorthBase >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400')}>
                        <Money amount={derived.netWorthBase} currency={base} />
                      </p>
                    </div>
                    <div className="text-right text-sm">
                      <p className="text-muted-foreground">Activos: <span className="font-semibold text-foreground">{fmt(activos)}</span></p>
                      <p className="text-muted-foreground">Pasivos: <span className="font-semibold text-foreground">{fmt(pasivos)}</span></p>
                    </div>
                  </div>
                </CardContent>
              </Card>
              <div className="grid gap-4 lg:grid-cols-[repeat(auto-fit,minmax(min(100%,24rem),1fr))]">
                <Card>
                  <CardHeader className="pb-1"><CardTitle className="text-base">Composición de tus activos</CardTitle></CardHeader>
                  <CardContent>
                    {activosChart.length === 0 ? (
                      <p className="py-8 text-center text-sm text-muted-foreground">Aún no tienes activos registrados.</p>
                    ) : (
                      <div className="h-56 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie data={activosChart} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="85%" paddingAngle={2}>
                              {activosChart.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                            </Pie>
                            <Tooltip formatter={(v) => fmt(Number(v))} />
                            <Legend wrapperStyle={{ fontSize: 11 }} />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-1"><CardTitle className="text-base">Inversiones</CardTitle></CardHeader>
                  <CardContent className="px-4">
                    {data.investments.length === 0 ? (
                      <p className="py-8 text-center text-sm text-muted-foreground">Sin inversiones registradas. Agrégalas para seguir su valor.</p>
                    ) : (
                      <div className="divide-y">
                        {data.investments.map((inv) => {
                          const value = inv.quantity * inv.currentPrice
                          const cost = inv.quantity * inv.buyPrice
                          const pnl = value - cost
                          const pnlPct = cost > 0 ? (pnl / cost) * 100 : 0
                          return (
                            <div key={inv.id} className="py-2 text-sm">
                              <div className="flex items-center justify-between">
                                <span className="font-medium">{inv.name}</span>
                                <Money amount={value} currency={inv.currency} className="font-semibold" />
                              </div>
                              <p className={cn('text-xs font-medium', pnl >= 0 ? 'text-green-600' : 'text-red-600')}>
                                {pnl >= 0 ? '▲' : '▼'} {fmt(Math.abs(pnl))} ({Math.abs(Math.round(pnlPct))}%) · costo {fmt(cost)}
                              </p>
                            </div>
                          )
                        })}
                        <div className="flex items-center justify-between pt-2 text-sm font-bold">
                          <span>Total invertido</span>
                          <Money amount={derived.investmentsValueBase} currency={base} />
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
              <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9.5rem),1fr))] gap-3 sm:grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] lg:grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))]">
                <Card className="py-3">
                  <CardContent className="flex items-center gap-2.5 px-4">
                    <Wallet className="h-5 w-5 text-sky-500" />
                    <div>
                      <p className="text-xs text-muted-foreground">Cuentas</p>
                      <p className="text-sm font-bold"><Money amount={derived.totalBalanceBase} currency={base} /></p>
                    </div>
                  </CardContent>
                </Card>
                <Card className="py-3">
                  <CardContent className="flex items-center gap-2.5 px-4">
                    <PiggyBank className="h-5 w-5 text-teal-500" />
                    <div>
                      <p className="text-xs text-muted-foreground">Metas</p>
                      <p className="text-sm font-bold"><Money amount={derived.savingsBase} currency={base} /></p>
                    </div>
                  </CardContent>
                </Card>
                <Card className="py-3">
                  <CardContent className="flex items-center gap-2.5 px-4">
                    <HandCoins className="h-5 w-5 text-green-500" />
                    <div>
                      <p className="text-xs text-muted-foreground">Por cobrar</p>
                      <p className="text-sm font-bold"><Money amount={derived.debtsLendBase} currency={base} /></p>
                    </div>
                  </CardContent>
                </Card>
                <Card className="py-3">
                  <CardContent className="flex items-center gap-2.5 px-4">
                    <ShieldCheck className="h-5 w-5 text-purple-500" />
                    <div>
                      <p className="text-xs text-muted-foreground">Garantías activas</p>
                      <p className="text-sm font-bold">{data.warranties.filter((w) => warrantyStatusOk(w)).length}</p>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}

function warrantyStatusOk(w: { purchaseDate: string; durationMonths: number }): boolean {
  return warrantyStatus(w.purchaseDate, w.durationMonths) !== 'vencida'
}
