'use client'

// Fila de transacción con acciones visibles e inmediatas: editar y eliminar
// directamente desde el historial (sin menús escondidos).
// + Tarjeta VISUAL del movimiento (TxCard): el mismo estilo de tarjeta
//   coloreada que «Mis cuentas», usada en los Registros diarios.
import { useState } from 'react'
import { useApp } from '@/lib/store'
import { toast } from 'sonner'
import { CategoryIcon, Money } from '@/components/ui-bits'
import { Icon } from '@/lib/icons'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { ArrowRightLeft, Pencil, Trash2, ImageIcon, MapPin } from 'lucide-react'
import { cn } from '@/lib/utils'
import { paymentLabel, type Transaction } from '@/lib/finance'

export function TxRow({ tx, dense }: { tx: Transaction; dense?: boolean }) {
  const { data, openTx, remove, openPhoto } = useApp()
  const [confirm, setConfirm] = useState(false)
  const accounts = data?.accounts ?? []
  const categories = data?.categories ?? []
  const acc = accounts.find((a) => a.id === tx.accountId)
  const toAcc = accounts.find((a) => a.id === tx.toAccountId)
  const cat = categories.find((c) => c.id === tx.categoryId)
  const tags = (tx.tagIds || '') ? (data?.tags ?? []).filter((t) => tx.tagIds.split(',').includes(t.id)) : []

  const isTransfer = tx.kind === 'transfer'
  const color = tx.kind === 'income' ? 'text-green-600 dark:text-green-400' : tx.kind === 'expense' ? 'text-red-600 dark:text-red-400' : 'text-sky-700 dark:text-sky-300'

  async function onDelete() {
    try {
      await remove('transactions', tx.id)
      toast.success('Movimiento eliminado')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo eliminar')
    }
  }

  return (
    <>
      <div className={cn('group flex items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-muted/60', dense && 'py-1.5')}>
        {isTransfer ? (
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sky-100 dark:bg-sky-900/60">
            <ArrowRightLeft className="h-4.5 w-4.5 text-sky-600 dark:text-sky-300" />
          </div>
        ) : (
          <CategoryIcon category={cat} size={38} />
        )}
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-[0.9375rem] font-medium leading-tight">
            <span className="min-w-0 break-words">{tx.merchant || (tx.kind === 'income' ? 'Ingreso' : tx.kind === 'transfer' ? 'Transferencia' : 'Gasto')}</span>
            {tags.slice(0, 2).map((t) => (
              <span key={t.id} className="shrink-0 rounded-full px-1.5 py-0.5 text-[0.625rem] font-semibold leading-none" style={{ background: t.color + '26', color: t.color }}>
                {t.name}
              </span>
            ))}
          </p>
          <p className="break-words text-xs leading-snug text-muted-foreground">
            {isTransfer ? `${acc?.name ?? '—'} → ${toAcc?.name ?? '—'}` : `${cat?.name ?? 'Sin categoría'} · ${acc?.name ?? '—'}`}
            {!isTransfer && tx.paymentMethod ? ` · ${paymentLabel(tx.paymentMethod)}` : ''}
            {!isTransfer && tx.place ? ' · ' : ''}
            {!isTransfer && tx.place && (
              <span className="inline-flex items-center gap-0.5 align-baseline">
                <MapPin className="h-3 w-3" /> {tx.place}
              </span>
            )}
            {tx.note ? ` · ${tx.note}` : ''}
          </p>
        </div>
        {tx.hasPhoto && (
          <button onClick={() => openPhoto(tx.id, tx.merchant || 'Comprobante')} className="rounded-full p-1.5 text-muted-foreground hover:bg-muted" aria-label="Ver comprobante" title="Ver comprobante">
            <ImageIcon className="h-4 w-4" />
          </button>
        )}
        <div className={cn('shrink-0 text-right font-semibold tabular', color)}>
          <Money amount={tx.amount} currency={tx.currency} signed={tx.kind === 'income'} />
        </div>
        {/* Acciones directas: siempre visibles en móvil; al pasar el mouse en escritorio */}
        <div className="flex shrink-0 items-center gap-0.5 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
          <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-foreground" onClick={() => openTx({ editingId: tx.id })} aria-label="Editar movimiento">
            <Pencil className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive" onClick={() => setConfirm(true)} aria-label="Eliminar movimiento">
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar este movimiento?</AlertDialogTitle>
            <AlertDialogDescription>Los balances se recalcularán automáticamente. Esta acción no se puede deshacer.</AlertDialogDescription>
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

/**
 * Fila SELECCIONABLE para los Registros diarios de Inicio: el mismo diseño de
 * lista que la sección Registros (icono del gasto, concepto con su categoría
 * debajo y el monto al costado), pero los botones de editar y eliminar SOLO se
 * ven mientras la fila está seleccionada. Seleccionar NO abre ninguna página:
 * es un toque simple con el dedo o el cursor; tocar de nuevo la deselecciona.
 */
export function TxRowSelectable({ tx, selected, onToggleSelect }: {
  tx: Transaction
  selected: boolean
  onToggleSelect: () => void
}) {
  const { data, openTx, remove, openPhoto } = useApp()
  const [confirm, setConfirm] = useState(false)
  const accounts = data?.accounts ?? []
  const categories = data?.categories ?? []
  const acc = accounts.find((a) => a.id === tx.accountId)
  const toAcc = accounts.find((a) => a.id === tx.toAccountId)
  const cat = categories.find((c) => c.id === tx.categoryId)
  const isTransfer = tx.kind === 'transfer'
  const color = tx.kind === 'income' ? 'text-green-600 dark:text-green-400' : tx.kind === 'expense' ? 'text-red-600 dark:text-red-400' : 'text-sky-700 dark:text-sky-300'

  async function onDelete() {
    try {
      await remove('transactions', tx.id)
      toast.success('Movimiento eliminado')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo eliminar')
    }
  }

  return (
    <>
      <div
        role="button"
        tabIndex={0}
        aria-pressed={selected}
        onClick={onToggleSelect}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onToggleSelect() } }}
        className={cn(
          'flex w-full cursor-pointer items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors',
          selected ? 'bg-primary/10' : 'hover:bg-muted/60',
        )}
      >
        {isTransfer ? (
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sky-100 dark:bg-sky-900/60">
            <ArrowRightLeft className="h-4.5 w-4.5 text-sky-600 dark:text-sky-300" />
          </div>
        ) : (
          <CategoryIcon category={cat} size={38} />
        )}
        <div className="min-w-0 flex-1">
          <p className="flex items-start gap-1.5 text-[0.9375rem] font-medium leading-tight">
            <span className="min-w-0 break-words">{tx.merchant || (tx.kind === 'income' ? 'Ingreso' : tx.kind === 'transfer' ? 'Transferencia' : 'Gasto')}</span>
          </p>
          <p className="break-words text-xs leading-snug text-muted-foreground">
            {isTransfer ? `${acc?.name ?? '—'} → ${toAcc?.name ?? '—'}` : `${cat?.name ?? 'Sin categoría'} · ${acc?.name ?? '—'}`}
          </p>
        </div>
        {tx.hasPhoto && (
          <button
            onClick={(e) => { e.stopPropagation(); openPhoto(tx.id, tx.merchant || 'Comprobante') }}
            className="rounded-full p-1.5 text-muted-foreground hover:bg-muted"
            aria-label="Ver comprobante"
            title="Ver comprobante"
          >
            <ImageIcon className="h-4 w-4" />
          </button>
        )}
        <div className={cn('shrink-0 text-right font-semibold tabular', color)}>
          <Money amount={tx.amount} currency={tx.currency} signed={tx.kind === 'income'} />
        </div>
        {/* Editar y eliminar SOLO cuando la fila está seleccionada */}
        {selected && (
          <div className="flex shrink-0 items-center gap-0.5">
            <Button
              variant="ghost" size="icon"
              className="h-8 w-8 text-muted-foreground hover:text-foreground"
              onClick={(e) => { e.stopPropagation(); openTx({ editingId: tx.id }) }}
              aria-label="Editar movimiento"
              title="Editar"
            >
              <Pencil className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost" size="icon"
              className="h-8 w-8 text-muted-foreground hover:text-destructive"
              onClick={(e) => { e.stopPropagation(); setConfirm(true) }}
              aria-label="Eliminar movimiento"
              title="Eliminar"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        )}
      </div>

      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar este movimiento?</AlertDialogTitle>
            <AlertDialogDescription>Los balances se recalcularán automáticamente. Esta acción no se puede deshacer.</AlertDialogDescription>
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

/** Colores de respaldo según el tipo de movimiento (mismos tonos del app) */
const KIND_FALLBACK: Record<Transaction['kind'], string> = {
  expense: '#EF4444',
  income: '#10B981',
  transfer: '#0284C7',
}

/**
 * Tarjeta VISUAL de un movimiento: misma estética que las tarjetas de
 * «Mis cuentas» (fondo del color de la categoría/cuenta, texto blanco,
 * icono en burbuja translúcida). Tocar la tarjeta abre la edición; los
 * botones de lápiz y papelera quedan siempre a la vista.
 */
export function TxCard({ tx }: { tx: Transaction }) {
  const { data, openTx, remove, openPhoto } = useApp()
  const [confirm, setConfirm] = useState(false)
  const accounts = data?.accounts ?? []
  const categories = data?.categories ?? []
  const acc = accounts.find((a) => a.id === tx.accountId)
  const toAcc = accounts.find((a) => a.id === tx.toAccountId)
  const cat = categories.find((c) => c.id === tx.categoryId)
  const isTransfer = tx.kind === 'transfer'
  const color = (!isTransfer && cat?.color) || acc?.color || KIND_FALLBACK[tx.kind]

  async function onDelete() {
    try {
      await remove('transactions', tx.id)
      toast.success('Movimiento eliminado')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo eliminar')
    }
  }

  return (
    <>
      <div
        className="flex flex-col rounded-xl p-3 text-white shadow-sm transition-transform hover:scale-[1.02] active:scale-95"
        style={{ background: color }}
        role="group"
        aria-label={`Movimiento: ${tx.merchant || 'Movimiento'}`}
      >
        <div className="flex items-center gap-1.5">
          {isTransfer ? (
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/25">
              <ArrowRightLeft className="h-3.5 w-3.5 text-white" />
            </span>
          ) : (
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/25">
              <Icon name={cat?.icon ?? 'tag'} style={{ width: 14, height: 14, color: '#fff' }} />
            </span>
          )}
          <span className="min-w-0 flex-1 truncate text-[0.8125rem] font-semibold">{tx.merchant || (isTransfer ? 'Transferencia' : tx.kind === 'income' ? 'Ingreso' : 'Gasto')}</span>
          {tx.hasPhoto && (
            <button onClick={() => openPhoto(tx.id, tx.merchant || 'Comprobante')} className="shrink-0 rounded-full p-0.5 hover:bg-white/20" aria-label="Ver comprobante" title="Ver comprobante">
              <ImageIcon className="h-3.5 w-3.5 text-white/90" />
            </button>
          )}
          <button onClick={() => openTx({ editingId: tx.id })} className="shrink-0 rounded-full p-0.5 hover:bg-white/20" aria-label="Editar movimiento" title="Editar">
            <Pencil className="h-3.5 w-3.5 text-white/90" />
          </button>
          <button onClick={() => setConfirm(true)} className="shrink-0 rounded-full p-0.5 hover:bg-white/20" aria-label="Eliminar movimiento" title="Eliminar">
            <Trash2 className="h-3.5 w-3.5 text-white/90" />
          </button>
        </div>
        <button onClick={() => openTx({ editingId: tx.id })} className="mt-1.5 text-left" aria-label={`Editar ${tx.merchant || 'movimiento'}`}>
          <p className="text-[1.05rem] font-bold leading-tight tabular">
            <Money amount={tx.amount} currency={tx.currency} signed={tx.kind === 'income'} className="text-white" />
          </p>
          <p className="truncate text-[0.6875rem] text-white/80">
            {isTransfer ? `${acc?.name ?? '—'} → ${toAcc?.name ?? '—'}` : `${cat?.name ?? 'Sin categoría'} · ${acc?.name ?? '—'}`}
          </p>
        </button>
      </div>

      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar este movimiento?</AlertDialogTitle>
            <AlertDialogDescription>Los balances se recalcularán automáticamente. Esta acción no se puede deshacer.</AlertDialogDescription>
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
