'use client'

// Presupuestos y límites: diario, semanal, mensual, anual y por única vez con alertas visuales.
import { useMemo, useState } from 'react'
import { useApp } from '@/lib/store'
import { toast } from 'sonner'
import { budgetSpentBase, formatMoney, BUDGET_PERIOD_LABEL, monthKey, todayStr, startOfWeek, addDays, daysBetween, fmtDate, type Rate, type Budget } from '@/lib/finance'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { EmptyState, PageHeader, Money, PctBar, MiniRing } from '@/components/ui-bits'
import { BudgetDialog } from '@/components/entity-dialogs'
import { CategoryIcon } from '@/components/ui-bits'
import { Plus, Pencil, Trash2, AlertTriangle, CheckCircle2 } from 'lucide-react'
import { cn } from '@/lib/utils'

export function BudgetsView() {
  const { data, remove } = useApp()
  const rates = (data?.rates ?? []) as Rate[]
  const base = data?.settings.baseCurrency || 'PEN'
  const today = todayStr()
  const [tab, setTab] = useState<'all' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'onetime'>('all')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<Budget | null>(null)
  const [deleting, setDeleting] = useState<Budget | null>(null)

  const status = useMemo(() => {
    if (!data) return []
    return data.budgets.map((b) => ({ b, ...budgetSpentBase(b as Budget, data.transactions, rates, base, today) }))
  }, [data, rates, base, today])

  const list = status.filter((s) => tab === 'all' || s.b.period === tab)

  const periodRemaining = (b: Budget): { label: string; days: number } => {
    if (b.period === 'daily') return { label: 'hoy', days: 1 }
    if (b.period === 'weekly') {
      const start = startOfWeek(today)
      const end = addDays(start, 6)
      return { label: `semana ${fmtDate(start)} – ${fmtDate(end)}`, days: 7 - ((new Date(...(today.split('-').map(Number) as [number, number, number])).getDay() + 6) % 7) }
    }
    if (b.period === 'yearly') {
      const [y] = today.split('-').map(Number)
      const yearEnd = `${y}-12-31`
      const days = daysBetween(today, yearEnd) + 1
      return { label: `año ${y} (hasta el 31 dic)`, days }
    }
    if (b.period === 'onetime') {
      const from = b.startDate || '0000-01-01'
      const used = Math.max(1, daysBetween(from, today) + 1)
      return { label: `desde ${fmtDate(from)} · sin reinicio`, days: used }
    }
    const [y, m] = today.split('-').map(Number)
    const daysInMonth = new Date(y, m, 0).getDate()
    return { label: monthKey(today), days: daysInMonth - Number(today.split('-')[2]) + 1 }
  }

  async function onDelete() {
    if (!deleting) return
    try {
      await remove('budgets', deleting.id)
      toast.success('Presupuesto eliminado')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo eliminar')
    }
  }

  if (!data) return null

  return (
    <div className="space-y-4">
      <PageHeader
        title="Presupuestos y límites"
        subtitle="Alertas al acercarte al tope, sin sorpresas a fin de mes."
        actions={
          <Button onClick={() => { setEditing(null); setDialogOpen(true) }} className="gap-1.5 bg-primary">
            <Plus className="h-4 w-4" /> Nuevo presupuesto
          </Button>
        }
      />

      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <TabsList className="flex h-auto flex-wrap justify-start gap-1">
          <TabsTrigger value="all">Todos</TabsTrigger>
          <TabsTrigger value="daily">Diarios</TabsTrigger>
          <TabsTrigger value="weekly">Semanales</TabsTrigger>
          <TabsTrigger value="monthly">Mensuales</TabsTrigger>
          <TabsTrigger value="yearly">Anuales</TabsTrigger>
          <TabsTrigger value="onetime">Por única vez</TabsTrigger>
        </TabsList>
      </Tabs>

      {list.length === 0 ? (
        <EmptyState
          title="Sin presupuestos en esta vista"
          hint="Crea límites por categoría o generales: la app te avisará cuando te acerques al tope."
          action={<Button onClick={() => setDialogOpen(true)} className="bg-primary">Crear presupuesto</Button>}
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-[repeat(auto-fit,minmax(min(100%,22rem),1fr))] lg:grid-cols-[repeat(auto-fit,minmax(min(100%,24rem),1fr))]">
          {list.map(({ b, spent }) => {
            const pct = b.amount > 0 ? (spent / b.amount) * 100 : 0
            const cat = data.categories.find((c) => c.id === b.categoryId)
            const critical = pct >= 80
            const over = pct > 100
            const { label, days } = periodRemaining(b)
            const dailyAllowance = Math.max(0, (b.amount - spent)) / Math.max(1, days)
            return (
              <Card key={b.id} className={cn('py-4', critical && !over && 'bg-amber-50/60 dark:bg-amber-950/30', over && 'bg-red-50/60 dark:bg-red-950/30')}>
                <CardContent className="space-y-2.5 px-4">
                  <div className="flex items-center gap-3">
                    <CategoryIcon category={cat} size={40} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{b.name || cat?.name || 'Presupuesto general'}</p>
                      <p className="text-xs text-muted-foreground">{BUDGET_PERIOD_LABEL[b.period]} · {cat ? cat.name : 'Todos los gastos'} · {b.currency}</p>
                    </div>
                    {/* R72 · Gráfica circular a la derecha: el avance del presupuesto. */}
                    <MiniRing pct={pct} />
                    <div className="flex gap-0.5">
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => { setEditing(b); setDialogOpen(true) }} aria-label="Editar presupuesto">
                        <Pencil className="h-4 w-4 text-muted-foreground" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setDeleting(b)} aria-label="Eliminar presupuesto">
                        <Trash2 className="h-4 w-4 text-muted-foreground hover:text-destructive" />
                      </Button>
                    </div>
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between text-sm">
                      <span className="font-semibold tabular">
                        <Money amount={spent} currency={b.currency} /> <span className="text-xs font-normal text-muted-foreground">de</span> <Money amount={b.amount} currency={b.currency} />
                      </span>
                      <span className={cn('flex items-center gap-1 text-xs font-semibold', over ? 'text-red-600' : critical ? 'text-amber-600' : 'text-green-600')}>
                        {over ? <AlertTriangle className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                        {Math.round(pct)}%
                      </span>
                    </div>
                    <PctBar pct={pct} />
                    <div className="mt-1.5 flex items-center justify-between text-xs text-muted-foreground">
                      <span>{over ? 'Presupuesto superado' : `Queda ${formatMoney(b.amount - spent, b.currency, rates)} · ${label}`}</span>
                      {!over && <span>≈ {formatMoney(dailyAllowance, b.currency, rates)}/día</span>}
                    </div>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      <BudgetDialog open={dialogOpen} onOpenChange={setDialogOpen} editing={editing} />

      <AlertDialog open={!!deleting} onOpenChange={(o) => { if (!o) setDeleting(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar este presupuesto?</AlertDialogTitle>
            <AlertDialogDescription>Los movimientos no se afectan; solo desaparece el límite.</AlertDialogDescription>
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
