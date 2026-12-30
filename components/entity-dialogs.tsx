'use client'

// Diálogos de entidades: creación/edición ilimitada con selector de iconos y colores.
import { useEffect, useState } from 'react'
import { useApp } from '@/lib/store'
import { toast } from 'sonner'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Textarea } from '@/components/ui/textarea'
import { Icon, PALETTE, ICON_NAMES, DOMAIN_ORDER, DOMAIN_LABELS, iconsInDomain, domainForCategoryName, type IconDomain } from '@/lib/icons'
import { CategoryIcon, Money } from '@/components/ui-bits'
import { todayStr, symbolOf, advance, ACCOUNT_TYPE_LABEL, ACCOUNT_TYPE_ICON, isDebtAccountType, DEBT_KIND_LABEL, type Account, type Category, type Goal, type Debt, type Investment, type Budget, type Planned, type Member, type SharedList, type SharedItem, type ShoppingList, type ShoppingItem, type LoyaltyCard, type Warranty, type Rate } from '@/lib/finance'
import { cn } from '@/lib/utils'
import { Search, Loader2 } from 'lucide-react'

/* ---------- Piezas comunes ---------- */

export function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-sm">{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

export function IconPicker({ value, onChange, color, suggestedDomain }: { value: string; onChange: (v: string) => void; color?: string; suggestedDomain?: IconDomain | null }) {
  const [query, setQuery] = useState('')
  const [userDomain, setUserDomain] = useState<IconDomain | 'todos' | null>(null)
  // AUTO-ACOMODO: el dominio efectivo es el chip que eligió el usuario; si no
  // tocó ninguno, el dominio sugerido por la categoría padre (Transporte ->
  // buses, taxis, gasolina…). El padre remonta el picker (key) al cambiar y
  // la rejilla salta sola al dominio correcto.
  const domain = userDomain ?? suggestedDomain ?? 'todos'

  const q = query.toLowerCase().trim()
  const pool = domain === 'todos' ? ICON_NAMES : iconsInDomain(domain)
  const names = pool.filter((n) => !q || n.includes(q))
  const tint = color ?? '#64748B'
  return (
    <div className="space-y-1.5">
      <div className="relative">
        <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`Buscar entre ${ICON_NAMES.length} iconos…`} className="pl-8 pr-14" />
        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[0.6875rem] tabular-nums text-muted-foreground">{names.length}</span>
      </div>
      {/* Filtro por dominio: con la categoría padre se activa solo el dominio correcto */}
      <div className="flex flex-wrap gap-1">
        <button
          type="button"
          onClick={() => setUserDomain('todos')}
          aria-pressed={domain === 'todos'}
          className={cn('rounded-full px-2 py-0.5 text-[0.6875rem] font-medium transition-colors', domain === 'todos' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground')}
        >
          Todos ({ICON_NAMES.length})
        </button>
        {DOMAIN_ORDER.map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => setUserDomain(d)}
            aria-pressed={domain === d}
            className={cn('rounded-full px-2 py-0.5 text-[0.6875rem] font-medium transition-colors', domain === d ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground')}
          >
            {DOMAIN_LABELS[d]}
          </button>
        ))}
      </div>
      {/* Los iconos se muestran como círculos de color, idénticos a como se ven las categorías */}
      <div className="grid max-h-40 grid-cols-7 gap-1.5 overflow-y-auto scrollbar-thin rounded-lg border p-2 sm:grid-cols-10">
        {names.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onChange(n)}
            aria-label={n}
            aria-pressed={value === n}
            className={cn(
              'flex h-9 w-9 items-center justify-center justify-self-center rounded-full transition-all',
              value === n ? 'ring-2 ring-foreground ring-offset-2 ring-offset-card dark:ring-offset-card' : 'hover:scale-110',
            )}
            style={{ background: tint + '1F' }}
          >
            <Icon name={n} className="h-4.5 w-4.5" style={{ color: tint }} />
          </button>
        ))}
        {names.length === 0 && (
          <p className="col-span-full py-3 text-center text-xs text-muted-foreground">Ningún icono coincide con «{query}» en {domain === 'todos' ? 'todo el catálogo' : DOMAIN_LABELS[domain]}.</p>
        )}
      </div>
    </div>
  )
}

export function ColorPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {PALETTE.map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => onChange(c)}
          aria-label={`Color ${c}`}
          className={cn('h-7 w-7 rounded-full border-2 transition-transform hover:scale-110', value === c ? 'border-foreground' : 'border-transparent')}
          style={{ background: c }}
        />
      ))}
    </div>
  )
}

function CurrencyChips({ value, onChange, rates, base }: { value: string; onChange: (c: string) => void; rates: Rate[]; base: string }) {
  const list = [base, ...rates.map((r) => r.code).filter((c) => c !== base)]
  return (
    <div className="flex flex-wrap gap-1.5">
      {list.map((c) => (
        <button key={c} type="button" onClick={() => onChange(c)} className={cn('rounded-full px-3 py-1.5 text-sm font-medium transition-colors', value === c ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground')}>
          {c}
        </button>
      ))}
    </div>
  )
}

/* ---------- Cuenta ---------- */

const DIAS_MES = Array.from({ length: 31 }, (_, i) => i + 1)

export function AccountDialog({ open, onOpenChange, editing, presetType, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; editing?: Account | null; presetType?: string | null; onCreated?: (acc: Account) => void }) {
  const { data, create, update } = useApp()
  const base = data?.settings.baseCurrency || 'PEN'
  const rates = (data?.rates ?? []) as Rate[]
  const [name, setName] = useState('')
  const [type, setType] = useState('efectivo')
  const [currency, setCurrency] = useState(base)
  const [initial, setInitial] = useState('0')
  const [accountNumber, setAccountNumber] = useState('')
  const [creditLimit, setCreditLimit] = useState('')
  const [balanceDisplay, setBalanceDisplay] = useState('deuda')
  const [paymentDueDay, setPaymentDueDay] = useState('30')
  const [minBalanceAlert, setMinBalanceAlert] = useState(false)
  const [minBalance, setMinBalance] = useState('0')
  const [maxBalanceAlert, setMaxBalanceAlert] = useState(false)
  const [maxBalance, setMaxBalance] = useState('0')
  const [icon, setIcon] = useState('wallet')
  const [color, setColor] = useState('#10B981')
  const [saving, setSaving] = useState(false)
  const isCard = type === 'tarjeta'
  const isCreditLine = type === 'tarjeta' || type === 'sobregiro' // muestra límite de crédito
  const isDebtKind = isDebtAccountType(type) // el saldo negativo ES la deuda (tarjeta, préstamo, hipoteca, sobregiro)

  useEffect(() => {
    if (!open) return
    const t0 = editing?.type ?? presetType ?? 'efectivo'
    setName(editing?.name ?? '')
    setType(t0)
    setCurrency(editing?.currency ?? base)
    // En cuentas de deuda (tarjetas, préstamos, hipoteca, sobregiro) el saldo inicial se expresa como DEUDA actual (se guarda en negativo).
    setInitial(editing ? (isDebtAccountType(t0) ? String(Math.abs(editing.initialBalance)) : String(editing.initialBalance)) : '0')
    setAccountNumber(editing?.accountNumber ?? '')
    setCreditLimit(editing?.creditLimit != null && editing.creditLimit > 0 ? String(editing.creditLimit) : '')
    setBalanceDisplay(editing?.balanceDisplay ?? 'deuda')
    setPaymentDueDay(editing?.paymentDueDay != null ? String(editing.paymentDueDay) : '30')
    setMinBalanceAlert(editing?.minBalanceAlert ?? false)
    setMinBalance(editing?.minBalanceAlert ? String(editing.minBalance) : '0')
    setMaxBalanceAlert(editing?.maxBalanceAlert ?? false)
    setMaxBalance(editing?.maxBalanceAlert ? String(editing.maxBalance) : '0')
    setIcon(editing?.icon ?? ACCOUNT_TYPE_ICON[t0] ?? 'wallet')
    setColor(editing?.color ?? (t0 === 'inversiones' || t0 === 'bonos' ? '#8B5CF6' : '#10B981'))
     
  }, [open, editing])

  async function save() {
    if (!name.trim()) { toast.error('Ponle un nombre a la cuenta'); return }
    setSaving(true)
    try {
      const initNum = parseFloat(initial.replace(',', '.')) || 0
      const limitNum = parseFloat(creditLimit.replace(',', '.')) || 0
      const payload = {
        name: name.trim(), type, currency,
        // Cuentas de deuda: la deuda actual se guarda como saldo negativo.
        initialBalance: isDebtKind ? -Math.abs(initNum) : initNum,
        icon, color,
        accountNumber: accountNumber.trim(),
        creditLimit: isCreditLine && limitNum > 0 ? limitNum : null,
        balanceDisplay: isCard ? balanceDisplay : 'deuda',
        paymentDueDay: isCard ? (Number(paymentDueDay) || null) : null,
        minBalanceAlert,
        minBalance: minBalanceAlert ? parseFloat(minBalance.replace(',', '.')) || 0 : 0,
        maxBalanceAlert,
        maxBalance: maxBalanceAlert ? parseFloat(maxBalance.replace(',', '.')) || 0 : 0,
      }
      if (editing) { await update('accounts', { ...payload, id: editing.id }); toast.success('Cuenta actualizada') }
      else {
        const created = await create('accounts', payload) as unknown as Account
        toast.success(type === 'inversiones' ? 'Cuenta de inversiones creada' : 'Cuenta creada')
        onCreated?.(created)
      }
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al guardar')
    } finally { setSaving(false) }
  }

  const presetDesc = presetType === 'inversiones'
    ? 'Sigue el valor de tus acciones, ETF o criptomonedas. Después agrega tus activos en la sección Inversiones.'
    : 'Crea todas las cuentas que necesites: efectivo, bancos, tarjetas o billeteras.'

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto scrollbar-thin sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{editing ? 'Editar cuenta' : 'Nueva cuenta'}</DialogTitle>
          <DialogDescription>{presetDesc}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="Nombre"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Interbank, BCP soles, Yape" /></Field>
          <Field label="Número de cuenta bancaria" hint="Opcional: los últimos dígitos ayudan a identificar la cuenta.">
            <Input value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} placeholder="Ej. 5764367u55778" />
          </Field>
          <Field label="Tipo">
            <Select value={type} onValueChange={(v) => { setType(v); if (!editing) setIcon(ACCOUNT_TYPE_ICON[v] ?? 'wallet') }}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent className="max-h-72">
                {Object.entries(ACCOUNT_TYPE_LABEL).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          {isCreditLine && (
            <Field label="Límite de crédito / sobregiro" hint="Monto máximo que te permite el banco.">
              <Input value={creditLimit} onChange={(e) => setCreditLimit(e.target.value.replace(/[^\d.,]/g, ''))} inputMode="decimal" placeholder="Ej. 2.000" />
            </Field>
          )}
          {isCard && (
            <Field label="Visualización del saldo">
              <RadioGroup value={balanceDisplay} onValueChange={setBalanceDisplay} className="gap-2">
                <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 text-sm hover:bg-muted">
                  <RadioGroupItem value="deuda" className="mt-0.5" />
                  <span><span className="font-medium">Saldo de crédito</span><span className="block text-xs text-muted-foreground">Cuánto debes actualmente.</span></span>
                </label>
                <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 text-sm hover:bg-muted">
                  <RadioGroupItem value="disponible" className="mt-0.5" />
                  <span><span className="font-medium">Crédito disponible</span><span className="block text-xs text-muted-foreground">Cuánto puedes gastar todavía.</span></span>
                </label>
              </RadioGroup>
            </Field>
          )}
          {isCard && (
            <Field label="Fecha de vencimiento de pago" hint="Día del mes en que vence tu extracto.">
              <Select value={paymentDueDay} onValueChange={setPaymentDueDay}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent className="max-h-64">
                  {DIAS_MES.map((d) => <SelectItem key={d} value={String(d)}>Día {d} de cada mes</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
          )}
          <Field label="Moneda"><CurrencyChips value={currency} onChange={setCurrency} rates={rates} base={base} /></Field>
          <Field
            label={isDebtKind ? 'Valor inicial (deuda actual)' : 'Saldo inicial'}
            hint={isDebtKind ? 'Lo que debes hoy: cada compra lo aumenta y cada pago lo reduce.' : 'El saldo actual se recalcula automáticamente con cada movimiento.'}
          >
            <Input value={initial} onChange={(e) => setInitial(e.target.value.replace(/[^\d.,-]/g, ''))} inputMode="decimal" />
          </Field>
          <div className="rounded-lg border p-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Alertas de saldo</p>
            <label className="flex cursor-pointer items-start gap-2.5 text-sm">
              <Switch checked={minBalanceAlert} onCheckedChange={setMinBalanceAlert} className="mt-0.5" />
              <span>
                <span className="font-medium">Saldo mínimo</span>
                <span className="block text-xs text-muted-foreground">
                  {isCreditLine
                    ? 'Recibir una notificación cuando el crédito disponible baje de la cantidad mínima.'
                    : isDebtKind
                      ? 'Recibir una notificación cuando la deuda de esta cuenta supere la cantidad mínima.'
                      : 'Recibir una notificación cuando el saldo sea inferior a la cantidad mínima.'}
                </span>
              </span>
            </label>
            {minBalanceAlert && (
              <div className="mt-2.5">
                <Input value={minBalance} onChange={(e) => setMinBalance(e.target.value.replace(/[^\d.,]/g, ''))} inputMode="decimal" placeholder="Cantidad mínima" aria-label="Cantidad mínima" />
              </div>
            )}
            <label className="mt-3 flex cursor-pointer items-start gap-2.5 text-sm">
              <Switch checked={maxBalanceAlert} onCheckedChange={setMaxBalanceAlert} className="mt-0.5" />
              <span>
                <span className="font-medium">Saldo máximo</span>
                <span className="block text-xs text-muted-foreground">Recibir una notificación cuando el saldo supere la cantidad máxima (ideal para mover el excedente a ahorro).</span>
              </span>
            </label>
            {maxBalanceAlert && (
              <div className="mt-2.5">
                <Input value={maxBalance} onChange={(e) => setMaxBalance(e.target.value.replace(/[^\d.,]/g, ''))} inputMode="decimal" placeholder="Cantidad máxima" aria-label="Cantidad máxima" />
              </div>
            )}
          </div>
          <Field label="Icono"><IconPicker value={icon} onChange={setIcon} /></Field>
          <Field label="Color"><ColorPicker value={color} onChange={setColor} /></Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={save} disabled={saving} className="bg-primary">{saving && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}{editing ? 'Guardar' : 'Crear cuenta'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* ---------- Categoría ---------- */

export function CategoryDialog({ open, onOpenChange, editing, defaultKind }: { open: boolean; onOpenChange: (o: boolean) => void; editing?: Category | null; defaultKind?: 'expense' | 'income' }) {
  const { data, create, update } = useApp()
  const [name, setName] = useState('')
  const [kind, setKind] = useState<'expense' | 'income'>('expense')
  const [parentId, setParentId] = useState<string>('none')
  const [icon, setIcon] = useState('tag')
  const [color, setColor] = useState('#64748B')
  const [saving, setSaving] = useState(false)
  const [iconTouched, setIconTouched] = useState(false)
  const categories = data?.categories ?? []

  useEffect(() => {
    if (!open) return
    setName(editing?.name ?? '')
    setKind((editing?.kind ?? defaultKind ?? 'expense') as 'expense' | 'income')
    setParentId(editing?.parentId ?? 'none')
    setIcon(editing?.icon ?? 'tag')
    setColor(editing?.color ?? '#64748B')
    setIconTouched(false)
  }, [open, editing])

  const parents = categories.filter((c) => !c.parentId && c.kind === kind && c.id !== editing?.id)
  const parentCat = parentId !== 'none' ? categories.find((c) => c.id === parentId) ?? null : null
  // AUTO-ACOMODO DE ICONOS: si hay categoría padre, su dominio manda; si creas
  // una categoría principal, el nombre que escribes sugiere el dominio
  // (Transporte -> taxis y buses, Supermercado -> comida…)
  const suggestedDomain: IconDomain | null = parentCat
    ? domainForCategoryName(parentCat.name, kind)
    : name.trim().length >= 3
      ? domainForCategoryName(name, kind)
      : null

  // Mientras el usuario no elija un icono a mano, se sugiere uno del dominio
  useEffect(() => {
    if (iconTouched || !suggestedDomain) return
    const list = iconsInDomain(suggestedDomain)
    if (list.length > 0 && !list.includes(icon)) setIcon(list[0])
  }, [suggestedDomain, iconTouched])

  async function save() {
    if (!name.trim()) { toast.error('Ponle un nombre a la categoría'); return }
    setSaving(true)
    try {
      const payload = { name: name.trim(), kind, icon, color, parentId: parentId === 'none' ? null : parentId }
      if (editing) { await update('categories', { ...payload, id: editing.id }); toast.success('Categoría actualizada') }
      else { await create('categories', payload); toast.success('Categoría creada') }
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al guardar')
    } finally { setSaving(false) }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto scrollbar-thin sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{editing ? 'Editar categoría' : 'Nueva categoría'}</DialogTitle>
          <DialogDescription>Categorías y subcategorías ilimitadas, con 200 iconos y el color que quieras.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="Nombre"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Streaming, Verdulería" /></Field>
          {!editing && (
            <Field label="Tipo">
              <Select value={kind} onValueChange={(v) => { setKind(v as 'expense' | 'income'); setParentId('none') }}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="expense">Gasto</SelectItem>
                  <SelectItem value="income">Ingreso</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          )}
          {/* Principal o subcategoría: dos botones claros; crear categorías PADRE
              es directo, y al elegir padre los iconos se acomodan solos */}
          <Field label="Tipo de categoría" hint={parentId === 'none' ? 'Principal: es la categoría grande que agrupa (ej. Transporte).' : 'Subcategoría: pertenece a una principal (ej. Taxi dentro de Transporte).'}>
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
              <button
                type="button"
                onClick={() => setParentId('none')}
                aria-pressed={parentId === 'none'}
                className={cn('rounded-lg py-2 text-sm font-medium transition-colors', parentId === 'none' ? 'bg-card shadow-sm' : 'text-muted-foreground hover:text-foreground')}
              >
                Principal
              </button>
              <button
                type="button"
                onClick={() => setParentId(parents[0]?.id ?? 'none')}
                aria-pressed={parentId !== 'none'}
                disabled={parents.length === 0}
                className={cn('rounded-lg py-2 text-sm font-medium transition-colors disabled:opacity-50', parentId !== 'none' ? 'bg-card shadow-sm' : 'text-muted-foreground hover:text-foreground')}
              >
                Subcategoría
              </button>
            </div>
          </Field>
          {parentId !== 'none' && (
            <Field label="Categoría padre" hint="Los iconos se acomodan automáticamente a esta categoría.">
              <Select value={parentId} onValueChange={setParentId}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {parents.map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          )}
          <Field
            label="Icono"
            hint={suggestedDomain
              ? `200 iconos: se muestran primero los de «${DOMAIN_LABELS[suggestedDomain]}» por la categoría elegida.`
              : '200 iconos con dominios: al elegir la categoría padre, la rejilla salta sola a sus iconos.'}
          >
            <IconPicker key={suggestedDomain ?? 'todos'} value={icon} onChange={(v) => { setIcon(v); setIconTouched(true) }} color={color} suggestedDomain={suggestedDomain} />
          </Field>
          <Field label="Color"><ColorPicker value={color} onChange={setColor} /></Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={save} disabled={saving} className="bg-primary">{saving && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}{editing ? 'Guardar' : 'Crear categoría'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* ---------- Meta de ahorro ---------- */

export function GoalDialog({ open, onOpenChange, editing }: { open: boolean; onOpenChange: (o: boolean) => void; editing?: Goal | null }) {
  const { data, create, update } = useApp()
  const base = data?.settings.baseCurrency || 'PEN'
  const rates = (data?.rates ?? []) as Rate[]
  const [name, setName] = useState('')
  const [target, setTarget] = useState('')
  const [currency, setCurrency] = useState(base)
  const [deadline, setDeadline] = useState('')
  const [icon, setIcon] = useState('target')
  const [color, setColor] = useState('#14B8A6')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setName(editing?.name ?? '')
    setTarget(editing ? String(editing.target) : '')
    setCurrency(editing?.currency ?? base)
    setDeadline(editing?.deadline ?? '')
    setIcon(editing?.icon ?? 'target')
    setColor(editing?.color ?? '#14B8A6')
    setNote(editing?.note ?? '')
     
  }, [open, editing])

  async function save() {
    if (!name.trim()) { toast.error('Ponle un nombre a la meta'); return }
    const targetNum = parseFloat(target.replace(',', '.')) || 0
    if (targetNum <= 0) { toast.error('El objetivo debe ser mayor a cero'); return }
    setSaving(true)
    try {
      const payload = { name: name.trim(), target: targetNum, currency, deadline: deadline || null, icon, color, note }
      if (editing) { await update('goals', { ...payload, id: editing.id }); toast.success('Meta actualizada') }
      else { await create('goals', payload); toast.success('Meta creada') }
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al guardar')
    } finally { setSaving(false) }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto scrollbar-thin sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{editing ? 'Editar meta' : 'Nueva meta de ahorro'}</DialogTitle>
          <DialogDescription>Crea metas con barra de progreso y aportes programados.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="Nombre"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Viaje a Cusco, Fondo de emergencia" /></Field>
          <Field label="Objetivo"><Input value={target} onChange={(e) => setTarget(e.target.value.replace(/[^\d.,]/g, ''))} inputMode="decimal" placeholder="0.00" /></Field>
          <Field label="Moneda"><CurrencyChips value={currency} onChange={setCurrency} rates={rates} base={base} /></Field>
          <Field label="Fecha límite (opcional)"><Input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} /></Field>
          <Field label="Icono"><IconPicker value={icon} onChange={setIcon} /></Field>
          <Field label="Color"><ColorPicker value={color} onChange={setColor} /></Field>
          <Field label="Nota"><Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} className="resize-none" /></Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={save} disabled={saving} className="bg-primary">{saving && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}{editing ? 'Guardar' : 'Crear meta'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* ---------- Aporte a meta ---------- */

export function ContributionDialog({ open, onOpenChange, goal, editing }: { open: boolean; onOpenChange: (o: boolean) => void; goal: Goal; editing?: { id: string; amount: number; date: string; note: string } | null }) {
  const { data, create, update } = useApp()
  const rates = (data?.rates ?? []) as Rate[]
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayStr())
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setAmount(editing ? String(editing.amount) : '')
    setDate(editing?.date ?? todayStr())
    setNote(editing?.note ?? '')
     
  }, [open, editing])

  async function save() {
    const amountNum = parseFloat(amount.replace(',', '.')) || 0
    if (amountNum <= 0) { toast.error('Ingresa el monto del aporte'); return }
    setSaving(true)
    try {
      if (editing) {
        await update('contributions', { id: editing.id, amount: amountNum, currency: goal.currency, date, note })
        toast.success('Aporte actualizado')
      } else {
        await create('contributions', { goalId: goal.id, amount: amountNum, currency: goal.currency, date, note })
        toast.success('Aporte registrado')
      }
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al guardar')
    } finally { setSaving(false) }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{editing ? 'Editar aporte' : 'Nuevo aporte'} · {goal.name}</DialogTitle>
          <DialogDescription>Registra cuánto ahorraste para esta meta.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="Monto"><Input value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ''))} inputMode="decimal" placeholder="0.00" /></Field>
          <Field label="Fecha"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="Nota"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Opcional" /></Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={save} disabled={saving} className="bg-primary">{saving && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}Guardar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* ---------- Aporte programado ---------- */

export function ScheduledContributionDialog({ open, onOpenChange, goal }: { open: boolean; onOpenChange: (o: boolean) => void; goal: Goal }) {
  const { data, create, update } = useApp()
  const existing = data?.contributions.find((c) => c.goalId === goal.id && c.scheduled)
  const [amount, setAmount] = useState('')
  const [frequency, setFrequency] = useState('monthly')
  const [nextDate, setNextDate] = useState(todayStr())
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setAmount(existing ? String(existing.amount) : '')
    setFrequency(existing?.frequency ?? 'monthly')
    setNextDate(existing?.nextDate ?? advance(todayStr(), 'weekly'))
     
  }, [open])

  async function save() {
    const amountNum = parseFloat(amount.replace(',', '.')) || 0
    if (amountNum <= 0) { toast.error('Ingresa el monto del aporte programado'); return }
    setSaving(true)
    try {
      if (existing) {
        await update('contributions', { id: existing.id, amount: amountNum, currency: goal.currency, frequency, nextDate, scheduled: true, date: existing.date, note: existing.note, goalId: goal.id })
        toast.success('Aporte programado actualizado')
      } else {
        await create('contributions', { goalId: goal.id, amount: amountNum, currency: goal.currency, frequency, nextDate, scheduled: true, date: todayStr(), note: '' })
        toast.success('Aporte programado creado: se registrará automáticamente')
      }
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al guardar')
    } finally { setSaving(false) }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Aporte programado · {goal.name}</DialogTitle>
          <DialogDescription>La app registrará aportes automáticamente en cada fecha.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="Monto por aporte"><Input value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ''))} inputMode="decimal" placeholder="0.00" /></Field>
          <Field label="Frecuencia">
            <Select value={frequency} onValueChange={setFrequency}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="weekly">Semanal</SelectItem>
                <SelectItem value="biweekly">Quincenal</SelectItem>
                <SelectItem value="monthly">Mensual</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Próximo aporte"><Input type="date" value={nextDate} onChange={(e) => setNextDate(e.target.value)} /></Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={save} disabled={saving} className="bg-primary">{saving && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}Guardar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* ---------- Deuda / préstamo ---------- */

export function DebtDialog({ open, onOpenChange, editing }: { open: boolean; onOpenChange: (o: boolean) => void; editing?: Debt | null }) {
  const { data, create, update } = useApp()
  const base = data?.settings.baseCurrency || 'PEN'
  const rates = (data?.rates ?? []) as Rate[]
  const [name, setName] = useState('')
  const [direction, setDirection] = useState<'owe' | 'lend'>('owe')
  const [counterparty, setCounterparty] = useState('')
  const [principal, setPrincipal] = useState('')
  const [interestRate, setInterestRate] = useState('0')
  const [currency, setCurrency] = useState(base)
  const [installments, setInstallments] = useState('1')
  const [startDate, setStartDate] = useState(todayStr())
  const [paymentDay, setPaymentDay] = useState('1')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setName(editing?.name ?? '')
    setDirection((editing?.direction ?? 'owe') as 'owe' | 'lend')
    setCounterparty(editing?.counterparty ?? '')
    setPrincipal(editing ? String(editing.principal) : '')
    setInterestRate(editing ? String(editing.interestRate) : '0')
    setCurrency(editing?.currency ?? base)
    setInstallments(editing ? String(editing.installments) : '1')
    setStartDate(editing?.startDate ?? todayStr())
    setPaymentDay(editing ? String(editing.paymentDay) : '1')
    setNote(editing?.note ?? '')
     
  }, [open, editing])

  const principalNum = parseFloat(principal.replace(',', '.')) || 0
  const interestNum = parseFloat(interestRate.replace(',', '.')) || 0
  const installmentsNum = Math.max(1, parseInt(installments) || 1)
  const estimate = principalNum > 0 ? (principalNum + principalNum * (interestNum / 100) * (installmentsNum / 12)) / installmentsNum : 0

  async function save() {
    if (!name.trim()) { toast.error('Ponle un nombre a la deuda o préstamo'); return }
    if (principalNum <= 0) { toast.error('El capital debe ser mayor a cero'); return }
    setSaving(true)
    try {
      const payload = {
        name: name.trim(), direction, counterparty: counterparty.trim(),
        principal: principalNum, interestRate: interestNum, currency,
        installments: installmentsNum, startDate, paymentDay: Math.min(28, Math.max(1, parseInt(paymentDay) || 1)), note,
      }
      if (editing) { await update('debts', { ...payload, id: editing.id }); toast.success('Registro actualizado') }
      else { await create('debts', payload); toast.success('Registro creado') }
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al guardar')
    } finally { setSaving(false) }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto scrollbar-thin sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{editing ? 'Editar' : 'Nueva'} deuda o préstamo</DialogTitle>
          <DialogDescription>Sin conocimiento contable: registra capital, cuotas, interés y día de pago.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
            {[['owe', 'Yo debo'], ['lend', 'Me deben']].map(([k, label]) => (
              <button key={k} type="button" onClick={() => setDirection(k as 'owe' | 'lend')} className={cn('rounded-lg py-2 text-sm font-medium', direction === k ? 'bg-card shadow-sm' : 'text-muted-foreground')}>
                {label}
              </button>
            ))}
          </div>
          <Field label="Nombre"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Préstamo auto, Financiamiento TV" /></Field>
          <Field label={direction === 'owe' ? '¿A quién le debo?' : '¿Quién me debe?'}>
            <Input value={counterparty} onChange={(e) => setCounterparty(e.target.value)} placeholder="Ej. Banco X, Carlos M." />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Capital"><Input value={principal} onChange={(e) => setPrincipal(e.target.value.replace(/[^\d.,]/g, ''))} inputMode="decimal" placeholder="0.00" /></Field>
            <Field label="Interés anual (%)"><Input value={interestRate} onChange={(e) => setInterestRate(e.target.value.replace(/[^\d.,]/g, ''))} inputMode="decimal" /></Field>
          </div>
          <Field label="Moneda"><CurrencyChips value={currency} onChange={setCurrency} rates={rates} base={base} /></Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Cuotas"><Input value={installments} onChange={(e) => setInstallments(e.target.value.replace(/\D/g, ''))} inputMode="numeric" /></Field>
            <Field label="Día de pago"><Input value={paymentDay} onChange={(e) => setPaymentDay(e.target.value.replace(/\D/g, ''))} inputMode="numeric" /></Field>
            <Field label="Inicio"><Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} /></Field>
          </div>
          {estimate > 0 && (
            <p className="rounded-lg bg-muted p-2 text-sm text-muted-foreground">Cuota estimada: <Money amount={estimate} currency={currency} className="font-semibold text-foreground" /> (capital + interés repartido en {installmentsNum} cuotas)</p>
          )}
          <Field label="Nota"><Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} className="resize-none" /></Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={save} disabled={saving} className="bg-primary">{saving && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}{editing ? 'Guardar' : 'Crear'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* ---------- Pago de deuda ---------- */

export function DebtPaymentDialog({ open, onOpenChange, debt, suggest }: { open: boolean; onOpenChange: (o: boolean) => void; debt: Debt; suggest?: number }) {
  const { data, create } = useApp()
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayStr())
  const [note, setNote] = useState('')
  const [registerTx, setRegisterTx] = useState(true)
  const [accountId, setAccountId] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    const paid = data?.debtPayments.filter((p) => p.debtId === debt.id).reduce((s, p) => s + p.amount, 0) ?? 0
    const remaining = Math.max(0, debt.principal - paid)
    const perInst = remaining / Math.max(1, debt.installments)
    setAmount(String(suggest ?? Math.min(remaining, perInst) > 0 ? Number((suggest ?? perInst).toFixed(2)) : remaining))
    setDate(todayStr())
    setNote('')
    setRegisterTx(true)
    setAccountId(data?.accounts[0]?.id ?? '')
     
  }, [open, debt, suggest])

  async function save() {
    const amountNum = parseFloat(amount.replace(',', '.')) || 0
    if (amountNum <= 0) { toast.error('Ingresa el monto pagado'); return }
    setSaving(true)
    try {
      await create('debtPayments', { debtId: debt.id, amount: amountNum, currency: debt.currency, date, note })
      if (registerTx && accountId) {
        await create('transactions', {
          kind: debt.direction === 'owe' ? 'expense' : 'income',
          amount: amountNum, currency: debt.currency, factor: 1,
          amountBase: debt.currency === (data?.settings.baseCurrency || 'PEN') ? amountNum : amountNum * (1 / (data?.rates.find((r) => r.code === debt.currency)?.rate || 1)),
          accountId, categoryId: null, date, note: note || debt.name, merchant: debt.name, source: 'deuda',
        })
      }
      toast.success('Pago registrado')
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al guardar')
    } finally { setSaving(false) }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Registrar pago · {debt.name}</DialogTitle>
          <DialogDescription>{debt.direction === 'owe' ? 'Anota cuánto pagaste de esta deuda.' : 'Anota cuánto te pagaron de este préstamo.'}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="Monto"><Input value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ''))} inputMode="decimal" placeholder="0.00" /></Field>
          <Field label="Fecha"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="Nota"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Opcional" /></Field>
          <label className="flex items-center justify-between rounded-lg border p-3">
            <span className="text-sm font-medium">Registrar también como movimiento</span>
            <Switch checked={registerTx} onCheckedChange={setRegisterTx} />
          </label>
          {registerTx && (
            <Field label="Cuenta" hint={debt.direction === 'owe' ? 'Se registrará un gasto (sale dinero de tu cuenta).' : 'Se registrará un ingreso (entra dinero a tu cuenta).'}>
              <Select value={accountId} onValueChange={setAccountId}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(data?.accounts ?? []).map((a) => <SelectItem key={a.id} value={a.id}>{a.name} ({a.currency})</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={save} disabled={saving} className="bg-primary">{saving && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}Registrar pago</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* ---------- Inversión ---------- */

export function InvestmentDialog({ open, onOpenChange, editing }: { open: boolean; onOpenChange: (o: boolean) => void; editing?: Investment | null }) {
  const { data, create, update } = useApp()
  const base = data?.settings.baseCurrency || 'PEN'
  const rates = (data?.rates ?? []) as Rate[]
  const [name, setName] = useState('')
  const [kind, setKind] = useState('acciones')
  const [quantity, setQuantity] = useState('1')
  const [buyPrice, setBuyPrice] = useState('')
  const [currentPrice, setCurrentPrice] = useState('')
  const [currency, setCurrency] = useState(base)
  const [date, setDate] = useState(todayStr())
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setName(editing?.name ?? '')
    setKind(editing?.kind ?? 'acciones')
    setQuantity(editing ? String(editing.quantity) : '1')
    setBuyPrice(editing ? String(editing.buyPrice) : '')
    setCurrentPrice(editing ? String(editing.currentPrice) : '')
    setCurrency(editing?.currency ?? base)
    setDate(editing?.date ?? todayStr())
    setNote(editing?.note ?? '')
     
  }, [open, editing])

  async function save() {
    if (!name.trim()) { toast.error('Ponle un nombre al activo'); return }
    setSaving(true)
    try {
      const payload = {
        name: name.trim(), kind,
        quantity: parseFloat(quantity.replace(',', '.')) || 0,
        buyPrice: parseFloat(buyPrice.replace(',', '.')) || 0,
        currentPrice: parseFloat(currentPrice.replace(',', '.')) || 0,
        currency, date, note,
      }
      if (editing) { await update('investments', { ...payload, id: editing.id }); toast.success('Inversión actualizada') }
      else { await create('investments', payload); toast.success('Inversión registrada') }
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al guardar')
    } finally { setSaving(false) }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto scrollbar-thin sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{editing ? 'Editar' : 'Nueva'} inversión</DialogTitle>
          <DialogDescription>Sigue tus activos y actualiza su precio: se integran al patrimonio neto.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="Nombre"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Apple, Bitcoin, Fondo Premium" /></Field>
          <Field label="Tipo de activo">
            <Select value={kind} onValueChange={setKind}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {Object.entries(DEBT_KIND_LABEL).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Cantidad"><Input value={quantity} onChange={(e) => setQuantity(e.target.value.replace(/[^\d.,]/g, ''))} inputMode="decimal" /></Field>
            <Field label="Precio compra"><Input value={buyPrice} onChange={(e) => setBuyPrice(e.target.value.replace(/[^\d.,]/g, ''))} inputMode="decimal" /></Field>
            <Field label="Precio actual"><Input value={currentPrice} onChange={(e) => setCurrentPrice(e.target.value.replace(/[^\d.,]/g, ''))} inputMode="decimal" /></Field>
          </div>
          <Field label="Moneda"><CurrencyChips value={currency} onChange={setCurrency} rates={rates} base={base} /></Field>
          <Field label="Fecha de compra"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="Nota"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Opcional" /></Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={save} disabled={saving} className="bg-primary">{saving && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}{editing ? 'Guardar' : 'Registrar'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* ---------- Presupuesto ---------- */

export function BudgetDialog({ open, onOpenChange, editing }: { open: boolean; onOpenChange: (o: boolean) => void; editing?: Budget | null }) {
  const { data, create, update } = useApp()
  const base = data?.settings.baseCurrency || 'PEN'
  const rates = (data?.rates ?? []) as Rate[]
  const [name, setName] = useState('')
  const [categoryId, setCategoryId] = useState('none')
  const [amount, setAmount] = useState('')
  const [currency, setCurrency] = useState(base)
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly' | 'yearly' | 'onetime'>('monthly')
  const [startDate, setStartDate] = useState(todayStr())
  const [saving, setSaving] = useState(false)
  const expenseCats = (data?.categories ?? []).filter((c) => c.kind === 'expense')

  useEffect(() => {
    if (!open) return
    setName(editing?.name ?? '')
    setCategoryId(editing?.categoryId ?? 'none')
    setAmount(editing ? String(editing.amount) : '')
    setCurrency(editing?.currency ?? base)
    setPeriod((editing?.period ?? 'monthly') as 'daily' | 'weekly' | 'monthly' | 'yearly' | 'onetime')
    setStartDate(editing?.startDate || todayStr())
     
  }, [open, editing])

  async function save() {
    const amountNum = parseFloat(amount.replace(',', '.')) || 0
    if (amountNum <= 0) { toast.error('El límite debe ser mayor a cero'); return }
    setSaving(true)
    try {
      const payload = { name: name.trim(), categoryId: categoryId === 'none' ? null : categoryId, amount: amountNum, currency, period, startDate: period === 'onetime' ? startDate : null }
      if (editing) { await update('budgets', { ...payload, id: editing.id }); toast.success('Presupuesto actualizado') }
      else { await create('budgets', payload); toast.success('Presupuesto creado') }
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al guardar')
    } finally { setSaving(false) }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{editing ? 'Editar' : 'Nuevo'} presupuesto</DialogTitle>
          <DialogDescription>Límites semanales, mensuales, anuales o por única vez con alertas visuales.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="Nombre (opcional)"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Comida fuera de casa" /></Field>
          <Field label="Categoría" hint="Déjala en General para limitar TODOS los gastos del periodo.">
            <Select value={categoryId} onValueChange={setCategoryId}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">General (todos los gastos)</SelectItem>
                {expenseCats.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Límite"><Input value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ''))} inputMode="decimal" placeholder="0.00" /></Field>
            <Field label="Moneda"><CurrencyChips value={currency} onChange={setCurrency} rates={rates} base={base} /></Field>
          </div>
          <Field label="Periodo">
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1">
              {[['daily', 'Diario'], ['weekly', 'Semanal'], ['monthly', 'Mensual'], ['yearly', 'Anual'], ['onetime', 'Por única vez']].map(([k, label]) => (
                <button key={k} type="button" onClick={() => setPeriod(k as 'daily' | 'weekly' | 'monthly' | 'yearly' | 'onetime')} className={cn('rounded-lg py-2 text-sm font-medium', period === k ? 'bg-card shadow-sm' : 'text-muted-foreground')}>
                  {label}
                </button>
              ))}
            </div>
          </Field>
          {period === 'onetime' && (
            <Field label="Desde cuándo contar" hint="El gasto se acumula desde esta fecha sin reinicio (ideal para un proyecto o viaje).">
              <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </Field>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={save} disabled={saving} className="bg-primary">{saving && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}{editing ? 'Guardar' : 'Crear'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* ---------- Pago planificado ---------- */

export function PlannedDialog({ open, onOpenChange, editing }: { open: boolean; onOpenChange: (o: boolean) => void; editing?: Planned | null }) {
  const { data, create, update } = useApp()
  const base = data?.settings.baseCurrency || 'PEN'
  const rates = (data?.rates ?? []) as Rate[]
  const [name, setName] = useState('')
  const [kind, setKind] = useState<'expense' | 'income'>('expense')
  const [amount, setAmount] = useState('')
  const [currency, setCurrency] = useState(base)
  const [accountId, setAccountId] = useState('')
  const [categoryId, setCategoryId] = useState<string | null>(null)
  const [frequency, setFrequency] = useState('monthly')
  const [nextDate, setNextDate] = useState(todayStr())
  const [remindDays, setRemindDays] = useState('3')
  const [autoRegister, setAutoRegister] = useState(false)
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setName(editing?.name ?? '')
    setKind((editing?.kind ?? 'expense') as 'expense' | 'income')
    setAmount(editing ? String(editing.amount) : '')
    setCurrency(editing?.currency ?? base)
    setAccountId(editing?.accountId ?? data?.accounts[0]?.id ?? '')
    setCategoryId(editing?.categoryId ?? null)
    setFrequency(editing?.frequency ?? 'monthly')
    setNextDate(editing?.nextDate ?? todayStr())
    setRemindDays(editing ? String(editing.remindDays) : '3')
    setAutoRegister(editing?.autoRegister ?? false)
    setNote(editing?.note ?? '')
     
  }, [open, editing])

  async function save() {
    if (!name.trim()) { toast.error('Ponle un nombre al pago planificado'); return }
    const amountNum = parseFloat(amount.replace(',', '.')) || 0
    if (amountNum <= 0) { toast.error('El monto debe ser mayor a cero'); return }
    if (!accountId) { toast.error('Selecciona una cuenta'); return }
    setSaving(true)
    try {
      const rate = currency === base ? 1 : 1 / (rates.find((r) => r.code === currency)?.rate || 1)
      const payload = {
        name: name.trim(), kind, amount: amountNum, currency, factor: rate,
        accountId, categoryId, frequency, nextDate,
        remindDays: parseInt(remindDays) || 3, autoRegister, note,
      }
      if (editing) { await update('planned', { ...payload, id: editing.id }); toast.success('Pago planificado actualizado') }
      else { await create('planned', payload); toast.success('Pago planificado creado') }
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al guardar')
    } finally { setSaving(false) }
  }

  const cats = (data?.categories ?? []).filter((c) => !c.parentId && c.kind === kind)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto scrollbar-thin sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{editing ? 'Editar' : 'Nuevo'} pago planificado</DialogTitle>
          <DialogDescription>Recordatorios automáticos antes del vencimiento, con opción de registro automático.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="Concepto"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Alquiler, Netflix, Sueldo" /></Field>
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
            {[['expense', 'Es un pago'], ['income', 'Es un ingreso']].map(([k, label]) => (
              <button key={k} type="button" onClick={() => setKind(k as 'expense' | 'income')} className={cn('rounded-lg py-2 text-sm font-medium', kind === k ? 'bg-card shadow-sm' : 'text-muted-foreground')}>
                {label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Monto"><Input value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ''))} inputMode="decimal" placeholder="0.00" /></Field>
            <Field label="Moneda"><CurrencyChips value={currency} onChange={setCurrency} rates={rates} base={base} /></Field>
          </div>
          <Field label="Cuenta">
            <Select value={accountId} onValueChange={setAccountId}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {(data?.accounts ?? []).map((a) => <SelectItem key={a.id} value={a.id}>{a.name} ({a.currency})</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Categoría (opcional)">
            <Select value={categoryId ?? 'none'} onValueChange={(v) => setCategoryId(v === 'none' ? null : v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Sin categoría</SelectItem>
                {cats.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Frecuencia">
              <Select value={frequency} onValueChange={setFrequency}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="weekly">Semanal</SelectItem>
                  <SelectItem value="biweekly">Quincenal</SelectItem>
                  <SelectItem value="monthly">Mensual</SelectItem>
                  <SelectItem value="quarterly">Trimestral</SelectItem>
                  <SelectItem value="yearly">Anual</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Próximo vencimiento"><Input type="date" value={nextDate} onChange={(e) => setNextDate(e.target.value)} /></Field>
          </div>
          <div className="grid grid-cols-2 gap-3 items-end">
            <Field label="Recordar (días antes)"><Input value={remindDays} onChange={(e) => setRemindDays(e.target.value.replace(/\D/g, ''))} inputMode="numeric" /></Field>
            <label className="flex items-center justify-between gap-2 rounded-lg border p-3">
              <span className="text-sm font-medium leading-tight">Registro automático</span>
              <Switch checked={autoRegister} onCheckedChange={setAutoRegister} />
            </label>
          </div>
          <Field label="Nota"><Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} className="resize-none" /></Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={save} disabled={saving} className="bg-primary">{saving && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}{editing ? 'Guardar' : 'Crear'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* ---------- Miembro del hogar ---------- */

export function MemberDialog({ open, onOpenChange, editing }: { open: boolean; onOpenChange: (o: boolean) => void; editing?: Member | null }) {
  const { create, update } = useApp()
  const [name, setName] = useState('')
  const [color, setColor] = useState('#14B8A6')
  const [role, setRole] = useState('miembro')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setName(editing?.name ?? '')
    setColor(editing?.color ?? '#14B8A6')
    setRole(editing?.role ?? 'miembro')
     
  }, [open, editing])

  async function save() {
    if (!name.trim()) { toast.error('Ponle un nombre al miembro'); return }
    setSaving(true)
    try {
      const payload = { name: name.trim(), color, role }
      if (editing) { await update('members', { ...payload, id: editing.id }); toast.success('Miembro actualizado') }
      else { await create('members', payload); toast.success('Miembro agregado') }
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al guardar')
    } finally { setSaving(false) }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{editing ? 'Editar' : 'Nuevo'} miembro del hogar</DialogTitle>
          <DialogDescription>Los miembros pueden aparecer como responsables de gastos compartidos.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="Nombre"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Ana, Beto" /></Field>
          <Field label="Color"><ColorPicker value={color} onChange={setColor} /></Field>
          <Field label="Rol">
            <Select value={role} onValueChange={setRole}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="admin">Administrador</SelectItem>
                <SelectItem value="miembro">Miembro</SelectItem>
              </SelectContent>
            </Select>
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={save} disabled={saving} className="bg-primary">{saving && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}Guardar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* ---------- Lista compartida ---------- */

export function SharedListDialog({ open, onOpenChange, editing }: { open: boolean; onOpenChange: (o: boolean) => void; editing?: SharedList | null }) {
  const { create, update } = useApp()
  const [name, setName] = useState('')
  const [kind, setKind] = useState('gastos')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setName(editing?.name ?? '')
    setKind(editing?.kind ?? 'gastos')
    setNote(editing?.note ?? '')
     
  }, [open, editing])

  async function save() {
    if (!name.trim()) { toast.error('Ponle un nombre a la lista'); return }
    setSaving(true)
    try {
      const payload = { name: name.trim(), kind, note }
      if (editing) { await update('sharedLists', { ...payload, id: editing.id }); toast.success('Lista actualizada') }
      else { await create('sharedLists', payload); toast.success('Lista creada') }
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al guardar')
    } finally { setSaving(false) }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{editing ? 'Editar' : 'Nueva'} lista compartida</DialogTitle>
          <DialogDescription>Listas de gastos o compras para gestionar en grupo.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="Nombre"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Mercado de la semana, Gastos de la casa" /></Field>
          <Field label="Tipo">
            <Select value={kind} onValueChange={setKind}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="gastos">Gastos compartidos</SelectItem>
                <SelectItem value="compras">Lista de compras</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Nota"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Opcional" /></Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={save} disabled={saving} className="bg-primary">{saving && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}Guardar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* ---------- Ítem compartido ---------- */

export function SharedItemDialog({ open, onOpenChange, list, editing }: { open: boolean; onOpenChange: (o: boolean) => void; list: SharedList; editing?: SharedItem | null }) {
  const { data, create, update } = useApp()
  const base = data?.settings.baseCurrency || 'PEN'
  const [name, setName] = useState('')
  const [amount, setAmount] = useState('')
  const [currency, setCurrency] = useState(base)
  const [paidById, setPaidById] = useState<string>('none')
  const [done, setDone] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setName(editing?.name ?? '')
    setAmount(editing ? String(editing.amount) : '')
    setCurrency(editing?.currency ?? base)
    setPaidById(editing?.paidById ?? 'none')
    setDone(editing?.done ?? false)
     
  }, [open, editing])

  async function save() {
    if (!name.trim()) { toast.error('Escribe el nombre del ítem'); return }
    setSaving(true)
    try {
      const payload = {
        listId: list.id, name: name.trim(),
        amount: parseFloat(amount.replace(',', '.')) || 0,
        currency, paidById: paidById === 'none' ? null : paidById, done, date: editing?.date ?? todayStr(),
      }
      if (editing) { await update('sharedItems', { ...payload, id: editing.id }); toast.success('Ítem actualizado') }
      else { await create('sharedItems', payload); toast.success('Ítem agregado') }
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al guardar')
    } finally { setSaving(false) }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{editing ? 'Editar ítem' : 'Nuevo ítem'} · {list.name}</DialogTitle>
          <DialogDescription>Agrega gastos o productos de la lista compartida.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="Nombre"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder={list.kind === 'compras' ? 'Ej. Arroz 5kg' : 'Ej. Cena del viernes'} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Monto"><Input value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ''))} inputMode="decimal" placeholder="0.00" /></Field>
            <Field label="Moneda"><CurrencyChips value={currency} onChange={setCurrency} rates={data?.rates ?? []} base={base} /></Field>
          </div>
          <Field label="Pagado por">
            <Select value={paidById} onValueChange={setPaidById}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Pendiente</SelectItem>
                {(data?.members ?? []).map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <label className="flex items-center justify-between rounded-lg border p-3">
            <span className="text-sm font-medium">Completado</span>
            <Switch checked={done} onCheckedChange={setDone} />
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={save} disabled={saving} className="bg-primary">{saving && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}Guardar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* ---------- Confirmación de eliminación genérica ---------- */

export function ConfirmDeleteDialog({ open, onOpenChange, title, description, onConfirm }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: string; onConfirm: () => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button variant="destructive" onClick={() => { onConfirm(); onOpenChange(false) }}>Eliminar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* ---------- Lista de compras ---------- */

export function ShoppingListDialog({ open, onOpenChange, editing }: { open: boolean; onOpenChange: (o: boolean) => void; editing?: ShoppingList | null }) {
  const { create, update } = useApp()
  const [name, setName] = useState('')
  const [note, setNote] = useState('')
  const [icon, setIcon] = useState('shoppingcart')
  const [color, setColor] = useState('#22C55E')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setName(editing?.name ?? '')
    setNote(editing?.note ?? '')
    setIcon(editing?.icon ?? 'shoppingcart')
    setColor(editing?.color ?? '#22C55E')
  }, [open, editing])

  async function save() {
    if (!name.trim()) { toast.error('Escribe el nombre de la lista'); return }
    setSaving(true)
    try {
      const payload = { name: name.trim(), note: note.trim(), icon, color, archived: editing?.archived ?? false }
      if (editing) { await update('shoppingLists', { ...payload, id: editing.id }); toast.success('Lista actualizada') }
      else { await create('shoppingLists', payload); toast.success('Lista creada') }
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al guardar')
    } finally { setSaving(false) }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{editing ? 'Editar lista' : 'Nueva lista de compras'}</DialogTitle>
          <DialogDescription>Planifica tus compras del súper, del hogar o de cualquier tienda.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="Nombre"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Compras de la semana" /></Field>
          <Field label="Nota (opcional)"><Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="Ej. Para el domingo de familia" /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Icono"><IconPicker value={icon} onChange={setIcon} /></Field>
            <Field label="Color"><ColorPicker value={color} onChange={setColor} /></Field>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={save} disabled={saving} className="bg-primary">{saving && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}Guardar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* ---------- Ítem de lista de compras ---------- */

export function ShoppingItemDialog({ open, onOpenChange, listId, editing }: { open: boolean; onOpenChange: (o: boolean) => void; listId: string; editing?: ShoppingItem | null }) {
  const { data, create, update } = useApp()
  const base = data?.settings.baseCurrency || 'PEN'
  const [name, setName] = useState('')
  const [qty, setQty] = useState('1')
  const [unitPrice, setUnitPrice] = useState('')
  const [currency, setCurrency] = useState(base)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setName(editing?.name ?? '')
    setQty(editing ? String(editing.qty) : '1')
    setUnitPrice(editing && editing.unitPrice > 0 ? String(editing.unitPrice) : '')
    setCurrency(editing?.currency ?? base)
  }, [open, editing])

  async function save() {
    if (!name.trim()) { toast.error('Escribe el nombre del producto'); return }
    setSaving(true)
    try {
      const payload = {
        listId, name: name.trim(),
        qty: parseFloat(qty.replace(',', '.')) || 1,
        unitPrice: parseFloat(unitPrice.replace(',', '.')) || 0,
        currency, done: editing?.done ?? false,
      }
      if (editing) { await update('shoppingItems', { ...payload, id: editing.id }) }
      else { await create('shoppingItems', payload) }
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al guardar')
    } finally { setSaving(false) }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{editing ? 'Editar producto' : 'Nuevo producto'}</DialogTitle>
          <DialogDescription>Agrega productos con cantidad y precio estimado.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="Producto"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Arroz 5 kg" /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Cantidad"><Input value={qty} onChange={(e) => setQty(e.target.value.replace(/[^\d.,]/g, ''))} inputMode="decimal" /></Field>
            <Field label="Precio unitario"><Input value={unitPrice} onChange={(e) => setUnitPrice(e.target.value.replace(/[^\d.,]/g, ''))} inputMode="decimal" placeholder="0.00" /></Field>
          </div>
          <Field label="Moneda"><CurrencyChips value={currency} onChange={setCurrency} rates={data?.rates ?? []} base={base} /></Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={save} disabled={saving} className="bg-primary">{saving && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}Guardar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* ---------- Tarjeta de fidelidad ---------- */

export function LoyaltyCardDialog({ open, onOpenChange, editing }: { open: boolean; onOpenChange: (o: boolean) => void; editing?: LoyaltyCard | null }) {
  const { create, update } = useApp()
  const [name, setName] = useState('')
  const [cardNumber, setCardNumber] = useState('')
  const [holder, setHolder] = useState('')
  const [note, setNote] = useState('')
  const [icon, setIcon] = useState('creditcard')
  const [color, setColor] = useState('#1565C0')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setName(editing?.name ?? '')
    setCardNumber(editing?.cardNumber ?? '')
    setHolder(editing?.holder ?? '')
    setNote(editing?.note ?? '')
    setIcon(editing?.icon ?? 'creditcard')
    setColor(editing?.color ?? '#1565C0')
  }, [open, editing])

  async function save() {
    if (!name.trim()) { toast.error('Ponle el nombre de la tienda o programa'); return }
    setSaving(true)
    try {
      const payload = { name: name.trim(), cardNumber: cardNumber.trim(), holder: holder.trim(), note: note.trim(), icon, color }
      if (editing) { await update('loyaltyCards', { ...payload, id: editing.id }); toast.success('Tarjeta actualizada') }
      else { await create('loyaltyCards', payload); toast.success('Tarjeta guardada') }
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al guardar')
    } finally { setSaving(false) }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{editing ? 'Editar' : 'Nueva'} tarjeta de fidelidad</DialogTitle>
          <DialogDescription>Guarda tus tarjetas de tiendas y programas de puntos en un solo lugar.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="Tienda o programa"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Metro, Wanawana, PLIN" /></Field>
          <Field label="Número de tarjeta"><Input value={cardNumber} onChange={(e) => setCardNumber(e.target.value)} placeholder="Ej. 4815 1623 8901" inputMode="numeric" /></Field>
          <Field label="Titular (opcional)"><Input value={holder} onChange={(e) => setHolder(e.target.value)} placeholder="Nombre en la tarjeta" /></Field>
          <Field label="Nota (opcional)"><Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="Puntos acumulados, condiciones, vencimiento de puntos…" /></Field>
          <Field label="Icono"><IconPicker value={icon} onChange={setIcon} /></Field>
          <Field label="Color"><ColorPicker value={color} onChange={setColor} /></Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={save} disabled={saving} className="bg-primary">{saving && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}{editing ? 'Guardar' : 'Crear'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* ---------- Garantía ---------- */

export function WarrantyDialog({ open, onOpenChange, editing }: { open: boolean; onOpenChange: (o: boolean) => void; editing?: Warranty | null }) {
  const { data, create, update } = useApp()
  const base = data?.settings.baseCurrency || 'PEN'
  const rates = (data?.rates ?? []) as Rate[]
  const [productName, setProductName] = useState('')
  const [store, setStore] = useState('')
  const [purchaseDate, setPurchaseDate] = useState(todayStr())
  const [durationMonths, setDurationMonths] = useState('12')
  const [price, setPrice] = useState('')
  const [currency, setCurrency] = useState(base)
  const [serial, setSerial] = useState('')
  const [note, setNote] = useState('')
  const [icon, setIcon] = useState('shield')
  const [color, setColor] = useState('#14B8A6')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setProductName(editing?.productName ?? '')
    setStore(editing?.store ?? '')
    setPurchaseDate(editing?.purchaseDate ?? todayStr())
    setDurationMonths(editing ? String(editing.durationMonths) : '12')
    setPrice(editing && editing.price > 0 ? String(editing.price) : '')
    setCurrency(editing?.currency ?? base)
    setSerial(editing?.serial ?? '')
    setNote(editing?.note ?? '')
    setIcon(editing?.icon ?? 'shield')
    setColor(editing?.color ?? '#14B8A6')
  }, [open, editing])

  async function save() {
    if (!productName.trim()) { toast.error('Ponle el nombre del producto'); return }
    const months = parseInt(durationMonths) || 0
    if (months <= 0) { toast.error('La duración debe ser de al menos 1 mes'); return }
    setSaving(true)
    try {
      const payload = {
        productName: productName.trim(), store: store.trim(), purchaseDate,
        durationMonths: months, price: parseFloat(price.replace(',', '.')) || 0, currency,
        serial: serial.trim(), note: note.trim(), icon, color,
      }
      if (editing) { await update('warranties', { ...payload, id: editing.id }); toast.success('Garantía actualizada') }
      else { await create('warranties', payload); toast.success('Garantía guardada') }
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al guardar')
    } finally { setSaving(false) }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{editing ? 'Editar' : 'Nueva'} garantía</DialogTitle>
          <DialogDescription>Registra tus compras con garantía y la app te avisará antes de que venza.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="Producto"><Input value={productName} onChange={(e) => setProductName(e.target.value)} placeholder="Ej. Lavadora LG 12 kg" /></Field>
          <Field label="Tienda (opcional)"><Input value={store} onChange={(e) => setStore(e.target.value)} placeholder="Ej. Curacao, Hiraoka" /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Fecha de compra"><Input type="date" value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} /></Field>
            <Field label="Duración (meses)"><Input value={durationMonths} onChange={(e) => setDurationMonths(e.target.value.replace(/[^\d]/g, ''))} inputMode="numeric" placeholder="12" /></Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Precio (opcional)"><Input value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d.,]/g, ''))} inputMode="decimal" placeholder="0.00" /></Field>
            <Field label="Moneda"><CurrencyChips value={currency} onChange={setCurrency} rates={rates} base={base} /></Field>
          </div>
          <Field label="Serie / factura (opcional)"><Input value={serial} onChange={(e) => setSerial(e.target.value)} placeholder="Número de serie o boleta" /></Field>
          <Field label="Nota (opcional)"><Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="Cobertura, teléfono del servicio técnico…" /></Field>
          <Field label="Icono"><IconPicker value={icon} onChange={setIcon} /></Field>
          <Field label="Color"><ColorPicker value={color} onChange={setColor} /></Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={save} disabled={saving} className="bg-primary">{saving && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}{editing ? 'Guardar' : 'Crear'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
