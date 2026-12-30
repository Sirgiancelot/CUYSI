'use client'

// Página principal: única ruta visible. Carga los datos y monta el shell.
import { useEffect } from 'react'
import dynamic from 'next/dynamic'
import { useApp, type ViewKey } from '@/lib/store'
import { AppShell } from '@/components/app-shell'
import { Splash, SplashBackdrop } from '@/components/splash'
import { Button } from '@/components/ui/button'

// R131 · CARGA DE VISTAS A PRUEBA DE CACHÉS VIEJAS (usuario: «corrige
// estos errores, por ejemplo al apretar en efectivo en inicio»): cada
// vista vive en un chunk con hash de contenido. Tras un despliegue, el
// SW puede estar sirviendo el HTML guardado de SU build viejo (apertura
// instantánea R126) — al pulsar «Efectivo» se pide el chunk de la vista
// Registros de ESA build vieja, que ya no existe en el servidor: el
// import falla y la app entera caía con «Application error». CURA: si el
// import de una vista falla, la app SE AUTORREPARA — borra TODAS las
// cachés del SW (ahora también acepta el aviso «limpiar») y recarga UNA
// sola vez (tope 1 recarga / 30 s, nunca un bucle). La recarga trae HTML
// fresco con los chunks de SU build y la app queda sana. Si el fallo
// persiste, la frontera de error (src/app/error.tsx) muestra una
// pantalla amable con botón Reintentar en vez del texto crudo de Next.
const MARCA_RECARGA = 'mw-recarga-chunk'
const PLAZO_RECARGA_MS = 30000

function falloImportVista(err: unknown): never {
  try {
    const ultima = Number(window.sessionStorage.getItem(MARCA_RECARGA) || '0')
    if (Date.now() - ultima >= PLAZO_RECARGA_MS) {
      window.sessionStorage.setItem(MARCA_RECARGA, String(Date.now()))
      const limpiar = ('caches' in window)
        ? caches.keys().then((ks) => Promise.all(ks.map((k) => caches.delete(k)))).catch(() => {})
        : Promise.resolve()
      limpiar.then(() => {
        try { navigator.serviceWorker?.controller?.postMessage({ tipo: 'limpiar' }) } catch {}
        window.location.reload()
      }).catch(() => {})
    }
  } catch {}
  throw err
}

// R68 · Carga MÁS RÁPIDO (pedido del usuario): solo Inicio viene en el
// paquete inicial de JavaScript; las demás secciones se traen al vuelo
// la PRIMERA vez que se entran (después quedan listas). La pantalla se
// ve igual; simplemente el navegador descarga menos al arranque.
// R131 · Inicio SIGUE ESTÁTICO (no cambia); las otras 17 vistas pasan por
// vista(), que añade autorreparación si su chunk ya no existe.
import { DashboardView } from '@/components/views/dashboard'
function vista(loader: () => Promise<{ default: React.ComponentType }>) {
  return dynamic(() => loader().catch(falloImportVista))
}
const AccountsView = vista(() => import('@/components/views/accounts').then((m) => ({ default: m.AccountsView })))
const RecordsView = vista(() => import('@/components/views/records').then((m) => ({ default: m.RecordsView })))
const StatsView = vista(() => import('@/components/views/stats').then((m) => ({ default: m.StatsView })))
const GoalsView = vista(() => import('@/components/views/goals').then((m) => ({ default: m.GoalsView })))
const DebtsView = vista(() => import('@/components/views/debts').then((m) => ({ default: m.DebtsView })))
const InvestmentsView = vista(() => import('@/components/views/investments').then((m) => ({ default: m.InvestmentsView })))
const BudgetsView = vista(() => import('@/components/views/budgets').then((m) => ({ default: m.BudgetsView })))
const PlannedView = vista(() => import('@/components/views/planned').then((m) => ({ default: m.PlannedView })))
const ListsView = vista(() => import('@/components/views/lists').then((m) => ({ default: m.ListsView })))
const LoyaltyCardsView = vista(() => import('@/components/views/loyalty-cards').then((m) => ({ default: m.LoyaltyCardsView })))
const WarrantiesView = vista(() => import('@/components/views/warranties').then((m) => ({ default: m.WarrantiesView })))
const SharedView = vista(() => import('@/components/views/shared').then((m) => ({ default: m.SharedView })))
const CategoriesView = vista(() => import('@/components/views/categories').then((m) => ({ default: m.CategoriesView })))
const RatesView = vista(() => import('@/components/views/rates').then((m) => ({ default: m.RatesView })))
const AssistantView = vista(() => import('@/components/views/assistant').then((m) => ({ default: m.AssistantView })))
const SettingsView = vista(() => import('@/components/views/settings').then((m) => ({ default: m.SettingsView })))
const EmailView = vista(() => import('@/components/views/email').then((m) => ({ default: m.EmailView })))

const VIEW_COMPONENTS: Record<ViewKey, React.ComponentType> = {
  dashboard: DashboardView,
  accounts: AccountsView,
  records: RecordsView,
  stats: StatsView,
  goals: GoalsView,
  debts: DebtsView,
  investments: InvestmentsView,
  budgets: BudgetsView,
  planned: PlannedView,
  lists: ListsView,
  loyalty: LoyaltyCardsView,
  warranties: WarrantiesView,
  shared: SharedView,
  categories: CategoriesView,
  rates: RatesView,
  assistant: AssistantView,
  settings: SettingsView,
  email: EmailView,
}

export default function Home() {
  const { data, loading, error, load, view } = useApp()

  useEffect(() => {
    void load()
  }, [load])

  const View = VIEW_COMPONENTS[view]
  const showError = error && !data

  return (
    <>
      {/* Contenido de fondo: la MISMA escena de la intro mientras llega
          la primera carga (sin caché local) — R89: ya no hay pantalla
          intermedia blanca con logo; tarjeta de error si falló sin
          caché; la app completa en cuanto los datos están listos — al
          instante si la caché local del dispositivo ya los tiene
          (R82). */}
      {!data ? (
        showError ? (
          <div className="flex min-h-screen items-center justify-center p-6">
            <div className="max-w-sm rounded-2xl border bg-card p-6 text-center shadow">
              <p className="font-semibold">No se pudo cargar la aplicación</p>
              <p className="mt-1 text-sm text-muted-foreground">{error}</p>
              <Button onClick={() => void load()} className="mt-4 bg-primary">Reintentar</Button>
            </div>
          </div>
        ) : (
          /* R89 · SIN PANTALLA INTERMEDIA (pedido del usuario): mientras
             la primera carga no llega se ve EXACTAMENTE la misma escena
             de la intro (degradado con manchas + logo + frase). El
             fundido del splash revela la misma imagen — nunca un fondo
             blanco con logo — y en cuanto los datos están, la app
             aparece de una. */
          <SplashBackdrop />
        )
      ) : (
        <>
          {/* R116 · MARCADOR DE APP LISTA (invisible, sin efecto en el
              diseño): el arranque (boot-splash.tsx) solo se retira cuando
              este nodo existe — es decir, cuando hay datos y el shell está
              montado de verdad. Mientras tanto el usuario sigue viendo su
              logo y su frase, nunca una escena a medias. */}
          <span id="mw-app-ready" hidden aria-hidden="true" />
          <AppShell>
            <View />
          </AppShell>
        </>
      )}
      {/* R82 · La PANTALLA DE BIENVENIDA cubre el arranque con duración
          FIJA de 4 s (reloj anclado al momento del clic + respaldo CSS
          splash-root-life): se cierra SOLA a los 4 s exactos y JAMÁS
          espera a los datos. Detrás, la app se pinta al instante con la
          caché local del dispositivo (store.ts) — cuando la intro
          termina, la app ya está abierta y lista para trabajar. */}
      {!showError && <Splash />}
    </>
  )
}
