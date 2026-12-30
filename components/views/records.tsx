'use client'

// Historial de registros: filtros, agrupado por día, barra de tiempo
// (7D · 30D · 12S · 6M · 1A como en la app de referencia) y Σ del total.
import { useMemo, useState } from 'react'
import { useApp } from '@/lib/store'
import { toast } from 'sonner'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { EmptyState } from '@/components/ui-bits'
import { TxRow } from '@/components/tx-row'
import { addDays, addMonths, fmtDate, formatMoney, monthKey, type Rate } from '@/lib/finance'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Plus, Search, Save, X, Tag as TagIcon, ArrowLeft } from 'lucide-react'
import { cn } from '@/lib/utils'

type RangeKey = '7' | '30' | '12w' | '6m' | '1y'

const RANGE_LABEL: Record<RangeKey, string> = {
  '7': 'Últimos 7 días',
  '30': 'Últimos 30 días',
  '12w': 'Últimas 12 semanas',
  '6m': 'Últimos 6 meses',
  '1y': 'Último año',
}

/** Primer día (incluido) del rango seleccionado. */
function cutoffFor(today: string, range: RangeKey): string {
  switch (range) {
    case '7': return addDays(today, -6)
    case '30': return addDays(today, -29)
    case '12w': return addDays(today, -83) // 12 semanas = 84 días
    case '6m': return addMonths(today, -6)
    case '1y': return addMonths(today, -12)
  }
}

export function RecordsView() {
  const { data, recordsFilters: filters, setRecordsFilters, openTx, create, remove, prevView, goBack } = useApp()
  const rates = (data?.rates ?? []) as Rate[]
  const base = data?.settings.baseCurrency || 'PEN'
  const range = (filters.range || '30') as RangeKey
  const setRange = (r: string) => setRecordsFilters({ range: r })
  const [saveOpen, setSaveOpen] = useState(false)
  const [saveName, setSaveName] = useState('')

  async function saveCurrentFilter() {
    if (!saveName.trim()) return
    try {
      await create('savedFilters', {
        name: saveName.trim(),
        query: filters.query,
        kind: filters.kind,
        categoryId: filters.categoryId,
        accountId: filters.accountId,
        month: filters.month,
        tagId: filters.tagId,
        range,
      })
      toast.success(`Filtro «${saveName.trim()}» guardado`)
      setSaveOpen(false)
      setSaveName('')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo guardar el filtro')
    }
  }

  const filtered = useMemo(() => {
    if (!data) return []
    const today = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`
    const from = cutoffFor(today, range)
    let list = [...data.transactions]
    list = list.filter((t) => t.date >= from && t.date <= today)
    if (filters.kind !== 'all') list = list.filter((t) => t.kind === filters.kind)
    if (filters.categoryId !== 'all') list = list.filter((t) => t.categoryId === filters.categoryId)
    if (filters.accountId !== 'all') list = list.filter((t) => t.accountId === filters.accountId || t.toAccountId === filters.accountId)
    if (filters.month !== 'all') list = list.filter((t) => monthKey(t.date) === filters.month)
    if (filters.tagId !== 'all') list = list.filter((t) => (t.tagIds || '').split(',').includes(filters.tagId))
    if (filters.query.trim()) {
      const q = filters.query.toLowerCase()
      list = list.filter((t) => (t.merchant + ' ' + t.note).toLowerCase().includes(q))
    }
    return list
  }, [data, filters, range])

  // Σ del periodo: ingresos − gastos (las transferencias no afectan el total)
  const sigma = useMemo(() => {
    let sum = 0
    for (const t of filtered) {
      if (t.kind === 'income') sum += t.amountBase
      else if (t.kind === 'expense') sum -= t.amountBase
    }
    return sum
  }, [filtered])

  const months = useMemo(() => {
    if (!data) return []
    const set = new Set(data.transactions.map((t) => monthKey(t.date)))
    return [...set].sort().reverse()
  }, [data])

  // Nombre de la cuenta filtrada (se muestra cuando se entró desde «Mis cuentas»)
  const accountName = filters.accountId !== 'all'
    ? data?.accounts.find((a) => a.id === filters.accountId)?.name
    : null

  const grouped = useMemo(() => {
    const map = new Map<string, typeof filtered>()
    for (const t of filtered) {
      const arr = map.get(t.date) ?? []
      arr.push(t)
      map.set(t.date, arr)
    }
    return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]))
  }, [filtered])

  if (!data) return null

  return (
    <div className="space-y-4">
      {/* Encabezado: el botón RETROCEDER (←) va arriba a la DERECHA, en la
          MISMA LÍNEA del título «Registros» (pedido del usuario); las demás
          acciones quedan en la fila de abajo. */}
      <div className="mb-4 space-y-2.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Registros</h1>
            <p className="text-sm text-muted-foreground">
              {accountName && <span className="font-semibold text-primary">Cuenta: {accountName} · </span>}
              <span className="uppercase">{RANGE_LABEL[range]}</span> · <span className="font-semibold text-foreground">Σ {formatMoney(sigma, base, rates)}</span> · {filtered.length} movimiento{filtered.length === 1 ? '' : 's'}
            </p>
          </div>
          <Button
            variant="outline"
            size="icon"
            className="h-9 w-9 shrink-0"
            onClick={goBack}
            aria-label={prevView === 'records' ? 'Cerrar los registros' : 'Volver / Retroceder'}
            title="Volver / Retroceder"
          >
            <ArrowLeft className="h-4.5 w-4.5" />
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" className="h-9 gap-1 px-2.5 text-xs" onClick={() => { setSaveName(''); setSaveOpen(true) }}>
            <Save className="h-3.5 w-3.5" /> Guardar filtro
          </Button>
          <Button size="sm" onClick={() => openTx({})} className="h-9 gap-1 bg-[#1565C0] px-2.5 text-xs text-white hover:bg-[#0D47A1]">
            <Plus className="h-3.5 w-3.5" /> Nuevo
          </Button>
        </div>
      </div>

      {/* (Sin párrafo de «qué es esta sección»: se quitó para dejar la pestaña
          compacta — la página va directa a la búsqueda y los filtros) */}

      {/* Filtros COMPACTOS: búsqueda corta y TODOS los filtros como LISTAS
          DESPLEGABLES (tipo, mes, categoría, cuenta, etiqueta). Se envuelven
          en varias líneas: nada se sale de la pantalla y ocupan poco. */}
      {/* R72 · Caja de filtros SIN borde: se distingue por su fondo y sombra suave. */}
      <div className="space-y-2 rounded-xl bg-card/60 shadow-soft px-3 py-2.5">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={filters.query} onChange={(e) => setRecordsFilters({ query: e.target.value })} placeholder="Buscar…" className="h-9 pl-8 text-sm" aria-label="Buscar movimientos" />
        </div>
        {/* R108 · Móvil: los 5 filtros en UNA SOLA LÍNEA (flex-nowrap + flex-1); en PC quedan como estaban */}
        <div className="flex flex-wrap max-lg:flex-nowrap gap-1.5">
          <Select value={filters.kind} onValueChange={(v) => setRecordsFilters({ kind: v })}>
            <SelectTrigger className="h-8 w-[8.25rem] gap-1 px-2.5 text-xs max-lg:h-8 max-lg:w-auto max-lg:min-w-0 max-lg:flex-1 max-lg:px-1.5 max-lg:[&>svg:last-child]:hidden max-lg:*:data-[slot=select-value]:min-w-0" aria-label="Filtrar por tipo">
              <SelectValue>
                {filters.kind === 'all' ? (
                  <>
                    <span className="max-lg:hidden">Todos</span>
                    <span className="hidden max-lg:inline">Tipo</span>
                  </>
                ) : undefined}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos</SelectItem>
              <SelectItem value="expense">Gastos</SelectItem>
              <SelectItem value="income">Ingresos</SelectItem>
              <SelectItem value="transfer">Transferencias</SelectItem>
            </SelectContent>
          </Select>
          <Select value={filters.month} onValueChange={(v) => setRecordsFilters({ month: v })}>
            <SelectTrigger className="h-8 w-[8rem] gap-1 px-2.5 text-xs max-lg:h-8 max-lg:w-auto max-lg:min-w-0 max-lg:flex-1 max-lg:px-1.5 max-lg:[&>svg:last-child]:hidden max-lg:*:data-[slot=select-value]:min-w-0" aria-label="Filtrar por mes">
              <SelectValue>
                {filters.month === 'all' ? (
                  <>
                    <span className="max-lg:hidden">Todos los meses</span>
                    <span className="hidden max-lg:inline">Mes</span>
                  </>
                ) : undefined}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos los meses</SelectItem>
              {months.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={filters.categoryId} onValueChange={(v) => setRecordsFilters({ categoryId: v })}>
            <SelectTrigger className="h-8 w-[9.75rem] gap-1 px-2.5 text-xs max-lg:h-8 max-lg:w-auto max-lg:min-w-0 max-lg:flex-1 max-lg:px-1.5 max-lg:[&>svg:last-child]:hidden max-lg:*:data-[slot=select-value]:min-w-0" aria-label="Filtrar por categoría">
              <SelectValue>
                {filters.categoryId === 'all' ? (
                  <>
                    <span className="max-lg:hidden">Todas las categorías</span>
                    <span className="hidden max-lg:inline">Categoría</span>
                  </>
                ) : undefined}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas las categorías</SelectItem>
              {data.categories.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={filters.accountId} onValueChange={(v) => setRecordsFilters({ accountId: v })}>
            <SelectTrigger className="h-8 w-[8.75rem] gap-1 px-2.5 text-xs max-lg:h-8 max-lg:w-auto max-lg:min-w-0 max-lg:flex-1 max-lg:px-1.5 max-lg:[&>svg:last-child]:hidden max-lg:*:data-[slot=select-value]:min-w-0" aria-label="Filtrar por cuenta">
              <SelectValue>
                {filters.accountId === 'all' ? (
                  <>
                    <span className="max-lg:hidden">Todas las cuentas</span>
                    <span className="hidden max-lg:inline">Cuenta</span>
                  </>
                ) : undefined}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas las cuentas</SelectItem>
              {data.accounts.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
            </SelectContent>
          </Select>
          {data.tags.length > 0 && (
            <Select value={filters.tagId} onValueChange={(v) => setRecordsFilters({ tagId: v })}>
              <SelectTrigger className="h-8 w-[8.5rem] gap-1 px-2.5 text-xs max-lg:h-8 max-lg:w-auto max-lg:min-w-0 max-lg:flex-1 max-lg:px-1.5 max-lg:[&>svg:last-child]:hidden max-lg:*:data-[slot=select-value]:min-w-0" aria-label="Filtrar por etiqueta">
                <SelectValue>
                  {filters.tagId === 'all' ? (
                    <>
                      <span className="max-lg:hidden">Todas las etiquetas</span>
                      <span className="hidden max-lg:inline">Etiqueta</span>
                    </>
                  ) : undefined}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas las etiquetas</SelectItem>
                {data.tags.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
        </div>
          {data.savedFilters.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span className="flex items-center gap-1 text-xs font-medium text-muted-foreground"><TagIcon className="h-3 w-3" /> Filtros:</span>
              {data.savedFilters.map((sf) => (
                <span
                  key={sf.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setRecordsFilters({ query: sf.query, kind: sf.kind, categoryId: sf.categoryId, accountId: sf.accountId, month: sf.month, tagId: sf.tagId, range: sf.range })}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setRecordsFilters({ query: sf.query, kind: sf.kind, categoryId: sf.categoryId, accountId: sf.accountId, month: sf.month, tagId: sf.tagId, range: sf.range }) }}
                  className={cn(
                    'group inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors hover:border-primary hover:bg-primary/10',
                    filters.query === sf.query && filters.kind === sf.kind && filters.categoryId === sf.categoryId && filters.accountId === sf.accountId && filters.month === sf.month && filters.tagId === sf.tagId && 'border-primary bg-primary/10',
                  )}
                >
                  {sf.name}
                  <button
                    onClick={(e) => { e.stopPropagation(); void remove('savedFilters', sf.id).catch(() => {}) }}
                    aria-label={`Quitar filtro guardado ${sf.name}`}
                    className="rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-destructive"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
      </div>

      {/* Lista agrupada por día */}
      {filtered.length === 0 ? (
        <EmptyState title="Sin movimientos que coincidan" hint="Prueba otros filtros, cambia el periodo o registra un nuevo movimiento." />
      ) : (
        <div className="space-y-4">
          {grouped.map(([day, items]) => (
            <div key={day}>
              <h3 className="mb-1 px-1 text-sm font-semibold text-muted-foreground">{fmtDate(day, 'long')}</h3>
              <Card className="py-1">
                <CardContent className="px-2 py-1">
                  <div className="divide-y divide-border/60">
                    {items.map((t) => <TxRow key={t.id} tx={t} />)}
                  </div>
                </CardContent>
              </Card>
            </div>
          ))}
        </div>
      )}

      {/* Barra de tiempo fija abajo, COMPACTA: 7D · 30D · 12S · 6M · 1A */}
      <div className="pointer-events-none sticky bottom-4 z-20 flex justify-center pb-1">
        <Tabs value={range} onValueChange={(v) => setRange(v)}>
          <TabsList className={cn('pointer-events-auto h-8 rounded-full border bg-card/95 shadow-lg backdrop-blur')}>
            {([['7', '7D'], ['30', '30D'], ['12w', '12S'], ['6m', '6M'], ['1y', '1A']] as [RangeKey, string][]).map(([k, label]) => (
              <TabsTrigger key={k} value={k} className="min-w-[2.25rem] rounded-full px-2.5 text-xs font-semibold">{label}</TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>

      {/* Diálogo: guardar filtro actual */}
      <Dialog open={saveOpen} onOpenChange={setSaveOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Guardar filtro</DialogTitle>
            <DialogDescription>Guarda la combinación actual de filtros para aplicarla con un toque desde Registros o Ajustes.</DialogDescription>
          </DialogHeader>
          <div className="rounded-lg bg-muted p-3 text-xs text-muted-foreground">
            Búsqueda: {filters.query ? `«${filters.query}»` : '—'} · Tipo: {filters.kind} · Categoría: {filters.categoryId === 'all' ? 'todas' : data.categories.find((c) => c.id === filters.categoryId)?.name ?? '—'} · Cuenta: {filters.accountId === 'all' ? 'todas' : data.accounts.find((a) => a.id === filters.accountId)?.name ?? '—'} · Mes: {filters.month} · Etiqueta: {filters.tagId === 'all' ? '—' : data.tags.find((t) => t.id === filters.tagId)?.name ?? '—'} · Periodo: {RANGE_LABEL[range]}
          </div>
          <Input value={saveName} onChange={(e) => setSaveName(e.target.value)} placeholder="Nombre del filtro (ej. Supermercado)" aria-label="Nombre del filtro" onKeyDown={(e) => { if (e.key === 'Enter') void saveCurrentFilter() }} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setSaveOpen(false)}>Cancelar</Button>
            <Button
              onClick={() => void saveCurrentFilter()}
              disabled={!saveName.trim()}
              className="gap-1.5 bg-primary"
            >
              <Save className="h-4 w-4" /> Guardar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
