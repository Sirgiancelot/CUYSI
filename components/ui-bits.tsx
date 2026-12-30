'use client'

// Piezas de UI compartidas por todas las vistas.
import { useEffect, useState } from 'react'
import { Icon } from '@/lib/icons'
import { formatMoney, type Category, type Rate } from '@/lib/finance'
import { useApp } from '@/lib/store'
import { isGatedView, useProUi } from '@/lib/pro'
import { cn } from '@/lib/utils'
import { Inbox } from 'lucide-react'
import type { ReactNode } from 'react'

export function Money({ amount, currency, className, hide, signed }: { amount: number; currency: string; className?: string; hide?: boolean; signed?: boolean }) {
  const rates = useApp((s) => s.data?.rates ?? []) as Rate[]
  const hidden = useApp((s) => s.data?.settings.hideAmounts === '1')
  const text = formatMoney(amount, currency, rates, { hide: hide || hidden })
  return <span className={cn('tabular', className)}>{signed && amount > 0 ? '+' : ''}{text}</span>
}

export function CategoryIcon({ category, size = 38, className }: { category?: Category | null; size?: number; className?: string }) {
  // R77 · El tamaño viene en px de diseño pero se aplica en REM: así el
  // icono ESCALA con el ajuste global de la app (Configuración → escala).
  const box = `${size / 16}rem`
  if (!category) {
    return (
      <div className={cn('flex items-center justify-center rounded-full bg-muted text-muted-foreground shrink-0', className)} style={{ width: box, height: box }}>
        <Icon name="tag" style={{ width: `${(size * 0.45) / 16}rem`, height: `${(size * 0.45) / 16}rem` }} />
      </div>
    )
  }
  return (
    <div className={cn('flex items-center justify-center rounded-full shrink-0', className)} style={{ width: box, height: box, background: category.color + '1F' }}>
      <Icon name={category.icon} style={{ width: `${(size * 0.5) / 16}rem`, height: `${(size * 0.5) / 16}rem`, color: category.color }} />
    </div>
  )
}

export function PctBar({ pct, color, className }: { pct: number; color?: string; className?: string }) {
  const clamped = Math.max(0, Math.min(100, pct))
  const auto = pct >= 100 ? '#EF4444' : pct >= 80 ? '#F59E0B' : '#10B981'
  return (
    <div className={cn('h-2.5 w-full overflow-hidden rounded-full bg-muted', className)}>
      <div className="h-full rounded-full transition-all" style={{ width: `${clamped}%`, background: color ?? auto }} />
    </div>
  )
}

/** R72 · Anillo de progreso (gráfica circular) para las filas de
 *  presupuestos y metas de ahorro: mismo código de colores que PctBar
 *  (verde < 80 %, ámbar 80-99 %, rojo ≥ 100 %) salvo color fijo.
 *  R73 · MUCHO más grande, con color por todas partes (pista teñida del
 *  color del anillo + halo suave) y UNA ANIMACIÓN al abrir: el anillo se
 *  dibuja desde 0 hasta su porcentaje y entra con un pequeño
 *  crecimiento — pidió que "se movieran un poquito al abrir". */
export function MiniRing({ pct, color, size = 60, className }: { pct: number; color?: string; size?: number; className?: string }) {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    // Espera un frame para que la transición CSS arranque desde 0 %
    const raf = requestAnimationFrame(() => requestAnimationFrame(() => setOpen(true)))
    return () => cancelAnimationFrame(raf)
  }, [])
  const clamped = Math.max(0, Math.min(100, pct))
  const auto = pct >= 100 ? '#EF4444' : pct >= 80 ? '#F59E0B' : '#10B981'
  const col = color ?? auto
  const stroke = Math.max(5, Math.round(size * 0.105))
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const dash = open ? (clamped / 100) * c : 0
  // R77 · El contenedor y el svg se dimensionan en REM (size se pensó en
  // px de diseño): el anillo ESCALA con el ajuste global de la app. El
  // viewBox mantiene sus coordenadas internas y se re-escala solo.
  const box = `${size / 16}rem`
  return (
    <div
      className={cn('relative shrink-0 transition-transform duration-700 ease-out', className)}
      style={{ width: box, height: box, transform: open ? 'scale(1)' : 'scale(0.55)', filter: `drop-shadow(0 0.125rem 0.3125rem ${col}55)` }}
      aria-hidden="true"
    >
      <svg viewBox={`0 0 ${size} ${size}`} className="h-full w-full -rotate-90">
        {/* Pista teñida con el MISMO color del anillo (más color, pedido R73) */}
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={col} strokeOpacity={0.18} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={col}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${dash} ${c}`}
          style={{ transition: 'stroke-dasharray 1.1s cubic-bezier(0.33, 1, 0.68, 1)' }}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center font-bold tabular-nums" style={{ fontSize: `${Math.max(11, Math.round(size * 0.22)) / 16}rem` }}>{Math.round(pct)}%</span>
    </div>
  )
}

export function EmptyState({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  // R138 · MODO GRATUITO consistente: en las secciones PRO sin suscripción,
  // el botón de acción del estado vacío («Crear presupuesto», «Nueva meta»…)
  // también queda capturado — igual que los de PageHeader — para que NUNCA
  // se abra un formulario de creación aunque la lista esté vacía.
  const view = useApp((s) => s.view)
  const pro = useApp((s) => {
    const vence = s.data?.settings?.proExpiresAt ? Date.parse(s.data.settings.proExpiresAt) : NaN
    return Number.isFinite(vence) && vence > Date.now()
  })
  const openPro = useProUi((s) => s.openPro)
  const bloqueado = !pro && isGatedView(view)
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed py-10 px-6 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
        <Inbox className="h-6 w-6 text-muted-foreground" aria-hidden />
      </div>
      <p className="font-medium">{title}</p>
      {hint && <p className="text-sm text-muted-foreground max-w-xs">{hint}</p>}
      {action && (
        <div
          className="mt-2"
          onClickCapture={bloqueado ? (e) => { e.stopPropagation(); e.preventDefault(); openPro() } : undefined}
        >
          {action}
        </div>
      )}
    </div>
  )
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  // R136 · MODO GRATUITO: si la vista actual es una sección PRO sin
  // suscripción vigente, los botones de acción de la cabecera (Nuevo/Nueva
  // …) NO abren sus formularios: el clic queda capturado y abre la ventana
  // con los planes. Ver y leer sigue permitido en todo el resto de la vista.
  const view = useApp((s) => s.view)
  const pro = useApp((s) => {
    const vence = s.data?.settings?.proExpiresAt ? Date.parse(s.data.settings.proExpiresAt) : NaN
    return Number.isFinite(vence) && vence > Date.now()
  })
  const openPro = useProUi((s) => s.openPro)
  const bloqueado = !pro && isGatedView(view)
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{title}</h1>
        {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {actions && (
        <div
          className="flex items-center gap-2"
          onClickCapture={bloqueado ? (e) => { e.stopPropagation(); e.preventDefault(); openPro() } : undefined}
        >
          {actions}
        </div>
      )}
    </div>
  )
}

export function DaysBadge({ days }: { days: number }) {
  if (days < 0) return <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700 dark:bg-red-950 dark:text-red-300">Vencido</span>
  if (days === 0) return <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700 dark:bg-red-950 dark:text-red-300">Hoy</span>
  if (days === 1) return <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:bg-amber-950 dark:text-amber-300">Mañana</span>
  if (days <= 3) return <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:bg-amber-950 dark:text-amber-300">En {days} días</span>
  return <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">En {days} días</span>
}
