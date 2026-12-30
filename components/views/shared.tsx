'use client'

// Finanzas compartidas: miembros del hogar, listas de gastos/compras
// y resumen de quién pagó qué con saldos por persona.
import { useState } from 'react'
import { useApp } from '@/lib/store'
import { toast } from 'sonner'
import { formatMoney, type Member, type SharedList, type SharedItem, type Rate } from '@/lib/finance'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Checkbox } from '@/components/ui/checkbox'
import { EmptyState, PageHeader, Money } from '@/components/ui-bits'
import { MemberDialog, SharedListDialog, SharedItemDialog } from '@/components/entity-dialogs'
import { Plus, Pencil, Trash2, Users } from 'lucide-react'
import { cn } from '@/lib/utils'

export function SharedView() {
  const { data, remove, update } = useApp()
  const rates = (data?.rates ?? []) as Rate[]
  const base = data?.settings.baseCurrency || 'PEN'
  const [memberOpen, setMemberOpen] = useState(false)
  const [editingMember, setEditingMember] = useState<Member | null>(null)
  const [listOpen, setListOpen] = useState(false)
  const [editingList, setEditingList] = useState<SharedList | null>(null)
  const [itemFor, setItemFor] = useState<SharedList | null>(null)
  const [editingItem, setEditingItem] = useState<SharedItem | null>(null)
  const [deletingList, setDeletingList] = useState<SharedList | null>(null)
  const [deletingMember, setDeletingMember] = useState<Member | null>(null)

  async function onDeleteList() {
    if (!deletingList) return
    try {
      await remove('sharedLists', deletingList.id)
      toast.success('Lista eliminada')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo eliminar')
    }
  }

  async function onDeleteMember() {
    if (!deletingMember) return
    try {
      await remove('members', deletingMember.id)
      toast.success('Miembro eliminado')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo eliminar')
    }
  }

  if (!data) return null

  const members = data.members

  // Saldos por miembro: pagado − parte proporcional
  const balances = members.map((m) => {
    const allItems = data.sharedItems.filter((i) => i.amount > 0 && i.paidById)
    const paidBy = allItems.filter((i) => i.paidById === m.id)
    const paid = paidBy.reduce((s, i) => s + (i.currency === base ? i.amount : i.amount / (rates.find((r) => r.code === i.currency)?.rate || 1)), 0)
    const totalAll = allItems.reduce((s, i) => s + (i.currency === base ? i.amount : i.amount / (rates.find((r) => r.code === i.currency)?.rate || 1)), 0)
    const share = members.length > 0 ? totalAll / members.length : 0
    return { member: m, paid, share, balance: paid - share }
  })

  return (
    <div className="space-y-4">
      <PageHeader
        title="Finanzas compartidas"
        subtitle="Gestión colaborativa del hogar: miembros, listas de gastos y compras."
        actions={
          <>
            <Button variant="outline" onClick={() => { setEditingMember(null); setMemberOpen(true) }} className="gap-1.5">
              <Users className="h-4 w-4" /> Miembro
            </Button>
            <Button onClick={() => { setEditingList(null); setListOpen(true) }} className="gap-1.5 bg-primary">
              <Plus className="h-4 w-4" /> Nueva lista
            </Button>
          </>
        }
      />

      {/* Miembros */}
      <Card className="py-3">
        <CardContent className="px-4">
          <p className="mb-2 text-sm font-medium text-muted-foreground">Miembros del hogar ({members.length})</p>
          <div className="flex flex-wrap gap-2">
            {members.map((m) => (
              <div key={m.id} className="group flex items-center gap-2 rounded-full border py-1 pl-1 pr-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold text-white" style={{ background: m.color }}>
                  {m.name.charAt(0).toUpperCase()}
                </div>
                <div className="pr-1">
                  <p className="text-sm font-medium leading-none">{m.name}</p>
                  <p className="text-[0.625rem] text-muted-foreground">{m.role === 'admin' ? 'Administrador' : 'Miembro'}</p>
                </div>
                <button onClick={() => { setEditingMember(m); setMemberOpen(true) }} className="rounded-full p-1 hover:bg-muted" aria-label={`Editar ${m.name}`}>
                  <Pencil className="h-3 w-3 text-muted-foreground" />
                </button>
                <button onClick={() => setDeletingMember(m)} className="rounded-full p-1 hover:bg-muted" aria-label={`Eliminar ${m.name}`}>
                  <Trash2 className="h-3 w-3 text-muted-foreground hover:text-destructive" />
                </button>
              </div>
            ))}
            {members.length === 0 && <p className="text-sm text-muted-foreground">Agrega miembros para compartir gastos.</p>}
          </div>
        </CardContent>
      </Card>

      {/* Saldos por persona */}
      {members.length > 1 && (
        <Card className="py-3">
          <CardContent className="px-4">
            <p className="mb-2 text-sm font-medium text-muted-foreground">Balance del grupo</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {balances.map(({ member, paid, share, balance }) => (
                <div key={member.id} className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
                  <span className="flex items-center gap-2 font-medium">
                    <span className="h-3 w-3 rounded-full" style={{ background: member.color }} />
                    {member.name}
                  </span>
                  <span className="text-xs text-muted-foreground">pagó <Money amount={paid} currency={base} /> · le toca <Money amount={share} currency={base} /></span>
                  <span className={cn('tabular font-semibold', balance >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400')}>
                    {balance >= 0 ? 'A favor: ' : 'Debe: '}
                    <Money amount={Math.abs(balance)} currency={base} />
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Listas */}
      {data.sharedLists.length === 0 ? (
        <EmptyState
          title="Sin listas compartidas"
          hint="Crea listas de gastos o compras para organizar el hogar con otras personas."
          action={<Button onClick={() => setListOpen(true)} className="bg-primary">Crear primera lista</Button>}
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-[repeat(auto-fit,minmax(min(100%,22rem),1fr))] lg:grid-cols-[repeat(auto-fit,minmax(min(100%,24rem),1fr))]">
          {data.sharedLists.map((list) => {
            const items = data.sharedItems.filter((i) => i.listId === list.id)
            const total = items.reduce((s, i) => s + i.amount, 0)
            return (
              <Card key={list.id} className="py-4">
                <CardContent className="space-y-2 px-4">
                  <div className="flex items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{list.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {list.kind === 'compras' ? 'Lista de compras' : 'Gastos compartidos'} · {items.length} ítems · {formatMoney(total, list.kind === 'compras' ? items[0]?.currency ?? base : base, rates)}
                      </p>
                    </div>
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => { setEditingList(list); setListOpen(true) }} aria-label={`Editar ${list.name}`}>
                      <Pencil className="h-4 w-4 text-muted-foreground" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setDeletingList(list)} aria-label={`Eliminar ${list.name}`}>
                      <Trash2 className="h-4 w-4 text-muted-foreground hover:text-destructive" />
                    </Button>
                  </div>

                  <div className="max-h-64 space-y-1 overflow-y-auto scrollbar-thin">
                    {items.map((item) => {
                      const paidBy = members.find((m) => m.id === item.paidById)
                      return (
                        <div key={item.id} className={cn('flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-sm', item.done && 'opacity-60')}>
                          <Checkbox
                            checked={item.done}
                            onCheckedChange={(v) => void update('sharedItems', { ...item, done: v === true }).then(() => toast.success(v ? 'Ítem completado' : 'Ítem pendiente')).catch(() => toast.error('No se pudo actualizar'))}
                            aria-label={`Completar ${item.name}`}
                          />
                          <div className="min-w-0 flex-1">
                            <p className={cn('truncate font-medium', item.done && 'line-through')}>{item.name}</p>
                            {item.amount > 0 && (
                              <p className="text-xs text-muted-foreground">
                                <Money amount={item.amount} currency={item.currency} />{paidBy ? ` · pagó ${paidBy.name}` : ''}
                              </p>
                            )}
                          </div>
                          <button onClick={() => { setItemFor(list); setEditingItem(item) }} className="rounded p-1 hover:bg-muted" aria-label={`Editar ${item.name}`}>
                            <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
                          </button>
                          <button
                            onClick={() => void remove('sharedItems', item.id).then(() => toast.success('Ítem eliminado')).catch(() => toast.error('No se pudo eliminar'))}
                            className="rounded p-1 hover:bg-muted" aria-label={`Eliminar ${item.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-muted-foreground hover:text-destructive" />
                          </button>
                        </div>
                      )
                    })}
                    {items.length === 0 && <p className="py-2 text-center text-xs text-muted-foreground">Sin ítems todavía.</p>}
                  </div>

                  <Button size="sm" variant="outline" className="w-full gap-1" onClick={() => { setItemFor(list); setEditingItem(null) }}>
                    <Plus className="h-3.5 w-3.5" /> Agregar ítem
                  </Button>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      <MemberDialog open={memberOpen} onOpenChange={setMemberOpen} editing={editingMember} />
      <SharedListDialog open={listOpen} onOpenChange={setListOpen} editing={editingList} />
      {itemFor && <SharedItemDialog open onOpenChange={(o) => { if (!o) { setItemFor(null); setEditingItem(null) } }} list={itemFor} editing={editingItem} />}

      <AlertDialog open={!!deletingList} onOpenChange={(o) => { if (!o) setDeletingList(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar la lista “{deletingList?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>Se eliminarán también todos sus ítems.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={onDeleteList} className="bg-destructive text-white hover:bg-destructive/90">Eliminar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!deletingMember} onOpenChange={(o) => { if (!o) setDeletingMember(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar a “{deletingMember?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>Los ítems que pagó quedarán sin responsable asignado.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={onDeleteMember} className="bg-destructive text-white hover:bg-destructive/90">Eliminar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
