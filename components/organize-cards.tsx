'use client'

// Organización en Ajustes (como la app de referencia):
// - Etiquetas: define etiquetas para filtrar movimientos
// - Reglas automáticas: asigna categorías por palabra clave
// - Filtros guardados: aplica combinaciones de filtros con un toque
import { useState } from 'react'
import { useApp, safeAction } from '@/lib/store'
import { toast } from 'sonner'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { CategoryIcon } from '@/components/ui-bits'
import { cn } from '@/lib/utils'
import { Tags, Workflow, Filter, Plus, Pencil, Trash2, Check, X, ArrowRight, Loader2 } from 'lucide-react'

const TAG_COLORS = ['#F97316', '#EF4444', '#22C55E', '#3B82F6', '#8B5CF6', '#EC4899', '#14B8A6', '#EAB308', '#64748B']

// ---------------- Etiquetas ----------------
export function TagsCard() {
  const { data, create, update, remove } = useApp()
  const [name, setName] = useState('')
  const [color, setColor] = useState(TAG_COLORS[0])
  const [editing, setEditing] = useState<{ id: string; name: string; color: string } | null>(null)
  const [deleting, setDeleting] = useState<{ id: string; name: string; uses: number } | null>(null)
  const [busy, setBusy] = useState(false)
  if (!data) return null

  const usesOf = (tagId: string) => data.transactions.filter((t) => (t.tagIds || '').split(',').includes(tagId)).length

  async function addTag() {
    if (!name.trim()) { toast.error('Escribe un nombre para la etiqueta'); return }
    setBusy(true)
    const ok = await safeAction(async () => { await create('tags', { name: name.trim(), color }) }, 'No se pudo crear la etiqueta')
    setBusy(false)
    if (ok) { setName(''); toast.success('Etiqueta creada') }
  }

  async function saveEdit() {
    if (!editing || !editing.name.trim()) return
    setBusy(true)
    const ok = await safeAction(async () => { await update('tags', { id: editing.id, name: editing.name.trim(), color: editing.color }) }, 'No se pudo actualizar')
    setBusy(false)
    if (ok) { setEditing(null); toast.success('Etiqueta actualizada') }
  }

  const swatches = (value: string, onPick: (c: string) => void) => (
    <div className="flex flex-wrap gap-1.5">
      {TAG_COLORS.map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => onPick(c)}
          aria-label={`Color ${c}`}
          className={cn('h-6 w-6 rounded-full ring-2 ring-offset-2 ring-offset-card transition-all dark:ring-offset-card', value === c ? 'ring-foreground' : 'ring-transparent hover:ring-muted-foreground/40')}
          style={{ background: c }}
        />
      ))}
    </div>
  )

  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><Tags className="h-5 w-5 text-primary" /> Etiquetas</CardTitle></CardHeader>
      <CardContent className="space-y-3 px-4">
        <p className="text-sm text-muted-foreground">Define etiquetas para filtrar (ej. «Viaje Cusco», «Trabajo»). Se asignan al registrar o editar un movimiento.</p>

        <div className="space-y-2 rounded-lg border p-3">
          <div className="flex gap-2">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nueva etiqueta" className="h-9" aria-label="Nombre de la nueva etiqueta" onKeyDown={(e) => { if (e.key === 'Enter') void addTag() }} />
            <Button size="sm" onClick={() => void addTag()} disabled={busy} className="h-9 gap-1 bg-primary"><Plus className="h-4 w-4" /> Crear</Button>
          </div>
          {swatches(color, setColor)}
        </div>

        {data.tags.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aún no hay etiquetas. Crea la primera arriba.</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {data.tags.map((t) => (
              <li key={t.id} className="flex items-center gap-2 px-3 py-2">
                {editing?.id === t.id ? (
                  <>
                    <span className="h-4 w-4 shrink-0 rounded-full" style={{ background: editing.color }} />
                    <Input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className="h-8" aria-label="Editar nombre de etiqueta" onKeyDown={(e) => { if (e.key === 'Enter') void saveEdit() }} />
                    <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => void saveEdit()} aria-label="Guardar etiqueta"><Check className="h-4 w-4 text-green-600" /></Button>
                    <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setEditing(null)} aria-label="Cancelar edición"><X className="h-4 w-4" /></Button>
                  </>
                ) : (
                  <>
                    <span className="h-4 w-4 shrink-0 rounded-full" style={{ background: t.color }} />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{t.name}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">{usesOf(t.id)} uso{usesOf(t.id) === 1 ? '' : 's'}</span>
                    <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setEditing({ id: t.id, name: t.name, color: t.color })} aria-label={`Editar ${t.name}`}><Pencil className="h-3.5 w-3.5 text-muted-foreground" /></Button>
                    <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setDeleting({ id: t.id, name: t.name, uses: usesOf(t.id) })} aria-label={`Eliminar ${t.name}`}><Trash2 className="h-3.5 w-3.5 text-muted-foreground hover:text-destructive" /></Button>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}

        {editing && (
          <div className="rounded-lg border p-3">
            <p className="mb-2 text-sm font-medium">Color de «{editing.name}»</p>
            {swatches(editing.color, (c) => setEditing({ ...editing, color: c }))}
          </div>
        )}
      </CardContent>

      <AlertDialog open={!!deleting} onOpenChange={(o) => { if (!o) setDeleting(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar la etiqueta «{deleting?.name}»?</AlertDialogTitle>
            <AlertDialogDescription>
              Se quitará de {deleting?.uses ?? 0} movimiento{(deleting?.uses ?? 0) === 1 ? '' : 's'} (los movimientos no se borran). Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (!deleting) return
                const ok = await safeAction(() => remove('tags', deleting.id), 'No se pudo eliminar')
                if (ok) toast.success('Etiqueta eliminada')
                setDeleting(null)
              }}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  )
}

// ---------------- Reglas automáticas ----------------
export function RulesCard() {
  const { data, create, update, remove } = useApp()
  const [keyword, setKeyword] = useState('')
  const [field, setField] = useState('both')
  const [kind, setKind] = useState('any')
  const [categoryId, setCategoryId] = useState('')
  const [deleting, setDeleting] = useState<{ id: string; keyword: string } | null>(null)
  const [busy, setBusy] = useState(false)
  if (!data) return null

  const parents = data.categories.filter((c) => !c.parentId)
  const catName = (id: string) => {
    const c = data.categories.find((x) => x.id === id)
    if (!c) return '—'
    if (c.parentId) {
      const p = data.categories.find((x) => x.id === c.parentId)
      return p ? `${p.name} → ${c.name}` : c.name
    }
    return c.name
  }
  const FIELD_LABEL: Record<string, string> = { both: 'Concepto o nota', merchant: 'Solo concepto', note: 'Solo nota' }
  const KIND_LABEL: Record<string, string> = { any: 'Gastos e ingresos', expense: 'Gastos', income: 'Ingresos' }

  async function addRule() {
    if (!keyword.trim()) { toast.error('Escribe la palabra clave'); return }
    if (!categoryId) { toast.error('Elige la categoría a asignar'); return }
    setBusy(true)
    const ok = await safeAction(async () => { await create('rules', { keyword: keyword.trim(), field, kind, categoryId, active: true }) }, 'No se pudo crear la regla')
    setBusy(false)
    if (ok) { setKeyword(''); setCategoryId(''); toast.success('Regla creada: se aplicará en los próximos registros') }
  }

  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><Workflow className="h-5 w-5 text-primary" /> Reglas automáticas</CardTitle></CardHeader>
      <CardContent className="space-y-3 px-4">
        <p className="text-sm text-muted-foreground">Asigna categorías automáticamente: si el concepto o la nota contiene la palabra clave, la categoría se pone sola (voz, manual, plantillas e importación).</p>

        <div className="space-y-2 rounded-lg border p-3">
          <div className="flex gap-2">
            <Input value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="Palabra clave (ej. plaza vea)" className="h-9" aria-label="Palabra clave de la regla" onKeyDown={(e) => { if (e.key === 'Enter') void addRule() }} />
            <Button size="sm" onClick={() => void addRule()} disabled={busy} className="h-9 gap-1 bg-primary">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Crear</Button>
          </div>
          <div className="grid gap-2 grid-cols-1 sm:grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] lg:grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),1fr))]">
            <Select value={field} onValueChange={setField}>
              <SelectTrigger className="h-9" aria-label="Dónde buscar"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="both">Concepto o nota</SelectItem>
                <SelectItem value="merchant">Solo concepto</SelectItem>
                <SelectItem value="note">Solo nota</SelectItem>
              </SelectContent>
            </Select>
            <Select value={kind} onValueChange={setKind}>
              <SelectTrigger className="h-9" aria-label="Tipo de movimiento"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="any">Gastos e ingresos</SelectItem>
                <SelectItem value="expense">Gastos</SelectItem>
                <SelectItem value="income">Ingresos</SelectItem>
              </SelectContent>
            </Select>
            <Select value={categoryId} onValueChange={setCategoryId}>
              <SelectTrigger className="h-9" aria-label="Categoría a asignar"><SelectValue placeholder="Categoría destino" /></SelectTrigger>
              <SelectContent>
                {parents.map((p) => (
                  <div key={p.id}>
                    <SelectItem value={p.id}>{p.name}</SelectItem>
                    {data.categories.filter((s) => s.parentId === p.id).map((s) => (
                      <SelectItem key={s.id} value={s.id}>— {s.name}</SelectItem>
                    ))}
                  </div>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {data.rules.length === 0 ? (
          <p className="text-sm text-muted-foreground">Sin reglas por ahora. Ejemplo: «netflix» → Entretenimiento · Streaming.</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {data.rules.map((r) => (
              <li key={r.id} className="flex items-center gap-2 px-3 py-2">
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold">«{r.keyword}»</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                {(() => {
                  const c = data.categories.find((x) => x.id === r.categoryId)
                  return c ? <CategoryIcon category={c} size={22} /> : null
                })()}
                <span className="min-w-0 flex-1 truncate text-sm">{catName(r.categoryId)}</span>
                <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">{KIND_LABEL[r.kind] ?? r.kind} · {FIELD_LABEL[r.field] ?? r.field}</span>
                <Switch
                  checked={r.active}
                  onCheckedChange={(v) => void safeAction(() => update('rules', { id: r.id, active: v }), 'No se pudo actualizar')}
                  aria-label={`Activar regla ${r.keyword}`}
                />
                <span className="shrink-0 text-xs tabular text-muted-foreground" title="Veces aplicada">{r.timesApplied}×</span>
                <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setDeleting({ id: r.id, keyword: r.keyword })} aria-label={`Eliminar regla ${r.keyword}`}><Trash2 className="h-3.5 w-3.5 text-muted-foreground hover:text-destructive" /></Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>

      <AlertDialog open={!!deleting} onOpenChange={(o) => { if (!o) setDeleting(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar la regla «{deleting?.keyword}»?</AlertDialogTitle>
            <AlertDialogDescription>Los movimientos ya categorizados no cambian. Esta acción no se puede deshacer.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (!deleting) return
                const ok = await safeAction(() => remove('rules', deleting.id), 'No se pudo eliminar')
                if (ok) toast.success('Regla eliminada')
                setDeleting(null)
              }}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  )
}

// ---------------- Filtros guardados ----------------
export function SavedFiltersCard() {
  const { data, remove, setRecordsFilters, setView } = useApp()
  const [deleting, setDeleting] = useState<{ id: string; name: string } | null>(null)
  if (!data) return null

  const catName = (id: string) => id === 'all' ? null : data.categories.find((c) => c.id === id)?.name
  const accName = (id: string) => id === 'all' ? null : data.accounts.find((a) => a.id === id)?.name
  const tagName = (id: string) => id === 'all' ? null : data.tags.find((t) => t.id === id)?.name
  const RANGE_LABEL: Record<string, string> = { '7': '7 días', '30': '30 días', '12w': '12 semanas', '6m': '6 meses', '1y': '1 año' }
  const KIND_LABEL: Record<string, string | null> = { all: null, expense: 'Gastos', income: 'Ingresos', transfer: 'Transferencias' }

  type SavedFilterItem = NonNullable<typeof data>["savedFilters"][number]
  function apply(f: SavedFilterItem) {
    setRecordsFilters({ query: f.query, kind: f.kind, categoryId: f.categoryId, accountId: f.accountId, month: f.month, tagId: f.tagId, range: f.range })
    setView('records')
    toast.success(`Filtro «${f.name}» aplicado`)
  }

  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><Filter className="h-5 w-5 text-primary" /> Filtros guardados</CardTitle></CardHeader>
      <CardContent className="space-y-3 px-4">
        <p className="text-sm text-muted-foreground">Guarda combinaciones de filtros desde <span className="font-medium text-foreground">Registros → Guardar filtro</span> y aplícalas aquí con un toque.</p>
        {data.savedFilters.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aún no hay filtros guardados.</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {data.savedFilters.map((f) => {
              const bits = [
                KIND_LABEL[f.kind] ?? null,
                catName(f.categoryId),
                accName(f.accountId),
                f.month !== 'all' ? `Mes ${f.month}` : null,
                tagName(f.tagId) ? `#${tagName(f.tagId)}` : null,
                RANGE_LABEL[f.range] ?? null,
                f.query ? `«${f.query}»` : null,
              ].filter(Boolean)
              return (
                <li key={f.id} className="flex items-center gap-2 px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{f.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{bits.length ? bits.join(' · ') : 'Sin condiciones'}</p>
                  </div>
                  <Button size="sm" variant="outline" className="h-8 shrink-0" onClick={() => apply(f)}>Aplicar</Button>
                  <Button size="icon" variant="ghost" className="h-8 w-8 shrink-0" onClick={() => setDeleting({ id: f.id, name: f.name })} aria-label={`Eliminar filtro ${f.name}`}><Trash2 className="h-3.5 w-3.5 text-muted-foreground hover:text-destructive" /></Button>
                </li>
              )
            })}
          </ul>
        )}
      </CardContent>

      <AlertDialog open={!!deleting} onOpenChange={(o) => { if (!o) setDeleting(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar el filtro «{deleting?.name}»?</AlertDialogTitle>
            <AlertDialogDescription>Solo se borra el filtro guardado; tus movimientos no cambian.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (!deleting) return
                const ok = await safeAction(() => remove('savedFilters', deleting.id), 'No se pudo eliminar')
                if (ok) toast.success('Filtro eliminado')
                setDeleting(null)
              }}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  )
}
