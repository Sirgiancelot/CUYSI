'use client'

import { create } from 'zustand'
import type { AppData } from '@/lib/finance'
import { PRO_GATED_ENTITIES, useProUi } from '@/lib/pro'

export type ViewKey =
  | 'dashboard' | 'accounts' | 'records' | 'stats' | 'investments' | 'planned'
  | 'budgets' | 'debts' | 'goals' | 'shared' | 'assistant' | 'lists'
  | 'loyalty' | 'warranties' | 'categories' | 'rates' | 'settings' | 'email'

export type EntityKey =
  | 'accounts' | 'categories' | 'transactions' | 'goals' | 'contributions' | 'debts'
  | 'debtPayments' | 'investments' | 'budgets' | 'planned' | 'rates' | 'members'
  | 'sharedLists' | 'sharedItems' | 'templates' | 'shoppingLists' | 'shoppingItems'
  | 'loyaltyCards' | 'warranties' | 'tags' | 'rules' | 'savedFilters'

export interface TxDialogState {
  open: boolean
  kind: 'expense' | 'income' | 'transfer'
  editingId: string | null
  prefill: Record<string, unknown> | null
}

// R82 · Caché local de arranque: la última respuesta de /api/data se
// guarda en el dispositivo y en la siguiente apertura se PINTA de
// inmediato (stale-while-revalidate) — cuando la intro termina a los
// 4 s la app ya está abierta y lista para trabajar, aunque la red
// tarde en responder.
const DATA_CACHE_KEY = 'mw-data-cache-v1'

const ENTITY_LIST_KEY: Record<EntityKey, keyof Omit<AppData, 'settings'>> = {
  accounts: 'accounts', categories: 'categories', transactions: 'transactions',
  goals: 'goals', contributions: 'contributions', debts: 'debts',
  debtPayments: 'debtPayments', investments: 'investments', budgets: 'budgets',
  planned: 'planned', rates: 'rates', members: 'members',
  sharedLists: 'sharedLists', sharedItems: 'sharedItems',
  templates: 'templates', shoppingLists: 'shoppingLists', shoppingItems: 'shoppingItems',
  loyaltyCards: 'loyaltyCards', warranties: 'warranties',
  tags: 'tags', rules: 'rules', savedFilters: 'savedFilters',
}

interface AppState {
  data: AppData | null
  loading: boolean
  error: string | null
  view: ViewKey
  /** Vista desde la que se llegó a la actual: permite al botón «Volver»
   *  de la ventana de Registros regresar a donde estaba el usuario. */
  prevView: ViewKey
  recordsFilters: { query: string; kind: string; categoryId: string; accountId: string; month: string; tagId: string; range: string }
  txDialog: TxDialogState
  tplDialog: { open: boolean; editingId: string | null }
  photoViewer: { open: boolean; txId: string | null; title: string }
  tourOpen: boolean
  load: () => Promise<void>
  /** R151 · Refresco SILENCIOSO desde el servidor: igual que load() pero sin
   *  tocar loading ni mostrar errores. Se usa para que todo lo que hace el
   *  usuario (cuentas borradas, movimientos, ajustes) se vea AL INSTANTE en
   *  cualquier pestaña/dispositivo abierto, sin recargar la aplicación. */
  refresh: () => Promise<void>
  setView: (v: ViewKey) => void
  /** Vuelve a la vista previa (o a Inicio si no hay a dónde volver). */
  goBack: () => void
  setRecordsFilters: (f: Partial<AppState['recordsFilters']>) => void
  openTx: (opts?: { kind?: TxDialogState['kind']; editingId?: string | null; prefill?: Record<string, unknown> | null }) => void
  closeTx: () => void
  openTpl: (editingId?: string | null) => void
  closeTpl: () => void
  openPhoto: (txId: string, title: string) => void
  closePhoto: () => void
  create: (entity: EntityKey, payload: Record<string, unknown>) => Promise<unknown>
  update: (entity: EntityKey | 'settings', payload: Record<string, unknown> & { id?: string; key?: string }) => Promise<unknown>
  remove: (entity: EntityKey | 'settings', id: string) => Promise<void>
  setSetting: (key: string, value: string) => Promise<void>
  setTourOpen: (v: boolean) => void
}

// R136 · MODO GRATUITO: en las secciones PRO (Ahorro y deudas, Organización
// y Familia y ayuda) NO se puede crear, editar ni borrar nada — solo ver y
// leer (pedido del usuario). El servidor también lo valida (403), pero al
// bloquear aquí mismo la acción abre de una la ventana con los planes y no
// viaja ninguna petición inútil.
const ENTIDADES_PRO: ReadonlySet<string> = new Set<string>(PRO_GATED_ENTITIES)

function bloquearSiPro(entity: string): boolean {
  if (!ENTIDADES_PRO.has(entity)) return false
  const settings = useApp.getState().data?.settings
  const vence = settings?.proExpiresAt ? Date.parse(settings.proExpiresAt) : NaN
  if (Number.isFinite(vence) && vence > Date.now()) return false
  useProUi.getState().openPro()
  return true
}

export const useApp = create<AppState>((set, get) => ({
  data: null,
  loading: true,
  error: null,
  view: 'dashboard',
  prevView: 'dashboard',
  recordsFilters: { query: '', kind: 'all', categoryId: 'all', accountId: 'all', month: 'all', tagId: 'all', range: '30' },
  txDialog: { open: false, kind: 'expense', editingId: null, prefill: null },
  tplDialog: { open: false, editingId: null },
  photoViewer: { open: false, txId: null, title: '' },
  tourOpen: false,

  openTx: (opts) => set((s) => ({
    txDialog: {
      open: true,
      kind: opts?.kind ?? s.txDialog.kind,
      editingId: opts?.editingId ?? null,
      prefill: opts?.prefill ?? null,
    },
  })),
  closeTx: () => set({ txDialog: { open: false, kind: 'expense', editingId: null, prefill: null } }),
  openTpl: (editingId = null) => set({ tplDialog: { open: true, editingId } }),
  closeTpl: () => set({ tplDialog: { open: false, editingId: null } }),
  openPhoto: (txId, title) => set({ photoViewer: { open: true, txId, title } }),
  closePhoto: () => set({ photoViewer: { open: false, txId: null, title: '' } }),

  load: async () => {
    // R82 · Arranque INSTANTÁNEO (stale-while-revalidate): primero se
    // pinta con lo último guardado en el dispositivo (si existe) y
    // luego se refresca por detrás. Así la app aparece DETRÁS de la
    // intro desde el primer segundo y a los 4 s está lista para
    // trabajar aunque /api/data tarde.
    if (typeof window !== 'undefined' && !get().data) {
      try {
        const raw = window.localStorage.getItem(DATA_CACHE_KEY)
        if (raw) {
          const cached = JSON.parse(raw) as AppData
          if (cached && Array.isArray(cached.accounts) && cached.settings) {
            set({ data: cached })
          }
        }
      } catch {
        /* caché corrupta o ausente: se ignora y se sigue a la red */
      }
    }
    set({ loading: true, error: null })
    try {
      // R117 · TIEMPO MÁXIMO DE ESPERA (capturas de Brave del usuario:
      // «ahora aparece esto y no carga la aplicación» — el arranque se
      // quedó en el splash del logo y la frase más de 17 s). En un
      // navegador SIN caché local, el único camino a #mw-app-ready es
      // este fetch; en red móvil lenta o a medio cortarse la petición
      // puede quedar colgada MINUTOS sin éxito ni error: ni datos,
      // ni tarjeta de error, y el arranque (R116) no se retira nunca.
      // Ahora el fetch se aborta a los 15 s: si no hubo caché local,
      // aparece la tarjeta «No se pudo cargar la aplicación» con su
      // botón Reintentar (y el arranque deja verla); si la había, la
      // app sigue usable en modo desconectado.
      const control = new AbortController()
      const plazo = window.setTimeout(() => control.abort(), 15000)
      try {
        // El abort cubre TAMBIÉN la lectura del cuerpo: un res.json()
        // colgado en red a medio morir cae igual en el catch de abajo.
        const res = await fetch('/api/data', { cache: 'no-store', signal: control.signal })
        if (!res.ok) throw new Error(await res.text())
        const data = (await res.json()) as AppData
        set({ data, loading: false })
        try {
          window.localStorage.setItem(DATA_CACHE_KEY, JSON.stringify(data))
        } catch {
          /* almacenamiento lleno: la app funciona igual sin caché */
        }
      } finally {
        window.clearTimeout(plazo)
      }
    } catch (err) {
      console.error(err)
      // R82 · Con caché local válida NO mostramos la tarjeta de error:
      // la app sigue usable con los datos del dispositivo (sin conexión).
      if (!get().data) {
        set({ error: 'No se pudo cargar los datos. Revisa tu conexión e inténtalo de nuevo.', loading: false })
      } else {
        set({ loading: false })
      }
    }
  },

  // R151 · Refresco silencioso: trae la data fresca del servidor y la pinta
  // sin parpadeos. Si no hay red, se conserva lo que hay en pantalla.
  refresh: async () => {
    try {
      const res = await fetch('/api/data', { cache: 'no-store' })
      if (!res.ok) return
      const data = (await res.json()) as AppData
      if (!data || !Array.isArray(data.accounts) || !data.settings) return
      set({ data })
      try {
        window.localStorage.setItem(DATA_CACHE_KEY, JSON.stringify(data))
      } catch {
        /* almacenamiento lleno: la app funciona igual sin caché */
      }
    } catch {
      /* sin conexión o petición abortada: se mantiene la data actual */
    }
  },

  setView: (v) => set((s) => (s.view === v ? s : { prevView: s.view, view: v })),
  goBack: () => set((s) => {
    const target = s.prevView && s.prevView !== s.view ? s.prevView : 'dashboard'
    return { prevView: s.view, view: target }
  }),
  setTourOpen: (v) => set({ tourOpen: v }),
  setRecordsFilters: (f) => set((s) => ({ recordsFilters: { ...s.recordsFilters, ...f } })),

  create: async (entity, payload) => {
    if (bloquearSiPro(entity)) throw new Error('Sección PRO: actívala para crear datos')
    const res = await fetch(`/api/${entity}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const json = await res.json()
    if (!res.ok) throw new Error(json.error ?? 'Error al guardar')
    const listKey = ENTITY_LIST_KEY[entity]
    set((s) => {
      if (!s.data) return s
      const list = s.data[listKey] as unknown as Record<string, unknown>[]
      return { data: { ...s.data, [listKey]: [...list, json.item] } }
    })
    return json.item
  },

  update: async (entity, payload) => {
    if (entity !== 'settings' && bloquearSiPro(entity)) throw new Error('Sección PRO: actívala para editar datos')
    const res = await fetch(`/api/${entity}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const json = await res.json()
    if (!res.ok) throw new Error(json.error ?? 'Error al guardar')
    if (entity === 'settings') {
      set((s) => {
        if (!s.data) return s
        return { data: { ...s.data, settings: { ...s.data.settings, [payload.key as string]: payload.value as string } } }
      })
      return json.item
    }
    const listKey = ENTITY_LIST_KEY[entity]
    set((s) => {
      if (!s.data) return s
      const list = (s.data[listKey] as unknown as Record<string, unknown>[]).map((x) => ((x as { id: string }).id === json.item.id ? json.item : x))
      return { data: { ...s.data, [listKey]: list } }
    })
    return json.item
  },

  remove: async (entity, id) => {
    if (entity !== 'settings' && bloquearSiPro(entity)) throw new Error('Sección PRO: actívala para eliminar datos')
    const res = await fetch(`/api/${entity}?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
    if (!res.ok) {
      const json = await res.json().catch(() => ({}))
      throw new Error(json.error ?? 'Error al eliminar')
    }
    if (entity === 'settings') return
    const listKey = ENTITY_LIST_KEY[entity]
    set((s) => {
      if (!s.data) return s
      const list = (s.data[listKey] as unknown as { id: string }[]).filter((x) => x.id !== id)
      return { data: { ...s.data, [listKey]: list } }
    })
  },

  setSetting: async (key, value) => {
    await get().update('settings', { key, value })
  },
}))

/** util: llamar una acción y mostrar toast de error si falla */
export async function safeAction(fn: () => Promise<unknown>, onError?: string) {
  try {
    await fn()
    return true
  } catch (err) {
    console.error(err)
    const { toast } = await import('sonner')
    toast.error(err instanceof Error ? err.message : onError ?? 'Ocurrió un error')
    return false
  }
}
