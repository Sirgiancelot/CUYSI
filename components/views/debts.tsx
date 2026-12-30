'use client'

// Deudas y préstamos: capital, cuotas, intereses, día de pago y saldo restante.
import { useMemo, useState } from 'react'
import { useApp } from '@/lib/store'
import { toast } from 'sonner'
import { computeDerived, fmtDate, formatMoney, addMonths, todayStr, type Rate, type Debt, type DebtPayment } from '@/lib/finance'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { EmptyState, PageHeader, Money, PctBar } from '@/components/ui-bits'
import { DebtDialog, DebtPaymentDialog } from '@/components/entity-dialogs'
import { Plus, Pencil, Trash2, Banknote, ChevronDown, HandCoins, CheckCircle2, RotateCcw } from 'lucide-react'
import { cn } from '@/lib/utils'

export function DebtsView() {
  const { data, remove, update } = useApp()
  const rates = (data?.rates ?? []) as Rate[]
  const base = data?.settings.baseCurrency || 'PEN'
  const today = todayStr()
  const derived = useMemo(() => (data ? computeDerived(data, today) : null), [data, today])
  const [tab, setTab] = useState<'owe' | 'lend'>('owe')
  const [statusTab, setStatusTab] = useState<'active' | 'closed'>('active')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<Debt | null>(null)
  const [payFor, setPayFor] = useState<Debt | null>(null)
  const [paySuggest, setPaySuggest] = useState<number | undefined>(undefined)
  const [deleting, setDeleting] = useState<Debt | null>(null)

  async function onDelete() {
    if (!deleting) return
    try {
      await remove('debts', deleting.id)
      toast.success('Registro eliminado')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo eliminar')
    }
  }

  async function safeToggle(d: Debt, closed: boolean) {
    try {
      await update('debts', { id: d.id, closed })
      toast.success(closed ? 'Deuda marcada como cerrada' : 'Deuda reabierta')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo actualizar')
    }
  }

  if (!data || !derived) return null

  const allByDir = data.debts.filter((d) => d.direction === tab)
  const list = allByDir.filter((d) => (statusTab === 'active' ? !d.closed : d.closed))
  const closedCount = allByDir.filter((d) => d.closed).length
  const nextPaymentDate = (d: Debt) => {
    const [y, m] = today.split('-').map(Number)
    let candidate = `${y}-${String(m).padStart(2, '0')}-${String(Math.min(28, d.paymentDay)).padStart(2, '0')}`
    if (candidate < today) candidate = addMonths(candidate, 1)
    return candidate
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Deudas y préstamos"
        subtitle={`Por pagar: ${formatMoney(derived.debtsOwedBase, base, rates)} · Por cobrar: ${formatMoney(derived.debtsLendBase, base, rates)}`}
        actions={
          <Button onClick={() => { setEditing(null); setDialogOpen(true) }} className="gap-1.5 bg-primary">
            <Plus className="h-4 w-4" /> Nuevo registro
          </Button>
        }
      />

      <Tabs value={tab} onValueChange={(v) => setTab(v as 'owe' | 'lend')}>
        <TabsList>
          <TabsTrigger value="owe">Yo debo ({data.debts.filter((d) => d.direction === 'owe' && !d.closed).length})</TabsTrigger>
          <TabsTrigger value="lend">Me deben ({data.debts.filter((d) => d.direction === 'lend' && !d.closed).length})</TabsTrigger>
        </TabsList>
      </Tabs>

      <Tabs value={statusTab} onValueChange={(v) => setStatusTab(v as 'active' | 'closed')}>
        <TabsList>
          <TabsTrigger value="active">Activo ({allByDir.length - closedCount})</TabsTrigger>
          <TabsTrigger value="closed">Cerrado ({closedCount})</TabsTrigger>
        </TabsList>
      </Tabs>

      {list.length === 0 ? (
        <EmptyState
          title={tab === 'owe' ? 'No tienes deudas registradas' : 'No tienes préstamos registrados'}
          hint={tab === 'owe' ? 'Registra deudas con capital, cuotas e intereses, sin términos contables.' : 'Registra dinero que prestaste y lleva el control de los pagos recibidos.'}
          action={<Button onClick={() => setDialogOpen(true)} className="bg-primary">Crear registro</Button>}
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-[repeat(auto-fit,minmax(min(100%,22rem),1fr))] lg:grid-cols-[repeat(auto-fit,minmax(min(100%,24rem),1fr))]">
          {list.map((d) => {
            const paid = data.debtPayments.filter((p) => p.debtId === d.id).reduce((s, p) => s + p.amount, 0)
            const remaining = Math.max(0, d.principal - paid)
            const pct = d.principal > 0 ? (paid / d.principal) * 100 : 0
            const installmentsPaid = Math.min(d.installments, Math.round((paid / Math.max(1, d.principal / d.installments))))
            const next = nextPaymentDate(d)
            return (
              <Card key={d.id} className="py-4">
                <CardContent className="space-y-3 px-4">
                  <div className="flex items-start gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-full bg-red-100 dark:bg-red-950">
                      <Banknote className="h-5 w-5 text-red-600 dark:text-red-400" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 truncate font-semibold">
                        {d.name}
                        {d.closed && <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[0.625rem] font-semibold uppercase tracking-wide text-muted-foreground">Cerrada</span>}
                        {!d.closed && remaining === 0 && d.principal > 0 && <span className="shrink-0 rounded-full bg-green-100 px-2 py-0.5 text-[0.625rem] font-semibold text-green-700 dark:bg-green-950 dark:text-green-300">Pagada</span>}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {d.direction === 'owe' ? 'Acreedor' : 'Deudor'}: {d.counterparty || '—'} · {d.currency} · Interés {d.interestRate}%
                      </p>
                    </div>
                    <div className="flex gap-0.5">
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => { setEditing(d); setDialogOpen(true) }} aria-label={`Editar ${d.name}`}>
                        <Pencil className="h-4 w-4 text-muted-foreground" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setDeleting(d)} aria-label={`Eliminar ${d.name}`}>
                        <Trash2 className="h-4 w-4 text-muted-foreground hover:text-destructive" />
                      </Button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-lg bg-muted p-3 text-center text-sm">
                    <div>
                      <p className="text-xs text-muted-foreground">Capital</p>
                      <p className="font-semibold tabular">{formatMoney(d.principal, d.currency, rates)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Saldo restante</p>
                      <p className="font-semibold tabular text-red-600 dark:text-red-400">{formatMoney(remaining, d.currency, rates)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Cuotas</p>
                      <p className="font-semibold tabular">{installmentsPaid}/{d.installments}</p>
                    </div>
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between text-xs text-muted-foreground">
                      <span>Pagado {formatMoney(paid, d.currency, rates)} ({Math.round(pct)}%)</span>
                      <span>Próx. pago: {fmtDate(next)} (día {d.paymentDay})</span>
                    </div>
                    <PctBar pct={pct} color="#10B981" />
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {!d.closed ? (
                      <>
                        <Button size="sm" onClick={() => { setPaySuggest(undefined); setPayFor(d) }} className="gap-1 bg-primary">
                          <HandCoins className="h-3.5 w-3.5" /> Registrar pago
                        </Button>
                        {remaining > 0 && d.installments > 1 && (
                          <Button size="sm" variant="outline" onClick={() => { setPaySuggest(Number((remaining / Math.max(1, d.installments - installmentsPaid)).toFixed(2))); setPayFor(d) }}>
                            Pagar 1 cuota
                          </Button>
                        )}
                        <Button size="sm" variant="ghost" className="gap-1 text-muted-foreground" onClick={() => void safeToggle(d, true)}>
                          <CheckCircle2 className="h-3.5 w-3.5" /> Marcar como cerrada
                        </Button>
                      </>
                    ) : (
                      <Button size="sm" variant="outline" className="gap-1" onClick={() => void safeToggle(d, false)}>
                        <RotateCcw className="h-3.5 w-3.5" /> Reabrir
                      </Button>
                    )}
                  </div>

                  {data.debtPayments.filter((p) => p.debtId === d.id).length > 0 && (
                    <Collapsible>
                      <CollapsibleTrigger className="flex w-full items-center justify-between rounded-lg bg-muted px-3 py-2 text-sm font-medium">
                        Ver pagos ({data.debtPayments.filter((p) => p.debtId === d.id).length})
                        <ChevronDown className="h-4 w-4" />
                      </CollapsibleTrigger>
                      <CollapsibleContent className="mt-2 space-y-1">
                        {data.debtPayments.filter((p) => p.debtId === d.id).slice(0, 12).map((p: DebtPayment) => (
                          <div key={p.id} className="flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm">
                            <span className="text-muted-foreground">{fmtDate(p.date)}</span>
                            {p.note && <span className="truncate text-muted-foreground">· {p.note}</span>}
                            <span className="font-semibold tabular ml-auto text-green-600 dark:text-green-400">−<Money amount={p.amount} currency={p.currency} /></span>
                          </div>
                        ))}
                      </CollapsibleContent>
                    </Collapsible>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      <DebtDialog open={dialogOpen} onOpenChange={setDialogOpen} editing={editing} />
      {payFor && <DebtPaymentDialog open onOpenChange={(o) => { if (!o) setPayFor(null) }} debt={payFor} suggest={paySuggest} />}

      <AlertDialog open={!!deleting} onOpenChange={(o) => { if (!o) setDeleting(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar “{deleting?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>Se borrarán también los pagos registrados. Esta acción no se puede deshacer.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={onDelete} className="bg-destructive text-white hover:bg-destructive/90">Eliminar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
