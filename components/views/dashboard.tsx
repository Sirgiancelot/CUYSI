'use client'

// Inicio con pestañas como en la app de referencia:
//  · Cuentas: tarjetas coloreadas, chips de filtro, plantillas rápidas,
//    registros diarios desplegados y estructura de gastos de 30 días.
//  · Presupuestos y Objetivos: presupuestos con progreso y metas de ahorro.
//  · Resumen: métricas fijables, gráficos personalizables, panel financiero
//    con pronóstico, próximos pagos y últimos movimientos.

import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { useApp } from '@/lib/store'
import { isEmailBankAccount, mailboxConfigured, mailboxLive, MAILBOX_EVENT, IMAP_STORAGE_KEY } from '@/lib/bank-emails'
import { BankConnectDialog, BankPromptDialog, dismissBankPrompt, shouldShowBankPrompt } from '@/components/bank-connect'
import { computeDerived, budgetSpentBase, formatMoney, monthKey, monthLabel, daysBetween, todayStr, addDays, advance, FREQ_LABEL, BUDGET_PERIOD_LABEL, ACCOUNT_TYPE_LABEL, type Rate, type Budget, type Transaction } from '@/lib/finance'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { Checkbox } from '@/components/ui/checkbox'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Money, PctBar, DaysBadge, MiniRing } from '@/components/ui-bits'
import { TxRow, TxRowSelectable } from '@/components/tx-row'
import { FinancePanel } from '@/components/finance-panel'
import { PanelCardsBoard, PanelCardSelector, PANEL_CARDS } from '@/components/panel-cards'
import { CuentasCardsBoard, CUENTAS_METRIC_KEYS } from '@/components/cuentas-cards'
import { AccountCardsGrid, AccHeader, AccCheck } from '@/components/account-cards'
import { usePcLayout } from '@/lib/use-pc-layout'
import { AccountDialog } from '@/components/entity-dialogs'
import { TemplateManager, applyTemplate } from '@/components/template-dialog'
import { Icon } from '@/lib/icons'
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  LineChart, Line, PieChart, Pie, Cell, AreaChart, Area,
} from 'recharts'
import {
  BarChart3, ChartPie, ChartLine, Waves, SlidersHorizontal, CalendarClock, TrendingUp,
  PiggyBank, Wallet, AlertTriangle, Mic, ArrowRightLeft, Banknote, Landmark, ReceiptText, Bookmark,
  Plus, ChevronRight, ChevronUp, ChevronDown, Target, Settings2, LayoutGrid, Check, RefreshCw,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'

const CHART_TYPES = [
  { key: 'barras', label: 'Barras', icon: BarChart3 },
  { key: 'lineas', label: 'Líneas', icon: ChartLine },
  { key: 'dona', label: 'Dona', icon: ChartPie },
  { key: 'flujo', label: 'Flujo', icon: Waves },
] as const

const METRICS_BY_TYPE: Record<string, { key: string; label: string }[]> = {
  barras: [
    { key: 'categoria', label: 'Gastos por categoría (mes)' },
    { key: 'ingresos_gastos', label: 'Ingresos vs gastos (6 meses)' },
    { key: 'cuentas', label: 'Saldos por cuenta' },
  ],
  lineas: [
    { key: 'ingresos_gastos', label: 'Ingresos vs gastos (6 meses)' },
    { key: 'flujo', label: 'Flujo de caja acumulado' },
  ],
  dona: [
    { key: 'categoria', label: 'Gastos por categoría (mes)' },
    { key: 'cuentas', label: 'Distribución por cuenta' },
  ],
  flujo: [{ key: 'flujo', label: 'Flujo de caja mensual' }],
}

const ALL_PINNABLE = [
  { key: 'ingresos', label: 'Ingresos del mes' },
  { key: 'gastos', label: 'Gastos del mes' },
  { key: 'patrimonio', label: 'Patrimonio neto' },
  { key: 'metas', label: 'Metas de ahorro' },
  { key: 'pagos', label: 'Próximos pagos' },
  { key: 'presupuestos', label: 'Presupuestos en riesgo' },
] as const

type HomeTab = 'cuentas' | 'objetivos' | 'resumen'

// Colores FIJOS para las tres métricas principales (siempre los mismos en toda
// la app): ingresos = verde, gastos = rojo, patrimonio = azul. Se usan en el
// resumen de noviembre, en las métricas fijadas del Resumen y en las tarjetas
// visuales de la pestaña Cuentas.
export const METRIC_TONES: Record<string, string> = {
  // R72 · SIN borde: solo el fondo tintado (las tarjetas ya llevan su sombra).
  ingresos: 'bg-green-50/80 dark:bg-green-950/40',
  gastos: 'bg-red-50/80 dark:bg-red-950/40',
  patrimonio: 'bg-blue-50/80 dark:bg-blue-950/40',
}

// Tarjeta de métrica fijable con la pequeña opción «＋» en la esquina superior
// derecha: SOLO añade a Inicio → Cuentas. Para quitarla: Cuentas → Tarjetas
// visuales → Editar (desde el Resumen no se puede eliminar nada).
function MetricCard({ label, added, onToggleCuentas, onClick, tone, children }: {
  label: string
  added: boolean
  onToggleCuentas: () => void
  onClick?: () => void
  tone?: string
  children: ReactNode
}) {
  return (
    <Card className={cn('relative py-3', tone, onClick && 'cursor-pointer transition-shadow hover:shadow-md')} onClick={onClick}>
      <CardContent className="px-4">
        <button
          type="button"
          disabled={added}
          onClick={(e) => { e.stopPropagation(); if (!added) onToggleCuentas() }}
          onPointerDown={(e) => e.stopPropagation()}
          className={cn(
            'absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full border bg-card/90 transition-colors',
            added ? 'border-emerald-300 text-emerald-600' : 'text-muted-foreground hover:border-primary/50 hover:text-primary',
          )}
          aria-label={added ? `«${label}» ya está en la pestaña Cuentas` : `Añadir «${label}» a la pestaña Cuentas`}
          title={added ? 'Ya está en Inicio → Cuentas. Para quitarla: Inicio → Cuentas → Tarjetas visuales → Editar' : 'Añadir a Inicio → Cuentas (parte inferior)'}
        >
          {added ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
        </button>
        {children}
      </CardContent>
    </Card>
  )
}

export function DashboardView() {
  const { data, setSetting, openTx, openTpl, setView, setRecordsFilters, create, update, tourOpen } = useApp()
  const rates = (data?.rates ?? []) as Rate[]
  const base = data?.settings.baseCurrency || 'PEN'
  const today = todayStr()
  const derived = useMemo(() => (data ? computeDerived(data, today) : null), [data, today])

  const [tab, setTab] = useState<HomeTab>('cuentas')
  // R74 · En PC los anillos de Presupuestos y Objetivos son del DOBLE (120 px);
  // en móvil conservan su tamaño de siempre (60 px). Misma regla R66 de siempre.
  const pcLayout = usePcLayout()
  const ringSize = pcLayout ? 120 : 60
  // R74 · Cada vez que se ABRE la pestaña Presupuestos y Objetivos (clic) los
  // anillos se REMONTAN y vuelven a dibujarse desde 0 hasta su porcentaje —
  // el mismo movimiento que le gusta al usuario del círculo de Estructura de
  // gastos (la dona de recharts se anima al montar). Sin esto, la animación
  // ocurría oculta al cargar la página y al abrir la pestaña ya estaba quieta.
  const [ringPulse, setRingPulse] = useState(0)
  useEffect(() => {
    if (tab === 'objetivos') setRingPulse((p) => p + 1)
  }, [tab])
  const [accountDialogOpen, setAccountDialogOpen] = useState(false)
  const [tplManagerOpen, setTplManagerOpen] = useState(false)
  const [bankOpen, setBankOpen] = useState(false)
  // R98 · ¿Buzón configurado? (correo + contraseña de aplicación guardadas):
  // las cuentas de bancos que reciben avisos por correo llevan un CHECK al
  // costado derecho del nombre en las tarjetas de Mis cuentas.
  // R107 · mailLive: ¿el buzón está CONECTADO Y EN VIVO? — con una
  // sincronización exitosa ya hecha Y (la sincronización automática
  // ACTIVADA o una sincronización en marcha ahora). Es el estado que mueve
  // o detiene el circulito de flechas de las tarjetas: ni poner el correo
  // y la contraseña, ni haber sincronizado en el pasado con el automático
  // apagado, enciende el giro. Se actualiza AL INSTANTE con MAILBOX_EVENT
  // (lo disparan Correos y alertas y el interruptor automático).
  const [mailOn, setMailOn] = useState(false)
  const [mailLive, setMailLive] = useState(false)
  useEffect(() => {
    const upd = () => {
      setMailOn(mailboxConfigured())
      setMailLive(mailboxLive())
    }
    upd()
    window.addEventListener(MAILBOX_EVENT, upd)
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === IMAP_STORAGE_KEY) upd()
    }
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener(MAILBOX_EVENT, upd)
      window.removeEventListener('storage', onStorage)
    }
  }, [])
  const [promptOpen, setPromptOpen] = useState(false)
  const [cardsOpen, setCardsOpen] = useState(false)

  const chartType = data?.settings.dashboardChart || 'barras'
  const metric = data?.settings.dashboardMetric || 'categoria'
  const pinned: string[] = useMemo(() => {
    try { return JSON.parse(data?.settings.pinned || '["ingresos","gastos","patrimonio","metas"]') } catch { return ['ingresos', 'gastos', 'patrimonio', 'metas'] }
  }, [data?.settings.pinned])
  const [pinOpen, setPinOpen] = useState(false)
  const [pinDraft, setPinDraft] = useState<string[]>(pinned)

  const validMetrics = METRICS_BY_TYPE[chartType] ?? METRICS_BY_TYPE.barras
  const activeMetric = validMetrics.some((m) => m.key === metric) ? metric : validMetrics[0].key

  // Aviso "¿Has intentado conectar tu banco?": solo si aún no hay cuentas
  // enlazadas y pasó al menos un día desde la última vez que se cerró.
  const connectedCount = data?.accounts.filter((a) => a.connected).length ?? 0
  useEffect(() => {
    if (!data || tourOpen || connectedCount > 0) return
    const t = setTimeout(() => {
      if (shouldShowBankPrompt()) setPromptOpen(true)
    }, 1200)
    return () => clearTimeout(t)
  }, [data, tourOpen, connectedCount])

  function changeChartType(t: string) {
    void setSetting('dashboardChart', t)
    const metrics = METRICS_BY_TYPE[t] ?? METRICS_BY_TYPE.barras
    if (!metrics.some((m) => m.key === metric)) void setSetting('dashboardMetric', metrics[0].key)
  }

  // ---------- Datos para gráficos ----------
  const chartData = useMemo(() => {
    if (!data || !derived) return []
    const now = monthKey(today)
    if (activeMetric === 'categoria') {
      const byCat: Record<string, number> = {}
      for (const t of data.transactions) {
        if (t.kind !== 'expense' || monthKey(t.date) !== now) continue
        const name = data.categories.find((c) => c.id === t.categoryId)?.name ?? 'Sin categoría'
        byCat[name] = (byCat[name] ?? 0) + t.amountBase
      }
      return Object.entries(byCat).map(([name, value]) => ({ name, value: Math.round(value * 100) / 100 })).sort((a, b) => b.value - a.value).slice(0, 8)
    }
    if (activeMetric === 'ingresos_gastos') {
      const months: string[] = []
      for (let i = 5; i >= 0; i--) {
        const [y, m] = now.split('-').map(Number)
        const dt = new Date(y, m - 1 - i, 1)
        months.push(`${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`)
      }
      return months.map((mk) => ({
        name: monthLabel(mk),
        Ingresos: Math.round(data.transactions.filter((t) => t.kind === 'income' && monthKey(t.date) === mk).reduce((s, t) => s + t.amountBase, 0) * 100) / 100,
        Gastos: Math.round(data.transactions.filter((t) => t.kind === 'expense' && monthKey(t.date) === mk).reduce((s, t) => s + t.amountBase, 0) * 100) / 100,
      }))
    }
    if (activeMetric === 'cuentas') {
      return data.accounts.map((a) => ({ name: a.name, value: Math.round((derived.accountBalancesBase[a.id] ?? 0) * 100) / 100 }))
    }
    const months: string[] = []
    for (let i = 5; i >= 0; i--) {
      const [y, m] = now.split('-').map(Number)
      const dt = new Date(y, m - 1 - i, 1)
      months.push(`${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`)
    }
    let acc = 0
    return months.map((mk) => {
      const net = data.transactions.filter((t) => monthKey(t.date) === mk && t.kind !== 'transfer').reduce((s, t) => s + (t.kind === 'income' ? t.amountBase : -t.amountBase), 0)
      acc += net
      return { name: monthLabel(mk), Flujo: Math.round(net * 100) / 100, Acumulado: Math.round(acc * 100) / 100 }
    })
  }, [data, derived, activeMetric, today])

  const COLORS = ['#10B981', '#3B82F6', '#F59E0B', '#EF4444', '#8B5CF6', '#14B8A6', '#F97316', '#EC4899']

  const budgetRows = useMemo(() => {
    if (!data) return []
    return data.budgets.map((b) => ({ b, ...budgetSpentBase(b as Budget, data.transactions, rates, base, today) }))
  }, [data, rates, base, today])

  const riskyBudgets = useMemo(() => (
    budgetRows.filter(({ b, spent }) => b.amount > 0 && spent >= b.amount * 0.8)
      .sort((a, b) => b.spent / Math.max(1, b.b.amount) - a.spent / Math.max(1, a.b.amount))
  ), [budgetRows])

  const upcoming = useMemo(() => {
    if (!data) return []
    return data.planned.filter((p) => p.active && daysBetween(today, p.nextDate) <= Math.max(p.remindDays, 7)).sort((a, b) => a.nextDate.localeCompare(b.nextDate))
  }, [data, today])

  // Ids de tarjetas visuales de la pestaña Cuentas (Settings → cuentasCards).
  // Registros diarios y Estructura de gastos TAMBIÉN son tarjetas visuales.
  // «registros-recientes» sigue sin admitirse: su detalle ya vive en los
  // Registros diarios y nunca se duplica.
  const cuentasCardsRaw = data?.settings.cuentasCards
  const cardsMigrated = data?.settings.cuentasCardsV2 === '1'
  // R151 · Migración v3: el «Resumen del mes» (el de diciembre, enero…) pasa a
  // ser UNA TARJETA VISUAL MÁS del tablero de Cuentas, reordenable como las
  // demás (pedido del usuario). Nace en la PRIMERA posición (donde estaba la
  // tarjeta fija) y a partir de ahí el usuario la ordena o la quita a su gusto.
  const cardsMigratedV3 = data?.settings.cuentasCardsV3 === '1'
  const cuentasCards = useMemo(() => {
    let arr: string[] = []
    try {
      const parsed = JSON.parse(cuentasCardsRaw || '[]') as string[]
      if (Array.isArray(parsed)) arr = [...new Set(parsed)]
    } catch { /* ignorar */ }
    arr = arr
      .filter((id) => id !== 'registros-recientes')
      .filter((id) => (CUENTAS_METRIC_KEYS as readonly string[]).includes(id) || PANEL_CARDS.some((c) => c.id === id))
    if (!cardsMigrated) {
      // Migración única: Registros diarios y Estructura de gastos pasan a ser
      // tarjetas visuales; se añaden al final (misma posición que antes)
      for (const k of ['registros', 'estructura']) if (!arr.includes(k)) arr.push(k)
    }
    if (!cardsMigratedV3 && !arr.includes('resumen')) arr.unshift('resumen')
    return arr
  }, [cuentasCardsRaw, cardsMigrated, cardsMigratedV3])
  const cuentasSet = useMemo(() => new Set(cuentasCards), [cuentasCards])

  // Migraciones únicas: guardan el orden (con las tarjetas nuevas) y marcan la
  // versión, para que si el usuario las quita NO vuelvan a aparecer solas
  useEffect(() => {
    if (!data || cardsMigrated) return
    useApp.setState((s) => (s.data ? { data: { ...s.data, settings: { ...s.data.settings, cuentasCards: JSON.stringify(cuentasCards), cuentasCardsV2: '1' } } } : s))
    void setSetting('cuentasCards', JSON.stringify(cuentasCards))
    void setSetting('cuentasCardsV2', '1')
  }, [data, cardsMigrated, cuentasCards, setSetting])
  useEffect(() => {
    if (!data || cardsMigratedV3) return
    useApp.setState((s) => (s.data ? { data: { ...s.data, settings: { ...s.data.settings, cuentasCards: JSON.stringify(cuentasCards), cuentasCardsV3: '1' } } } : s))
    void setSetting('cuentasCards', JSON.stringify(cuentasCards))
    void setSetting('cuentasCardsV3', '1')
  }, [data, cardsMigratedV3, cuentasCards, setSetting])

  const templates = data?.templates ?? []

  async function registerPlanned(p: (typeof upcoming)[number]) {
    try {
      await create('transactions', {
        kind: p.kind, amount: p.amount, currency: p.currency, factor: p.factor,
        amountBase: p.currency === base ? p.amount : p.amount * p.factor,
        accountId: p.accountId, categoryId: p.categoryId, date: today,
        note: p.note, merchant: p.name, source: 'programado', plannedId: p.id,
      })
      await update('planned', { ...p, nextDate: advance(p.nextDate, p.frequency) })
      toast.success('Movimiento registrado desde el pago planificado')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo registrar el pago')
    }
  }

  if (!data || !derived) return null

  const mKey = monthKey(today)
  const curMonthLabel = monthLabel(mKey, true)
  const monthName = curMonthLabel.split(' ')[0]

  // Definición de cada métrica fijable: contenido, destino al tocar y etiqueta
  const metricDefs: Record<string, { label: string; onClick?: () => void; render: ReactNode }> = {
    ingresos: {
      label: 'Ingresos del mes',
      render: (<><p className="text-xs text-muted-foreground">Ingresos del mes</p><p className="mt-0.5 text-xl font-bold text-green-600 dark:text-green-400"><Money amount={derived.incomeMonthBase} currency={base} /></p></>),
    },
    gastos: {
      label: 'Gastos del mes',
      render: (<><p className="text-xs text-muted-foreground">Gastos del mes</p><p className="mt-0.5 text-xl font-bold text-red-600 dark:text-red-400"><Money amount={derived.expenseMonthBase} currency={base} /></p></>),
    },
    patrimonio: {
      label: 'Patrimonio neto',
      onClick: () => setView('investments'),
      render: (<><p className="text-xs text-muted-foreground">Patrimonio neto</p><p className="mt-0.5 text-xl font-bold text-blue-700 dark:text-blue-300"><Money amount={derived.netWorthBase} currency={base} /></p><p className="text-[0.6875rem] text-muted-foreground">Cuentas + inversiones − deudas</p></>),
    },
    metas: {
      label: 'Metas de ahorro',
      onClick: () => setTab('objetivos'),
      render: (<><p className="text-xs text-muted-foreground">Metas de ahorro</p><p className="mt-0.5 text-xl font-bold"><Money amount={derived.savingsBase} currency={base} /></p><PctBar className="mt-1.5" pct={derived.goalsProgress.length ? derived.goalsProgress.reduce((s, g) => s + g.pct, 0) / derived.goalsProgress.length : 0} /></>),
    },
    pagos: {
      label: 'Próximos pagos',
      onClick: () => setView('planned'),
      render: (<><p className="text-xs text-muted-foreground">Próximos pagos</p><p className="mt-0.5 text-xl font-bold">{upcoming.length}</p><p className="text-[0.6875rem] text-muted-foreground">programados</p></>),
    },
    presupuestos: {
      label: 'Presupuestos en riesgo',
      onClick: () => setTab('objetivos'),
      render: (<><p className="text-xs text-muted-foreground">Presupuestos en riesgo</p><p className="mt-0.5 text-xl font-bold text-amber-600 dark:text-amber-400">{riskyBudgets.length}</p></>),
    },
    // R151 · «Resumen del mes» (el de diciembre, enero…) es una TARJETA VISUAL
    // más del tablero: se reordena, se quita y se vuelve a añadir. Va en la
    // MISMA lista que Registros diarios y Estructura de gastos.
    resumen: {
      label: 'Resumen del mes',
      render: (
        <Card className="lg:gap-1.5 lg:py-3">
          <CardHeader className="pb-1 lg:px-4">
            <CardTitle className="flex items-center gap-2 text-base"><BarChart3 className="h-5 w-5 text-primary" /> Resumen de {monthName}</CardTitle>
          </CardHeader>
          <CardContent className="lg:px-4">
            <div className="grid grid-cols-3 gap-2">
              <div className="min-w-0 rounded-xl bg-green-50/80 px-1.5 py-2.5 text-center dark:bg-green-950/40 lg:py-1.5">
                <p className="text-xs font-semibold leading-tight text-green-800 dark:text-green-300">Ingresos</p>
                <p className="mt-1 break-words text-base font-bold text-green-700 dark:text-green-400 sm:text-lg lg:mt-0.5">
                  <Money amount={derived.incomeMonthBase} currency={base} />
                </p>
              </div>
              <div className="min-w-0 rounded-xl bg-red-50/80 px-1.5 py-2.5 text-center dark:bg-red-950/40 lg:py-1.5">
                <p className="text-xs font-semibold leading-tight text-red-800 dark:text-red-300">Gastos</p>
                <p className="mt-1 break-words text-base font-bold text-red-700 dark:text-red-400 sm:text-lg lg:mt-0.5">
                  <Money amount={derived.expenseMonthBase} currency={base} />
                </p>
              </div>
              <div className="min-w-0 rounded-xl bg-blue-50/80 px-1.5 py-2.5 text-center dark:bg-blue-950/40 lg:py-1.5">
                <p className="text-xs font-semibold leading-tight text-blue-800 dark:text-blue-300">Patrimonio</p>
                <p className="mt-1 break-words text-base font-bold text-blue-700 dark:text-blue-400 sm:text-lg lg:mt-0.5">
                  <Money amount={derived.netWorthBase} currency={base} />
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      ),
    },
    // Tarjetas visuales de ancho completo: los Registros diarios y la Estructura
    // de gastos de los últimos 30 días también se reordenan en «Tarjetas visuales»
    registros: {
      label: 'Registros diarios',
      render: <RegistrosDiariosCard />,
    },
    estructura: {
      label: 'Estructura de gastos (30 días)',
      render: <FinancePanel sections={['estructura']} />,
    },
  }

  // Tarjetas que se pueden volver a añadir desde el propio tablero (botón ＋)
  const addableCards = (CUENTAS_METRIC_KEYS as readonly string[])
    .filter((id) => !cuentasSet.has(id))
    .map((id) => ({ id, label: metricDefs[id]?.label ?? id }))

  function saveCuentasCards(next: string[]) {
    // actualización optimista + persistencia (mismo patrón que panelCards)
    useApp.setState((s) => (s.data ? { data: { ...s.data, settings: { ...s.data.settings, cuentasCards: JSON.stringify(next) } } } : s))
    void setSetting('cuentasCards', JSON.stringify(next))
  }

  function toggleCuentasCard(id: string) {
    const next = cuentasCards.includes(id) ? cuentasCards.filter((x) => x !== id) : [...cuentasCards, id]
    saveCuentasCards(next)
    toast.success(next.includes(id) ? 'Tarjeta añadida a Inicio → Cuentas' : 'Tarjeta quitada de Cuentas')
  }

  // Render de cada métrica como tarjeta para el tablero de tarjetas visuales,
  // con el color fijo de su sección (ingresos verde, gastos rojo, patrimonio azul)
  // R69 · En PC las tarjetas métricas son más compactas (menos aire).
  // R72 · «Registros diarios» y «Estructura de gastos» YA SON tarjetas
  // completas por sí mismas: se muestran TAL CUAL, sin envolverlas en otra
  // Card — así se elimina el doble fondo y la doble línea que se veía.
  const renderMetric = (id: string) => {
    const def = metricDefs[id]
    if (!def) return null
    if (id === 'resumen' || id === 'registros' || id === 'estructura') return def.render
    return (
      <Card className={cn('py-3 lg:py-2', METRIC_TONES[id], def.onClick && 'cursor-pointer transition-shadow hover:shadow-md')} onClick={def.onClick}>
        <CardContent className="px-4 lg:px-3">{def.render}</CardContent>
      </Card>
    )
  }

  // R71 · Estilo de LENGÜETA de carpeta para las pestañas de Inicio:
  // esquinas redondeadas ARRIBA y rectas abajo; la lengüeta activa se
  // funde con el cuerpo que tiene debajo (mismo fondo, sin borde
  // inferior) y queda un pelín más alta; las inactivas se ven recogidas
  // y más bajitas, como pestañas de archivador.
  // R72 · SIN líneas de marco: el color de fondo distingue la lengüeta
  // activa de las inactivas (y el cuerpo lleva su sombra suave).
  const tabCls = cn(
    'h-9! rounded-t-lg! rounded-b-none! bg-muted/60!',
    'px-3! text-xs! sm:text-sm! text-muted-foreground! shadow-none! transition-all! duration-200!',
    'data-[state=active]:h-10! data-[state=active]:bg-card! data-[state=active]:text-foreground! data-[state=active]:shadow-none!',
    'dark:data-[state=active]:bg-card! dark:data-[state=active]:text-foreground!',
    'lg:h-8! data-[state=active]:lg:h-9!',
  )

  return (
    <div className="space-y-4 max-lg:space-y-3 lg:space-y-3">
      {/* Acciones rápidas (MÓVIL): los 4 botones en línea, cada uno con SU
          COLOR (R98, pedido del usuario): gasto ROJO, ingreso VERDE y
          transferencia AZUL; «Por voz» sigue en blanco.
          R105 · fondos 50% MÁS CLAROS/transparentes (pedido del usuario:
          «está muy oscuro»): los degradados suben a los tonos claros
          (rose/emerald/sky 400 → red/green/blue 500); Por voz ya es blanco.
          R109 · FONDO ALREDEDOR MÁS SUAVE (pedido del usuario: «bajarle
          la intensidad de color al fondo que está alrededor de los botones»):
          la caja pasó del degradado oscuro a un tono pastel.
          R110 · GRIS SUAVE (pedido del usuario: «el fondo de color de la
          caja de los botones… a color gris suave»): la caja ahora lleva un
          GRIS NEUTRO SUAVE (gray-200 en claro, gris oscuro en modo
          nocturno), sin degradado. Los botones conservan SUS colores.
          R111 · ICONOS Y LETRA MÁS GRANDES… y R112 · OTRA VEZ MÁS PEQUEÑOS
          Y COLORES MÁS SUAVES (pedido del usuario: «achica las fuentes e
          iconos de las cajas… y atenúa los colores de cada una de estas
          cajas, es muy fuerte el color»): el icono baja a 24 px (max-lg:size-6,
          sigue con «size-» para esquivar el size-4 forzado del Button), la
          letra vuelve a 12 px y los degradados bajan un escalón de
          intensidad: rose/emerald/sky 400→500 pasa a 300→400 (por ejemplo
          red-500 → red-400). Por voz sigue blanco.
          R113 · DEGRADADO VERTICAL MÁS MARCADO (pedido del usuario:
          «degradación de más oscuro abajo y más claro arriba en las cajas»):
          cada botón estira su degradado — ARRIBA un pastel MÁS CLARO (200)
          y ABAJO un tono MÁS OSCURO (500): rose-200→red-500,
          emerald-200→green-500 y sky-200→blue-500. Por voz deja el blanco
          plano y TAMBIÉN se degrada: blanco arriba → emerald-100 abajo
          (su hover pasa a brightness-95: el bg-white/90 anterior ya no
          aplicaría sobre un degradado).
          R114 · DEGRADADO DE COLOR NORMAL A MEDIO OSCURO (pedido del
          usuario: «el degradado a claro no sea a blanco… de color normal
          arriba a medio oscuro abajo»): se elimina el pastel casi blanco —
          arriba queda el COLOR NORMAL de cada caja (400) y abajo un tono
          MEDIO OSCURO (600): rose-400→red-600, emerald-400→green-600 y
          sky-400→blue-600. Por voz ya no puede ser blanco: pasa a VIOLETA
          (violet-400→violet-600, texto blanco) para seguir siendo DISTINTA
          del ingreso verde. */}
      <div className="rounded-2xl bg-gray-200 px-3.5 py-6 text-white shadow-lg dark:bg-neutral-800 max-lg:py-2.5 lg:hidden">
        <div className="grid grid-cols-4 gap-3 lg:gap-2.5">
          <Button onClick={() => openTx({ kind: 'expense' })} className="flex h-16 flex-col justify-center gap-2 bg-gradient-to-b from-rose-400 to-red-600 py-2 text-white hover:brightness-110 px-1 max-lg:h-14 max-lg:gap-1 lg:h-10 lg:gap-1" size="sm">
            <Banknote className="h-5 w-5 max-lg:size-6" /> <span className="text-[0.6875rem] leading-none max-lg:text-xs">Gasto</span>
          </Button>
          <Button onClick={() => openTx({ kind: 'income' })} className="flex h-16 flex-col justify-center gap-2 bg-gradient-to-b from-emerald-400 to-green-600 py-2 text-white hover:brightness-110 px-1 max-lg:h-14 max-lg:gap-1 lg:h-10 lg:gap-1" size="sm">
            <TrendingUp className="h-5 w-5 max-lg:size-6" /> <span className="text-[0.6875rem] leading-none max-lg:text-xs">Ingreso</span>
          </Button>
          <Button onClick={() => openTx({ kind: 'transfer' })} className="flex h-16 flex-col justify-center gap-2 bg-gradient-to-b from-sky-400 to-blue-600 py-2 text-white hover:brightness-110 px-1 max-lg:h-14 max-lg:gap-1 lg:h-10 lg:gap-1" size="sm">
            <ArrowRightLeft className="h-5 w-5 max-lg:size-6" /> <span className="text-[0.6875rem] leading-none max-lg:text-xs">Transferir</span>
          </Button>
          <Button onClick={() => openTx({ kind: 'expense', prefill: { autostartVoice: '1' } })} className="flex h-16 flex-col justify-center gap-2 bg-gradient-to-b from-violet-400 to-violet-600 py-2 text-white hover:brightness-110 px-1 max-lg:h-14 max-lg:gap-1 lg:h-10 lg:gap-1" size="sm">
            <Mic className="h-5 w-5 max-lg:size-6" /> <span className="text-[0.6875rem] leading-none max-lg:text-xs">Por voz</span>
          </Button>
        </div>
      </div>

      {/* R71 · Pestañas como LENGÜETAS de carpeta (Cuentas | Presupuestos y
          Objetivos | Resumen): arriba redondeadas, abajo en ángulo recto; la
          activa se funde con el cuerpo que aparece justo debajo. */}
      <Tabs value={tab} onValueChange={(v) => setTab(v as HomeTab)} className="gap-0">
        <TabsList className="flex h-auto w-full items-end gap-1 rounded-none bg-transparent p-0">
          <TabsTrigger value="cuentas" className={tabCls}><Landmark className="h-4 w-4" /> Cuentas</TabsTrigger>
          <TabsTrigger value="objetivos" className={tabCls}><Target className="h-4 w-4" /> <span className="hidden sm:inline">Presupuestos y Objetivos</span><span className="sm:hidden">Metas</span></TabsTrigger>
          <TabsTrigger value="resumen" className={tabCls}><ChartPie className="h-4 w-4" /> Resumen</TabsTrigger>
        </TabsList>

        {/* Cuerpo de la carpeta: cada lengüeta muestra su PROPIO contenido
            aquí dentro (se intercambian al elegir lengüeta). R72 · sin
            borde; la sombra suave separa la carpeta del fondo. */}
        <div className="rounded-b-xl bg-card p-3 shadow-soft max-lg:rounded-b-lg max-lg:p-2.5">

        {/* ==================== PESTAÑA CUENTAS ==================== */}
        <div className={cn('space-y-4 max-lg:space-y-3 lg:space-y-3', tab !== 'cuentas' && 'hidden')} role="tabpanel" aria-hidden={tab !== 'cuentas'}>
          {/* (La fila de chips «Saldo / Presupuestos / Cuentas / Pagos planificados»
              se eliminó: era un menú duplicado de las pestañas que están justo
              debajo — pedido del usuario.) */}

          {/* Mis cuentas con tarjetas coloreadas */}
          <div>
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-bold">Mis cuentas</h2>
              <button className="flex items-center text-sm font-medium text-primary hover:underline" onClick={() => setView('accounts')}>
                Ver todas <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            {/* R64 · En MÓVIL las tarjetitas van DE A TRES en línea horizontal.
                R67 · En móvil las tarjetas son MÁS COMPACTAS.
                R69 · En PC entran MUCHAS MÁS por fila (6/8/9 columnas según el
                ancho) y cada tarjeta tiene menos aire interior — look de
                tablero (dashboard) que pidió el usuario.
                R77 · REJILLA AUTO-AJUSTABLE: el ancho mínimo de cada tarjeta
                está en REM, así que al BAJAR la escala entran MÁS por fila
                (3→4 en móvil, 8→11 en PC) y al SUBIRLA entran menos; siempre
                ocupando todo el ancho. min(100%,…) evita cualquier desborde.
                R78 · AUTO-FILL (no auto-fit): las pistas vacías de la última
                fila NO se colapsan, así que TODAS las tarjetas — incluidas las
                de la fila incompleta — mantienen EXACTAMENTE el mismo porte.
                R79 · EXACTAMENTE TRES tarjetas por fila en MÓVIL (grid-cols-3
                fijo, sea cual sea la escala). Cada PALABRA se ve COMPLETA en
                una línea: nada de partir «Portafolio» en «portafo» + «lio».
                R81 · NOMBRE EN LA MISMA LÍNEA DE SU ICONO (pedido del
                usuario): icono 24 px a la izquierda y el nombre al lado, en
                una fila flex-wrap — si un nombre completo no cabe al lado
                del icono (p. ej. «Mi portafolio»), baja ENTERO a su propia
                línea (jamás se parte por la mitad de una palabra). La letra
                del nombre se midió con canvas real (Carlito): ≈12 px en
                móvil hace que «Interbank» (≈49 px) quepa al lado del icono
                (≈57 px libres con el hueco de 4 px); a 75 % hasta «Mi
                portafolio» cabe al lado. El tope 14,2 cqw (del CONTENT-box
                de la tarjeta) mantiene cada palabra entera también a
                150 %. MONTO alineado A LA DERECHA (R80). Sin la reserva de
                dos líneas de R80: TARJETAS MUCHO MÁS BAJAS (móvil 100 %:
                ~64-80 px frente a 106 px; PC ~75 px frente a 120 px). */}
            {/* R100 · NOMBRE AUTO-AJUSTADO (pedido del usuario): la rejilla
                mide cada nombre sobre el ancho REAL de su tarjeta y TODOS
                usan la MISMA fuente — la que hace que el nombre MÁS LARGO
                quepa completo. Ningún nombre se corta ni sale del recuadro
                y todos comparten el mismo porte. */}
            <AccountCardsGrid>
              {data.accounts.map((a) => (
                <button
                  key={a.id}
                  data-acc-card
                  onClick={() => { setRecordsFilters({ accountId: a.id, kind: 'all', month: 'all', categoryId: 'all', query: '' }); setView('records') }}
                  className={cn(
                    'relative flex min-h-[5.5rem] flex-col items-center overflow-hidden rounded-lg p-2.5 text-center text-white shadow-soft transition-transform [container-type:inline-size] hover:scale-[1.02] active:scale-95 max-lg:rounded-2xl max-lg:px-2 max-lg:py-2 max-lg:shadow-md max-lg:ring-1 max-lg:ring-white/25 max-lg:active:scale-[0.98] lg:min-h-[5rem] lg:p-2',
                    // R152 · si la tarjeta lleva el icono de sincronización arriba
                    // a la derecha, el nombre reserva su hueco y envuelve ANTES
                    // de llegar a la esquina (jamás se mete debajo del icono).
                    (isEmailBankAccount(a) || a.connected) && '[&_[data-acc-row]]:pr-8',
                  )}
                  style={{ background: a.color }}
                  aria-label={`Ver movimientos de ${a.name}`}
                >
                  {/* R105/R106/R107 · ICONO DE SINCRONIZACIÓN en TODO banco o
                      seguro — NO es para poner el saldo: TOCARLO lleva a la
                      sincronización POR CORREO y sus avisos (Correos y
                      alertas). R152 · ESQUINA SUPERIOR DERECHA en móvil y PC
                      (pedido del usuario: «las flechas que simulan un círculo
                      van en la esquina superior derecha de cada tarjeta») —
                      el nombre vive arriba a la IZQUIERDA, así que la esquina
                      derecha superior queda libre. R107 · estado REAL: VERDE
                      y girando SOLO con el buzón CONECTADO Y EN VIVO (una
                      sincronización exitosa Y el automático activado o una
                      sincronización en marcha); en modo manual, sin
                      sincronizar y sin automático, QUIETO — ni a.connected
                      ni un lastSync viejo lo encienden. */}
                  {(isEmailBankAccount(a) || a.connected) && (() => {
                    const live = mailLive && isEmailBankAccount(a)
                    return (
                      <span
                        role="button"
                        tabIndex={0}
                        data-sync-badge
                        className="absolute right-1.5 top-1.5 z-10 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-white/15 focus-visible:outline focus-visible:outline-1 focus-visible:outline-white/70"
                        aria-label={`Sincronización por correo de ${a.name}`}
                        title="Sincronización con tu correo y avisos"
                        onClick={(e) => { e.stopPropagation(); setView('email') }}
                        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); setView('email') } }}
                      >
                        <RefreshCw
                          className={cn(
                            'h-3 w-3',
                            live
                              ? 'animate-[spin_3s_linear_infinite] text-green-300 drop-shadow-[0_1px_1px_rgba(0,0,0,0.45)]'
                              : 'text-white/75',
                          )}
                        />
                      </span>
                    )
                  })()}
                  {/* R151 · ENCABEZADO HORIZONTAL pegado a la ESQUINA SUPERIOR
                      IZQUIERDA (pedido del usuario en R152): el círculo del
                      icono AL COSTADO IZQUIERDO del nombre, los dos a la MISMA
                      ALTURA y el nombre MÁS GRANDE (16 px), todo ARRIBA A LA
                      IZQUIERDA de la tarjeta. Si un nombre no cabe entero al
                      lado del icono, baja ENTERO a una segunda línea por
                      palabras completas.
                      R98/R100 · CHECK como insignia en la esquina del
                      círculo SOLO en las cuentas de los bancos con
                      remitente CONFIRMADO (los 2 que dio el usuario). */}
                  <AccHeader
                    icon={a.icon}
                    name={a.name}
                    check={mailOn && isEmailBankAccount(a) ? <AccCheck name={a.name} /> : undefined}
                  />
                  {/* R99/R109 · MONTO al CENTRO de la tarjeta (horizontal y
                      vertical: ocupa el espacio libre entre el encabezado y
                      la descripción) — el centrado con flex-1 garantiza que
                      el monto quede a la misma altura en TODAS las tarjetas
                      aunque una tenga más texto que otra.
                      R152 · MONTO MÁS GRANDE (pedido del usuario: «el monto
                      en el centro de la tarjeta, y más grande el monto»):
                      sube de 18/20 px a 22/24 px con la pista por tarjeta de
                      17cqw a 19cqw para que también crezca en tarjetas
                      estrechas. */}
                  <span className="flex min-w-0 flex-1 items-center justify-center">
                    <Money
                      amount={derived.accountBalances[a.id]}
                      currency={a.currency}
                      className="text-center text-[min(1.375rem,19cqw)] font-bold leading-tight text-white sm:text-[min(1.5rem,19cqw)] lg:text-[min(1.375rem,19cqw)]"
                    />
                  </span>
                  {/* R99 · Descripción (tipo · moneda, p. ej. «Efectivo ·
                      PEN») en la ESQUINA INFERIOR IZQUIERDA y siempre en UNA
                      sola línea (truncate) para que quede alineada en todas
                      las tarjetas (pedido del usuario; solo PC: en móvil la
                      tarjeta lleva solo nombre, icono y monto). El estado de
                      conexión lo muestra el check del encabezado. R152 · sin
                      pr-6: el icono de sincronización ya vive arriba a la
                      derecha y no pisa esta línea. */}
                  <p className="truncate text-left text-[0.5625rem] text-white/80 sm:text-[0.625rem] max-lg:hidden">
                    {ACCOUNT_TYPE_LABEL[a.type] ?? a.type} · {a.currency}
                  </p>
                </button>
              ))}
              {/* R139 · «Agregar cuenta»: MISMA min-h que las tarjetas de
                  cuenta (ahora verticales y más altas: círculo arriba y
                  datos abajo), así la fila NO se estira y todas quedan
                  parejas. */}
              <button
                onClick={() => setAccountDialogOpen(true)}
                className="flex min-h-[5.5rem] flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-border p-2 text-primary transition-colors hover:border-primary/50 hover:bg-primary/5 max-lg:rounded-2xl lg:min-h-[5rem]"
                aria-label="Agregar cuenta"
              >
                <Plus className="h-5 w-5" />
                <span className="text-center text-xs font-semibold leading-tight">Agregar cuenta</span>
              </button>
            </AccountCardsGrid>
          </div>

          {/* R71 · En PC una sola línea horizontal con DOS bloques: Plantillas
              rápidas | Resumen de {monthName}. R72 · Los botones de acción
              rápida (gasto, ingreso, transferir, por voz) suben a la BARRA
              SUPERIOR de escritorio, en una sola línea centrada junto al
              recuadro de moneda base, así que aquí ya no van. En móvil el
              bloque de acciones sigue arriba (fuera de las lengüetas). */}
          {/* R151 · Plantillas rápidas a lo ancho. El «Resumen de {monthName}»
              ya NO es una tarjeta fija aquí: ahora es UNA TARJETA VISUAL más
              del tablero de abajo (reordenable, quitable y vuelta a añadir con
              el botón ＋ — pedido del usuario). */}
          <Card className="py-2.5">
            <CardContent className="px-3">
              <div className="flex items-center gap-2">
                <Bookmark className="h-4 w-4 shrink-0 text-primary" />
                <h3 className="min-w-0 flex-1 break-words text-sm font-bold">Plantillas rápidas</h3>
                {templates.length > 0 && (
                  <Button variant="ghost" size="sm" className="h-7 gap-1 px-2 text-xs text-muted-foreground" onClick={() => setTplManagerOpen(true)}>
                    <Settings2 className="h-3.5 w-3.5" /> Gestionar
                  </Button>
                )}
                <Button variant="outline" size="sm" className="h-7 gap-1 px-2 text-xs" onClick={() => openTpl(null)}>
                  <Plus className="h-3.5 w-3.5" /> Nueva
                </Button>
              </div>
              {templates.length === 0 ? (
                <p className="mt-1.5 text-xs text-muted-foreground">Guarda movimientos repetitivos (recargas, delivery, sueldo…) y regístralos con un toque.</p>
              ) : (
                <div className="mt-2 flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                  {templates.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => { void applyTemplate(t); toast.info(`Plantilla “${t.name}” lista para confirmar`) }}
                      className="flex shrink-0 items-center gap-1.5 rounded-full border bg-card px-2.5 py-1 text-xs transition-colors hover:bg-muted"
                      aria-label={`Aplicar plantilla ${t.name}`}
                    >
                      <span className="flex h-5 w-5 items-center justify-center rounded-full" style={{ background: t.color + '1F' }}>
                        <Icon name={t.icon} className="h-3 w-3" style={{ color: t.color }} />
                      </span>
                      <span className="font-medium">{t.name}</span>
                      <span className={cn('shrink-0 tabular-nums', t.kind === 'income' ? 'text-green-600' : 'text-red-600')}>
                        {formatMoney(t.amount, t.currency, rates, { compact: true })}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Tarjetas visuales: métricas fijables + Registros diarios + Estructura
              de gastos, TODAS reordenables manteniendo presionado; el botón ＋
              vuelve a añadir cualquier tarjeta quitada */}
          <CuentasCardsBoard
            ids={cuentasCards}
            titleOf={(cid) => metricDefs[cid]?.label ?? PANEL_CARDS.find((c) => c.id === cid)?.title ?? 'Tarjeta'}
            renderMetric={renderMetric}
            onOrderChange={saveCuentasCards}
            onRemove={toggleCuentasCard}
            addable={addableCards}
            onAdd={toggleCuentasCard}
          />
        </div>

        {/* ==================== PESTAÑA PRESUPUESTOS Y OBJETIVOS ==================== */}
        <div className={cn('space-y-4 max-lg:space-y-3 lg:space-y-3', tab !== 'objetivos' && 'hidden')} role="tabpanel" aria-hidden={tab !== 'objetivos'}>
          {/* Presupuestos — R74 · tarjeta CLIQUEABLE: abre la vista Presupuestos */}
          <Card
            className="cursor-pointer transition-shadow hover:shadow-soft lg:gap-1.5 lg:py-3"
            onClick={() => setView('budgets')}
            title="Abrir presupuestos"
          >
            <CardHeader className="flex items-center justify-between pb-1 lg:px-4">
              <CardTitle className="flex items-center gap-2 text-base"><Wallet className="h-5 w-5 text-red-500" /> Presupuestos</CardTitle>
              <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); setView('budgets') }}>Ver todos</Button>
            </CardHeader>
            <CardContent className="lg:px-4">
              {budgetRows.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">Sin presupuestos todavía. Crea límites de gasto para mantener el hogar en control.</p>
              ) : (
                <div className="space-y-3">
                  {/* R72/R73 · Cada presupuesto lleva a la DERECHA su gráfica
                      circular. R73: color VERDE fijo (barra y anillo), y el
                      anillo ahora es grande y animado al abrir. */}
                  {budgetRows.slice(0, 6).map(({ b, spent }) => {
                    const pct = (spent / Math.max(1, b.amount)) * 100
                    return (
                      <div key={b.id} className="flex items-center gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between text-sm">
                            <span className="font-medium">{b.name || data.categories.find((c) => c.id === b.categoryId)?.name || 'Presupuesto'}</span>
                            <span className="tabular text-muted-foreground">
                              <Money amount={spent} currency={b.currency} /> / <Money amount={b.amount} currency={b.currency} />
                            </span>
                          </div>
                          <PctBar className="mt-1" pct={pct} color="#10B981" />
                          <p className="mt-0.5 text-[0.6875rem] text-muted-foreground">{BUDGET_PERIOD_LABEL[b.period] ?? b.period}</p>
                        </div>
                        <MiniRing key={`b-${b.id}-${ringPulse}`} pct={pct} color="#10B981" size={ringSize} />
                      </div>
                    )
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Metas de ahorro — R74 · tarjeta CLIQUEABLE: abre Metas de ahorro */}
          <Card
            className="cursor-pointer transition-shadow hover:shadow-soft lg:gap-1.5 lg:py-3"
            onClick={() => setView('goals')}
            title="Abrir metas de ahorro"
          >
            <CardHeader className="flex items-center justify-between pb-1 lg:px-4">
              <CardTitle className="flex items-center gap-2 text-base"><Target className="h-5 w-5 text-teal-500" /> Metas de ahorro</CardTitle>
              <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); setView('goals') }}>Ver todas</Button>
            </CardHeader>
            <CardContent className="lg:px-4">
              {derived.goalsProgress.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">Aún no tienes metas. Define una meta de ahorro y mira tu progreso aquí.</p>
              ) : (
                <div className="space-y-3">
                  <p className="text-sm text-muted-foreground">Ahorrado en metas: <Money amount={derived.savingsBase} currency={base} className="font-bold text-foreground" /></p>
                  {/* R73 · Cada meta lleva a la DERECHA su anillo grande y
                      animado, ahora en AZUL (barra y anillo), con el avance. */}
                  {derived.goalsProgress.slice(0, 6).map(({ goal, saved, pct }) => (
                    <div key={goal.id} className="flex items-center gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between text-sm">
                          <span className="flex items-center gap-2 font-medium">
                            <span className="flex h-6 w-6 items-center justify-center rounded-full" style={{ background: goal.color + '1F' }}>
                              <Icon name={goal.icon} className="h-3.5 w-3.5" style={{ color: goal.color }} />
                            </span>
                            {goal.name}
                          </span>
                          <span className="tabular text-muted-foreground">
                            <Money amount={saved} currency={goal.currency} /> / <Money amount={goal.target} currency={goal.currency} />
                          </span>
                        </div>
                        <PctBar className="mt-1" pct={pct} color="#3B82F6" />
                      </div>
                      <MiniRing key={`g-${goal.id}-${ringPulse}`} pct={pct} color="#3B82F6" size={ringSize} />
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Alertas de presupuesto — R74 · tarjeta CLIQUEABLE: abre Presupuestos */}
          {riskyBudgets.length > 0 && (
            <Card
              className="cursor-pointer bg-amber-50/60 transition-shadow hover:shadow-soft dark:bg-amber-950/30 lg:gap-1.5 lg:py-3"
              onClick={() => setView('budgets')}
              title="Abrir presupuestos"
            >
              <CardHeader className="pb-1 lg:px-4">
                <CardTitle className="flex items-center gap-2 text-base text-amber-700 dark:text-amber-400">
                  <AlertTriangle className="h-5 w-5" /> Presupuestos cerca del límite
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {/* R73 · Gráfica circular a la derecha de cada alerta, ahora
                    en NARANJA fijo (barra y anillo), grande y animada. */}
                {riskyBudgets.map(({ b, spent }) => {
                  const pct = (spent / Math.max(1, b.amount)) * 100
                  return (
                    <div key={b.id} className="flex items-center gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between text-sm">
                          <span className="font-medium">{b.name || data.categories.find((c) => c.id === b.categoryId)?.name || 'Presupuesto'}</span>
                          <span className="tabular text-muted-foreground">
                            <Money amount={spent} currency={b.currency} /> / <Money amount={b.amount} currency={b.currency} />
                          </span>
                        </div>
                        <PctBar className="mt-1" pct={pct} color="#F97316" />
                      </div>
                      <MiniRing key={`r-${b.id}-${ringPulse}`} pct={pct} color="#F97316" size={ringSize} />
                    </div>
                  )
                })}
              </CardContent>
            </Card>
          )}
        </div>

        {/* ==================== PESTAÑA RESUMEN ==================== */}
        <div className={cn('space-y-4 max-lg:space-y-3 lg:space-y-3', tab !== 'resumen' && 'hidden')} role="tabpanel" aria-hidden={tab !== 'resumen'}>
          {/* Tarjetas del panel — selector con 6 categorías */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Tarjetas del panel</h2>
              <Button variant="ghost" size="sm" onClick={() => setCardsOpen(true)} className="gap-1.5 text-muted-foreground">
                <LayoutGrid className="h-4 w-4" /> Selector de tarjetas
              </Button>
            </div>
            <PanelCardsBoard cuentasSet={cuentasSet} onToggleCuentas={toggleCuentasCard} />
          </div>

          {/* Métricas fijables */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Métricas fijadas</h2>
              <Button variant="ghost" size="sm" onClick={() => { setPinDraft(pinned); setPinOpen(true) }} className="gap-1.5 text-muted-foreground">
                <SlidersHorizontal className="h-4 w-4" /> Editar
              </Button>
            </div>
            {/* R69 · En PC las métricas fijadas también entran más por fila.
                R77 · Auto-ajustable: al bajar la escala entran MÁS por fila. */}
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9.5rem),1fr))] gap-3 lg:grid-cols-[repeat(auto-fit,minmax(min(100%,7.75rem),1fr))] lg:gap-2">
              {pinned.map((pid) => {
                const def = metricDefs[pid]
                if (!def) return null
                return (
                  <MetricCard key={pid} label={def.label} tone={METRIC_TONES[pid]} added={cuentasSet.has(pid)} onToggleCuentas={() => toggleCuentasCard(pid)} onClick={def.onClick}>
                    {def.render}
                  </MetricCard>
                )
              })}
            </div>
          </div>

          {/* Gráfico con selector */}
          <Card className="lg:gap-1.5 lg:py-3">
            <CardHeader className="pb-2 lg:px-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-base">Gráficos</CardTitle>
                <Select value={activeMetric} onValueChange={(v) => void setSetting('dashboardMetric', v)}>
                  <SelectTrigger className="h-8 w-[15rem] text-xs" aria-label="Métrica del gráfico">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {validMetrics.map((m) => (
                      <SelectItem key={m.key} value={m.key}>{m.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Tabs value={chartType} onValueChange={changeChartType} className="mt-1">
                <TabsList className="h-9 w-full justify-start overflow-x-auto no-scrollbar">
                  {CHART_TYPES.map((ct) => (
                    <TabsTrigger key={ct.key} value={ct.key} className="gap-1.5 text-xs sm:text-sm">
                      <ct.icon className="h-4 w-4" /> <span className="hidden sm:inline">{ct.label}</span>
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
            </CardHeader>
            <CardContent>
              {chartData.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">Sin datos todavía. Registra tu primer movimiento y el gráfico aparecerá al instante.</p>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    {chartType === 'barras' && activeMetric === 'cuentas' ? (
                      <BarChart data={chartData} layout="vertical" margin={{ left: 8, right: 16 }}>
                        <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                        <XAxis type="number" tick={{ fontSize: 11 }} />
                        <YAxis type="category" dataKey="name" width={90} tick={{ fontSize: 11 }} />
                        <Tooltip formatter={(v) => formatMoney(Number(v), base, rates)} />
                        <Bar dataKey="value" radius={[0, 6, 6, 0]}>
                          {chartData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                        </Bar>
                      </BarChart>
                    ) : chartType === 'barras' ? (
                      <BarChart data={chartData} margin={{ left: 0, right: 8 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip formatter={(v) => formatMoney(Number(v), base, rates)} />
                        <Bar dataKey="value" fill="#10B981" radius={[6, 6, 0, 0]} maxBarSize={48} />
                      </BarChart>
                    ) : chartType === 'lineas' ? (
                      <LineChart data={chartData} margin={{ left: 0, right: 8 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip formatter={(v) => formatMoney(Number(v), base, rates)} />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                        <Line type="monotone" dataKey="Ingresos" stroke="#10B981" strokeWidth={2.5} dot={{ r: 3 }} />
                        <Line type="monotone" dataKey="Gastos" stroke="#EF4444" strokeWidth={2.5} dot={{ r: 3 }} />
                      </LineChart>
                    ) : chartType === 'dona' ? (
                      <PieChart>
                        <Pie data={chartData} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="85%" paddingAngle={2}>
                          {chartData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                        </Pie>
                        <Tooltip formatter={(v) => formatMoney(Number(v), base, rates)} />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                      </PieChart>
                    ) : (
                      <AreaChart data={chartData} margin={{ left: 0, right: 8 }}>
                        <defs>
                          <linearGradient id="flowGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#10B981" stopOpacity={0.4} />
                            <stop offset="100%" stopColor="#10B981" stopOpacity={0.05} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip formatter={(v) => formatMoney(Number(v), base, rates)} />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                        <Area type="monotone" dataKey="Acumulado" stroke="#10B981" fill="url(#flowGrad)" strokeWidth={2.5} />
                        <Bar dataKey="Flujo" fill="#3B82F6" radius={4} maxBarSize={26} />
                      </AreaChart>
                    )}
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Panel financiero con pronóstico */}
          <FinancePanel sections={['panel']} />

          {/* Próximos pagos */}
          {upcoming.length > 0 && (
            <Card className="lg:gap-1.5 lg:py-3">
              <CardHeader className="pb-1 lg:px-4">
                <CardTitle className="flex items-center gap-2 text-base">
                  <CalendarClock className="h-5 w-5 text-amber-500" /> Próximos pagos
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 lg:px-4">
                {upcoming.slice(0, 4).map((p) => (
                  <div key={p.id} className="flex flex-col gap-1.5 rounded-lg px-1 py-1.5 sm:flex-row sm:items-center sm:gap-3">
                    <div className="flex min-w-0 items-center gap-2 sm:flex-1">
                      <div className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-full', p.kind === 'income' ? 'bg-green-100 dark:bg-green-900/50' : 'bg-red-100 dark:bg-red-900/50')}>
                        <Wallet className={cn('h-4 w-4', p.kind === 'income' ? 'text-green-600' : 'text-red-600')} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="break-words text-sm font-medium leading-snug">{p.name}</p>
                        <p className="break-words text-xs text-muted-foreground">{FREQ_LABEL[p.frequency]} · {data.accounts.find((a) => a.id === p.accountId)?.name}</p>
                      </div>
                    </div>
                    {/* R140 · Controles en su propia línea en móvil: el nombre
                        SIEMPRE tiene el ancho que necesita, nunca se corta. */}
                    <div className="flex shrink-0 items-center gap-2 pl-11 sm:pl-0">
                      <DaysBadge days={daysBetween(today, p.nextDate)} />
                      <span className={cn('tabular text-sm font-semibold', p.kind === 'income' ? 'text-green-600' : 'text-red-600')}>
                        <Money amount={p.amount} currency={p.currency} />
                      </span>
                      <Button size="sm" variant="outline" onClick={() => void registerPlanned(p)}>Registrar</Button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {/* Registros diarios (tarjetas visuales) también dentro de Resumen */}
          <RegistrosDiariosCard />

          {/* Últimos movimientos */}
          <Card>
            <CardHeader className="flex items-center justify-between pb-1">
              <CardTitle className="text-base">Últimos movimientos</CardTitle>
              <Button variant="ghost" size="sm" onClick={() => setView('records')}>Ver todos</Button>
            </CardHeader>
            <CardContent>
              {data.transactions.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">Aún no hay movimientos. Usa el botón azul + para registrar tu primero.</p>
              ) : (
                <div className="divide-y divide-border/60">
                  {data.transactions.slice(0, 6).map((t) => <TxRow key={t.id} tx={t} dense />)}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
        </div>
      </Tabs>

      {/* Diálogo para elegir métricas fijadas */}
      <Dialog open={pinOpen} onOpenChange={setPinOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Elegir métricas fijadas</DialogTitle>
            <DialogDescription>Selecciona qué tarjetas ver en el resumen. Puedes cambiarlas cuando quieras.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            {ALL_PINNABLE.map((m) => (
              <label key={m.key} className="flex cursor-pointer items-center gap-3 rounded-lg border p-3 hover:bg-muted">
                <Checkbox checked={pinDraft.includes(m.key)} onCheckedChange={(v) => setPinDraft((d) => (v ? [...d, m.key] : d.filter((x) => x !== m.key)))} />
                <span className="text-sm font-medium">{m.label}</span>
              </label>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPinOpen(false)}>Cancelar</Button>
            <Button onClick={async () => { await setSetting('pinned', JSON.stringify(pinDraft)); setPinOpen(false) }} className="bg-primary">Guardar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Conexiones bancarias y avisos */}
      <BankConnectDialog open={bankOpen} onOpenChange={setBankOpen} />
      <BankPromptDialog open={promptOpen} onFindBank={() => { setPromptOpen(false); setBankOpen(true) }} onClose={() => { dismissBankPrompt(); setPromptOpen(false) }} />

      {/* Selector de tarjetas del panel */}
      <PanelCardSelector open={cardsOpen} onOpenChange={setCardsOpen} />

      {/* Agregar cuenta desde el inicio */}
      <AccountDialog open={accountDialogOpen} onOpenChange={setAccountDialogOpen} editing={null} />

      {/* Gestor de plantillas */}
      <Dialog open={tplManagerOpen} onOpenChange={setTplManagerOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Plantillas guardadas</DialogTitle>
            <DialogDescription>Aplica con el botón de copia o edita cada plantilla con el lápiz.</DialogDescription>
          </DialogHeader>
          <TemplateManager onClose={() => setTplManagerOpen(false)} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setTplManagerOpen(false)}>Cerrar</Button>
            <Button className="gap-2 bg-primary" onClick={() => { setTplManagerOpen(false); openTpl(null) }}>
              <Plus className="h-4 w-4" /> Nueva plantilla
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

/**
 * Registros diarios de Inicio, en LISTA (no tarjetas): una fila debajo de la
 * otra, igual que la sección Registros — icono del gasto, su categoría debajo
 * y el monto al costado. Los botones de editar/eliminar solo se ven cuando la
 * fila está SELECCIONADA (un toque; no abre ninguna página).
 *  · Plegado (por defecto): los registros del DÍA DE HOY, máximo 5. Si solo
 *    hay 2, se ven 2.
 *  · Desplegado: 10 registros (de hoy, de ayer o de días anteriores),
 *    agrupados por día.
 * Se usa en la pestaña Cuentas y también dentro de Resumen.
 */
function RegistrosDiariosCard() {
  const { data, setView } = useApp()
  const [open, setOpen] = useState(false) // plegado: los registros de hoy
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const today = todayStr()
  if (!data) return null
  // Plegado: solo HOY (hasta 5). Desplegado: 10 registros, sea hoy, ayer o antes.
  const collapsedList = data.transactions.filter((t) => t.date === today).slice(0, 5)
  const expandedList = data.transactions.slice(0, 10)
  const groups: [string, Transaction[]][] = []
  {
    const map = new Map<string, Transaction[]>()
    for (const t of expandedList) {
      const arr = map.get(t.date) ?? []
      arr.push(t)
      map.set(t.date, arr)
    }
    groups.push(...map.entries())
  }
  const dayLabel = (d: string) => {
    if (d === today) return 'Hoy'
    if (d === addDays(today, -1)) return 'Ayer'
    return new Date(`${d}T12:00:00`).toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' })
  }

  return (
    <Card>
      <CardHeader className="flex items-center justify-between pb-1">
        <CardTitle className="flex items-center gap-2 text-base"><ReceiptText className="h-5 w-5 text-blue-500" /> Registros diarios</CardTitle>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => setView('records')}>
            Ver todos
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-muted-foreground"
            onClick={() => { setOpen((v) => !v); setSelectedId(null) }}
            aria-expanded={open}
            aria-label={open ? 'Plegar: ver solo los registros de hoy' : 'Desplegar 10 registros de hoy, ayer y días anteriores'}
            title={open ? 'Plegar (solo hoy, máx. 5)' : 'Desplegar 10 registros'}
          >
            {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {!open ? (
          // PLEGADO: los registros de HOY (máximo 5), en lista, no tarjetas
          <>
            <p className="mb-1 text-xs text-muted-foreground">
              Se ven los registros de hoy (máximo 5). Toca la flecha para ver 10 registros de hoy, ayer y días anteriores.
            </p>
            {collapsedList.length === 0 ? (
              <p className="py-5 text-center text-sm text-muted-foreground">Aún no hay movimientos hoy. Usa los botones de arriba para registrar el primero.</p>
            ) : (
              <div className="divide-y divide-border/60">
                {collapsedList.map((t) => (
                  <TxRowSelectable
                    key={t.id}
                    tx={t}
                    selected={selectedId === t.id}
                    onToggleSelect={() => setSelectedId((cur) => (cur === t.id ? null : t.id))}
                  />
                ))}
              </div>
            )}
          </>
        ) : (
          // DESPLEGADO: 10 registros (hoy, ayer o antes), agrupados por día, en lista
          <div className="space-y-3">
            {groups.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">Aún no hay movimientos. Usa los botones de arriba para registrar el primero.</p>
            ) : (
              groups.map(([day, list]) => (
                <div key={day}>
                  <p className="mb-1 flex items-center gap-2 text-[0.6875rem] font-semibold uppercase tracking-wide text-muted-foreground">
                    <span className="h-px flex-1 bg-border" aria-hidden />
                    <span className="shrink-0 normal-case">{dayLabel(day)}</span>
                    <span className="h-px flex-1 bg-border" aria-hidden />
                  </p>
                  <div className="divide-y divide-border/60">
                    {list.map((t) => (
                      <TxRowSelectable
                        key={t.id}
                        tx={t}
                        selected={selectedId === t.id}
                        onToggleSelect={() => setSelectedId((cur) => (cur === t.id ? null : t.id))}
                      />
                    ))}
                  </div>
                </div>
              ))
            )}
            <p className="pt-1 text-center text-[0.6875rem] text-muted-foreground">
              Desplegado se ven 10 registros (de hoy, ayer o días anteriores). Toca una fila para ver editar y eliminar. El historial completo está en la sección Registros del menú.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
