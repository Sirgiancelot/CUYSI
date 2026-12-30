'use client'

// Categorías ilimitadas con subcategorías, iconos y colores a elección.
// Incluye 50+ tipos sugeridos que se crean con un toque (se omiten las
// que ya existen con el mismo nombre).
import { useState } from 'react'
import { useApp, safeAction } from '@/lib/store'
import { toast } from 'sonner'
import type { Category } from '@/lib/finance'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { EmptyState, CategoryIcon } from '@/components/ui-bits'
import { CategoryDialog } from '@/components/entity-dialogs'
import { Icon } from '@/lib/icons'
import { EXPENSE_SUGGESTIONS, INCOME_SUGGESTIONS } from '@/lib/category-suggestions'
import { Plus, Pencil, Trash2, ChevronRight, Sparkles } from 'lucide-react'

export function CategoriesView() {
  const { data, remove, create } = useApp()
  const [tab, setTab] = useState<'expense' | 'income'>('expense')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<Category | null>(null)
  const [defaultKind, setDefaultKind] = useState<'expense' | 'income'>('expense')
  const [deleting, setDeleting] = useState<Category | null>(null)

  async function onDelete() {
    if (!deleting) return
    try {
      await remove('categories', deleting.id)
      toast.success('Categoría eliminada')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo eliminar')
    }
  }

  if (!data) return null

  const parents = data.categories.filter((c) => !c.parentId && c.kind === tab)
  const usedCount = (id: string) => data.transactions.filter((t) => t.categoryId === id).length

  // Sugerencias que aún no existen (comparación de nombres sin acentos ni mayúsculas)
  const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
  const existing = new Set(data.categories.map((c) => norm(c.name)))
  const suggestions = (tab === 'expense' ? EXPENSE_SUGGESTIONS : INCOME_SUGGESTIONS).filter((s) => !existing.has(norm(s.name)))

  async function addSuggestion(s: { name: string; icon: string; color: string }) {
    const ok = await safeAction(() => create('categories', { name: s.name, kind: tab, icon: s.icon, color: s.color, parentId: null }), 'No se pudo crear la categoría')
    if (ok) toast.success(`Categoría «${s.name}» creada`)
  }

  return (
    <div className="space-y-4">
      {/* Cabecera PROPIA: el botón «Nueva categoría» en la ESQUINA SUPERIOR
          DERECHA, en la MISMA línea del título (no debajo de la descripción) */}
      <div className="mb-1 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-bold tracking-tight sm:text-2xl">Categorías</h1>
          <p className="truncate text-sm text-muted-foreground">{data.categories.length} categorías y subcategorías · ilimitadas</p>
        </div>
        <Button onClick={() => { setEditing(null); setDefaultKind(tab); setDialogOpen(true) }} className="shrink-0 gap-1 bg-primary px-2.5 text-xs sm:gap-1.5 sm:px-3 sm:text-sm">
          <Plus className="h-4 w-4" /> Nueva categoría
        </Button>
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as 'expense' | 'income')}>
        <TabsList>
          <TabsTrigger value="expense">Gastos</TabsTrigger>
          <TabsTrigger value="income">Ingresos</TabsTrigger>
        </TabsList>
      </Tabs>

      {parents.length === 0 ? (
        <EmptyState title="Sin categorías de este tipo" hint="Crea categorías para organizar tus movimientos, o usa una de las sugerencias de abajo con un toque." />
      ) : (
        <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))]">
          {parents.map((cat) => {
            const subs = data.categories.filter((c) => c.parentId === cat.id)
            return (
              <Card key={cat.id} className="py-3">
                <CardContent className="px-3">
                  <div className="flex items-center gap-2.5">
                    <CategoryIcon category={cat} size={36} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{cat.name}</p>
                      <p className="text-xs text-muted-foreground">{usedCount(cat.id)} movimientos{subs.length > 0 ? ` · ${subs.length} subcategorías` : ''}</p>
                    </div>
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => { setEditing(cat); setDialogOpen(true) }} aria-label={`Editar ${cat.name}`}>
                      <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setDeleting(cat)} aria-label={`Eliminar ${cat.name}`}>
                      <Trash2 className="h-3.5 w-3.5 text-muted-foreground hover:text-destructive" />
                    </Button>
                  </div>
                  {subs.length > 0 && (
                    <div className="mt-2 space-y-1 border-l-2 pl-3" style={{ borderColor: cat.color + '55' }}>
                      {subs.map((sub) => (
                        <div key={sub.id} className="flex items-center gap-2 text-sm">
                          <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
                          <Icon name={sub.icon} className="h-4 w-4" style={{ color: sub.color }} />
                          <span className="flex-1 truncate">{sub.name}</span>
                          <span className="text-xs text-muted-foreground">{usedCount(sub.id)}</span>
                          <button onClick={() => { setEditing(sub); setDialogOpen(true) }} className="rounded p-1 hover:bg-muted" aria-label={`Editar ${sub.name}`}>
                            <Pencil className="h-3 w-3 text-muted-foreground" />
                          </button>
                          <button onClick={() => setDeleting(sub)} className="rounded p-1 hover:bg-muted" aria-label={`Eliminar ${sub.name}`}>
                            <Trash2 className="h-3 w-3 text-muted-foreground hover:text-destructive" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {/* Sugerencias: 50 tipos de gasto + 10 de ingreso, un toque para crear */}
      <Card>
        <CardContent className="px-4 py-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <Sparkles className="h-4 w-4 text-primary" /> Tipos sugeridos ({suggestions.length})
            </p>
            <p className="text-xs text-muted-foreground">Un toque para crear</p>
          </div>
          {suggestions.length === 0 ? (
            <p className="py-2 text-sm text-muted-foreground">¡Ya tienes todas las sugerencias creadas! Puedes crear más con «Nueva categoría», eligiendo entre 200 iconos organizados por tipo.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {suggestions.map((s) => (
                <button
                  key={s.name}
                  onClick={() => void addSuggestion(s)}
                  className="flex items-center gap-1.5 rounded-full border py-1 pl-1 pr-3 text-sm transition-colors hover:bg-muted"
                  aria-label={`Crear categoría ${s.name}`}
                  title={`Crear categoría «${s.name}»`}
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full" style={{ background: s.color + '1F' }}>
                    <Icon name={s.icon} className="h-3.5 w-3.5" style={{ color: s.color }} />
                  </span>
                  {s.name}
                  <Plus className="h-3.5 w-3.5 text-muted-foreground" />
                </button>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <CategoryDialog open={dialogOpen} onOpenChange={setDialogOpen} editing={editing} defaultKind={defaultKind} />

      <AlertDialog open={!!deleting} onOpenChange={(o) => { if (!o) setDeleting(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar “{deleting?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              {usedCount(deleting?.id ?? '') > 0
                ? `Esta categoría tiene ${usedCount(deleting?.id ?? '')} movimientos asociados: quedarán como “Sin categoría”.`
                : 'Esta acción no se puede deshacer.'}
            </AlertDialogDescription>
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
