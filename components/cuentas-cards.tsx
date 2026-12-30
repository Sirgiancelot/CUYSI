'use client'

// ============================================================
// Tablero de "tarjetas visuales" de la pestaña Cuentas (Inicio).
// - Cada tarjeta de Resumen (métricas fijadas o tarjetas del panel)
//   puede añadirse aquí con el botón ＋ de su esquina.
// - Orden personalizado: mantén presionada una tarjeta (~0,45 s) y
//   arrástrala; la tarjeta destino se resalta y al soltar queda en
//   su sitio. También hay modo "Reordenar" con flechas de acceso.
// - El orden se guarda en Settings → cuentasCards (JSON de ids).
// ============================================================

import { useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { PanelCard } from '@/components/panel-cards'
import { cn } from '@/lib/utils'
import { currentUiMode, readUiState } from '@/lib/scale'
import { LayoutGrid, GripVertical, ChevronUp, ChevronDown, X, Check, Pencil, Plus } from 'lucide-react'

/** Ids que el tablero de Cuentas renderiza con renderMetric: las 6 métricas
 *  fijables + «resumen» (Resumen del mes, R151), «registros» (Registros
 *  diarios) + «estructura» (Estructura de gastos de los últimos 30 días).
 *  Todos son tarjetas visuales reordenables. */
export const CUENTAS_METRIC_KEYS = ['ingresos', 'gastos', 'patrimonio', 'metas', 'pagos', 'presupuestos', 'resumen', 'registros', 'estructura'] as const

export function isCuentasMetric(id: string): boolean {
  return (CUENTAS_METRIC_KEYS as readonly string[]).includes(id)
}

// Bloquea el scroll táctil mientras se arrastra una tarjeta
function preventScroll(e: TouchEvent) { e.preventDefault() }

interface CuentasCardsBoardProps {
  ids: string[]
  titleOf: (id: string) => string
  renderMetric: (id: string) => ReactNode
  onOrderChange: (ids: string[]) => void
  onRemove: (id: string) => void
  /** Tarjetas que se pueden volver a añadir desde el propio tablero (botón ＋) */
  addable?: { id: string; label: string }[]
  onAdd?: (id: string) => void
}

export function CuentasCardsBoard({ ids, titleOf, renderMetric, onOrderChange, onRemove, addable, onAdd }: CuentasCardsBoardProps) {
  const [order, setOrder] = useState<string[]>(ids)
  const [reorderMode, setReorderMode] = useState(false)
  const [editMode, setEditMode] = useState(false)
  const [drag, setDrag] = useState<{ index: number; x: number; y: number; x0: number; y0: number } | null>(null)
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  // R77 · La escala de la vista (Configuración) cambia CUÁNTAS tarjetas van
  // por fila en PC: al achicar entran más (hasta 4) y al agrandar menos (2).
  // El guardado de escala emite «mw-scale-changed» para re-empaquetar filas.
  const [scaleTick, setScaleTick] = useState(0)
  useEffect(() => {
    const onScale = () => setScaleTick((t) => t + 1)
    window.addEventListener('mw-scale-changed', onScale)
    return () => window.removeEventListener('mw-scale-changed', onScale)
  }, [])

  // Resincroniza cuando el ajuste cambia desde fuera (p. ej. al añadir desde Resumen)
  useEffect(() => { setOrder(ids) }, [ids])

  const itemRefs = useRef<(HTMLDivElement | null)[]>([])
  const pressTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pressPos = useRef({ x: 0, y: 0 })
  const pressEl = useRef<HTMLDivElement | null>(null)
  const pressPointerId = useRef(-1)
  const pressIndex = useRef(-1)
  const draggedRef = useRef(false)

  // Suelta timers y listeners al desmontar
  useEffect(() => () => {
    if (pressTimer.current) clearTimeout(pressTimer.current)
    document.removeEventListener('touchmove', preventScroll)
  }, [])

  function beginDrag(i: number) {
    draggedRef.current = true
    try { pressEl.current?.setPointerCapture(pressPointerId.current) } catch { /* noop */ }
    setDrag({ index: i, x: pressPos.current.x, y: pressPos.current.y, x0: pressPos.current.x, y0: pressPos.current.y })
    setHoverIdx(i)
    navigator.vibrate?.(35)
    document.addEventListener('touchmove', preventScroll, { passive: false })
  }

  function onPointerDown(i: number, e: ReactPointerEvent<HTMLDivElement>) {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    // No iniciar arrastre si el toque cae sobre un control interactivo (flechas, X, inputs…)
    const target = e.target as HTMLElement
    if (target.closest('button, input, textarea, select, a, label')) return
    pressEl.current = e.currentTarget
    pressPointerId.current = e.pointerId
    pressPos.current = { x: e.clientX, y: e.clientY }
    pressIndex.current = i
    draggedRef.current = false
    if (reorderMode) { beginDrag(i); return }
    // Mantener presionado ~450 ms activa el arrastre
    pressTimer.current = setTimeout(() => beginDrag(pressIndex.current), 450)
  }

  function onPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (!drag) {
      // si el dedo se mueve (scroll) antes de que dispare el temporizador, cancela
      if (pressTimer.current && Math.hypot(e.clientX - pressPos.current.x, e.clientY - pressPos.current.y) > 10) {
        clearTimeout(pressTimer.current)
        pressTimer.current = null
      }
      return
    }
    setDrag({ ...drag, x: e.clientX, y: e.clientY })
    setHoverIdx(nearestIndex(e.clientX, e.clientY, drag.index))
  }

  /** Tarjeta cuyo centro está más cerca del puntero (excluye la que se arrastra) */
  function nearestIndex(x: number, y: number, exclude: number): number {
    let best = exclude
    let bestD = Infinity
    itemRefs.current.forEach((el, i) => {
      if (!el || i === exclude) return
      const r = el.getBoundingClientRect()
      const d = (r.left + r.width / 2 - x) ** 2 + (r.top + r.height / 2 - y) ** 2
      if (d < bestD) { bestD = d; best = i }
    })
    return best
  }

  function endDrag() {
    if (pressTimer.current) { clearTimeout(pressTimer.current); pressTimer.current = null }
    document.removeEventListener('touchmove', preventScroll)
    if (drag) {
      const from = drag.index
      const to = hoverIdx ?? from
      if (from !== to) {
        const next = [...order]
        const [moved] = next.splice(from, 1)
        next.splice(to, 0, moved)
        setOrder(next)
        onOrderChange(next)
      }
    }
    setDrag(null)
    setHoverIdx(null)
  }

  function move(i: number, dir: -1 | 1) {
    const j = i + dir
    if (j < 0 || j >= order.length) return
    const next = [...order]
    ;[next[i], next[j]] = [next[j], next[i]]
    setOrder(next)
    onOrderChange(next)
  }

  // R71 · Reparto BALANCEADO en filas que ocupan SIEMPRE todo el ancho en
  // partes IGUALES: sin huecos vacíos. Con 4 → 2+2; con 5 → 3+2; con 6 → 3+3…
  // R77 · El tamaño de fila en PC se ADAPTA a la ESCALA de la vista:
  // ≤85 % → hasta 4 por fila, 90-110 % → 3, ≥115 % → 2. Con 4 tarjetas:
  // 100 % → 2+2 (como siempre), 80 % → 1 fila de 4, 130 % → 2+2 más grandes.
  const rows: number[][] = []
  {
    void scaleTick // re-empaqueta cuando cambia la escala
    const sc = readUiState()[currentUiMode()]
    const per = sc <= 85 ? 4 : sc <= 110 ? 3 : 2
    const n = order.length
    const rowCount = Math.max(1, Math.ceil(n / per))
    const base = Math.floor(n / rowCount)
    const extra = n % rowCount
    let k = 0
    for (let r = 0; r < rowCount; r++) {
      const size = base + (r < extra ? 1 : 0)
      const row: number[] = []
      for (let j = 0; j < size; j++) row.push(k++)
      rows.push(row)
    }
  }

  return (
    <div>
      <div className="mb-2.5 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-base font-bold"><LayoutGrid className="h-5 w-5 text-primary" /> Tarjetas visuales</h2>
        <div className="flex items-center gap-0.5">
          {addable && addable.length > 0 && onAdd && (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setAddOpen(true)}
              className="h-8 w-8 text-muted-foreground"
              aria-label="Añadir una tarjeta visual"
              title="Añadir una tarjeta visual"
            >
              <Plus className="h-4 w-4" />
            </Button>
          )}
          {order.length > 1 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => { setReorderMode((v) => !v); setEditMode(false) }}
              className={cn('gap-1.5', reorderMode ? 'text-primary' : 'text-muted-foreground')}
              aria-pressed={reorderMode}
            >
              {reorderMode ? <><Check className="h-4 w-4" /> Listo</> : <><GripVertical className="h-4 w-4" /> Reordenar</>}
            </Button>
          )}
          {order.length > 0 && (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => { setEditMode((v) => !v); setReorderMode(false) }}
              className={cn('h-8 w-8', editMode ? 'text-primary' : 'text-muted-foreground')}
              aria-pressed={editMode}
              aria-label={editMode ? 'Terminar la edición de tarjetas' : 'Editar tarjetas visuales'}
              title={editMode ? 'Listo' : 'Editar tarjetas'}
            >
              {editMode ? <Check className="h-4 w-4" /> : <Pencil className="h-4 w-4" />}
            </Button>
          )}
        </div>
      </div>

      {order.length === 0 ? (
        <div className="rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground">
          Añade aquí tus tarjetas favoritas: en <span className="font-medium text-foreground">Inicio → Resumen</span>, toca el botón <span className="font-bold text-primary">＋</span> de la esquina superior derecha de cualquier tarjeta.
        </div>
      ) : (
        // R77 · Filas balanceadas cuyo tamaño por fila se adapta a la ESCALA
        // de la vista (2-4 en PC): al achicar entran MÁS por fila y al
        // agrandar menos, y las filas SIEMPRE llenan el ancho, sin huecos.
        <div className="space-y-3">
          {rows.map((row, ri) => (
            <div key={ri} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:flex lg:gap-2.5">
              {row.map((i) => renderCard(i))}
            </div>
          ))}
        </div>
      )}

      {/* Diálogo para volver a añadir tarjetas quitadas (métricas, Registros
          diarios o Estructura de gastos) sin salir de Inicio → Cuentas */}
      {addable && onAdd && (
        <Dialog open={addOpen} onOpenChange={setAddOpen}>
          <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-sm">
            <DialogHeader>
              <DialogTitle>Añadir una tarjeta visual</DialogTitle>
              <DialogDescription>Toca cualquiera para añadirla a Inicio → Cuentas. Luego ordénala con Reordenar o arrastrándola.</DialogDescription>
            </DialogHeader>
            <div className="space-y-2">
              {addable.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => { onAdd(item.id); setAddOpen(false) }}
                  className="flex w-full items-center gap-2.5 rounded-lg border p-3 text-left text-sm font-medium transition-colors hover:bg-muted"
                >
                  <Plus className="h-4 w-4 shrink-0 text-primary" />
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                </button>
              ))}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )

  // R77 · Tarjeta individual (índice global dentro de order). Es una
  // declaración `function`, así que se IZA al inicio del componente y puede
  // usarse arriba aunque esté declarada después del return.
  function renderCard(i: number) {
                const id = order[i]
                const title = titleOf(id)
                const dragging = drag?.index === i
                const isTarget = drag !== null && hoverIdx === i && !dragging
                return (
                  <div
                    key={`${id}-${i}`}
                    ref={(el) => { itemRefs.current[i] = el }}
                    onPointerDown={(e) => onPointerDown(i, e)}
                    onPointerMove={onPointerMove}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                    onClickCapture={(e) => {
                      // tras un arrastre, no disparar el clic de la tarjeta
                      if (draggedRef.current) { e.preventDefault(); e.stopPropagation(); draggedRef.current = false }
                    }}
                    onContextMenu={(e) => { if (drag) e.preventDefault() }}
                    className={cn(
                      'relative min-w-0 select-none lg:flex-1',
                      dragging && 'z-50 cursor-grabbing',
                      isTarget && 'rounded-xl ring-2 ring-primary ring-offset-2 ring-offset-background',
                    )}
                  style={{
                    touchAction: drag ? 'none' : reorderMode ? 'none' : 'auto',
                    WebkitTouchCallout: 'none',
                    transform: dragging ? `translate(${drag!.x - drag!.x0}px, ${drag!.y - drag!.y0}px) scale(1.03)` : undefined,
                    boxShadow: dragging ? '0 14px 34px rgba(0,0,0,.28)' : undefined,
                    opacity: dragging ? 0.92 : undefined,
                  }}
                >
                  {isCuentasMetric(id) ? renderMetric(id) : <PanelCard id={id} />}

                  {/* Controles superiores: SOLO aparecen en modo Reordenar (flechas)
                      o modo Editar (✕ quitar). Por defecto la tarjeta está limpia. */}
                  {!dragging && (reorderMode || editMode) && (
                    <div className="absolute right-1.5 top-1.5 z-10 flex items-center gap-0.5 rounded-full border bg-card/95 p-0.5 shadow-sm">
                      {reorderMode && (
                        <>
                          <button
                            type="button"
                            disabled={i === 0}
                            onClick={() => move(i, -1)}
                            className="rounded-full p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-30"
                            aria-label={`Subir «${title}»`}
                          >
                            <ChevronUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={i === order.length - 1}
                            onClick={() => move(i, 1)}
                            className="rounded-full p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-30"
                            aria-label={`Bajar «${title}»`}
                          >
                            <ChevronDown className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => onRemove(id)}
                        className="rounded-full p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-red-600"
                        aria-label={`Quitar «${title}» de la pestaña Cuentas`}
                        title="Quitar de Cuentas"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
  )
  }
}

/** Envuelve una métrica en Card (para el tablero de Cuentas) */
export function MetricCardShell({ onClick, children }: { onClick?: () => void; children: ReactNode }) {
  return (
    <Card className={cn('py-3', onClick && 'cursor-pointer transition-shadow hover:shadow-md')} onClick={onClick}>
      {children}
    </Card>
  )
}
