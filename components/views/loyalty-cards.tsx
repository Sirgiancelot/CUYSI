'use client'

// Tarjetas de fidelidad: guarda tus tarjetas de tiendas y programas de puntos
// en un solo lugar, con copia rápida del número al portapapeles.
import { useState } from 'react'
import { useApp } from '@/lib/store'
import { toast } from 'sonner'
import type { LoyaltyCard } from '@/lib/finance'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { EmptyState, PageHeader } from '@/components/ui-bits'
import { LoyaltyCardDialog } from '@/components/entity-dialogs'
import { Icon } from '@/lib/icons'
import { Plus, Pencil, Trash2, Copy, Search } from 'lucide-react'
import { cn } from '@/lib/utils'

export function LoyaltyCardsView() {
  const { data, remove } = useApp()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<LoyaltyCard | null>(null)
  const [deleting, setDeleting] = useState<LoyaltyCard | null>(null)
  const [query, setQuery] = useState('')

  const cards = (data?.loyaltyCards ?? []).filter((c) => !c.archived && c.name.toLowerCase().includes(query.toLowerCase()))

  async function onDelete() {
    if (!deleting) return
    try {
      await remove('loyaltyCards', deleting.id)
      toast.success('Tarjeta eliminada')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo eliminar')
    }
  }

  async function copyNumber(card: LoyaltyCard) {
    if (!card.cardNumber) return
    try {
      await navigator.clipboard.writeText(card.cardNumber)
      toast.success(`Número de ${card.name} copiado`)
    } catch {
      toast.error('No se pudo copiar el número')
    }
  }

  if (!data) return null

  return (
    <div className="space-y-4">
      <PageHeader
        title="Tarjetas de fidelidad"
        subtitle={`${data.loyaltyCards.length} tarjeta${data.loyaltyCards.length === 1 ? '' : 's'} guardada${data.loyaltyCards.length === 1 ? '' : 's'} en un solo lugar`}
        actions={
          <Button onClick={() => { setEditing(null); setDialogOpen(true) }} className="gap-1.5 bg-primary">
            <Plus className="h-4 w-4" /> Nueva tarjeta
          </Button>
        }
      />

      {data.loyaltyCards.length === 0 ? (
        <EmptyState
          title="Guarda tus tarjetas de fidelidad en un solo lugar"
          hint="Gestiona aquí todas tus tarjetas de fidelidad: tiendas, farmacias, programas de puntos. Toca el botón para añadir la primera."
          action={<Button onClick={() => setDialogOpen(true)} className="gap-1.5 bg-primary"><Plus className="h-4 w-4" /> Añadir la primera</Button>}
        />
      ) : (
        <>
          {data.loyaltyCards.length > 3 && (
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar tarjeta…"
                className="w-full rounded-xl border bg-card py-2.5 pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-primary/40"
                aria-label="Buscar tarjeta de fidelidad"
              />
            </div>
          )}
          {cards.length === 0 ? (
            <EmptyState title="Sin resultados" hint={`Ninguna tarjeta coincide con “${query}”.`} />
          ) : (
            <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),1fr))] lg:grid-cols-[repeat(auto-fit,minmax(min(100%,26rem),1fr))]">
              {cards.map((c) => (
                <Card key={c.id} className="overflow-hidden py-0">
                  {/* Frente estilo tarjeta física */}
                  <div className="relative p-4 text-white" style={{ background: `linear-gradient(135deg, ${c.color} 0%, ${c.color}CC 60%, ${c.color}99 100%)` }}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/25">
                          <Icon name={c.icon} className="h-4.5 w-4.5 text-white" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-bold leading-tight">{c.name}</p>
                          {c.holder && <p className="truncate text-[0.6875rem] text-white/80">{c.holder}</p>}
                        </div>
                      </div>
                      <div className="flex shrink-0 gap-0.5">
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-white hover:bg-white/20" onClick={() => { setEditing(c); setDialogOpen(true) }} aria-label={`Editar ${c.name}`}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-white hover:bg-white/20" onClick={() => setDeleting(c)} aria-label={`Eliminar ${c.name}`}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                    {c.cardNumber ? (
                      <button
                        onClick={() => void copyNumber(c)}
                        className="mt-4 flex w-full items-center justify-between gap-2 rounded-lg bg-black/15 px-3 py-2 text-left font-mono text-[0.9375rem] tracking-wider transition-colors hover:bg-black/25"
                        title="Copiar número"
                      >
                        <span className="truncate">{c.cardNumber}</span>
                        <Copy className="h-4 w-4 shrink-0 text-white/80" />
                      </button>
                    ) : (
                      <p className="mt-4 text-[0.8125rem] italic text-white/75">Sin número registrado</p>
                    )}
                  </div>
                  {c.note && (
                    <CardContent className="px-4 py-2.5">
                      <p className={cn('text-xs leading-relaxed text-muted-foreground whitespace-pre-line')}>{c.note}</p>
                    </CardContent>
                  )}
                </Card>
              ))}
            </div>
          )}
        </>
      )}

      <LoyaltyCardDialog open={dialogOpen} onOpenChange={setDialogOpen} editing={editing} />

      <AlertDialog open={!!deleting} onOpenChange={(o) => { if (!o) setDeleting(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar la tarjeta “{deleting?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>La tarjeta y su número dejarán de estar disponibles. Esta acción no se puede deshacer.</AlertDialogDescription>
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
