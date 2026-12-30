'use client'

// Garantías: registra tus compras con garantía. La app calcula la fecha de
// vencimiento, muestra el tiempo restante y avisa antes de que expire.
import { useMemo, useState } from 'react'
import { useApp } from '@/lib/store'
import { toast } from 'sonner'
import { daysBetween, fmtDate, formatMoney, warrantyExpiry, warrantyStatus, todayStr, type Rate, type Warranty } from '@/lib/finance'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { EmptyState, PageHeader, Money, PctBar } from '@/components/ui-bits'
import { WarrantyDialog } from '@/components/entity-dialogs'
import { Icon } from '@/lib/icons'
import { Plus, Pencil, Trash2, ShieldCheck, ShieldAlert, ShieldX } from 'lucide-react'
import { cn } from '@/lib/utils'

type WTab = 'all' | 'vigente' | 'pronto' | 'vencida'

export function WarrantiesView() {
  const { data, remove } = useApp()
  const rates = (data?.rates ?? []) as Rate[]
  const base = data?.settings.baseCurrency || 'PEN'
  const today = todayStr()
  const [tab, setTab] = useState<WTab>('all')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<Warranty | null>(null)
  const [deleting, setDeleting] = useState<Warranty | null>(null)

  const rows = useMemo(() => {
    return (data?.warranties ?? []).map((w) => {
      const status = warrantyStatus(w.purchaseDate, w.durationMonths, today)
      const expiry = warrantyExpiry(w.purchaseDate, w.durationMonths)
      const totalDays = Math.max(1, daysBetween(w.purchaseDate, expiry))
      const elapsed = Math.min(totalDays, Math.max(0, daysBetween(w.purchaseDate, today)))
      return { w, status, expiry, left: daysBetween(today, expiry), pct: (elapsed / totalDays) * 100 }
    })
  }, [data, today])

  const counts: Record<'vigente' | 'pronto' | 'vencida', number> = {
    vigente: rows.filter((r) => r.status === 'vigente').length,
    pronto: rows.filter((r) => r.status === 'pronto').length,
    vencida: rows.filter((r) => r.status === 'vencida').length,
  }
  const visible = rows.filter((r) => tab === 'all' || r.status === tab)
  const totalValue = rows.reduce((s, r) => s + r.w.price, 0)

  async function onDelete() {
    if (!deleting) return
    try {
      await remove('warranties', deleting.id)
      toast.success('Garantía eliminada')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo eliminar')
    }
  }

  if (!data) return null

  const STATUS_BADGE = {
    vigente: { label: 'Vigente', cls: 'bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300', icon: ShieldCheck },
    pronto: { label: 'Por vencer', cls: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300', icon: ShieldAlert },
    vencida: { label: 'Vencida', cls: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300', icon: ShieldX },
  } as const

  return (
    <div className="space-y-4">
      <PageHeader
        title="Garantías"
        subtitle={`${rows.length} producto${rows.length === 1 ? '' : 's'} protegido${rows.length === 1 ? '' : 's'}${totalValue > 0 ? ` · ${formatMoney(totalValue, base, rates)} en compras` : ''}`}
        actions={
          <Button onClick={() => { setEditing(null); setDialogOpen(true) }} className="gap-1.5 bg-primary">
            <Plus className="h-4 w-4" /> Nueva garantía
          </Button>
        }
      />

      {rows.length > 0 && (
        <Tabs value={tab} onValueChange={(v) => setTab(v as WTab)}>
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="all" className="text-xs sm:text-sm">Todas <span className="ml-1 rounded-full bg-muted px-1.5 text-xs tabular-nums">{rows.length}</span></TabsTrigger>
            <TabsTrigger value="vigente" className="text-xs sm:text-sm">Vigentes <span className="ml-1 rounded-full bg-muted px-1.5 text-xs tabular-nums">{counts.vigente}</span></TabsTrigger>
            <TabsTrigger value="pronto" className="text-xs sm:text-sm">Por vencer <span className="ml-1 rounded-full bg-muted px-1.5 text-xs tabular-nums">{counts.pronto}</span></TabsTrigger>
            <TabsTrigger value="vencida" className="text-xs sm:text-sm">Vencidas <span className="ml-1 rounded-full bg-muted px-1.5 text-xs tabular-nums">{counts.vencida}</span></TabsTrigger>
          </TabsList>
        </Tabs>
      )}

      {rows.length === 0 ? (
        <EmptyState
          title="Guarda tus garantías en un solo lugar"
          hint="Gestiona aquí todas tus garantías: electrodomésticos, tecnología, muebles. Toca el botón para añadir la primera y te avisaremos antes de que venza."
          action={<Button onClick={() => setDialogOpen(true)} className="gap-1.5 bg-primary"><Plus className="h-4 w-4" /> Añadir la primera</Button>}
        />
      ) : visible.length === 0 ? (
        <EmptyState
          title={tab === 'vigente' ? 'Sin garantías vigentes' : tab === 'pronto' ? 'Nada por vencer en 30 días' : 'Sin garantías vencidas'}
          hint={tab === 'all' ? 'Añade una garantía para verla aquí.' : 'Cambia de pestaña para ver las demás garantías.'}
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-[repeat(auto-fit,minmax(min(100%,22rem),1fr))] lg:grid-cols-[repeat(auto-fit,minmax(min(100%,24rem),1fr))]">
          {visible.map(({ w, status, expiry, left, pct }) => {
            const badge = STATUS_BADGE[status]
            const BadgeIcon = badge.icon
            return (
              <Card key={w.id} className={cn('py-4', status === 'pronto' && 'border-amber-300 dark:border-amber-800', status === 'vencida' && 'opacity-85')}>
                <CardContent className="space-y-2.5 px-4">
                  <div className="flex items-start gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full" style={{ background: w.color + '1F' }}>
                      <Icon name={w.icon} className="h-5 w-5" style={{ color: w.color }} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold leading-tight">{w.productName}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {w.store || 'Sin tienda'} · {fmtDate(w.purchaseDate)}
                        {w.price > 0 && <> · <Money amount={w.price} currency={w.currency} /></>}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-0.5">
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => { setEditing(w); setDialogOpen(true) }} aria-label={`Editar garantía de ${w.productName}`}>
                        <Pencil className="h-4 w-4 text-muted-foreground" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setDeleting(w)} aria-label={`Eliminar garantía de ${w.productName}`}>
                        <Trash2 className="h-4 w-4 text-muted-foreground hover:text-destructive" />
                      </Button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.6875rem] font-bold', badge.cls)}>
                      <BadgeIcon className="h-3 w-3" /> {badge.label}
                    </span>
                    <span className={cn('font-medium', status === 'vencida' ? 'text-muted-foreground' : left <= 30 ? 'text-amber-600 dark:text-amber-400' : 'text-muted-foreground')}>
                      {status === 'vencida' ? `Venció el ${fmtDate(expiry)}` : left === 0 ? 'Vence hoy' : left === 1 ? 'Vence mañana' : `${left} días de garantía`}
                    </span>
                  </div>
                  <PctBar pct={pct} color={status === 'vencida' ? '#EF4444' : status === 'pronto' ? '#F59E0B' : '#10B981'} />
                  <p className="text-[0.6875rem] text-muted-foreground">
                    Vence el {fmtDate(expiry)} · {w.durationMonths} mes{w.durationMonths === 1 ? '' : 'es'} de cobertura
                    {w.serial ? ` · Serie: ${w.serial}` : ''}
                  </p>
                  {w.note && <p className="rounded-lg bg-muted px-3 py-2 text-xs leading-relaxed text-muted-foreground whitespace-pre-line">{w.note}</p>}
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      <WarrantyDialog open={dialogOpen} onOpenChange={setDialogOpen} editing={editing} />

      <AlertDialog open={!!deleting} onOpenChange={(o) => { if (!o) setDeleting(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar la garantía de “{deleting?.productName}”?</AlertDialogTitle>
            <AlertDialogDescription>Solo se borra el registro; tus movimientos no se afectan. Esta acción no se puede deshacer.</AlertDialogDescription>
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
