'use client'

// Metas de ahorro: pestañas Activo / Pausado / Alcanzado (como la app de
// referencia), barras de progreso, aportes y aportes programados.
import { useMemo, useState } from 'react'
import { useApp } from '@/lib/store'
import { toast } from 'sonner'
import { computeDerived, daysBetween, fmtDate, formatMoney, todayStr, type Rate, type Goal } from '@/lib/finance'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { EmptyState, PageHeader, Money, PctBar, CategoryIcon, MiniRing } from '@/components/ui-bits'
import { GoalDialog, ContributionDialog, ScheduledContributionDialog } from '@/components/entity-dialogs'
import { Icon } from '@/lib/icons'
import { Plus, Pencil, Trash2, Target, CalendarClock, ChevronDown, Clock, Pause, Play, Trophy } from 'lucide-react'
import { cn } from '@/lib/utils'

type GoalTab = 'active' | 'paused' | 'done'

/** Estado efectivo: una meta que llegó al 100% se considera alcanzada. */
function effectiveStatus(goal: Goal, pct: number): GoalTab {
  if (pct >= 100 || goal.status === 'done') return 'done'
  if (goal.status === 'paused') return 'paused'
  return 'active'
}

export function GoalsView() {
  const { data, remove, update } = useApp()
  const rates = (data?.rates ?? []) as Rate[]
  const base = data?.settings.baseCurrency || 'PEN'
  const today = todayStr()
  const derived = useMemo(() => (data ? computeDerived(data, today) : null), [data, today])

  const [tab, setTab] = useState<GoalTab>('active')
  const [goalDialog, setGoalDialog] = useState(false)
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null)
  const [contribFor, setContribFor] = useState<Goal | null>(null)
  const [editingContrib, setEditingContrib] = useState<{ id: string; amount: number; date: string; note: string } | null>(null)
  const [schedFor, setSchedFor] = useState<Goal | null>(null)
  const [deleting, setDeleting] = useState<Goal | null>(null)

  async function onDelete() {
    if (!deleting) return
    try {
      await remove('goals', deleting.id)
      toast.success('Meta eliminada')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo eliminar')
    }
  }

  async function setStatus(goal: Goal, status: string, msg: string) {
    try {
      await update('goals', { ...goal, status })
      toast.success(msg)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo actualizar')
    }
  }

  const cards = useMemo(() => {
    if (!data || !derived) return []
    return derived.goalsProgress.map(({ goal, saved, pct }) => ({ goal, saved, pct, status: effectiveStatus(goal, pct) }))
  }, [data, derived])

  const counts: Record<GoalTab, number> = {
    active: cards.filter((c) => c.status === 'active').length,
    paused: cards.filter((c) => c.status === 'paused').length,
    done: cards.filter((c) => c.status === 'done').length,
  }
  const visible = cards.filter((c) => c.status === tab)

  if (!data || !derived) return null

  return (
    <div className="space-y-4">
      <PageHeader
        title="Metas de ahorro"
        subtitle={`${data.goals.length} meta${data.goals.length === 1 ? '' : 's'} · ahorrado: ${formatMoney(derived.savingsBase, base, rates)}`}
        actions={
          <Button onClick={() => { setEditingGoal(null); setGoalDialog(true) }} className="gap-1.5 bg-primary">
            <Plus className="h-4 w-4" /> Nueva meta
          </Button>
        }
      />

      {/* Pestañas de estado: Activo · Pausado · Alcanzado */}
      <Tabs value={tab} onValueChange={(v) => setTab(v as GoalTab)}>
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="active" className="gap-1.5 text-sm">
            <Play className="h-3.5 w-3.5" /> Activo
            <span className="ml-1 rounded-full bg-muted px-1.5 text-xs font-semibold tabular-nums">{counts.active}</span>
          </TabsTrigger>
          <TabsTrigger value="paused" className="gap-1.5 text-sm">
            <Pause className="h-3.5 w-3.5" /> Pausado
            <span className="ml-1 rounded-full bg-muted px-1.5 text-xs font-semibold tabular-nums">{counts.paused}</span>
          </TabsTrigger>
          <TabsTrigger value="done" className="gap-1.5 text-sm">
            <Trophy className="h-3.5 w-3.5" /> Alcanzado
            <span className="ml-1 rounded-full bg-muted px-1.5 text-xs font-semibold tabular-nums">{counts.done}</span>
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {data.goals.length === 0 ? (
        <EmptyState
          title="Aún no tienes metas de ahorro"
          hint="Crea tu primera meta: un viaje, un fondo de emergencia o el regalo que quieres darte."
          action={<Button onClick={() => setGoalDialog(true)} className="bg-primary">Crear mi primera meta</Button>}
        />
      ) : visible.length === 0 ? (
        <EmptyState
          title={tab === 'active' ? 'No tienes metas activas' : tab === 'paused' ? 'No tienes metas pausadas' : 'Aún no alcanzas ninguna meta'}
          hint={tab === 'done'
            ? 'Cuando una meta llegue al 100% (o la marques como alcanzada) aparecerá aquí con su trofeo.'
            : tab === 'paused' ? 'Pausa una meta activa cuando necesites priorizar otras.' : 'Crea o reanuda una meta para seguir ahorrando.'}
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-[repeat(auto-fit,minmax(min(100%,22rem),1fr))] lg:grid-cols-[repeat(auto-fit,minmax(min(100%,24rem),1fr))]">
          {visible.map(({ goal, saved, pct, status }) => {
            const deadlineDays = goal.deadline ? daysBetween(today, goal.deadline) : null
            const contribs = data.contributions.filter((c) => c.goalId === goal.id && !c.scheduled)
            const scheduled = data.contributions.find((c) => c.goalId === goal.id && c.scheduled)
            const remaining = Math.max(0, goal.target - saved)
            return (
              <Card key={goal.id} className={cn('py-4', status === 'paused' && 'opacity-90')}>
                <CardContent className="space-y-3 px-4">
                  <div className="flex items-start gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-full" style={{ background: goal.color + '1F' }}>
                      <Icon name={goal.icon} className="h-5 w-5" style={{ color: goal.color }} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 truncate font-semibold">
                        {goal.name}
                        {status === 'done' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[0.625rem] font-bold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                            <Trophy className="h-3 w-3" /> Alcanzada
                          </span>
                        )}
                        {status === 'paused' && (
                          <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[0.625rem] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">Pausada</span>
                        )}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatMoney(saved, goal.currency, rates)} de {formatMoney(goal.target, goal.currency, rates)}
                        {goal.note ? ` · ${goal.note}` : ''}
                      </p>
                    </div>
                    <div className="flex gap-0.5">
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => { setEditingGoal(goal); setGoalDialog(true) }} aria-label={`Editar ${goal.name}`}>
                        <Pencil className="h-4 w-4 text-muted-foreground" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setDeleting(goal)} aria-label={`Eliminar ${goal.name}`}>
                        <Trash2 className="h-4 w-4 text-muted-foreground hover:text-destructive" />
                      </Button>
                    </div>
                  </div>

                  {/* R72 · Gráfica circular del avance: anillo del color de la meta
                      (dorado cuando ya está alcanzada), al lado derecho. */}
                  <div className="flex items-center gap-3">
                    <MiniRing pct={pct} color={status === 'done' ? '#F59E0B' : goal.color} />
                    <div className="min-w-0 flex-1">
                    <div className="mb-1 flex items-center justify-between text-sm">
                      <span className="font-semibold" style={{ color: goal.color }}>{Math.round(pct)}%</span>
                      {status !== 'done' && <span className="text-muted-foreground">Falta <Money amount={remaining} currency={goal.currency} /></span>}
                      {status === 'done' && <span className="font-medium text-amber-600 dark:text-amber-400">¡Meta cumplida!</span>}
                    </div>
                    <PctBar pct={pct} color={status === 'done' ? '#F59E0B' : goal.color} />
                    <div className="mt-1.5 flex items-center gap-3 text-xs text-muted-foreground">
                      {deadlineDays != null && (
                        <span className={cn('flex items-center gap-1', deadlineDays < 0 && status !== 'done' ? 'text-red-600' : '')}>
                          <Target className="h-3.5 w-3.5" /> {fmtDate(goal.deadline!)} ({deadlineDays < 0 ? 'vencida' : `${deadlineDays} días`})
                        </span>
                      )}
                      {scheduled && status !== 'done' && (
                        <span className="flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" /> Aporte programado: {formatMoney(scheduled.amount, scheduled.currency, rates)} ({scheduled.frequency === 'weekly' ? 'semanal' : scheduled.frequency === 'biweekly' ? 'quincenal' : 'mensual'})
                        </span>
                      )}
                      </div>
                    </div>
                  </div>

                  {status !== 'done' && (
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" onClick={() => { setEditingContrib(null); setContribFor(goal) }} className="gap-1 bg-primary">
                        <Plus className="h-3.5 w-3.5" /> Aportar
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setSchedFor(goal)} className="gap-1">
                        <CalendarClock className="h-3.5 w-3.5" /> Programar aportes
                      </Button>
                      {status === 'active' ? (
                        <Button size="sm" variant="ghost" className="gap-1" onClick={() => void setStatus(goal, 'paused', 'Meta pausada')} title="Pausar meta">
                          <Pause className="h-3.5 w-3.5" /> Pausar
                        </Button>
                      ) : (
                        <Button size="sm" variant="ghost" className="gap-1" onClick={() => void setStatus(goal, 'active', 'Meta reanudada')} title="Reanudar meta">
                          <Play className="h-3.5 w-3.5" /> Reanudar
                        </Button>
                      )}
                      <Button size="sm" variant="ghost" className="gap-1" onClick={() => void setStatus(goal, 'done', '¡Meta marcada como alcanzada!')} title="Marcar como alcanzada">
                        <Trophy className="h-3.5 w-3.5" /> Alcanzada
                      </Button>
                    </div>
                  )}
                  {status === 'done' && (
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" onClick={() => { setEditingContrib(null); setContribFor(goal) }} className="gap-1">
                        <Plus className="h-3.5 w-3.5" /> Aportar más
                      </Button>
                      <Button size="sm" variant="ghost" className="gap-1" onClick={() => void setStatus(goal, 'active', 'Meta reactivada')} title="Reactivar meta">
                        <Play className="h-3.5 w-3.5" /> Seguir ahorrando
                      </Button>
                    </div>
                  )}

                  {contribs.length > 0 && (
                    <Collapsible>
                      <CollapsibleTrigger className="flex w-full items-center justify-between rounded-lg bg-muted px-3 py-2 text-sm font-medium">
                        Ver aportes ({contribs.length})
                        <ChevronDown className="h-4 w-4" />
                      </CollapsibleTrigger>
                      <CollapsibleContent className="mt-2 space-y-1">
                        {contribs.slice(0, 12).map((c) => (
                          <div key={c.id} className="flex items-center gap-2 rounded-lg bg-muted/60 px-3 py-1.5 text-sm">
                            <CategoryIcon category={{ id: c.id, name: 'Aporte', kind: 'income', icon: 'piggybank', color: goal.color, parentId: null }} size={26} />
                            <span className="text-muted-foreground">{fmtDate(c.date)}</span>
                            <span className="font-semibold tabular ml-auto"><Money amount={c.amount} currency={c.currency} /></span>
                            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => { setEditingContrib({ id: c.id, amount: c.amount, date: c.date, note: c.note }); setContribFor(goal) }} aria-label="Editar aporte">
                              <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
                            </Button>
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

      <GoalDialog open={goalDialog} onOpenChange={setGoalDialog} editing={editingGoal} />
      {contribFor && (
        <ContributionDialog open onOpenChange={(o) => { if (!o) { setContribFor(null); setEditingContrib(null) } }} goal={contribFor} editing={editingContrib} />
      )}
      {schedFor && <ScheduledContributionDialog open onOpenChange={(o) => { if (!o) setSchedFor(null) }} goal={schedFor} />}

      <AlertDialog open={!!deleting} onOpenChange={(o) => { if (!o) setDeleting(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar la meta “{deleting?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>Se borrarán también sus aportes registrados. Esta acción no se puede deshacer.</AlertDialogDescription>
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
