'use client'

// Pagos planificados y transacciones recurrentes con recordatorios.
import { useState } from 'react'
import { useApp } from '@/lib/store'
import { toast } from 'sonner'
import { daysBetween, fmtDate, FREQ_LABEL, todayStr, advance, type Planned } from '@/lib/finance'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { EmptyState, PageHeader, Money, DaysBadge, CategoryIcon } from '@/components/ui-bits'
import { PlannedDialog } from '@/components/entity-dialogs'
import { Plus, Pencil, Trash2, BellRing, Zap } from 'lucide-react'
import { cn } from '@/lib/utils'

export function PlannedView() {
  const { data, create, update, remove, openTx } = useApp()
  const today = todayStr()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<Planned | null>(null)
  const [deleting, setDeleting] = useState<Planned | null>(null)

  async function registerNow(p: Planned) {
    const base = data?.settings.baseCurrency || 'PEN'
    try {
      await create('transactions', {
        kind: p.kind, amount: p.amount, currency: p.currency, factor: p.factor,
        amountBase: p.currency === base ? p.amount : p.amount * p.factor,
        accountId: p.accountId, categoryId: p.categoryId, date: today,
        note: p.note, merchant: p.name, source: 'programado', plannedId: p.id,
      })
      await update('planned', { ...p, nextDate: advance(p.nextDate, p.frequency) })
      toast.success('Movimiento registrado y próxima fecha actualizada')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo registrar')
    }
  }

  async function toggleActive(p: Planned, active: boolean) {
    try {
      await update('planned', { ...p, active })
      toast.success(active ? 'Pago activado' : 'Pago pausado')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo actualizar')
    }
  }

  async function onDelete() {
    if (!deleting) return
    try {
      await remove('planned', deleting.id)
      toast.success('Pago planificado eliminado')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo eliminar')
    }
  }

  if (!data) return null

  const sorted = [...data.planned].sort((a, b) => a.nextDate.localeCompare(b.nextDate))

  return (
    <div className="space-y-4">
      <PageHeader
        title="Pagos planificados"
        subtitle="Recordatorios visuales antes del vencimiento y registro en un toque."
        actions={
          <Button onClick={() => { setEditing(null); setDialogOpen(true) }} className="gap-1.5 bg-primary">
            <Plus className="h-4 w-4" /> Nuevo pago planificado
          </Button>
        }
      />

      {sorted.length === 0 ? (
        <EmptyState
          title="Sin pagos planificados"
          hint="Programa alquileres, suscripciones o sueldos: la app te recordará antes de cada vencimiento."
          action={<Button onClick={() => setDialogOpen(true)} className="bg-primary">Programar el primero</Button>}
        />
      ) : (
        <div className="space-y-2">
          {sorted.map((p) => {
            const days = daysBetween(today, p.nextDate)
            const imminent = p.active && days <= p.remindDays
            const due = p.active && days < 0
            const cat = data.categories.find((c) => c.id === p.categoryId)
            return (
              <Card key={p.id} className={cn('py-0', due ? 'border-red-300 dark:border-red-800' : imminent ? 'border-amber-300 dark:border-amber-800' : '')}>
                <CardContent className="flex flex-wrap items-center gap-3 p-4 sm:flex-nowrap">
                  <CategoryIcon category={cat} size={40} />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 truncate font-semibold">
                      {p.name}
                      {due && <span className="rounded-full bg-red-100 px-2 py-0.5 text-[0.625rem] font-bold text-red-700 dark:bg-red-950 dark:text-red-300">VENCIDO</span>}
                      {imminent && !due && <BellRing className="h-4 w-4 text-amber-500" aria-label="Vence pronto" />}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {FREQ_LABEL[p.frequency]} · {fmtDate(p.nextDate)} · {data.accounts.find((a) => a.id === p.accountId)?.name}{p.autoRegister ? ' · registro automático' : ''}
                    </p>
                  </div>
                  <DaysBadge days={days} />
                  <span className={cn('tabular font-semibold', p.kind === 'income' ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400')}>
                    <Money amount={p.amount} currency={p.currency} signed={p.kind === 'income'} />
                  </span>
                  <div className="flex items-center gap-1">
                    <Button size="sm" variant="outline" className="gap-1" onClick={() => void registerNow(p)} title="Registrar ahora">
                      <Zap className="h-3.5 w-3.5" /> Registrar
                    </Button>
                    <Switch checked={p.active} onCheckedChange={(v) => void toggleActive(p, v)} aria-label="Activar o pausar" />
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => { setEditing(p); setDialogOpen(true) }} aria-label={`Editar ${p.name}`}>
                      <Pencil className="h-4 w-4 text-muted-foreground" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setDeleting(p)} aria-label={`Eliminar ${p.name}`}>
                      <Trash2 className="h-4 w-4 text-muted-foreground hover:text-destructive" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      <PlannedDialog open={dialogOpen} onOpenChange={setDialogOpen} editing={editing} />

      <AlertDialog open={!!deleting} onOpenChange={(o) => { if (!o) setDeleting(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar “{deleting?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>Los movimientos ya registrados no se afectan.</AlertDialogDescription>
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
