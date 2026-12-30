'use client'

// Ajustes: perfil, apariencia, exportación libre (Excel/CSV/PDF), importación CSV
// y zona de datos. Todo desbloqueado y gratis.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '@/lib/store'
import { useTheme } from 'next-themes'
import { toast } from 'sonner'
import { computeDerived, budgetSpentBase, formatMoney, monthKey, todayStr, ACCOUNT_TYPE_LABEL, BUDGET_PERIOD_LABEL, type Rate } from '@/lib/finance'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { PageHeader } from '@/components/ui-bits'
import { Slider } from '@/components/ui/slider'
import { SCALE_PRESETS, SCALE_MIN, SCALE_MAX, SCALE_STEP, UI_MODE_LABEL, currentUiMode, readUiState, saveUiScale, watchUiMode, type UiMode, type UiScaleState } from '@/lib/scale'
import { cn } from '@/lib/utils'
import { guessCategory, matchRules } from '@/lib/parse'
import { RemindersCard, SecurityCard, BackupCard } from '@/components/settings-extra'
import { GoogleAccountCard } from '@/components/google-account'
import { AvatarPicker } from '@/components/profile-photo'
import { TagsCard, RulesCard, SavedFiltersCard } from '@/components/organize-cards'
import { PremiumBanner } from '@/components/bank-connect'
import { Download, FileSpreadsheet, FileText, Upload, Loader2, User, Palette, Database, Trash2, Eraser, Mail, LayoutGrid, Landmark, Tags, Bookmark, Filter, Workflow, Coins, SlidersHorizontal, Info, ShieldCheck, Maximize2, Monitor, Smartphone } from 'lucide-react'

/** Editor de escala de UNA vista (PC o móvil): presets + ajuste fino */
function ScaleEditor({ mode, value, active, onChange }: { mode: UiMode; value: number; active: boolean; onChange: (v: number) => void }) {
  return (
    <div className={cn('rounded-xl border p-3', active && 'border-primary/60 bg-primary/[0.03]')}>
      <div className="mb-2 flex items-center gap-2">
        {mode === 'pc' ? <Monitor className="h-4.5 w-4.5 shrink-0 text-primary" /> : <Smartphone className="h-4.5 w-4.5 shrink-0 text-primary" />}
        <div className="min-w-0">
          <p className="text-sm font-semibold leading-tight">{UI_MODE_LABEL[mode]}</p>
          <p className="text-xs leading-tight text-muted-foreground">{mode === 'pc' ? 'Computadora y pantallas anchas' : 'Celular y pantallas angostas'}</p>
        </div>
        {active && <span className="ml-auto shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-[0.625rem] font-bold text-primary">En uso ahora</span>}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {SCALE_PRESETS.map((p) => (
          <button
            key={p.value}
            onClick={() => onChange(p.value)}
            aria-pressed={value === p.value}
            title={p.desc}
            className={cn(
              'rounded-full border px-2.5 py-1 text-xs transition-colors',
              value === p.value ? 'border-primary bg-primary/10 font-semibold text-primary' : 'text-muted-foreground hover:bg-muted',
            )}
          >
            {p.label} <span className="opacity-70">{p.value}%</span>
          </button>
        ))}
      </div>
      <div className="mt-3">
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className="font-medium">Ajuste fino</span>
          <span className="font-bold tabular text-primary">{value}%</span>
        </div>
        <Slider
          value={[value]}
          min={SCALE_MIN}
          max={SCALE_MAX}
          step={SCALE_STEP}
          aria-label={`Escala de la ${UI_MODE_LABEL[mode]}`}
          onValueChange={(vals) => onChange(vals[0] ?? 100)}
        />
        <div className="mt-1 flex justify-between text-[0.625rem] text-muted-foreground">
          <span>Más compacto ({SCALE_MIN}%)</span>
          <span>Más grande ({SCALE_MAX}%)</span>
        </div>
      </div>
      {value !== 100 && (
        <Button variant="outline" size="sm" className="mt-2 h-7 text-xs" onClick={() => onChange(100)}>
          Volver al tamaño normal
        </Button>
      )}
    </div>
  )
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

function parseCsvText(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++ } else inQuotes = false
      } else field += ch
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === ',' || ch === ';') {
      row.push(field); field = ''
    } else if (ch === '\n') {
      row.push(field); rows.push(row); row = []; field = ''
    } else if (ch !== '\r') {
      field += ch
    }
  }
  if (field || row.length) { row.push(field); rows.push(row) }
  return rows.filter((r) => r.some((c) => c.trim() !== ''))
}

function findCol(headers: string[], candidates: string[]): number {
  for (const cand of candidates) {
    const idx = headers.findIndex((h) => h.toLowerCase().trim() === cand)
    if (idx >= 0) return idx
  }
  for (const cand of candidates) {
    const idx = headers.findIndex((h) => h.toLowerCase().includes(cand))
    if (idx >= 0) return idx
  }
  return -1
}

function parseDateCell(cell: string): string | null {
  const c = cell.trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(c)) return c
  const m = c.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/)
  if (m) {
    const [, d, mo, y] = m
    const year = y.length === 2 ? `20${y}` : y
    return `${year}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`
  }
  return null
}

export function SettingsView() {
  const { data, setSetting, create, load, setView, openTpl } = useApp()
  const { theme, setTheme } = useTheme()
  const rates = (data?.rates ?? []) as Rate[]
  const base = data?.settings.baseCurrency || 'PEN'
  const derived = useMemo(() => (data ? computeDerived(data) : null), [data])
  const today = todayStr()
  const [name, setName] = useState(data?.settings.profileName === 'Mi Wallet' ? 'Mi Billetera' : data?.settings.profileName ?? 'Mi Billetera')
  const [lastName, setLastName] = useState(data?.settings.profileLast ?? '')
  const [email, setEmail] = useState(data?.settings.profileEmail ?? '')
  // R51: sesión activa (Google o local) para mostrarla en el Perfil y permitir
  // cerrar sesión aquí — ahora que el botón del perfil lleva a esta pantalla.
  const [session, setSession] = useState<{ provider: string; email: string } | null>(null)
  useEffect(() => {
    try {
      const g = localStorage.getItem('mw-google-user')
      if (g) {
        const s = JSON.parse(g) as { email?: string }
        if (s?.email?.includes('@')) { setSession({ provider: 'google', email: s.email }); return }
      }
      const l = localStorage.getItem('mw-local-user')
      if (l) {
        const s = JSON.parse(l) as { provider?: string; email?: string }
        if (s?.email) setSession({ provider: s.provider || 'email', email: s.email })
      }
    } catch { /* sin storage */ }
  }, [])
  const [exporting, setExporting] = useState<string | null>(null)
  const [resetOpen, setResetOpen] = useState<'montos' | 'completo' | null>(null)
  const fileRef = useRef<HTMLInputElement | null>(null)
  // Escala y compactación de TODA la app (75 %–150 %), con perfil SEPARADO
  // para la vista PC y la vista móvil; cada dispositivo usa el suyo.
  const [uiState, setUiState] = useState<UiScaleState>(() => readUiState())
  const [uiMode, setUiMode] = useState<UiMode>(() => currentUiMode())
  useEffect(() => watchUiMode((m) => setUiMode(m)), [])
  const setScaleOf = (mode: UiMode, v: number) => {
    saveUiScale(mode, v)
    setUiState(readUiState())
    // Aviso claro si el ajuste guardado es el de la OTRA vista: se aplica sola
    // al entrar en esa vista, y la vista actual sigue con su propio tamaño.
    if (mode !== currentUiMode()) {
      toast.info(`Guardado para ${UI_MODE_LABEL[mode].toLowerCase()}. Se aplicará cuando la app se vea en esa vista; esta pantalla sigue con su tamaño de ${UI_MODE_LABEL[currentUiMode()].toLowerCase()}.`, { duration: 5000 })
    }
  }

  async function logoutSession() {
    if (session?.provider === 'google') {
      try {
        await fetch('/api/auth/google', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'logout' }) })
      } catch { /* sin red: se cierra igual en el dispositivo */ }
    }
    try { localStorage.removeItem('mw-google-user'); localStorage.removeItem('mw-local-user') } catch { /* sin storage */ }
    setSession(null)
    toast.info('Sesión cerrada en este dispositivo. Tus datos siguen guardados.')
  }

  // Importación
  const [importPreview, setImportPreview] = useState<{ rows: string[][]; map: { date: number; concept: number; amount: number; kind: number; category: number; account: number; currency: number } } | null>(null)
  const [importing, setImporting] = useState(false)

  const txRows = useMemo(() => {
    if (!data) return []
    return data.transactions.map((t) => ({
      date: t.date,
      kind: t.kind === 'expense' ? 'Gasto' : t.kind === 'income' ? 'Ingreso' : 'Transferencia',
      merchant: t.merchant || '—',
      category: t.kind === 'transfer' ? '—' : data.categories.find((c) => c.id === t.categoryId)?.name ?? 'Sin categoría',
      account: data.accounts.find((a) => a.id === t.accountId)?.name ?? '—',
      toAccount: t.toAccountId ? data.accounts.find((a) => a.id === t.toAccountId)?.name ?? '—' : '',
      amount: t.amount,
      currency: t.currency,
      amountBase: t.amountBase,
      note: t.note,
    }))
  }, [data])

  async function exportCsv() {
    if (!data) return
    setExporting('csv')
    try {
      const header = ['Fecha', 'Tipo', 'Concepto', 'Categoría', 'Cuenta', 'Cuenta destino', 'Monto', 'Moneda', `Monto (${base})`, 'Nota']
      const lines = [header.join(',')]
      for (const r of txRows) {
        const q = (s: string) => `"${s.replace(/"/g, '""')}"`
        lines.push([r.date, r.kind, q(r.merchant), q(r.category), q(r.account), q(r.toAccount), r.amount, r.currency, r.amountBase.toFixed(2), q(r.note)].join(','))
      }
      downloadBlob(new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' }), `mi-wallet-transacciones-${today}.csv`)
      toast.success('CSV descargado')
    } finally { setExporting(null) }
  }

  async function exportXlsx() {
    if (!data || !derived) return
    setExporting('xlsx')
    try {
      const XLSX = await import('xlsx')
      const wb = XLSX.utils.book_new()
      // Resumen
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
        ['Mi Billetera · Reporte financiero', '', ''],
        ['Generado', today, ''],
        ['Moneda base', base, ''],
        ['', '', ''],
        ['Saldo total de cuentas', derived.totalBalanceBase.toFixed(2), base],
        ['Patrimonio neto', derived.netWorthBase.toFixed(2), base],
        ['Ingresos del mes', derived.incomeMonthBase.toFixed(2), base],
        ['Gastos del mes', derived.expenseMonthBase.toFixed(2), base],
        ['Inversiones (valor)', derived.investmentsValueBase.toFixed(2), base],
        ['Deudas por pagar', derived.debtsOwedBase.toFixed(2), base],
        ['Por cobrar', derived.debtsLendBase.toFixed(2), base],
        ['Ahorro en metas', derived.savingsBase.toFixed(2), base],
      ]), 'Resumen')
      // Transacciones
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
        ['Fecha', 'Tipo', 'Concepto', 'Categoría', 'Cuenta', 'Cuenta destino', 'Monto', 'Moneda', `Monto (${base})`, 'Nota'],
        ...txRows.map((r) => [r.date, r.kind, r.merchant, r.category, r.account, r.toAccount, r.amount, r.currency, Number(r.amountBase.toFixed(2)), r.note]),
      ]), 'Transacciones')
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
        ['Cuenta', 'Tipo', 'Moneda', 'Saldo actual', `Saldo (${base})`],
        ...data.accounts.map((a) => [a.name, ACCOUNT_TYPE_LABEL[a.type] ?? a.type, a.currency, Number((derived.accountBalances[a.id] ?? 0).toFixed(2)), Number((derived.accountBalancesBase[a.id] ?? 0).toFixed(2))]),
      ]), 'Cuentas')
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
        ['Presupuesto', 'Periodo', 'Gastado', 'Límite', 'Moneda'],
        ...data.budgets.map((b) => {
          const { spent } = budgetSpentBase(b, data.transactions, rates, base, today)
          return [b.name || data.categories.find((c) => c.id === b.categoryId)?.name || 'General', BUDGET_PERIOD_LABEL[b.period], Number(spent.toFixed(2)), b.amount, b.currency]
        }),
      ]), 'Presupuestos')
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
        ['Meta', 'Ahorrado', 'Objetivo', 'Progreso %', 'Fecha límite'],
        ...derived.goalsProgress.map(({ goal, saved, pct }) => [goal.name, Number(saved.toFixed(2)), goal.target, Math.round(pct), goal.deadline ?? '']),
      ]), 'Metas')
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
        ['Deuda/Préstamo', 'Dirección', 'Contraparte', 'Capital', 'Pagado', 'Saldo', 'Cuotas', 'Interés %'],
        ...data.debts.map((d) => {
          const paid = data.debtPayments.filter((p) => p.debtId === d.id).reduce((s, p) => s + p.amount, 0)
          return [d.name, d.direction === 'owe' ? 'Yo debo' : 'Me deben', d.counterparty, d.principal, Number(paid.toFixed(2)), Number((d.principal - paid).toFixed(2)), d.installments, d.interestRate]
        }),
      ]), 'Deudas')
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
        ['Activo', 'Tipo', 'Cantidad', 'Precio compra', 'Precio actual', 'Valor'],
        ...data.investments.map((i) => [i.name, i.kind, i.quantity, i.buyPrice, i.currentPrice, Number((i.quantity * i.currentPrice).toFixed(2))]),
      ]), 'Inversiones')
      XLSX.writeFile(wb, `mi-wallet-reporte-${today}.xlsx`)
      toast.success('Excel descargado (7 hojas)')
    } catch {
      toast.error('No se pudo generar el Excel')
    } finally { setExporting(null) }
  }

  async function exportPdf() {
    if (!data || !derived) return
    setExporting('pdf')
    try {
      const { jsPDF } = await import('jspdf')
      const autoTable = (await import('jspdf-autotable')).default
      const doc = new jsPDF()
      doc.setFontSize(18)
      doc.text('Mi Billetera - Reporte financiero', 14, 16)
      doc.setFontSize(10)
      doc.text(`Generado: ${today} · Moneda base: ${base}`, 14, 22)
      autoTable(doc, {
        startY: 28,
        head: [['Resumen', `Monto (${base})`]],
        body: [
          ['Saldo total de cuentas', derived.totalBalanceBase.toFixed(2)],
          ['Patrimonio neto', derived.netWorthBase.toFixed(2)],
          ['Ingresos del mes', derived.incomeMonthBase.toFixed(2)],
          ['Gastos del mes', derived.expenseMonthBase.toFixed(2)],
          ['Inversiones (valor actual)', derived.investmentsValueBase.toFixed(2)],
          ['Deudas por pagar', derived.debtsOwedBase.toFixed(2)],
          ['Dinero por cobrar', derived.debtsLendBase.toFixed(2)],
          ['Ahorro en metas', derived.savingsBase.toFixed(2)],
        ],
        styles: { fontSize: 9 },
        headStyles: { fillColor: [5, 105, 60] },
      })
      const after1 = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY
      autoTable(doc, {
        startY: after1 + 8,
        head: [['Fecha', 'Tipo', 'Concepto', 'Categoría', 'Cuenta', 'Monto', 'Moneda', `Total (${base})`]],
        body: txRows.slice(0, 200).map((r) => [r.date, r.kind, r.merchant, r.category, r.account, r.amount.toFixed(2), r.currency, r.amountBase.toFixed(2)]),
        styles: { fontSize: 7.5 },
        headStyles: { fillColor: [5, 105, 60] },
        didDrawPage: () => {
          doc.setFontSize(8)
          doc.setTextColor(120)
          doc.text('Mi Billetera · 100% gratis y desbloqueado', 14, doc.internal.pageSize.getHeight() - 6)
        },
      })
      doc.save(`mi-wallet-reporte-${today}.pdf`)
      toast.success('PDF descargado')
    } catch {
      toast.error('No se pudo generar el PDF')
    } finally { setExporting(null) }
  }

  function onImportFile(file: File | undefined) {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const text = String(reader.result ?? '')
      const rows = parseCsvText(text)
      if (rows.length < 2) { toast.error('El archivo no tiene filas de datos'); return }
      const headers = rows[0].map((h) => h.toLowerCase())
      const map = {
        date: findCol(headers, ['fecha', 'date', 'día']),
        concept: findCol(headers, ['concepto', 'descripción', 'descripcion', 'detalle', 'comercio', 'merchant', 'concept']),
        amount: findCol(headers, ['monto', 'importe', 'amount', 'valor', 'total']),
        kind: findCol(headers, ['tipo', 'type', 'movimiento']),
        category: findCol(headers, ['categoría', 'categoria', 'category', 'rubro']),
        account: findCol(headers, ['cuenta', 'account', 'medio']),
        currency: findCol(headers, ['moneda', 'currency', 'divisa']),
      }
      if (map.date < 0 || map.amount < 0) {
        toast.error('No encontré columnas de fecha y monto. Usa la plantilla como referencia.')
        return
      }
      setImportPreview({ rows, map })
    }
    reader.readAsText(file, 'utf-8')
  }

  async function runImport() {
    if (!data || !importPreview) return
    const { rows, map } = importPreview
    setImporting(true)
    let count = 0
    try {
      for (const row of rows.slice(1)) {
        const date = parseDateCell(row[map.date] ?? '')
        const amountRaw = (row[map.amount] ?? '').replace(/[^\d.,-]/g, '').replace(/\.(?=\d{3}\b)/g, '').replace(',', '.') || '0'
        const amount = parseFloat(amountRaw)
        if (!date || !amount || isNaN(amount) || amount === 0) continue
        const kindCell = map.kind >= 0 ? (row[map.kind] ?? '').toLowerCase() : ''
        const kind = /ingreso|income|entrada|abono|dep[oó]sito/.test(kindCell) ? 'income' : 'expense'
        const concept = map.concept >= 0 ? (row[map.concept] ?? '').trim() : 'Importado'
        const currency = map.currency >= 0 && (row[map.currency] ?? '').trim().length === 3 ? (row[map.currency] ?? '').trim().toUpperCase() : base
        const rate = currency === base ? 1 : 1 / (rates.find((r) => r.code === currency)?.rate || 1)
        // categoría: por nombre o por sugerencia automática
        let categoryId: string | null = null
        if (map.category >= 0) {
          const catName = (row[map.category] ?? '').trim().toLowerCase()
          categoryId = data.categories.find((c) => c.name.toLowerCase() === catName)?.id ?? null
        }
        if (!categoryId) {
          // reglas automáticas del usuario primero, sugerencia genérica como respaldo
          const hit = matchRules(concept, '', data.rules ?? [], kind === 'income' ? 'income' : 'expense')
          if (hit) categoryId = hit.categoryId
          else if (kind === 'expense') categoryId = guessCategory(concept, data.categories, 'expense')?.id ?? null
        }
        // cuenta: por nombre o la primera
        const accountName = map.account >= 0 ? (row[map.account] ?? '').trim().toLowerCase() : ''
        const accountId = data.accounts.find((a) => a.name.toLowerCase() === accountName)?.id ?? data.accounts[0]?.id
        if (!accountId) { toast.error('Primero crea una cuenta'); setImporting(false); return }
        await create('transactions', {
          kind, amount: Math.abs(amount), currency, factor: rate,
          amountBase: currency === base ? Math.abs(amount) : Math.abs(amount) * rate,
          accountId, categoryId, date, note: 'Importado', merchant: concept || 'Importado', source: 'importado',
        })
        count++
      }
      toast.success(`${count} movimientos importados`)
      setImportPreview(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error durante la importación')
    } finally {
      setImporting(false)
    }
  }

  async function downloadTemplate() {
    const header = 'fecha,concepto,monto,tipo,categoria,cuenta,moneda'
    const sample = [
      `${today},Supermercado semanal,150.50,gasto,Alimentación,Efectivo,PEN`,
      `${today},Sueldo quincena,2500,ingreso,Sueldo,Banco principal,PEN`,
      `${today},Taxi al trabajo,12.90,gasto,Transporte,Efectivo,PEN`,
    ].join('\n')
    downloadBlob(new Blob(['\uFEFF' + header + '\n' + sample], { type: 'text/csv;charset=utf-8' }), 'mi-wallet-plantilla.csv')
  }

  async function resetAll(mode: 'montos' | 'completo') {
    try {
      const res = await fetch(`/api/reset?mode=${mode}`, { method: 'DELETE' })
      if (!res.ok) throw new Error('No se pudo restablecer')
      await load()
      toast.success(mode === 'montos'
        ? 'Montos borrados: movimientos y saldos a cero. Tus categorías, cuentas y preferencias se conservan.'
        : 'Todo borrado. La app está como recién instalada.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al restablecer')
    }
  }

  if (!data || !derived) return null
  const currentMonthTx = txRows.filter((r) => monthKey(r.date) === monthKey(today)).length
  const weekStart = data.settings.weekStart === 'domingo' ? 'domingo' : 'lunes'
  const alertPct = data.settings.budgetAlertPct || '80'

  function scrollToSec(id: string) {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  // Accesos directos de la sección General (como "Ajustes" en la app de referencia)
  const GENERAL_ITEMS: { label: string; desc: string; icon: React.ComponentType<{ className?: string }>; action: () => void }[] = [
    { label: 'Cuentas', desc: 'Efectivo, bancos y tarjetas', icon: Landmark, action: () => setView('accounts') },
    { label: 'Categorías', desc: 'Organiza tus gastos', icon: LayoutGrid, action: () => setView('categories') },
    { label: 'Etiquetas', desc: 'Marca y filtra movimientos', icon: Tags, action: () => scrollToSec('sec-tags') },
    { label: 'Plantillas', desc: 'Registros en un toque', icon: Bookmark, action: () => openTpl() },
    { label: 'Filtros', desc: 'Filtros guardados', icon: Filter, action: () => scrollToSec('sec-filters') },
    { label: 'Reglas automáticas', desc: 'Categorización por palabras', icon: Workflow, action: () => scrollToSec('sec-rules') },
    { label: 'Monedas', desc: 'Tasas de cambio', icon: Coins, action: () => setView('rates') },
  ]

  return (
    <div className="space-y-4">
      <PageHeader title="Configuración" subtitle="Todo incluido y desbloqueado: organización, notificaciones, seguridad, importación y exportación libre." />

      {/* Club Premium: su lugar natural es Ajustes (todo ya está desbloqueado) */}
      <PremiumBanner />

      {/* General: accesos a cuentas, categorías, etiquetas, plantillas, filtros, reglas y monedas */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><SlidersHorizontal className="h-5 w-5 text-primary" /> General</CardTitle></CardHeader>
        <CardContent className="px-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {GENERAL_ITEMS.map((item) => (
              <button
                key={item.label}
                onClick={item.action}
                className="flex items-center gap-2.5 rounded-xl border p-3 text-left transition-colors hover:bg-muted"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10">
                  <item.icon className="h-4.5 w-4.5 text-primary" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{item.label}</span>
                  <span className="block truncate text-xs text-muted-foreground">{item.desc}</span>
                </span>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Perfil */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><User className="h-5 w-5 text-primary" /> Perfil de usuario</CardTitle></CardHeader>
        <CardContent className="space-y-3 px-4">
          {/* R73 · Foto de perfil con recorte elegible: se elige la imagen y
              la zona exacta (arrastrar + zoom) que queda guardada. */}
          <AvatarPicker
            image={data?.settings.profileImage || null}
            onSave={async (d) => { await setSetting('profileImage', d); toast.success('Foto de perfil guardada') }}
            onRemove={async () => { await setSetting('profileImage', ''); toast.success('Foto de perfil quitada') }}
          />
          <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),1fr))] lg:grid-cols-[repeat(auto-fit,minmax(min(100%,26rem),1fr))]">
            <div>
              <label className="mb-1.5 block text-sm">Nombre</label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Mi Billetera" aria-label="Nombre" />
            </div>
            <div>
              <label className="mb-1.5 block text-sm">Apellido</label>
              <Input value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder="Apellido" aria-label="Apellido" />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1.5 flex items-center gap-1.5 text-sm"><Mail className="h-3.5 w-3.5 text-muted-foreground" /> Correo electrónico (opcional)</label>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tucorreo@ejemplo.com" aria-label="Correo electrónico" />
            </div>
          </div>
          <Button onClick={async () => { await setSetting('profileName', name.trim() || 'Mi Billetera'); await setSetting('profileLast', lastName.trim()); await setSetting('profileEmail', email.trim()); toast.success('Perfil actualizado') }} className="bg-primary">Guardar perfil</Button>
          {/* R51: sesión activa visible en el perfil, con acceso a cerrar sesión */}
          {session && (
            <div className="flex items-center justify-between gap-2 rounded-lg border p-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">Sesión: {session.email}</p>
                <p className="text-xs text-muted-foreground">
                  {session.provider === 'google' ? 'Google · respaldo automático en la nube' : 'Sesión local en este dispositivo (sin nube)'}
                </p>
              </div>
              <Button variant="ghost" className="shrink-0 gap-2 text-muted-foreground" onClick={() => void logoutSession()}>
                Cerrar sesión
              </Button>
            </div>
          )}
          <p className="text-xs text-muted-foreground">Moneda base: <span className="font-semibold text-foreground">{base}</span> · cámbiala en <span className="font-medium">Otros → Tipos de cambio</span>.</p>
        </CardContent>
      </Card>

      {/* Apariencia */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><Palette className="h-5 w-5 text-primary" /> Apariencia</CardTitle></CardHeader>
        <CardContent className="space-y-3 px-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Tema</p>
              <p className="text-xs text-muted-foreground">Claro u oscuro, como en la app de referencia.</p>
            </div>
            <Select value={theme} onValueChange={(v) => setTheme(v)}>
              <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="light">Claro</SelectItem>
                <SelectItem value="dark">Oscuro</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Ocultar cantidades</p>
              <p className="text-xs text-muted-foreground">Muestra “•••” en lugar de montos para mayor privacidad.</p>
            </div>
            <Switch checked={data.settings.hideAmounts === '1'} onCheckedChange={(v) => void setSetting('hideAmounts', v ? '1' : '0')} />
          </div>
        </CardContent>
      </Card>

      {/* Escala y compactación con perfil SEPARADO: la vista PC y la vista móvil
          guardan cada una su propio tamaño, del encabezado al último rincón */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><Maximize2 className="h-5 w-5 text-primary" /> Escala y compactación</CardTitle></CardHeader>
        <CardContent className="space-y-3 px-4">
          <p className="text-sm text-muted-foreground">
            Ajusta el tamaño de toda la aplicación, del encabezado al último rincón: menú, tarjetas, botones, formularios y texto.
            El texto siempre se mantiene dentro de su recuadro; si hace falta, el recuadro pasa a dos líneas.
          </p>
          <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),1fr))] lg:grid-cols-[repeat(auto-fit,minmax(min(100%,26rem),1fr))]">
            <ScaleEditor mode="pc" value={uiState.pc} active={uiMode === 'pc'} onChange={(v) => setScaleOf('pc', v)} />
            <ScaleEditor mode="mobile" value={uiState.mobile} active={uiMode === 'mobile'} onChange={(v) => setScaleOf('mobile', v)} />
          </div>
          <p className="text-xs text-muted-foreground">
            Ahora estás viendo la app en <b className="font-semibold text-foreground">{UI_MODE_LABEL[uiMode].toLowerCase()}</b>: los cambios de esa tarjeta se ven al instante.
            La app elige sola la escala según el ancho de la pantalla (móvil por debajo de 1024 px), y cada ajuste se guarda en este dispositivo sin afectar al otro.
          </p>
        </CardContent>
      </Card>

      {/* Organización: etiquetas, reglas automáticas y filtros guardados */}
      <div id="sec-tags"><TagsCard /></div>
      <div id="sec-rules"><RulesCard /></div>
      <div id="sec-filters"><SavedFiltersCard /></div>

      {/* Recordatorios + preferencias de notificaciones, Seguridad, Cuenta de Google (respaldo en la nube) y Copia de seguridad */}
      <RemindersCard />
      <SecurityCard />
      <GoogleAccountCard />
      <BackupCard />

      {/* Ajustes avanzados: primer día de la semana y umbral de aviso de presupuestos */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><SlidersHorizontal className="h-5 w-5 text-primary" /> Ajustes avanzados</CardTitle></CardHeader>
        <CardContent className="space-y-3 px-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Primer día de la semana</p>
              <p className="text-xs text-muted-foreground">Define cuándo arranca la semana en los presupuestos semanales.</p>
            </div>
            <Select
              value={weekStart}
              onValueChange={(v) => {
                void setSetting('weekStart', v)
                try { localStorage.setItem('mw-week-start', v) } catch { /* sin storage: solo ajuste en memoria */ }
              }}
            >
              <SelectTrigger className="w-32" aria-label="Primer día de la semana"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="lunes">Lunes</SelectItem>
                <SelectItem value="domingo">Domingo</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Avisar presupuestos desde</p>
              <p className="text-xs text-muted-foreground">Porcentaje usado para que la campana te alerte.</p>
            </div>
            <Select value={alertPct} onValueChange={(v) => void setSetting('budgetAlertPct', v)}>
              <SelectTrigger className="w-32" aria-label="Umbral de aviso de presupuestos"><SelectValue /></SelectTrigger>
              <SelectContent>
                {['70', '80', '90', '95', '100'].map((p) => <SelectItem key={p} value={p}>{p}%</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Exportación */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base"><Download className="h-5 w-5 text-primary" /> Exportación libre</CardTitle>
        </CardHeader>
        <CardContent className="px-4">
          <p className="mb-3 text-sm text-muted-foreground">Descarga todos tus registros y reportes ({txRows.length} movimientos, {data.accounts.length} cuentas). Sin límites ni marcas de agua.</p>
          <div className="grid gap-2 grid-cols-1 sm:grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] lg:grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),1fr))]">
            <Button variant="outline" onClick={() => void exportCsv()} disabled={exporting !== null} className="justify-start gap-2">
              {exporting === 'csv' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4 text-emerald-600" />} Excel/CSV (.csv)
            </Button>
            <Button variant="outline" onClick={() => void exportXlsx()} disabled={exporting !== null} className="justify-start gap-2">
              {exporting === 'xlsx' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4 text-green-700" />} Excel (.xlsx)
            </Button>
            <Button variant="outline" onClick={() => void exportPdf()} disabled={exporting !== null} className="justify-start gap-2">
              {exporting === 'pdf' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4 text-red-600" />} PDF
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Importación */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base"><Upload className="h-5 w-5 text-primary" /> Importar movimientos bancarios (CSV)</CardTitle>
        </CardHeader>
        <CardContent className="px-4">
          <p className="mb-3 text-sm text-muted-foreground">
            Sube el CSV de tu banco. Detecto automáticamente las columnas de fecha, concepto, monto, tipo, categoría, cuenta y moneda; además asigno categoría por el concepto.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => fileRef.current?.click()} className="gap-2">
              <Upload className="h-4 w-4" /> Elegir archivo CSV
            </Button>
            <Button variant="ghost" onClick={() => void downloadTemplate()} className="gap-2 text-muted-foreground">
              <Download className="h-4 w-4" /> Descargar plantilla
            </Button>
            <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { onImportFile(e.target.files?.[0]); e.currentTarget.value = '' }} aria-label="Archivo CSV a importar" />
          </div>

          {importPreview && (
            <div className="mt-4 rounded-lg border p-3">
              <p className="mb-2 text-sm font-medium">Vista previa ({importPreview.rows.length - 1} filas)</p>
              <div className="max-h-48 overflow-auto scrollbar-thin rounded border">
                <table className="w-full text-xs">
                  <tbody className="divide-y">
                    {importPreview.rows.slice(1, 9).map((row, i) => (
                      <tr key={i}>
                        <td className="p-1.5 font-mono">{parseDateCell(row[importPreview.map.date] ?? '') ?? '(fecha inválida)'}</td>
                        <td className="p-1.5">{row[importPreview.map.concept] ?? ''}</td>
                        <td className="p-1.5 text-right font-mono">{row[importPreview.map.amount]}</td>
                        <td className="p-1.5 text-muted-foreground">{importPreview.map.kind >= 0 ? row[importPreview.map.kind] : 'gasto'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-3 flex gap-2">
                <Button onClick={() => void runImport()} disabled={importing} className="gap-2 bg-primary">
                  {importing && <Loader2 className="h-4 w-4 animate-spin" />} Importar {importing ? '' : `(${importPreview.rows.length - 1})`}
                </Button>
                <Button variant="outline" onClick={() => setImportPreview(null)} disabled={importing}>Cancelar</Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Acerca de */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><Info className="h-5 w-5 text-primary" /> Acerca de Mi Billetera</CardTitle></CardHeader>
        <CardContent className="space-y-2 px-4">
          <p className="text-sm text-muted-foreground">
            Finanzas del hogar completas y en tu idioma: cuentas ilimitadas, metas, deudas, inversiones, presupuestos, finanzas compartidas,
            plantillas, registro por voz, multidivisa real, comprobantes por foto, asistente financiero con IA y exportación libre.
          </p>
          <ul className="grid gap-1.5 text-sm sm:grid-cols-2">
            <li className="flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-green-600" /> Funciona sin cuenta ni registro</li>
            <li className="flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-green-600" /> 100% gratis: sin anuncios ni funciones bloqueadas</li>
            <li className="flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-green-600" /> Tus datos son tuyos: exportación e importación libre</li>
            <li className="flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-green-600" /> Instalable y con soporte offline (PWA)</li>
          </ul>
          <p className="text-xs text-muted-foreground">Versión 2.0 · Hecho para hogares peruanos (PEN) y compatibles con USD, EUR y más monedas.</p>
        </CardContent>
      </Card>

      {/* Zona de datos: DOS tipos de reset — solo montos o restablecimiento completo */}
      <Card className="border-red-200 dark:border-red-900">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base text-red-700 dark:text-red-400"><Database className="h-5 w-5" /> Zona de datos</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 px-4">
          <div className="rounded-lg border border-red-200 p-3 dark:border-red-900">
            <p className="text-sm font-medium">Restablecer montos (solo números y dinero)</p>
            <p className="mb-2.5 mt-0.5 text-xs text-muted-foreground">
              Borra los movimientos, pone los saldos de tus cuentas a cero y vacía presupuestos, metas, deudas, inversiones y pagos programados.
              CONSERVA tus cuentas, categorías, plantillas, etiquetas, reglas, listas y todas tus preferencias.
            </p>
            <Button variant="outline" onClick={() => setResetOpen('montos')} className="gap-2 border-red-300 text-red-700 hover:bg-red-50 dark:border-red-800 dark:text-red-300 dark:hover:bg-red-950/40">
              <Eraser className="h-4 w-4" /> Borrar solo montos
            </Button>
          </div>
          <div className="rounded-lg border border-red-200 p-3 dark:border-red-900">
            <p className="text-sm font-medium">Restablecimiento completo (borra todo)</p>
            <p className="mb-2.5 mt-0.5 text-xs text-muted-foreground">
              Borra TODO y empieza de cero: además de los montos, elimina cuentas, categorías, plantillas, etiquetas, reglas, listas,
              tarjetas de fidelidad, garantías y TODAS las preferencias (tema, escala, orden de tarjetas, perfil, seguridad).
              Exporta antes si quieres conservar un respaldo.
            </p>
            <Button variant="destructive" onClick={() => setResetOpen('completo')} className="gap-2">
              <Trash2 className="h-4 w-4" /> Borrar todo y empezar de cero
            </Button>
          </div>
        </CardContent>
      </Card>

      <p className="pb-2 text-center text-xs text-muted-foreground">
        Mi Billetera · {data.transactions.length} movimientos ({currentMonthTx} este mes) · 100% gratis, sin anuncios, sin cuentas y sin funciones bloqueadas.
      </p>

      <AlertDialog open={resetOpen !== null} onOpenChange={(o) => { if (!o) setResetOpen(null) }}>
        {resetOpen === 'montos' ? (
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Borrar solo los montos y números?</AlertDialogTitle>
              <AlertDialogDescription>
                Se eliminarán TODOS los movimientos, los saldos de las cuentas volverán a cero y se vaciarán presupuestos, metas, deudas, inversiones y pagos programados.
                Se CONSERVAN tus cuentas, categorías, plantillas, etiquetas, reglas, listas y preferencias. Esta acción no se puede deshacer.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction onClick={() => { setResetOpen(null); void resetAll('montos') }} className="bg-destructive text-white hover:bg-destructive/90">Sí, borrar montos</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        ) : (
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Restablecimiento COMPLETO?</AlertDialogTitle>
              <AlertDialogDescription>
                Se eliminarán TODOS los datos y TODAS las preferencias: movimientos, saldos, cuentas, categorías, plantillas, etiquetas, reglas, listas,
                tarjetas de fidelidad, garantías, perfil, tema, escala, orden de tarjetas y seguridad. La app quedará como recién instalada.
                Esta acción no se puede deshacer.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction onClick={() => { setResetOpen(null); void resetAll('completo') }} className="bg-destructive text-white hover:bg-destructive/90">Sí, borrar todo</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        )}
      </AlertDialog>
    </div>
  )
}
