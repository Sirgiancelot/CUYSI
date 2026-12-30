'use client'

// R142 · PANEL DE ANÁLISIS OSCURO (estilo öppen, pedido del usuario:
// «quiero que el dashboard luzca de esta manera: con gráficos y pantalla
// oscura»). Se renderiza SIEMPRE en tema oscuro (colores fijos slate),
// independiente del modo claro/oscuro de la app.
//
// Contenido, todo con datos REALES de la app:
//  · 4 métricas: saldo total, ingresos 30 días, gastos 30 días, % de ahorro.
//  · Dona: gastos por categoría (30 días) con leyenda y porcentajes.
//  · Barras: ingresos vs gastos por día (14 días).
//  · Línea/área: evolución del saldo (30 días).
//  · Estado de cuentas con verificación (✓ si el saldo no es negativo).
//  · Top 10 comercios con más gasto (30 días).
//  · APLICACIONES CONECTADAS: alta de apps con llave de API (mbk_…) y
//    revocación — la conexión real vía /api/ingest (ver chat).
//  · Tabla de últimos movimientos con el ORIGEN (Manual o la app que lo
//    empujó por la API).
//
// REGLA GLOBAL DE TARJETAS: ningún texto se corta ni se sale de su caja —
// min-w-0 + break-words en todo; si no entra, envuelve o baja de tamaño.

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useApp } from '@/lib/store'
import { computeDerived, formatMoney } from '@/lib/finance'
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, BarChart, Bar, XAxis, YAxis, CartesianGrid, Legend, AreaChart, Area } from 'recharts'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'
import { Check, Copy, Gauge, PiggyBank, Plug, Plus, TriangleAlert, TrendingDown, TrendingUp, Wallet, X } from 'lucide-react'

const PALETA = ['#3B82F6', '#EC4899', '#10B981', '#F59E0B', '#8B5CF6', '#14B8A6', '#F97316', '#EF4444', '#94A3B8', '#84CC16']

const TOOLTIP_DARK = {
  backgroundColor: '#0F172A',
  border: '1px solid #334155',
  borderRadius: '10px',
  fontSize: '12px',
  color: '#E2E8F0',
} as const

interface AppItem {
  id: string
  name: string
  color: string
  createdAt: string
  lastSeen: string | null
  pushes: number
  keyMasked: string
}

/** Fecha de hoy en la zona del usuario (Perú): 'yyyy-MM-dd'. */
function hoyLima(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' })
}

/** Resta (o suma con n negativo) días a una fecha 'yyyy-MM-dd'. */
function moverDias(fecha: string, n: number): string {
  const dt = new Date(`${fecha}T12:00:00Z`)
  dt.setUTCDate(dt.getUTCDate() - n)
  return dt.toISOString().slice(0, 10)
}

function ChipOrigen({ origen, color }: { origen: string; color?: string }) {
  const deApp = origen !== 'Manual'
  return (
    <span
      className="inline-flex max-w-[7.5rem] items-center rounded-full px-2 py-0.5 text-[0.625rem] font-semibold leading-4"
      style={deApp ? { background: `${color ?? '#3B82F6'}26`, color: color ?? '#7DD3FC' } : { background: '#1E293B', color: '#94A3B8' }}
    >
      <span className="min-w-0 break-words leading-tight">{origen}</span>
    </span>
  )
}

export function AnalyticsPanel() {
  const { data, setView } = useApp()
  const base = data?.settings.baseCurrency || 'PEN'
  const rates = data?.rates ?? []

  // ---- Aplicaciones conectadas ----
  const [apps, setApps] = useState<AppItem[]>([])
  const [nombre, setNombre] = useState('')
  const [creando, setCreando] = useState(false)
  const [nuevaKey, setNuevaKey] = useState<{ name: string; key: string } | null>(null)
  const [copiado, setCopiado] = useState(false)

  const loadApps = useCallback(async () => {
    try {
      const r = await fetch('/api/apps', { cache: 'no-store' })
      const j = (await r.json()) as { items?: AppItem[] }
      setApps(j.items ?? [])
    } catch { /* sin conexión: la lista queda como estaba */ }
  }, [])
  useEffect(() => { void loadApps() }, [loadApps])

  const conectar = async () => {
    const name = nombre.trim()
    if (!name || creando) return
    setCreando(true)
    try {
      const r = await fetch('/api/apps', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      })
      const j = (await r.json()) as { item?: { name: string; key: string }; error?: string }
      if (!r.ok || !j.item) throw new Error(j.error ?? 'No se pudo conectar la aplicación')
      setNuevaKey({ name: j.item.name, key: j.item.key })
      setNombre('')
      await loadApps()
      toast.success(`«${j.item.name}» conectada. Guarda su llave de API.`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo conectar la aplicación')
    } finally {
      setCreando(false)
    }
  }

  const revocar = async (id: string, name: string) => {
    try {
      const r = await fetch(`/api/apps?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
      if (!r.ok) throw new Error()
      await loadApps()
      toast.success(`«${name}» revocada: su llave dejó de funcionar`)
    } catch {
      toast.error('No se pudo revocar la aplicación')
    }
  }

  const copiarKey = async () => {
    if (!nuevaKey) return
    try {
      await navigator.clipboard.writeText(nuevaKey.key)
      setCopiado(true)
      setTimeout(() => setCopiado(false), 2000)
    } catch {
      toast.error('No se pudo copiar: selecciónala y cópiala a mano')
    }
  }

  // ---- Análisis de los datos reales ----
  const a = useMemo(() => {
    if (!data) return null
    const fin = hoyLima()
    const desde30 = moverDias(fin, 29)
    const d = computeDerived(data)
    const txs30 = data.transactions.filter((t) => t.date >= desde30 && t.date <= fin && t.kind !== 'transfer')

    const ing30 = txs30.reduce((s, t) => (t.kind === 'income' ? s + t.amountBase : s), 0)
    const gas30 = txs30.reduce((s, t) => (t.kind === 'expense' ? s + t.amountBase : s), 0)
    const ahorro = ing30 > 0 ? Math.round(((ing30 - gas30) / ing30) * 100) : null

    // Dona: gastos por categoría (top 6, resto en «Otras»)
    const porCat = new Map<string, number>()
    txs30.forEach((t) => {
      if (t.kind !== 'expense') return
      const cat = data.categories.find((c) => c.id === t.categoryId)
      const nombre = cat?.name ?? 'Sin categoría'
      porCat.set(nombre, (porCat.get(nombre) ?? 0) + t.amountBase)
    })
    const catsOrden = [...porCat.entries()].sort((x, y) => y[1] - x[1])
    const dona = catsOrden.slice(0, 6).map(([name, value], i) => ({ name, value, color: PALETA[i % PALETA.length] }))
    const otras = catsOrden.slice(6).reduce((s, [, v]) => s + v, 0)
    if (otras > 0) dona.push({ name: 'Otras', value: otras, color: PALETA[8] })

    // Barras: ingresos vs gastos por día (14 días)
    const dias: { dia: string; fecha: string; ingresos: number; gastos: number }[] = []
    for (let i = 13; i >= 0; i--) {
      const fecha = moverDias(fin, i)
      dias.push({ dia: fecha.slice(8) + '/' + fecha.slice(5, 7), fecha, ingresos: 0, gastos: 0 })
    }
    const porDia = new Map(dias.map((x) => [x.fecha, x]))
    data.transactions.forEach((t) => {
      const b = porDia.get(t.date)
      if (!b) return
      if (t.kind === 'income') b.ingresos += t.amountBase
      else if (t.kind === 'expense') b.gastos += t.amountBase
    })

    // Evolución del saldo (30 días): desde el saldo actual hacia atrás.
    const deltaPorFecha = new Map<string, number>()
    data.transactions.forEach((t) => {
      if (t.kind === 'transfer') return
      const delta = t.kind === 'income' ? t.amountBase : -t.amountBase
      deltaPorFecha.set(t.date, (deltaPorFecha.get(t.date) ?? 0) + delta)
    })
    let saldo = d.totalBalanceBase
    const evol: { fecha: string; saldo: number }[] = []
    for (let i = 0; i < 30; i++) {
      const fecha = moverDias(fin, i)
      evol.push({ fecha, saldo: Math.round(saldo * 100) / 100 })
      saldo -= deltaPorFecha.get(fecha) ?? 0
    }
    evol.reverse()

    // Top 10 comercios por gasto (30 días)
    const porMerchant = new Map<string, number>()
    txs30.forEach((t) => {
      if (t.kind !== 'expense') return
      const m = (t.merchant || t.note || 'Gasto general').trim()
      porMerchant.set(m, (porMerchant.get(m) ?? 0) + t.amountBase)
    })
    const top = [...porMerchant.entries()].sort((x, y) => y[1] - x[1]).slice(0, 10)

    // Últimos movimientos (8) con cuenta y origen
    const ultimos = [...data.transactions]
      .sort((x, y) => y.date.localeCompare(x.date))
      .slice(0, 8)
      .map((t) => ({
        id: t.id,
        fecha: t.date,
        concepto: (t.note || t.merchant || 'Movimiento').trim(),
        origen: t.source === 'api' ? (t.place || 'App') : 'Manual',
        color: apps.find((ap) => ap.name === t.place)?.color,
        cuenta: data.accounts.find((ac) => ac.id === t.accountId)?.name ?? '—',
        ingreso: t.kind === 'income',
        monto: t.amountBase,
      }))

    // Cuentas con verificación
    const cuentas = data.accounts
      .filter((ac) => !ac.archived)
      .map((ac) => ({ id: ac.id, name: ac.name, saldo: d.accountBalancesBase[ac.id] ?? 0, color: ac.color }))
      .sort((x, y) => y.saldo - x.saldo)
      .slice(0, 6)

    return { d, ing30, gas30, ahorro, dona, dias, evol, top, ultimos, cuentas }
  }, [data, apps])

  if (!data || !a) return null

  const fmt = (n: number) => formatMoney(n, base, rates)

  const metricCard = (icon: React.ReactNode, label: string, valor: string, sub: string, iconCls: string) => (
    <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-900/70 p-3">
      <div className="flex items-center gap-1.5">
        {icon}
        <p className="min-w-0 text-[0.625rem] font-semibold uppercase tracking-wider text-slate-400">{label}</p>
      </div>
      <p className="mt-1.5 min-w-0 break-words text-lg font-extrabold tracking-tight text-slate-50">{valor}</p>
      <p className="mt-0.5 min-w-0 break-words text-[0.625rem] text-slate-500">{sub}</p>
    </div>
  )

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-800 bg-gradient-to-b from-[#0E1729] to-[#0A101E] shadow-lg">
      <div className="space-y-3.5 p-3.5 sm:p-4">
        {/* Cabecera */}
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="flex min-w-0 items-center gap-2 text-base font-bold text-slate-100">
              <Gauge className="h-5 w-5 shrink-0 text-sky-400" />
              <span className="min-w-0 break-words">Panel de análisis</span>
            </h2>
            <p className="mt-0.5 min-w-0 break-words text-xs text-slate-400">Últimos 30 días · tus cuentas, tus gráficos y tus apps conectadas</p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[0.625rem] font-extrabold tracking-wider text-emerald-400">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> EN VIVO
          </span>
        </div>

        {/* Métricas principales */}
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          {metricCard(<Wallet className="h-3.5 w-3.5 shrink-0 text-sky-400" />, 'Saldo total', fmt(a.d.totalBalanceBase), 'Suma de todas tus cuentas')}
          {metricCard(<TrendingUp className="h-3.5 w-3.5 shrink-0 text-emerald-400" />, 'Ingresos · 30 días', fmt(a.ing30), `${data.transactions.filter((t) => t.kind === 'income' && t.date >= moverDias(hoyLima(), 29)).length} movimientos`)}
          {metricCard(<TrendingDown className="h-3.5 w-3.5 shrink-0 text-rose-400" />, 'Gastos · 30 días', fmt(a.gas30), `${data.transactions.filter((t) => t.kind === 'expense' && t.date >= moverDias(hoyLima(), 29)).length} movimientos`)}
          {metricCard(<PiggyBank className="h-3.5 w-3.5 shrink-0 text-amber-400" />, 'Tasa de ahorro', a.ahorro === null ? '—' : `${a.ahorro}%`, 'De lo que ingresaste en 30 días')}
        </div>

        {/* Gráficos */}
        <div className="grid gap-2.5 lg:grid-cols-3">
          {/* Dona de categorías */}
          <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-900/70 p-3">
            <p className="min-w-0 text-xs font-semibold text-slate-300">Gastos por categoría</p>
            {a.dona.length === 0 ? (
              <p className="py-14 text-center text-xs text-slate-500">Sin gastos en los últimos 30 días</p>
            ) : (
              <>
                <div className="h-36">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={a.dona} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="85%" paddingAngle={2} strokeWidth={0}>
                        {a.dona.map((c) => <Cell key={c.name} fill={c.color} />)}
                      </Pie>
                      <Tooltip contentStyle={TOOLTIP_DARK} formatter={(v: number | string) => fmt(Number(v))} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <ul className="mt-1 space-y-1">
                  {a.dona.map((c) => {
                    const total = a.dona.reduce((s, x) => s + x.value, 0) || 1
                    const pct = Math.round((c.value / total) * 100)
                    return (
                      <li key={c.name} className="flex min-w-0 items-center gap-1.5 text-[0.6875rem]">
                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: c.color }} />
                        <span className="min-w-0 flex-1 break-words leading-tight text-slate-300">{c.name}</span>
                        <span className="shrink-0 font-semibold text-slate-400">{pct}%</span>
                      </li>
                    )
                  })}
                </ul>
              </>
            )}
          </div>

          {/* Barras ingresos vs gastos */}
          <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-900/70 p-3">
            <p className="min-w-0 text-xs font-semibold text-slate-300">Ingresos vs gastos · 14 días</p>
            <div className="mt-2 h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={a.dias} margin={{ top: 4, right: 4, left: -14, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                  <XAxis dataKey="dia" tick={{ fontSize: 9, fill: '#64748B' }} interval={2} axisLine={{ stroke: '#334155' }} tickLine={false} />
                  <YAxis tick={{ fontSize: 9, fill: '#64748B' }} axisLine={false} tickLine={false} width={44} />
                  <Tooltip contentStyle={TOOLTIP_DARK} formatter={(v: number | string) => fmt(Number(v))} />
                  <Legend wrapperStyle={{ fontSize: 10, color: '#94A3B8' }} />
                  <Bar dataKey="ingresos" name="Ingresos" fill="#10B981" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="gastos" name="Gastos" fill="#EF4444" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Evolución del saldo */}
          <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-900/70 p-3">
            <p className="min-w-0 text-xs font-semibold text-slate-300">Evolución del saldo · 30 días</p>
            <div className="mt-2 h-52">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={a.evol} margin={{ top: 4, right: 4, left: -14, bottom: 0 }}>
                  <defs>
                    <linearGradient id="gradSaldo" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#38BDF8" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="#38BDF8" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                  <XAxis dataKey="fecha" tick={{ fontSize: 9, fill: '#64748B' }} tickFormatter={(f: string) => f.slice(5)} interval={6} axisLine={{ stroke: '#334155' }} tickLine={false} />
                  <YAxis tick={{ fontSize: 9, fill: '#64748B' }} axisLine={false} tickLine={false} width={44} />
                  <Tooltip contentStyle={TOOLTIP_DARK} formatter={(v: number | string) => fmt(Number(v))} labelFormatter={(l) => `Fecha: ${l}`} />
                  <Area dataKey="saldo" name="Saldo" stroke="#38BDF8" strokeWidth={2} fill="url(#gradSaldo)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Estado de cuentas + Top comercios */}
        <div className="grid gap-2.5 lg:grid-cols-2">
          <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-900/70 p-3">
            <div className="flex min-w-0 items-center justify-between gap-2">
              <p className="min-w-0 text-xs font-semibold text-slate-300">Estado de cuentas</p>
              <button className="shrink-0 text-[0.6875rem] font-semibold text-sky-400 hover:text-sky-300" onClick={() => setView('accounts')}>Ver todas</button>
            </div>
            <ul className="mt-2 space-y-1.5">
              {a.cuentas.length === 0 && <li className="py-3 text-center text-xs text-slate-500">Aún no tienes cuentas</li>}
              {a.cuentas.map((c) => (
                <li key={c.id} className="flex min-w-0 items-center gap-2 rounded-lg bg-slate-800/50 px-2.5 py-1.5">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: c.color }} />
                  <span className="min-w-0 flex-1 break-words text-xs leading-snug text-slate-200">{c.name}</span>
                  {c.saldo >= 0
                    ? <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    : <TriangleAlert className="h-3.5 w-3.5 shrink-0 text-amber-400" />}
                  <span className="shrink-0 text-xs font-bold tabular-nums text-slate-100">{fmt(c.saldo)}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-900/70 p-3">
            <p className="min-w-0 text-xs font-semibold text-slate-300">Top 10 comercios · 30 días</p>
            <ol className="mt-2 space-y-1">
              {a.top.length === 0 && <li className="py-3 text-center text-xs text-slate-500">Sin comercios registrados todavía</li>}
              {a.top.map(([nombre, monto], i) => (
                <li key={nombre} className="flex min-w-0 items-center gap-2">
                  <span className="shrink-0 text-[0.625rem] font-extrabold tabular-nums text-slate-500">{String(i + 1).padStart(2, '0')}</span>
                  <span className="min-w-0 flex-1 break-words text-xs leading-snug text-slate-200">{nombre}</span>
                  <span className="shrink-0 text-xs font-bold tabular-nums text-rose-400">−{fmt(monto)}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>

        {/* Aplicaciones conectadas (API real) */}
        <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-900/70 p-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <Plug className="h-4 w-4 shrink-0 text-sky-400" />
            <div className="min-w-0 flex-1">
              <p className="min-w-0 text-xs font-semibold text-slate-200">Aplicaciones conectadas</p>
              <p className="min-w-0 break-words text-[0.6875rem] text-slate-400">Cada app recibe su llave de API y empuja movimientos reales al panel con POST /api/ingest.</p>
            </div>
          </div>

          {apps.length > 0 && (
            <ul className="mt-2 space-y-1.5">
              {apps.map((ap) => (
                <li key={ap.id} className="flex min-w-0 flex-wrap items-center gap-2 rounded-lg bg-slate-800/50 px-2.5 py-1.5">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: ap.color }} />
                  <span className="min-w-0 flex-1 break-words text-xs font-semibold text-slate-200">{ap.name}</span>
                  <code className="shrink-0 rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[0.625rem] text-slate-400">{ap.keyMasked}</code>
                  <span className="shrink-0 text-[0.625rem] text-slate-500">{ap.pushes} mov.</span>
                  <button
                    onClick={() => void revocar(ap.id, ap.name)}
                    className="flex h-6 shrink-0 items-center gap-1 rounded-full border border-rose-500/40 px-2 text-[0.625rem] font-semibold text-rose-400 hover:bg-rose-500/10"
                    title="Revocar la llave de esta aplicación"
                  >
                    <X className="h-3 w-3" /> Revocar
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-2 flex min-w-0 flex-wrap items-center gap-2">
            <input
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') void conectar() }}
              placeholder="Nombre de la app (p. ej. Mi Tienda)"
              maxLength={40}
              className="h-9 min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-800 px-3 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-sky-500"
            />
            <Button onClick={() => void conectar()} disabled={!nombre.trim() || creando} className="h-9 shrink-0 gap-1.5 bg-sky-500 text-white hover:bg-sky-600">
              <Plus className="h-4 w-4" /> Conectar
            </Button>
          </div>

          {nuevaKey && (
            <div className="mt-2.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-2.5">
              <p className="min-w-0 break-words text-[0.6875rem] font-semibold text-emerald-300">
                Llave de «{nuevaKey.name}» — cópiala AHORA: por seguridad no se volverá a mostrar completa.
              </p>
              <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-2">
                <code className="min-w-0 flex-1 break-all rounded bg-slate-950 px-2 py-1.5 font-mono text-xs text-emerald-300">{nuevaKey.key}</code>
                <Button onClick={() => void copiarKey()} variant="outline" className="h-8 shrink-0 gap-1.5 border-slate-600 bg-slate-900 text-xs text-slate-200 hover:bg-slate-800">
                  {copiado ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />} {copiado ? 'Copiada' : 'Copiar'}
                </Button>
              </div>
            </div>
          )}

          <details className="mt-2.5 rounded-lg border border-slate-800 bg-slate-900/60 p-2.5">
            <summary className="cursor-pointer text-[0.6875rem] font-semibold text-sky-400">¿Cómo conecto una aplicación? (guía rápida)</summary>
            <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-[0.6875rem] leading-snug text-slate-300">
              <li className="min-w-0">Ponle un nombre arriba y pulsa <span className="font-semibold text-slate-100">Conectar</span>: se genera su llave <code className="font-mono text-emerald-300">mbk_…</code>.</li>
              <li className="min-w-0">Guarda la llave en tu aplicación (servidor, .env, app móvil…).</li>
              <li className="min-w-0">Desde tu app, envía cada movimiento real: <code className="break-all font-mono text-[0.625rem] text-sky-300">POST /api/ingest — Authorization: Bearer mbk_… — {'{'} "kind": "income", "amount": 49.9 {'}'}</code></li>
              <li className="min-w-0">El movimiento aparece al instante en el saldo, los gráficos y los registros, marcado con el nombre de tu app.</li>
              <li className="min-w-0">Tu app puede leer lo que registró con <code className="font-mono text-sky-300">GET /api/ingest</code> usando la misma llave.</li>
            </ol>
          </details>
        </div>

        {/* Últimos movimientos */}
        <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-900/70 p-3">
          <div className="flex min-w-0 items-center justify-between gap-2">
            <p className="min-w-0 text-xs font-semibold text-slate-300">Últimos movimientos</p>
            <button className="shrink-0 text-[0.6875rem] font-semibold text-sky-400 hover:text-sky-300" onClick={() => setView('records')}>Ver todos</button>
          </div>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[26rem] border-collapse text-left">
              <thead>
                <tr className="text-[0.625rem] uppercase tracking-wider text-slate-500">
                  <th className="pb-1.5 pr-2 font-semibold">Fecha</th>
                  <th className="pb-1.5 pr-2 font-semibold">Concepto</th>
                  <th className="pb-1.5 pr-2 font-semibold">Origen</th>
                  <th className="pb-1.5 pr-2 font-semibold">Cuenta</th>
                  <th className="pb-1.5 text-right font-semibold">Monto</th>
                </tr>
              </thead>
              <tbody className="text-xs">
                {a.ultimos.length === 0 && (
                  <tr><td colSpan={5} className="py-4 text-center text-slate-500">Aún no hay movimientos registrados</td></tr>
                )}
                {a.ultimos.map((t) => (
                  <tr key={t.id} className="border-t border-slate-800/80">
                    <td className="whitespace-nowrap py-1.5 pr-2 tabular-nums text-slate-400">{t.fecha.slice(5).split('-').reverse().join('/')}</td>
                    <td className="min-w-0 max-w-[14rem] py-1.5 pr-2"><span className="block min-w-0 break-words leading-snug text-slate-200">{t.concepto}</span></td>
                    <td className="py-1.5 pr-2"><ChipOrigen origen={t.origen} color={t.color} /></td>
                    <td className="min-w-0 max-w-[9rem] py-1.5 pr-2"><span className="block min-w-0 break-words leading-snug text-slate-400">{t.cuenta}</span></td>
                    <td className={cn('whitespace-nowrap py-1.5 text-right font-bold tabular-nums', t.ingreso ? 'text-emerald-400' : 'text-rose-400')}>
                      {t.ingreso ? '+' : '−'}{fmt(t.monto)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  )
}
