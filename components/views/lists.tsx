'use client'

// Listas de compras: planifica antes de comprar. Crea listas ilimitadas,
// marca productos, estima el total y registra el gasto en un toque.
import { useState } from 'react'
import { useApp } from '@/lib/store'
import { toast } from 'sonner'
import { computeDerived, convert, formatMoney, type Rate, type ShoppingList, type ShoppingItem } from '@/lib/finance'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Progress } from '@/components/ui/progress'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { PageHeader, Money } from '@/components/ui-bits'
import { ShoppingListDialog, ShoppingItemDialog } from '@/components/entity-dialogs'
import { Icon } from '@/lib/icons'
import { Plus, Pencil, Trash2, ArrowLeft, ClipboardList, ShoppingCart, Zap, CircleCheckBig } from 'lucide-react'
import { cn } from '@/lib/utils'

export function ListsView() {
  const { data, update, remove, create } = useApp()
  const rates = (data?.rates ?? []) as Rate[]
  const base = data?.settings.baseCurrency || 'PEN'
  const [openListId, setOpenListId] = useState<string | null>(null)
  const [listDialog, setListDialog] = useState(false)
  const [editingList, setEditingList] = useState<ShoppingList | null>(null)
  const [itemDialog, setItemDialog] = useState(false)
  const [editingItem, setEditingItem] = useState<ShoppingItem | null>(null)
  const [deletingList, setDeletingList] = useState<ShoppingList | null>(null)
  const [deletingItem, setDeletingItem] = useState<ShoppingItem | null>(null)
  const [expenseFor, setExpenseFor] = useState<ShoppingList | null>(null)

  const lists = data?.shoppingLists.filter((l) => !l.archived) ?? []
  const itemsOf = (listId: string) => (data?.shoppingItems ?? []).filter((i) => i.listId === listId)
  const openList = openListId ? lists.find((l) => l.id === openListId) ?? null : null

  // total estimado de una lista convertido a la moneda base
  const listTotalBase = (listId: string) =>
    itemsOf(listId).reduce((s, i) => s + convert(i.qty * i.unitPrice, i.currency, base, rates, base), 0)
  const listDoneBase = (listId: string) =>
    itemsOf(listId).filter((i) => i.done).reduce((s, i) => s + convert(i.qty * i.unitPrice, i.currency, base, rates, base), 0)

  const grandTotal = lists.reduce((s, l) => s + listTotalBase(l.id), 0)

  async function toggleItem(item: ShoppingItem) {
    try { await update('shoppingItems', { ...item, done: !item.done }) }
    catch { toast.error('No se pudo actualizar el producto') }
  }

  async function onDeleteList() {
    if (!deletingList) return
    try {
      // borrar primero los ítems (cascade en BD, pero el store los quita uno a uno)
      for (const it of itemsOf(deletingList.id)) await remove('shoppingItems', it.id)
      await remove('shoppingLists', deletingList.id)
      if (openListId === deletingList.id) setOpenListId(null)
      toast.success('Lista eliminada')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo eliminar')
    }
  }

  async function onDeleteItem() {
    if (!deletingItem) return
    try {
      await remove('shoppingItems', deletingItem.id)
      toast.success('Producto eliminado')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo eliminar')
    }
  }

  /* ---------- Detalle de una lista ---------- */
  if (openList) {
    const items = itemsOf(openList.id)
    const doneItems = items.filter((i) => i.done)
    const pending = items.filter((i) => !i.done)
    const pct = items.length ? (doneItems.length / items.length) * 100 : 0
    const total = listTotalBase(openList.id)
    return (
      <div className="space-y-4">
        <button onClick={() => setOpenListId(null)} className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground" aria-label="Volver a mis listas">
          <ArrowLeft className="h-4 w-4" /> Mis listas
        </button>
        <PageHeader
          title={openList.name}
          subtitle={`${items.length} producto${items.length === 1 ? '' : 's'} · ${doneItems.length} comprado${doneItems.length === 1 ? '' : 's'}${openList.note ? ` · ${openList.note}` : ''}`}
          actions={
            <>
              <Button variant="outline" onClick={() => { setEditingList(openList); setListDialog(true) }} aria-label="Editar lista">
                <Pencil className="h-4 w-4" />
              </Button>
              <Button variant="outline" className="text-destructive hover:text-destructive" onClick={() => setDeletingList(openList)} aria-label="Eliminar lista">
                <Trash2 className="h-4 w-4" />
              </Button>
              <Button onClick={() => { setEditingItem(null); setItemDialog(true) }} className="gap-1.5 bg-primary">
                <Plus className="h-4 w-4" /> Producto
              </Button>
            </>
          }
        />

        <Card className="py-3">
          <CardContent className="space-y-2 px-4">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium">Progreso de la compra</span>
              <span className="font-bold">{Math.round(pct)}%</span>
            </div>
            <Progress value={pct} className="h-2.5" />
            <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-muted-foreground">
              <span>Estimado total: <span className="font-semibold text-foreground"><Money amount={total} currency={base} /></span></span>
              <span>Comprado: <span className="font-semibold text-foreground"><Money amount={listDoneBase(openList.id)} currency={base} /></span></span>
            </div>
            {doneItems.length > 0 && (
              <Button size="sm" className="mt-1 w-full gap-2 bg-[#1565C0] text-white hover:bg-[#0D47A1]" onClick={() => setExpenseFor(openList)}>
                <Zap className="h-4 w-4" /> Registrar gasto de los {doneItems.length} comprado{doneItems.length === 1 ? '' : 's'}
              </Button>
            )}
          </CardContent>
        </Card>

        {items.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed py-10 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-muted">
              <ShoppingCart className="h-7 w-7 text-muted-foreground" aria-hidden />
            </div>
            <div>
              <p className="font-medium">Lista vacía</p>
              <p className="text-sm text-muted-foreground">Agrega el primer producto para empezar a planificar.</p>
            </div>
            <Button onClick={() => setItemDialog(true)} className="gap-1.5 bg-primary"><Plus className="h-4 w-4" /> Agregar producto</Button>
          </div>
        ) : (
          <div className="space-y-3">
            {[
              { label: 'Pendientes', rows: pending },
              { label: 'Comprados', rows: doneItems },
            ].map((group) => group.rows.length === 0 ? null : (
              <div key={group.label}>
                <h3 className="mb-1.5 px-1 text-sm font-semibold text-muted-foreground">{group.label} ({group.rows.length})</h3>
                <Card className="py-1">
                  <CardContent className="px-2 py-1">
                    <div className="divide-y divide-border/60">
                      {group.rows.map((i) => (
                        <div key={i.id} className="flex items-center gap-3 px-2 py-2.5">
                          <Checkbox
                            checked={i.done}
                            onCheckedChange={() => void toggleItem(i)}
                            aria-label={`Marcar ${i.name} como comprado`}
                            className="h-5 w-5"
                          />
                          <button className="min-w-0 flex-1 text-left" onClick={() => void toggleItem(i)}>
                            <p className={cn('truncate text-sm font-medium', i.done && 'text-muted-foreground line-through')}>{i.name}</p>
                            <p className="text-xs text-muted-foreground">
                              ×{i.qty} {i.unitPrice > 0 && <>· {formatMoney(i.unitPrice, i.currency, rates)} c/u</>}
                            </p>
                          </button>
                          <span className={cn('shrink-0 text-sm font-semibold tabular', i.done && 'text-muted-foreground')}>
                            <Money amount={i.qty * i.unitPrice} currency={i.currency} />
                          </span>
                          <div className="flex gap-0.5">
                            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => { setEditingItem(i); setItemDialog(true) }} aria-label={`Editar ${i.name}`}>
                              <Pencil className="h-4 w-4 text-muted-foreground" />
                            </Button>
                            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setDeletingItem(i)} aria-label={`Eliminar ${i.name}`}>
                              <Trash2 className="h-4 w-4 text-muted-foreground hover:text-destructive" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </div>
            ))}
          </div>
        )}

        <ShoppingItemDialog open={itemDialog} onOpenChange={setItemDialog} listId={openList.id} editing={editingItem} />

        <AlertDialog open={!!deletingItem} onOpenChange={(o) => { if (!o) setDeletingItem(null) }}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Eliminar “{deletingItem?.name}”?</AlertDialogTitle>
              <AlertDialogDescription>El producto se quitará de la lista. Esta acción no se puede deshacer.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction onClick={onDeleteItem} className="bg-destructive text-white hover:bg-destructive/90">Eliminar</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <RegisterExpenseDialog list={expenseFor} onClose={() => setExpenseFor(null)} itemsOf={itemsOf} />
      </div>
    )
  }

  /* ---------- Listado de listas ---------- */
  return (
    <div className="space-y-4">
      <PageHeader
        title="Listas de compras"
        subtitle={`${lists.length} lista${lists.length === 1 ? '' : 's'} · estimado: ${formatMoney(grandTotal, base, rates)}`}
        actions={
          <Button onClick={() => { setEditingList(null); setListDialog(true) }} className="gap-1.5 bg-primary">
            <Plus className="h-4 w-4" /> Nueva lista
          </Button>
        }
      />

      {lists.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed py-12 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted">
            <ClipboardList className="h-8 w-8 text-muted-foreground" aria-hidden />
          </div>
          <div>
            <p className="text-lg font-semibold">Planifica antes de comprar</p>
            <p className="mx-auto mt-1 max-w-xs text-sm text-muted-foreground">
              Administra todas tus listas de compras aquí. Pulsa el botón para agregar la primera.
            </p>
          </div>
          <Button onClick={() => setListDialog(true)} className="mt-1 gap-1.5 bg-primary">
            <Plus className="h-4 w-4" /> Crear mi primera lista
          </Button>
        </div>
      ) : (
        <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),1fr))] lg:grid-cols-[repeat(auto-fit,minmax(min(100%,26rem),1fr))]">
          {lists.map((l) => {
            const items = itemsOf(l.id)
            const doneCount = items.filter((i) => i.done).length
            const pct = items.length ? (doneCount / items.length) * 100 : 0
            return (
              <Card key={l.id} className="group cursor-pointer py-0 transition-shadow hover:shadow-md" onClick={() => setOpenListId(l.id)}>
                <CardContent className="flex items-center gap-3 p-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full" style={{ background: l.color + '1F' }}>
                    <Icon name={l.icon} className="h-5 w-5" style={{ color: l.color }} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{l.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {items.length === 0 ? 'Sin productos aún' : `${doneCount} de ${items.length} comprados`}
                      {l.note ? ` · ${l.note}` : ''}
                    </p>
                    <div className="mt-1.5 flex items-center gap-2">
                      <Progress value={pct} className="h-1.5 flex-1" />
                      <span className="shrink-0 text-xs font-semibold tabular"><Money amount={listTotalBase(l.id)} currency={base} /></span>
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-0.5" onClick={(e) => e.stopPropagation()}>
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => { setEditingList(l); setListDialog(true) }} aria-label={`Editar ${l.name}`}>
                      <Pencil className="h-4 w-4 text-muted-foreground" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setDeletingList(l)} aria-label={`Eliminar ${l.name}`}>
                      <Trash2 className="h-4 w-4 text-muted-foreground hover:text-destructive" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      <ShoppingListDialog open={listDialog} onOpenChange={setListDialog} editing={editingList} />

      <AlertDialog open={!!deletingList} onOpenChange={(o) => { if (!o) setDeletingList(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar la lista “{deletingList?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>Se borrarán también todos sus productos. Esta acción no se puede deshacer.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={onDeleteList} className="bg-destructive text-white hover:bg-destructive/90">Eliminar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

/* ---------- Registrar gasto desde la lista (integración con Cuentas) ---------- */

function RegisterExpenseDialog({ list, onClose, itemsOf }: { list: ShoppingList | null; onClose: () => void; itemsOf: (id: string) => ShoppingItem[] }) {
  const { data, create } = useApp()
  const rates = (data?.rates ?? []) as Rate[]
  const base = data?.settings.baseCurrency || 'PEN'
  const [accountId, setAccountId] = useState('')
  const [categoryId, setCategoryId] = useState('none')
  const [saving, setSaving] = useState(false)

  const doneItems = list ? itemsOf(list.id).filter((i) => i.done) : []
  const total = doneItems.reduce((s, i) => s + convert(i.qty * i.unitPrice, i.currency, base, rates, base), 0)
  const canSave = !!list && !!accountId && total > 0

  async function save() {
    if (!list || !accountId) return
    setSaving(true)
    try {
      const catName = data?.categories.find((c) => c.id === categoryId)?.name
      await create('transactions', {
        kind: 'expense',
        amount: total, currency: base, factor: 1, amountBase: total,
        accountId, categoryId: categoryId === 'none' ? null : categoryId,
        date: todayStrLocal(), note: list.note || `${doneItems.length} producto${doneItems.length === 1 ? '' : 's'} de la lista`,
        merchant: `${list.name}${catName ? '' : ''}`, source: 'lista', plannedId: null,
      })
      toast.success(`Gasto de ${formatMoney(total, base, rates)} registrado desde “${list.name}”`)
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo registrar el gasto')
    } finally { setSaving(false) }
  }

  return (
    <Dialog open={!!list} onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><CircleCheckBig className="h-5 w-5 text-primary" /> Registrar gasto de la compra</DialogTitle>
          <DialogDescription>
            {doneItems.length} producto{doneItems.length === 1 ? '' : 's'} comprado{doneItems.length === 1 ? '' : 's'} por un total de{' '}
            <span className="font-semibold text-foreground"><Money amount={total} currency={base} /></span> (convertido a {base}).
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="max-h-28 space-y-1 overflow-y-auto scrollbar-thin rounded-lg border p-2 text-xs">
            {doneItems.map((i) => (
              <div key={i.id} className="flex items-center justify-between gap-2">
                <span className="truncate text-muted-foreground">{i.name} ×{i.qty}</span>
                <span className="shrink-0 font-medium">{formatMoney(i.qty * i.unitPrice, i.currency, rates)}</span>
              </div>
            ))}
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium">Cuenta</label>
            <Select value={accountId} onValueChange={setAccountId}>
              <SelectTrigger aria-label="Cuenta para el gasto"><SelectValue placeholder="Elige la cuenta" /></SelectTrigger>
              <SelectContent>
                {(data?.accounts ?? []).map((a) => <SelectItem key={a.id} value={a.id}>{a.name} ({a.currency})</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium">Categoría</label>
            <Select value={categoryId} onValueChange={setCategoryId}>
              <SelectTrigger aria-label="Categoría del gasto"><SelectValue placeholder="Elige la categoría" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Sin categoría</SelectItem>
                {(data?.categories ?? []).filter((c) => c.kind === 'expense').map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button onClick={save} disabled={!canSave || saving} className="bg-[#1565C0] text-white hover:bg-[#0D47A1]">
            {saving && <LoaderSpin />} Registrar {formatMoney(total, base, rates)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function LoaderSpin() {
  return <span className="mr-1 inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden />
}

function todayStrLocal(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
