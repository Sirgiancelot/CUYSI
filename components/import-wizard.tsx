'use client'

// ============================================================
// Asistente de importación de archivos bancarios:
//  1) Adjuntar CSV / Excel / OFX-QFX
//  2) Mapear columnas (fecha, descripción, monto — o débito/crédito)
//  3) Previsualizar e importar en una cuenta existente o nueva
// Los montos negativos se registran como gasto; positivos como ingreso.
// ============================================================

import { useMemo, useRef, useState } from 'react'
import { useApp } from '@/lib/store'
import { toast } from 'sonner'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ACCOUNT_TYPE_LABEL, type Account } from '@/lib/finance'
import { CONNECT_CURRENCIES } from '@/lib/banks'
import { cn } from '@/lib/utils'
import { ArrowLeft, CheckCircle2, FileSpreadsheet, Loader2, Upload, Wallet } from 'lucide-react'

type RawRow = { date: string; amount: number; description: string }
type GridResponse = { format: string; rows: string[][]; headers: string[] }

/** Interpreta montos con separadores variados: "S/ 1,234.56", "1.234,56", "-50,00", "(45.90)". */
export function parseAmountCell(raw: string): number | null {
  let s = (raw ?? '').toString().trim()
  if (!s) return null
  let negative = false
  if (/^\(.*\)$/.test(s)) { negative = true; s = s.slice(1, -1) }
  // el guion (en cualquier posición) marca el negativo: se comprueba ANTES de limpiar
  if (s.includes('-')) negative = true
  s = s.replace(/[^\d.,]/g, '')
  if (!s) return null
  const lastDot = s.lastIndexOf('.')
  const lastComma = s.lastIndexOf(',')
  if (lastDot >= 0 && lastComma >= 0) {
    // ambos separadores: el último es el decimal
    if (lastComma > lastDot) s = s.replace(/\./g, '').replace(',', '.')
    else s = s.replace(/,/g, '')
  } else if (lastComma >= 0) {
    // solo coma: decimal si sigue de 1-2 dígitos al final; si no, miles
    const dec = /,(\d{1,2})$/.test(s)
    s = dec ? s.replace(',', '.') : s.replace(/,/g, '')
  } else if (lastDot >= 0) {
    // solo punto: "1.234" o "1.234.567" son miles (formato es-PE); en otro caso es decimal
    if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '')
  }
  const n = Number(s)
  if (!Number.isFinite(n)) return null
  return negative ? -n : n
}

/** Fechas ISO, dd/MM/yyyy, MM/dd/yyyy (resuelve con el primer número >12), dd-MM-yyyy. */
export function parseDateCell(raw: string): string | null {
  const s = (raw ?? '').toString().trim()
  if (!s) return null
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (m) {
    const [, y, mo, d] = m
    return `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`
  }
  m = s.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})/)
  if (m) {
    let [, a, b, y] = m
    if (y.length === 2) y = `20${y}`
    let day = Number(a)
    let month = Number(b)
    if (day > 12 && month <= 12) { /* dd/MM */ }
    else if (month > 12 && day <= 12) { const t = day; day = month; month = t }
    else if (a.length > 2) { /* ya cubierto */ }
    if (month < 1 || month > 12 || day < 1 || day > 31) return null
    return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  }
  const d = new Date(s)
  return Number.isNaN(d.getTime()) ? null : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function looksLikeHeader(row: string[]): boolean {
  const cells = row.filter((c) => c !== '')
  if (cells.length === 0) return true
  const anyDate = cells.some((c) => parseDateCell(c) !== null && /\d/.test(c))
  const anyAmount = cells.some((c) => parseAmountCell(c) !== null && c !== '')
  return !anyDate && !anyAmount
}

function colLabel(idx: number, headers: string[]): string {
  if (headers[idx]) return `${String.fromCharCode(65 + idx)} · ${headers[idx].slice(0, 22)}`
  return `Columna ${idx + 1}`
}

function autoDetect(headers: string[]): Record<string, number> {
  const find = (patterns: RegExp[]): number => headers.findIndex((h) => patterns.some((p) => p.test(h.toLowerCase())))
  return {
    date: find([/fecha/, /date/]),
    description: find([/descripci|concepto|detalle|description|payee|glosa|movimiento/]),
    amount: find([/^monto/, /^amount/, /^importe/, /^valor/, /^total/]),
    debit: find([/d[eé]bito/, /debit/, /cargo/]),
    credit: find([/cr[eé]dito/, /credit/, /abono/]),
  }
}

export function ImportWizardDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { data, load } = useApp()
  const base = data?.settings.baseCurrency || 'PEN'
  const fileRef = useRef<HTMLInputElement>(null)

  const [step, setStep] = useState<'file' | 'map' | 'preview'>('file')
  const [parsing, setParsing] = useState(false)
  const [importing, setImporting] = useState(false)
  const [fileName, setFileName] = useState('')
  const [fileFormat, setFileFormat] = useState('')
  const [grid, setGrid] = useState<string[][]>([])
  const [headers, setHeaders] = useState<string[]>([])
  const [hasHeader, setHasHeader] = useState(true)
  const [map, setMap] = useState<Record<string, number>>({ date: -1, description: -1, amount: -1, debit: -1, credit: -1 })
  const [twoCols, setTwoCols] = useState(false)
  const [targetMode, setTargetMode] = useState<'existing' | 'new'>('existing')
  const [targetId, setTargetId] = useState('')
  const [newName, setNewName] = useState('')
  const [newCurrency, setNewCurrency] = useState(base)
  const [skipDups, setSkipDups] = useState(true)

  function reset() {
    setStep('file'); setGrid([]); setHeaders([]); setFileName(''); setFileFormat('')
    setMap({ date: -1, description: -1, amount: -1, debit: -1, credit: -1 })
    setTwoCols(false); setTargetMode('existing'); setTargetId(''); setNewName(''); setNewCurrency(base); setSkipDups(true)
  }

  function close(o: boolean) {
    if (!o) reset()
    onOpenChange(o)
  }

  async function handleFile(file: File) {
    setParsing(true)
    setFileName(file.name)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const res = await fetch('/api/import', { method: 'POST', body: fd })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? 'No se pudo leer el archivo')
      if (Array.isArray(json.rows?.[0])) {
        // grilla cruda (CSV/Excel)
        const g = json.rows as string[][]
        const hd = looksLikeHeader(g[0]) ? g[0] : []
        setGrid(g); setHeaders(hd); setHasHeader(hd.length > 0); setFileFormat(json.format)
        const auto = autoDetect(hd.length ? hd : g[0].map((_, i) => `col${i}`))
        setMap(hd.length ? auto : { date: 0, description: 1, amount: 2, debit: -1, credit: -1 })
        setTwoCols(auto.amount < 0 && auto.debit >= 0 && auto.credit >= 0)
      } else {
        // OFX ya normalizado
        const rows = json.rows as RawRow[]
        const g = rows.map((r) => [r.date, r.description, String(r.amount)])
        setGrid(g); setHeaders([]); setHasHeader(false); setFileFormat('OFX')
        setMap({ date: 0, description: 1, amount: 2, debit: -1, credit: -1 })
        setTwoCols(false)
      }
      setStep('map')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo leer el archivo')
    } finally { setParsing(false) }
  }

  // ---------- mapeo -> filas normalizadas ----------
  const body = useMemo(() => (hasHeader ? grid.slice(1) : grid), [grid, hasHeader])
  const mapped = useMemo(() => {
    const out: { ok: boolean; row: RawRow; reason?: string }[] = []
    for (const r of body) {
      let amount: number | null = null
      let description = ''
      let date: string | null = null
      if (twoCols) {
        const debit = map.debit >= 0 ? parseAmountCell(r[map.debit] ?? '') : null
        const credit = map.credit >= 0 ? parseAmountCell(r[map.credit] ?? '') : null
        const d = Math.abs(debit ?? 0) > 0 ? -(Math.abs(debit!)) : 0
        const c = Math.abs(credit ?? 0) > 0 ? Math.abs(credit!) : 0
        amount = d !== 0 ? d : c !== 0 ? c : null
      } else {
        amount = map.amount >= 0 ? parseAmountCell(r[map.amount] ?? '') : null
      }
      date = map.date >= 0 ? parseDateCell(r[map.date] ?? '') : null
      description = map.description >= 0 ? (r[map.description] ?? '').slice(0, 120) : ''
      if (!date) { out.push({ ok: false, row: { date: '', amount: 0, description }, reason: 'Fecha ilegible' }); continue }
      if (amount == null || amount === 0) { out.push({ ok: false, row: { date, amount: 0, description }, reason: 'Monto ilegible' }); continue }
      out.push({ ok: true, row: { date, amount, description: description || 'Movimiento importado' } })
    }
    return out
  }, [body, map, twoCols])

  const valid = mapped.filter((m) => m.ok)
  const gastos = valid.filter((m) => m.row.amount < 0).length
  const ingresos = valid.length - gastos
  const dates = valid.map((m) => m.row.date).sort()
  const canPreview = valid.length > 0 && (targetMode === 'existing' ? !!targetId : newName.trim().length >= 2)
  const accounts = (data?.accounts ?? []) as Account[]

  async function commit() {
    if (!canPreview) return
    setImporting(true)
    try {
      const payload: Record<string, unknown> = {
        rows: valid.map((m) => m.row),
        skipDuplicates: skipDups,
      }
      if (targetMode === 'existing') payload.accountId = targetId
      else payload.newAccount = { name: newName.trim(), currency: newCurrency }
      const res = await fetch('/api/import', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? 'No se pudo importar')
      await load()
      toast.success(`${json.created} movimiento${json.created === 1 ? '' : 's'} importado${json.created === 1 ? '' : 's'}`, {
        description: json.skipped > 0 ? `${json.skipped} fila(s) omitida(s) por duplicadas o ilegibles · cuenta ${json.accountName}` : `Cuenta ${json.accountName}`,
      })
      close(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo importar')
    } finally { setImporting(false) }
  }

  const stepTitles = { file: 'Importar archivo', map: 'Mapear columnas', preview: 'Confirmar importación' }
  const stepDescs = {
    file: 'Adjunta el estado de cuenta que exportó tu banco: CSV, Excel (xlsx/xls) u OFX/QFX.',
    map: 'Indica qué columna corresponde a cada dato; detectamos las más probables por ti.',
    preview: 'Revisa la interpretación antes de crear los movimientos.',
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto scrollbar-thin sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {step !== 'file' && (
              <button onClick={() => setStep(step === 'preview' ? 'map' : 'file')} className="rounded-full p-1 hover:bg-muted" aria-label="Volver">
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            <FileSpreadsheet className="h-5 w-5 text-emerald-600" /> {stepTitles[step]}
          </DialogTitle>
          <DialogDescription>
            Paso {step === 'file' ? 1 : step === 'map' ? 2 : 3} de 3 · {stepDescs[step]}
            {fileName && <span className="mt-1 block font-medium text-foreground">📄 {fileName}{fileFormat ? ` · ${fileFormat}` : ''} · {grid.length} fila(s) detectadas</span>}
          </DialogDescription>
        </DialogHeader>

        {step === 'file' && (
          <div className="space-y-3">
            <button
              onClick={() => fileRef.current?.click()}
              disabled={parsing}
              className={cn(
                'flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed p-8 text-center transition-colors hover:border-emerald-500 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/20',
                parsing && 'opacity-60',
              )}
            >
              {parsing ? <Loader2 className="h-8 w-8 animate-spin text-emerald-600" /> : <Upload className="h-8 w-8 text-emerald-600" />}
              <span className="text-sm font-semibold">{parsing ? 'Leyendo archivo…' : 'Toca para elegir tu archivo'}</span>
              <span className="text-xs text-muted-foreground">CSV · Excel (.xlsx, .xls) · OFX / QFX · máx. 5 MB y 3.000 filas</span>
            </button>
            <input ref={fileRef} type="file" accept=".csv,.xlsx,.xls,.ofx,.qfx,text/csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleFile(f); e.target.value = '' }} />
            <p className="text-xs text-muted-foreground">
              Consejo: casi todos los bancos (BCP, Interbank, BBVA…) permiten exportar movimientos en CSV o Excel desde su web o app.
            </p>
          </div>
        )}

        {step === 'map' && (
          <div className="space-y-3">
            <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border p-2.5 text-sm">
              <Switch checked={hasHeader} onCheckedChange={setHasHeader} />
              <span>La primera fila contiene encabezados</span>
            </label>

            <div className="grid gap-2.5 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-sm">Fecha *</Label>
                <Select value={String(map.date)} onValueChange={(v) => setMap((m) => ({ ...m, date: Number(v) }))}>
                  <SelectTrigger className={cn(map.date < 0 && 'text-muted-foreground')}><SelectValue placeholder="Elegir…" /></SelectTrigger>
                  <SelectContent className="max-h-56">
                    {grid[0]?.map((_, i) => <SelectItem key={i} value={String(i)}>{colLabel(i, headers)}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-sm">Descripción</Label>
                <Select value={String(map.description)} onValueChange={(v) => setMap((m) => ({ ...m, description: Number(v) }))}>
                  <SelectTrigger className={cn(map.description < 0 && 'text-muted-foreground')}><SelectValue placeholder="Elegir…" /></SelectTrigger>
                  <SelectContent className="max-h-56">
                    {grid[0]?.map((_, i) => <SelectItem key={i} value={String(i)}>{colLabel(i, headers)}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border p-2.5 text-sm">
              <Switch checked={twoCols} onCheckedChange={setTwoCols} />
              <span>
                <span className="font-medium">Montos en dos columnas</span>
                <span className="block text-xs text-muted-foreground">Para bancos que separen débitos (gastos) y créditos (ingresos).</span>
              </span>
            </label>

            {twoCols ? (
              <div className="grid gap-2.5 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-sm">Débitos / cargos (gastos)</Label>
                  <Select value={String(map.debit)} onValueChange={(v) => setMap((m) => ({ ...m, debit: Number(v) }))}>
                    <SelectTrigger className={cn(map.debit < 0 && 'text-muted-foreground')}><SelectValue placeholder="Elegir…" /></SelectTrigger>
                    <SelectContent className="max-h-56">
                      {grid[0]?.map((_, i) => <SelectItem key={i} value={String(i)}>{colLabel(i, headers)}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-sm">Créditos / abonos (ingresos)</Label>
                  <Select value={String(map.credit)} onValueChange={(v) => setMap((m) => ({ ...m, credit: Number(v) }))}>
                    <SelectTrigger className={cn(map.credit < 0 && 'text-muted-foreground')}><SelectValue placeholder="Elegir…" /></SelectTrigger>
                    <SelectContent className="max-h-56">
                      {grid[0]?.map((_, i) => <SelectItem key={i} value={String(i)}>{colLabel(i, headers)}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label className="text-sm">Monto * <span className="text-xs font-normal text-muted-foreground">(negativo = gasto, positivo = ingreso)</span></Label>
                <Select value={String(map.amount)} onValueChange={(v) => setMap((m) => ({ ...m, amount: Number(v) }))}>
                  <SelectTrigger className={cn(map.amount < 0 && 'text-muted-foreground')}><SelectValue placeholder="Elegir…" /></SelectTrigger>
                  <SelectContent className="max-h-56">
                    {grid[0]?.map((_, i) => <SelectItem key={i} value={String(i)}>{colLabel(i, headers)}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-2 rounded-lg border p-3">
              <Label className="text-sm font-semibold">Cuenta destino</Label>
              <div className="flex gap-2">
                <Button variant={targetMode === 'existing' ? 'default' : 'outline'} size="sm" onClick={() => setTargetMode('existing')} className="flex-1">Existente</Button>
                <Button variant={targetMode === 'new' ? 'default' : 'outline'} size="sm" onClick={() => setTargetMode('new')} className="flex-1">Crear nueva</Button>
              </div>
              {targetMode === 'existing' ? (
                <Select value={targetId} onValueChange={setTargetId}>
                  <SelectTrigger className={cn(!targetId && 'text-muted-foreground')}><SelectValue placeholder="Selecciona la cuenta…" /></SelectTrigger>
                  <SelectContent className="max-h-56">
                    {accounts.map((a) => <SelectItem key={a.id} value={a.id}>{a.name} · {ACCOUNT_TYPE_LABEL[a.type] ?? a.type}</SelectItem>)}
                  </SelectContent>
                </Select>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  <Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Nombre de la cuenta" />
                  <Select value={newCurrency} onValueChange={setNewCurrency}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent className="max-h-56">
                      {[base, ...CONNECT_CURRENCIES.filter((c) => c !== base)].map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-3">
              <Button onClick={() => setStep('preview')} disabled={!canPreview} className="gap-1.5 bg-primary">
                Previsualizar {valid.length > 0 && `(${valid.length})`}
              </Button>
              <span className="text-xs text-muted-foreground">{mapped.length - valid.length > 0 && `${mapped.length - valid.length} fila(s) con problemas`}</span>
            </div>
          </div>
        )}

        {step === 'preview' && (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-red-50 p-2.5 dark:bg-red-950/40"><p className="text-lg font-bold text-red-600 tabular">{gastos}</p><p className="text-[0.6875rem] text-muted-foreground">Gastos</p></div>
              <div className="rounded-lg bg-green-50 p-2.5 dark:bg-green-950/40"><p className="text-lg font-bold text-green-600 tabular">{ingresos}</p><p className="text-[0.6875rem] text-muted-foreground">Ingresos</p></div>
              <div className="rounded-lg bg-muted p-2.5"><p className="text-xs font-bold tabular">{dates[0] ?? '—'}<br />{dates[dates.length - 1] ?? '—'}</p><p className="text-[0.6875rem] text-muted-foreground">Rango de fechas</p></div>
            </div>

            <div className="overflow-hidden rounded-lg border">
              <table className="w-full text-xs">
                <thead className="bg-muted text-left text-muted-foreground">
                  <tr><th className="px-2 py-1.5">Fecha</th><th className="px-2 py-1.5">Descripción</th><th className="px-2 py-1.5 text-right">Monto</th></tr>
                </thead>
                <tbody className="divide-y">
                  {valid.slice(0, 8).map((m, i) => (
                    <tr key={i}>
                      <td className="whitespace-nowrap px-2 py-1.5 tabular">{m.row.date}</td>
                      <td className="max-w-[11.25rem] truncate px-2 py-1.5">{m.row.description}</td>
                      <td className={cn('whitespace-nowrap px-2 py-1.5 text-right font-semibold tabular', m.row.amount < 0 ? 'text-red-600' : 'text-green-600')}>
                        {m.row.amount < 0 ? '-' : '+'}{Math.abs(m.row.amount).toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {valid.length > 8 && <p className="border-t bg-muted/50 px-2 py-1.5 text-center text-[0.6875rem] text-muted-foreground">… y {valid.length - 8} movimiento(s) más</p>}
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border p-2.5 text-sm">
              <Switch checked={skipDups} onCheckedChange={setSkipDups} />
              <span>
                <span className="font-medium">Omitir duplicados</span>
                <span className="block text-xs text-muted-foreground">Misma fecha, monto y descripción ya registrados en la cuenta.</span>
              </span>
            </label>

            <Button onClick={() => void commit()} disabled={importing} className="w-full gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700">
              {importing ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
              {importing ? 'Importando…' : `Importar ${valid.length} movimiento${valid.length === 1 ? '' : 's'}${targetMode === 'new' ? ` en “${newName.trim()}”` : ''}`}
            </Button>
          </div>
        )}

        {step === 'file' && (
          <p className="flex items-start gap-1.5 text-[0.6875rem] text-muted-foreground">
            <Wallet className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Los movimientos se guardan en tu dispositivo, se marcan como importados y puedes editarlos o borrarlos como cualquier otro.
          </p>
        )}
      </DialogContent>
    </Dialog>
  )
}
