'use client'

// Panel financiero estilo "Panel de Wallet": desempeño de los últimos
// 30 días + pronóstico de los próximos 7 días (pagos planificados +
// gasto promedio diario). Incluye la estructura de gastos de 30 días
// con comparación contra el periodo anterior y "Mostrar más".

import { useMemo, useState } from 'react'
import { useApp } from '@/lib/store'
import { computeDerived, addDays, convert, formatMoney, daysBetween, todayStr, type Rate } from '@/lib/finance'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Money, PctBar } from '@/components/ui-bits'
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from 'recharts'
import { Activity, TrendingUp, TrendingDown, ArrowRightLeft, ChevronDown, ChevronUp, ChartPie, CalendarClock, Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'

const COLORS = ['#10B981', '#3B82F6', '#F59E0B', '#EF4444', '#8B5CF6', '#14B8A6', '#F97316', '#EC4899', '#64748B', '#84CC16']

export function FinancePanel({ sections = ['estructura', 'panel'] }: { sections?: ('estructura' | 'panel')[] }) {
  const { data, setView } = useApp()
  const rates = (data?.rates ?? []) as Rate[]
  const base = data?.settings.baseCurrency || 'PEN'
  const today = todayStr()
  const derived = useMemo(() => (data ? computeDerived(data, today) : null), [data, today])
  const [showMore, setShowMore] = useState(false)

  const stats = useMemo(() => {
    if (!data || !derived) return null
    const from30 = addDays(today, -29)
    const prevEnd = addDays(today, -30)
    const fromPrev = addDays(today, -59)
    const inRange = (d: string, a: string, b: string) => d >= a && d <= b

    let inc30 = 0, exp30 = 0, expPrev = 0, incPrev = 0
    for (const t of data.transactions) {
      if (t.kind === 'income') {
        if (inRange(t.date, from30, today)) inc30 += t.amountBase
        else if (inRange(t.date, fromPrev, prevEnd)) incPrev += t.amountBase
      } else if (t.kind === 'expense') {
        if (inRange(t.date, from30, today)) exp30 += t.amountBase
        else if (inRange(t.date, fromPrev, prevEnd)) expPrev += t.amountBase
      }
    }

    // Estructura por categoría (30 días)
    const byCat: { name: string; value: number; color?: string }[] = []
    {
      const map: Record<string, number> = {}
      for (const t of data.transactions) {
        if (t.kind !== 'expense' || !inRange(t.date, from30, today)) continue
        const cat = data.categories.find((c) => c.id === t.categoryId)
        const name = cat?.parentId ? (data.categories.find((c) => c.id === cat.parentId)?.name ?? cat.name) : (cat?.name ?? 'Sin categoría')
        map[name] = (map[name] ?? 0) + t.amountBase
      }
      for (const [name, value] of Object.entries(map)) byCat.push({ name, value })
      byCat.sort((a, b) => b.value - a.value)
    }

    // Pronóstico 7 días: pagos planificados activos en la ventana
    const to7 = addDays(today, 7)
    let planExp = 0, planInc = 0
    const upcomingNames: { name: string; amount: number; income: boolean; days: number }[] = []
    for (const p of data.planned) {
      if (!p.active) continue
      const d = daysBetween(today, p.nextDate)
      if (d >= 0 && d <= 7) {
        const amt = convert(p.amount, p.currency, base, rates, base)
        if (p.kind === 'expense') planExp += amt
        else planInc += amt
        upcomingNames.push({ name: p.name, amount: amt, income: p.kind === 'income', days: d })
      }
    }
    upcomingNames.sort((a, b) => a.days - b.days)
    const avgDaily = exp30 / 30
    const habitual = avgDaily * 7
    const forecastNet = planInc - planExp - habitual
    const projected = derived.totalBalanceBase + forecastNet

    const expDelta = expPrev > 0 ? ((exp30 - expPrev) / expPrev) * 100 : (exp30 > 0 ? null : 0)
    const incDelta = incPrev > 0 ? ((inc30 - incPrev) / incPrev) * 100 : (inc30 > 0 ? null : 0)

    return { inc30, exp30, incPrev, expPrev, expDelta, incDelta, net30: inc30 - exp30, byCat, planExp, planInc, avgDaily, habitual, forecastNet, projected, upcomingNames }
  }, [data, derived, today, base, rates])

  if (!data || !derived || !stats) return null
  const total30 = stats.byCat.reduce((s, c) => s + c.value, 0)
  const donutData = stats.byCat.slice(0, 8)

  return (
    <>
      {/* Estructura de gastos (últimos 30 días) con comparación */}
      {sections.includes('estructura') && (
      <Card>
        <CardHeader className="pb-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base"><ChartPie className="h-5 w-5 text-primary" /> Estructura de gastos · últimos 30 días</CardTitle>
            {stats.expDelta !== null && stats.exp30 > 0 && (
              <span className={cn('flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold',
                stats.expDelta > 0 ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300' : 'bg-green-100 text-green-700 dark:bg-green-950/60 dark:text-green-300')}>
                {stats.expDelta > 0 ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
                {stats.expDelta > 0 ? '+' : ''}{stats.expDelta.toFixed(0)}% vs 30 días previos
              </span>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {total30 === 0 ? (
            <div className="flex flex-col items-center gap-2 py-8 text-center">
              <div className="flex h-24 w-24 items-center justify-center rounded-full border-8 border-muted">
                <ChartPie className="h-7 w-7 text-muted-foreground/40" />
              </div>
              <p className="text-sm font-medium">Sin gastos en los últimos 30 días</p>
              <p className="text-xs text-muted-foreground">Cuando registres gastos, aquí verás cómo se distribuye tu dinero.</p>
            </div>
          ) : (
            <>
              {/* R140 · Círculo (dona) ARRIBA centrado y sus datos DEBAJO — el
                  ancho completo queda para cada dato, nada se corta ni se sale. */}
              <div className="flex flex-col items-center gap-3">
                <div className="relative h-32 w-32 shrink-0 sm:h-44 sm:w-44">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={donutData} dataKey="value" nameKey="name" innerRadius="58%" outerRadius="88%" paddingAngle={2} strokeWidth={0}>
                        {donutData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                      </Pie>
                      <Tooltip formatter={(v) => formatMoney(Number(v), base, rates)} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="w-full min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <p className="text-xs text-muted-foreground sm:text-sm">Total del periodo</p>
                    <p className="text-lg font-bold tabular-nums sm:text-2xl"><Money amount={stats.exp30} currency={base} /></p>
                  </div>
                  <div className="mt-1 space-y-1.5">
                    {stats.byCat.slice(0, showMore ? 10 : 4).map((c, i) => (
                      <div key={c.name}>
                        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs">
                          <span className="flex min-w-0 items-center gap-1.5">
                            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
                            <span className="min-w-0 break-words">{c.name}</span>
                          </span>
                          <span className="shrink-0 tabular-nums text-muted-foreground">
                            <Money amount={c.value} currency={base} /> · {Math.round((c.value / total30) * 100)}%
                          </span>
                        </div>
                        <PctBar className="mt-0.5" pct={(c.value / total30) * 100} color={COLORS[i % COLORS.length]} />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              {stats.byCat.length > 4 && (
                <Button variant="ghost" size="sm" className="mt-2 w-full gap-1 text-muted-foreground" onClick={() => setShowMore((v) => !v)}>
                  {showMore ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                  {showMore ? 'Mostrar menos' : `Mostrar más (${stats.byCat.length - 4} categorías)`}
                </Button>
              )}
            </>
          )}
        </CardContent>
      </Card>
      )}

      {/* Panel financiero: desempeño 30 días + pronóstico 7 días */}
      {sections.includes('panel') && (
      <Card>
        <CardHeader className="pb-1">
          <CardTitle className="flex items-center gap-2 text-base"><Activity className="h-5 w-5 text-primary" /> Panel financiero</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),1fr))] lg:grid-cols-[repeat(auto-fit,minmax(min(100%,26rem),1fr))]">
            {/* Últimos 30 días */}
            {/* R72 · Cajas interiores SIN borde: se distinguen por su fondo tenue. */}
            <div className="rounded-xl bg-muted/40 p-3.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Últimos 30 días</p>
              <div className="mt-2.5 space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-muted-foreground"><TrendingUp className="h-4 w-4 text-green-600" /> Ingresos</span>
                  <span className="font-semibold text-green-600 dark:text-green-400"><Money amount={stats.inc30} currency={base} /></span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-muted-foreground"><TrendingDown className="h-4 w-4 text-red-500" /> Gastos</span>
                  <span className="font-semibold text-red-600 dark:text-red-400"><Money amount={stats.exp30} currency={base} /></span>
                </div>
                <div className="flex items-center justify-between border-t pt-2">
                  <span className="font-medium">Resultado</span>
                  <span className={cn('font-bold', stats.net30 >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400')}>
                    <Money amount={stats.net30} currency={base} signed />
                  </span>
                </div>
                {stats.incDelta !== null && stats.inc30 > 0 && (
                  <p className="text-xs text-muted-foreground">
                    Ingresos {stats.incDelta >= 0 ? '+' : ''}{stats.incDelta.toFixed(0)}% vs periodo anterior
                  </p>
                )}
              </div>
            </div>
            {/* Próximos 7 días */}
            <div className="rounded-xl bg-muted/40 p-3.5">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground"><CalendarClock className="h-3.5 w-3.5" /> Próximos 7 días</p>
              <div className="mt-2.5 space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Pagos programados</span>
                  <span className="font-semibold text-red-600 dark:text-red-400"><Money amount={stats.planExp} currency={base} /></span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Gasto habitual (promedio)</span>
                  <span className="font-semibold"><Money amount={stats.habitual} currency={base} /></span>
                </div>
                {stats.planInc > 0 && (
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Ingresos programados</span>
                    <span className="font-semibold text-green-600 dark:text-green-400"><Money amount={stats.planInc} currency={base} /></span>
                  </div>
                )}
                <div className="flex items-center justify-between border-t pt-2">
                  <span className="flex items-center gap-1.5 font-medium"><ArrowRightLeft className="h-4 w-4 text-primary" /> Saldo estimado</span>
                  <span className={cn('font-bold', stats.projected >= 0 ? 'text-foreground' : 'text-red-600 dark:text-red-400')}>
                    <Money amount={stats.projected} currency={base} />
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Próximos movimientos previstos */}
          {stats.upcomingNames.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Movimientos previstos</p>
              <div className="flex flex-wrap gap-2">
                {stats.upcomingNames.slice(0, 6).map((u) => (
                  <button
                    key={u.name + u.days}
                    className="flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs transition-colors hover:bg-muted"
                    onClick={() => setView('planned')}
                  >
                    <Sparkles className={cn('h-3.5 w-3.5', u.income ? 'text-green-600' : 'text-amber-500')} />
                    <span className="font-medium">{u.name}</span>
                    <span className="text-muted-foreground">en {u.days === 0 ? 'hoy' : `${u.days}d`}</span>
                    <span className={cn('font-semibold tabular-nums', u.income ? 'text-green-600' : 'text-red-600')}>
                      {formatMoney(u.amount, base, rates, { compact: true })}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            El pronóstico combina tus pagos planificados con tu gasto promedio diario de los últimos 30 días ({formatMoney(stats.avgDaily, base, rates, { compact: true })}/día). Es una estimación, no una promesa.
          </p>
        </CardContent>
      </Card>
      )}
    </>
  )
}
