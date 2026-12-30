'use client'

// Inversiones: activos integrados al patrimonio neto del hogar.
import { useMemo, useState } from 'react'
import { useApp } from '@/lib/store'
import { toast } from 'sonner'
import { computeDerived, formatMoney, DEBT_KIND_LABEL, type Rate, type Investment } from '@/lib/finance'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { PageHeader, Money } from '@/components/ui-bits'
import { InvestmentDialog } from '@/components/entity-dialogs'
import { Icon } from '@/lib/icons'
import { cn } from '@/lib/utils'
import { Plus, Pencil, Trash2, TrendingUp, TrendingDown, ArrowLeft, ArrowRight, Landmark, ArrowRightLeft, ChartLine } from 'lucide-react'

const KIND_ICON: Record<string, string> = {
  acciones: 'trendingup', cripto: 'bitcoin', fondo: 'piggybank', bono: 'banknote',
  metal: 'coins', inmueble: 'home', otro: 'package',
}

// Introducción tipo onboarding (4 pasos con puntos, como la app de referencia)
const INTRO_SLIDES = [
  {
    icon: Landmark,
    color: '#0284C7',
    title: 'Crea tus cuentas de inversión en Mi Billetera',
    desc: 'Registra tus cuentas de corretaje igual que tus otras cuentas y mueve dinero entre ellas con transferencias.',
  },
  {
    icon: ArrowRightLeft,
    color: '#8B5CF6',
    title: 'Mueve dinero entre cuentas y corretaje',
    desc: 'Las transferencias entre tu cuenta corriente y tu broker quedan registradas sin tocar tu balance real.',
  },
  {
    icon: TrendingUp,
    color: '#10B981',
    title: 'Registra tus activos',
    desc: 'Acciones, ETF, criptomonedas, fondos, bonos, metales o inmuebles: todo en un solo lugar.',
  },
  {
    icon: ChartLine,
    color: '#F59E0B',
    title: 'Todo se suma a tu patrimonio',
    desc: 'El valor de tus inversiones se integra automáticamente al patrimonio neto del hogar con su ganancia o pérdida.',
  },
]

function InvestmentsIntro({ onCreate }: { onCreate: () => void }) {
  const [slide, setSlide] = useState(0)
  const s = INTRO_SLIDES[slide]
  return (
    <div className="flex flex-col items-center gap-5 rounded-xl border border-dashed py-10 px-6 text-center">
      <div className="flex h-24 w-24 items-center justify-center rounded-full" style={{ background: s.color + '1A' }}>
        <s.icon className="h-11 w-11" style={{ color: s.color }} aria-hidden />
      </div>
      <div className="max-w-sm">
        <p className="text-lg font-bold">{s.title}</p>
        <p className="mt-1.5 text-sm text-muted-foreground">{s.desc}</p>
      </div>
      <div className="flex items-center gap-2" role="tablist" aria-label="Pasos de introducción">
        {INTRO_SLIDES.map((_, i) => (
          <button
            key={i}
            role="tab"
            aria-selected={i === slide}
            aria-label={`Paso ${i + 1}`}
            onClick={() => setSlide(i)}
            className={cn('h-2 rounded-full transition-all', i === slide ? 'w-6 bg-primary' : 'w-2 bg-muted-foreground/30 hover:bg-muted-foreground/50')}
          />
        ))}
      </div>
      <div className="flex items-center gap-2">
        <Button variant="outline" size="icon" className="h-9 w-9" onClick={() => setSlide((v) => Math.max(0, v - 1))} disabled={slide === 0} aria-label="Paso anterior">
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <Button onClick={onCreate} className="gap-1.5 bg-primary">
          <Plus className="h-4 w-4" /> Crear nueva inversión
        </Button>
        <Button variant="outline" size="icon" className="h-9 w-9" onClick={() => setSlide((v) => Math.min(INTRO_SLIDES.length - 1, v + 1))} disabled={slide === INTRO_SLIDES.length - 1} aria-label="Paso siguiente">
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  )
}

export function InvestmentsView() {
  const { data, remove } = useApp()
  const rates = (data?.rates ?? []) as Rate[]
  const base = data?.settings.baseCurrency || 'PEN'
  const derived = useMemo(() => (data ? computeDerived(data) : null), [data])
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<Investment | null>(null)
  const [deleting, setDeleting] = useState<Investment | null>(null)

  async function onDelete() {
    if (!deleting) return
    try {
      await remove('investments', deleting.id)
      toast.success('Inversión eliminada')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo eliminar')
    }
  }

  if (!data || !derived) return null

  const pl = derived.investmentsValueBase - derived.investmentsCostBase
  const plPct = derived.investmentsCostBase > 0 ? (pl / derived.investmentsCostBase) * 100 : 0

  return (
    <div className="space-y-4">
      <PageHeader
        title="Inversiones"
        subtitle="Los activos se suman automáticamente al patrimonio neto del hogar."
        actions={
          <Button onClick={() => { setEditing(null); setDialogOpen(true) }} className="gap-1.5 bg-primary">
            <Plus className="h-4 w-4" /> Nueva inversión
          </Button>
        }
      />

      {/* Resumen */}
      <Card className="py-3">
        <CardContent className="grid grid-cols-3 gap-2 px-4 text-center text-sm">
          <div>
            <p className="text-xs text-muted-foreground">Costo total</p>
            <p className="font-semibold tabular"><Money amount={derived.investmentsCostBase} currency={base} /></p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Valor actual</p>
            <p className="font-semibold tabular"><Money amount={derived.investmentsValueBase} currency={base} /></p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Ganancia / pérdida</p>
            <p className={`font-semibold tabular ${pl >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
              <Money amount={pl} currency={base} signed /> ({plPct >= 0 ? '+' : ''}{plPct.toFixed(1)}%)
            </p>
          </div>
        </CardContent>
      </Card>

      {data.investments.length === 0 ? (
        <InvestmentsIntro onCreate={() => { setEditing(null); setDialogOpen(true) }} />
      ) : (
        <div className="grid gap-3 md:grid-cols-[repeat(auto-fit,minmax(min(100%,22rem),1fr))] lg:grid-cols-[repeat(auto-fit,minmax(min(100%,24rem),1fr))]">
          {data.investments.map((inv) => {
            const value = inv.quantity * inv.currentPrice
            const cost = inv.quantity * inv.buyPrice
            const invPl = value - cost
            const invPlPct = cost > 0 ? (invPl / cost) * 100 : 0
            return (
              <Card key={inv.id} className="py-4">
                <CardContent className="space-y-2 px-4">
                  <div className="flex items-start gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-950">
                      <Icon name={KIND_ICON[inv.kind] ?? 'package'} className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{inv.name}</p>
                      <p className="text-xs text-muted-foreground">{DEBT_KIND_LABEL[inv.kind] ?? inv.kind} · {inv.quantity} u. · {inv.currency}</p>
                    </div>
                    <div className="flex gap-0.5">
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => { setEditing(inv); setDialogOpen(true) }} aria-label={`Editar ${inv.name}`}>
                        <Pencil className="h-4 w-4 text-muted-foreground" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setDeleting(inv)} aria-label={`Eliminar ${inv.name}`}>
                        <Trash2 className="h-4 w-4 text-muted-foreground hover:text-destructive" />
                      </Button>
                    </div>
                  </div>
                  <div className="grid grid-cols-4 gap-2 text-center text-sm">
                    <div>
                      <p className="text-[0.6875rem] text-muted-foreground">Compra</p>
                      <p className="tabular text-xs font-medium">{formatMoney(inv.buyPrice, inv.currency, rates)}</p>
                    </div>
                    <div>
                      <p className="text-[0.6875rem] text-muted-foreground">Actual</p>
                      <p className="tabular text-xs font-medium">{formatMoney(inv.currentPrice, inv.currency, rates)}</p>
                    </div>
                    <div>
                      <p className="text-[0.6875rem] text-muted-foreground">Valor</p>
                      <p className="tabular text-xs font-semibold">{formatMoney(value, inv.currency, rates)}</p>
                    </div>
                    <div>
                      <p className="text-[0.6875rem] text-muted-foreground">P/L</p>
                      <p className={`flex items-center justify-center gap-0.5 tabular text-xs font-semibold ${invPl >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
                        {invPl >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                        {invPlPct >= 0 ? '+' : ''}{invPlPct.toFixed(1)}%
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      <InvestmentDialog open={dialogOpen} onOpenChange={setDialogOpen} editing={editing} />

      <AlertDialog open={!!deleting} onOpenChange={(o) => { if (!o) setDeleting(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar “{deleting?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>El patrimonio neto se recalculará automáticamente.</AlertDialogDescription>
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
