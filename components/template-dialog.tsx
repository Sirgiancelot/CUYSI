'use client'

// Plantillas de transacciones: crear / editar / eliminar y aplicar con un toque.
// Una plantilla guarda concepto, tipo, monto, moneda, cuenta y categoría para
// registrar un movimiento repetitivo en menos de 10 segundos.

import { useEffect, useMemo, useState } from 'react'
import { useApp } from '@/lib/store'
import { toast } from 'sonner'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { symbolOf, PAYMENT_METHODS, type Category, type Rate, type Template } from '@/lib/finance'
import { Icon } from '@/lib/icons'
import { cn } from '@/lib/utils'
import { Bookmark, Pencil, Trash2, Copy, MapPin, X, Calculator } from 'lucide-react'
import { PlacePickerDialog, type PlaceValue } from '@/components/place-picker-dialog'
import { AmountCalculator } from '@/components/calculator'

const ICON_CHOICES = ['bookmark', 'shoppingcart', 'utensils', 'car', 'home', 'lightbulb', 'wallet', 'cash', 'bank', 'coffee', 'gift', 'coins', 'trendingup', 'phone', 'receipt', 'more'] as const

const COLOR_CHOICES = ['#1565C0', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#F97316', '#14B8A6'] as const

/** Aplica una plantilla: abre el diálogo de movimientos precargado y suma el uso. */
export async function applyTemplate(tpl: Template) {
  const { openTx, data, update } = useApp.getState()
  const acc = data?.accounts.find((a) => a.id === tpl.accountId)
  openTx({
    kind: tpl.kind,
    prefill: {
      amount: tpl.amount,
      currency: tpl.currency,
      factor: tpl.factor,
      concept: tpl.merchant || tpl.name,
      categoryId: tpl.categoryId,
      accountId: tpl.accountId,
      note: tpl.note,
      tagIds: tpl.tagIds ?? '',
      paymentMethod: tpl.paymentMethod ?? '',
      ...(tpl.place ? { place: tpl.place, lat: tpl.lat ?? null, lng: tpl.lng ?? null } : {}),
      // si la cuenta está en otra moneda, la conversión se ajusta al abrir el diálogo
      ...(acc && tpl.currency !== acc.currency ? { factor: tpl.factor } : {}),
    },
  })
  try {
    await update('templates', { ...tpl, timesUsed: (tpl.timesUsed ?? 0) + 1 })
  } catch {
    /* el contador de usos es informativo: no bloquea la aplicación */
  }
}

export function TemplateDialog() {
  const { tplDialog, closeTpl, data, create, update, remove, openTx } = useApp()
  const editing = tplDialog.editingId ? data?.templates.find((t) => t.id === tplDialog.editingId) ?? null : null
  const base = data?.settings.baseCurrency || 'PEN'
  const rates = (data?.rates ?? []) as Rate[]
  const accounts = data?.accounts ?? []
  const categories = data?.categories ?? []

  const [kind, setKind] = useState<'expense' | 'income'>('expense')
  const [name, setName] = useState('')
  const [amount, setAmount] = useState('')
  const [currency, setCurrency] = useState(base)
  const [accountId, setAccountId] = useState('')
  const [categoryId, setCategoryId] = useState<string | null>(null)
  const [beneficiario, setBeneficiario] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('')
  const [selectedTags, setSelectedTags] = useState<string[]>([])
  const [placeVal, setPlaceVal] = useState<PlaceValue | null>(null)
  const [placeOpen, setPlaceOpen] = useState(false)
  const [note, setNote] = useState('')
  const [icon, setIcon] = useState<string>('bookmark')
  const [color, setColor] = useState<string>('#1565C0')
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [calcOpen, setCalcOpen] = useState(false)

  const currencies = useMemo(() => [base, ...rates.map((r) => r.code).filter((c) => c !== base)], [base, rates])
  const kindCategories = useMemo(() => categories.filter((c) => c.kind === kind), [categories, kind])

  useEffect(() => {
    if (!tplDialog.open) return
    if (editing) {
      setKind(editing.kind)
      setName(editing.name)
      setAmount(String(editing.amount))
      setCurrency(editing.currency)
      setAccountId(editing.accountId)
      setCategoryId(editing.categoryId)
      setBeneficiario(editing.merchant ?? '')
      setPaymentMethod(editing.paymentMethod ?? '')
      setSelectedTags(editing.tagIds ? editing.tagIds.split(',') : [])
      setPlaceVal(editing.place ? { place: editing.place, lat: editing.lat ?? null, lng: editing.lng ?? null } : null)
      setNote(editing.note)
      setIcon(editing.icon)
      setColor(editing.color)
    } else {
      setKind('expense')
      setName('')
      setAmount('')
      setCurrency(base)
      setAccountId(accounts[0]?.id ?? '')
      setCategoryId(null)
      setBeneficiario('')
      setPaymentMethod('')
      setSelectedTags([])
      setPlaceVal(null)
      setNote('')
      setIcon('bookmark')
      setColor('#1565C0')
    }
  }, [tplDialog.open, tplDialog.editingId])

  async function onSave() {
    if (!name.trim()) { toast.error('Ponle un nombre a la plantilla'); return }
    const amt = Number(amount)
    if (!amt || amt <= 0) { toast.error('Ingresa un monto válido'); return }
    if (!accountId) { toast.error('Elige la cuenta'); return }
    setSaving(true)
    try {
      const payload = {
        name: name.trim(), kind, amount: amt, currency, factor: 1,
        accountId, categoryId, note,
        merchant: beneficiario.trim(),
        tagIds: selectedTags.join(','),
        paymentMethod,
        place: placeVal?.place ?? '',
        lat: placeVal?.lat ?? null,
        lng: placeVal?.lng ?? null,
        icon, color,
      }
      if (editing) await update('templates', { ...payload, id: editing.id })
      else await create('templates', payload)
      toast.success(editing ? 'Plantilla actualizada' : 'Plantilla creada')
      closeTpl()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo guardar la plantilla')
    } finally {
      setSaving(false)
    }
  }

  async function onDelete() {
    if (!editing) return
    try {
      await remove('templates', editing.id)
      toast.success('Plantilla eliminada')
      closeTpl()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo eliminar')
    }
  }

  return (
    <>
      <Dialog open={tplDialog.open} onOpenChange={(o) => { if (!o) closeTpl() }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Bookmark className="h-5 w-5 text-primary" />
              {editing ? 'Editar plantilla' : 'Nueva plantilla'}
            </DialogTitle>
            <DialogDescription>
              Guarda los datos del movimiento y regístralo después con un solo toque.
            </DialogDescription>
          </DialogHeader>

          <Tabs value={kind} onValueChange={(v) => { setKind(v as 'expense' | 'income'); setCategoryId(null) }}>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="expense">Gasto</TabsTrigger>
              <TabsTrigger value="income">Ingreso</TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground" htmlFor="tpl-name">Nombre de la plantilla</label>
              <Input id="tpl-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej: Recarga móvil mensual" maxLength={60} />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className="mb-1 block text-xs font-medium text-muted-foreground" htmlFor="tpl-amount">Monto</label>
                <div className="relative">
                  <Input id="tpl-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" className="pr-10" />
                  <button
                    type="button"
                    onClick={() => setCalcOpen(true)}
                    aria-label="Abrir calculadora"
                    title="Abrir calculadora"
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    <Calculator className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">Moneda</label>
                <Select value={currency} onValueChange={setCurrency}>
                  <SelectTrigger aria-label="Moneda"><SelectValue /></SelectTrigger>
                  <SelectContent>{currencies.map((c) => <SelectItem key={c} value={c}>{symbolOf(c, rates)} {c}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Cuenta</label>
              <Select value={accountId} onValueChange={setAccountId}>
                <SelectTrigger aria-label="Cuenta"><SelectValue placeholder="Elige una cuenta" /></SelectTrigger>
                <SelectContent>{accounts.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Categoría (opcional)</label>
              <Select value={categoryId ?? 'none'} onValueChange={(v) => setCategoryId(v === 'none' ? null : v)}>
                <SelectTrigger aria-label="Categoría"><SelectValue placeholder="Sin categoría" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sin categoría</SelectItem>
                  {kindCategories.map((c: Category) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Tipo de pago</label>
              <div className="flex flex-wrap gap-1.5">
                {PAYMENT_METHODS.map((pm) => (
                  <button
                    key={pm.key}
                    type="button"
                    onClick={() => setPaymentMethod(paymentMethod === pm.key ? '' : pm.key)}
                    className={cn('rounded-full border px-2.5 py-1 text-xs transition-colors', paymentMethod === pm.key ? 'border-primary bg-primary/10 font-semibold' : 'border-border text-foreground/80 hover:bg-muted')}
                    aria-pressed={paymentMethod === pm.key}
                  >
                    {pm.label}
                  </button>
                ))}
              </div>
            </div>
            {(data?.tags ?? []).length > 0 && (
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">Etiquetas (opcional)</label>
                <div className="flex flex-wrap gap-1.5">
                  {data!.tags.map((t) => {
                    const on = selectedTags.includes(t.id)
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSelectedTags((prev) => (on ? prev.filter((x) => x !== t.id) : [...prev, t.id]))}
                        className={cn('flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors', on ? 'border-transparent font-semibold text-white' : 'border-border text-foreground/80 hover:bg-muted')}
                        style={on ? { background: t.color } : undefined}
                        aria-pressed={on}
                      >
                        <span className="h-2 w-2 rounded-full" style={{ background: on ? 'rgba(255,255,255,.85)' : t.color }} />
                        {t.name}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground" htmlFor="tpl-payee">Beneficiario (opcional)</label>
              <Input id="tpl-payee" value={beneficiario} onChange={(e) => setBeneficiario(e.target.value)} placeholder="Ej: Plaza Vea, Transporte público" maxLength={80} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Lugar (opcional)</label>
              {placeVal ? (
                <div className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm">
                  <MapPin className="h-4 w-4 shrink-0 text-primary" />
                  <span className="min-w-0 flex-1 truncate">{placeVal.place}</span>
                  <button onClick={() => setPlaceOpen(true)} className="shrink-0 text-xs font-medium text-primary hover:underline">Editar</button>
                  <button onClick={() => setPlaceVal(null)} className="rounded-full p-1 hover:bg-muted" aria-label="Quitar lugar">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setPlaceOpen(true)}
                  className="flex w-full items-center gap-2 rounded-lg border border-dashed px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <MapPin className="h-4 w-4" /> Añadir lugar (búsqueda, GPS o mapa)
                </button>
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Nota (opcional)</label>
              <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="Detalle que verás al aplicar la plantilla" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="mb-1 text-xs font-medium text-muted-foreground">Icono</p>
                <div className="flex flex-wrap gap-1.5">
                  {ICON_CHOICES.map((ic) => (
                    <button
                      key={ic}
                      type="button"
                      aria-label={`Icono ${ic}`}
                      onClick={() => setIcon(ic)}
                      className={cn('flex h-8 w-8 items-center justify-center rounded-full border transition-colors', icon === ic ? 'border-primary bg-primary/10' : 'border-border hover:bg-muted')}
                    >
                      <Icon name={ic} className="h-4 w-4" style={{ color: icon === ic ? color : undefined }} />
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="mb-1 text-xs font-medium text-muted-foreground">Color</p>
                <div className="flex flex-wrap gap-1.5">
                  {COLOR_CHOICES.map((cl) => (
                    <button
                      key={cl}
                      type="button"
                      aria-label={`Color ${cl}`}
                      onClick={() => setColor(cl)}
                      className={cn('h-8 w-8 rounded-full border-2 transition-transform', color === cl ? 'scale-110 border-foreground' : 'border-transparent')}
                      style={{ background: cl }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>

          <DialogFooter className="flex-row items-center justify-between gap-2 sm:justify-between">
            {editing ? (
              <Button variant="ghost" size="sm" className="gap-1.5 text-destructive hover:text-destructive" onClick={() => setConfirmDelete(true)}>
                <Trash2 className="h-4 w-4" /> Eliminar
              </Button>
            ) : <span />}
            <div className="flex gap-2">
              <Button variant="outline" onClick={closeTpl}>Cancelar</Button>
              <Button onClick={onSave} disabled={saving} className="bg-primary">{saving ? 'Guardando…' : 'Guardar plantilla'}</Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <PlacePickerDialog
        open={placeOpen}
        onOpenChange={setPlaceOpen}
        value={placeVal}
        recentPlaces={[...new Set((data?.transactions ?? []).map((t) => t.place).filter((p): p is string => !!p && p.trim() !== ''))].slice(0, 10)}
        onSave={(v) => setPlaceVal(v)}
      />

      <AmountCalculator
        open={calcOpen}
        onOpenChange={setCalcOpen}
        initial={amount}
        onInsert={(v) => setAmount(v)}
      />

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar la plantilla “{editing?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>Los movimientos ya registrados no se ven afectados. Esta acción no se puede deshacer.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={onDelete} className="bg-destructive text-white hover:bg-destructive/90">Eliminar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

/** Gestor compacto de plantillas (lista con aplicar / editar / eliminar). */
export function TemplateManager({ onClose }: { onClose?: () => void }) {
  const { data, openTpl } = useApp()
  const templates = data?.templates ?? []
  const rates = (data?.rates ?? []) as Rate[]
  const base = data?.settings.baseCurrency || 'PEN'
  const accounts = data?.accounts ?? []

  if (templates.length === 0) {
    return (
      <div className="py-6 text-center">
        <p className="text-sm text-muted-foreground">Aún no tienes plantillas. Crea una con el botón de acciones rápidas (+ → Crear plantilla).</p>
      </div>
    )
  }

  return (
    <div className="space-y-1.5">
      {templates.map((t) => (
        <div key={t.id} className="flex items-center gap-2.5 rounded-lg border p-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full" style={{ background: t.color + '1F' }}>
            <Icon name={t.icon} className="h-4.5 w-4.5" style={{ color: t.color }} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{t.name}</p>
            <p className="text-xs text-muted-foreground">
              {t.kind === 'expense' ? 'Gasto' : 'Ingreso'} · {accounts.find((a) => a.id === t.accountId)?.name ?? '—'} · usado {t.timesUsed} vez{t.timesUsed === 1 ? '' : 'es'}
            </p>
          </div>
          <span className={cn('shrink-0 text-sm font-semibold tabular-nums', t.kind === 'income' ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400')}>
            {symbolOf(t.currency, rates)}{t.amount.toLocaleString('es-PE', { maximumFractionDigits: 2 })}
          </span>
          <div className="flex shrink-0 items-center">
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => { void applyTemplate(t); onClose?.() }} aria-label={`Aplicar plantilla ${t.name}`}>
              <Copy className="h-4 w-4 text-muted-foreground" />
            </Button>
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openTpl(t.id)} aria-label={`Editar plantilla ${t.name}`}>
              <Pencil className="h-4 w-4 text-muted-foreground" />
            </Button>
          </div>
        </div>
      ))}
      <p className="pt-1 text-xs text-muted-foreground">Moneda base: {base}. Las plantillas más usadas aparecen primero.</p>
    </div>
  )
}
