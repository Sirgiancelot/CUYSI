'use client'

// R131 · FRONTERA DE ERRORES DE LA APP (pedido del usuario: «corrige estos
// errores, por ejemplo al apretar en efectivo en inicio: Application error:
// a client-side exception has occurred...»). Antes, CUALQUIER excepción de
// cliente (la típica: el chunk de una vista perezosa que ya no existe tras
// un despliegue nuevo — el SW sirvió el HTML guardado que referencia
// chunks de SU build viejo) rompía la app entera con la página cruda de
// Next.js «Application error: a client-side exception has occurred», sin
// salida. CURA EN DOS CAPAS:
//  1) AUTORREPARACIÓN: si el fallo es de carga de chunk (build nuevo,
//     copias viejas del SW), se borran TODAS las cachés del service
//     worker y se recarga UNA sola vez: la recarga trae HTML fresco de la
//     red con los chunks de SU build y la app queda sana. Con la marca de
//     tiempo en sessionStorage se permite a lo sumo 1 recarga cada 30 s —
//     nunca un bucle infinito: si el fallo persiste se muestra ESTA
//     pantalla con el botón Reintentar (que lo intenta de nuevo a mano).
//  2) PANTALLA EN SU IDIOMA: en vez del texto crudo de Next.js, una
//     tarjeta amable con explicación y un botón grande Reintentar.
import { useEffect } from 'react'

const MARCA_RECARGA = 'mw-recarga-chunk'
const PLAZO_RECARGA_MS = 30000

const ES_FALLO_CHUNK = /chunk|dynamic import|dynamically imported module|Failed to fetch|importing a module|Loading/i

/** Borra las cachés del SW y recarga la página UNA vez (con tope temporal). */
function autorreparar() {
  try {
    const ultima = Number(window.sessionStorage.getItem(MARCA_RECARGA) || '0')
    if (Date.now() - ultima < PLAZO_RECARGA_MS) return false // ya se intentó hace poco: no recargar en bucle
    window.sessionStorage.setItem(MARCA_RECARGA, String(Date.now()))
    const limpiar = ('caches' in window)
      ? caches.keys().then((ks) => Promise.all(ks.map((k) => caches.delete(k)))).catch(() => {})
      : Promise.resolve()
    limpiar.then(() => {
      try { navigator.serviceWorker?.controller?.postMessage({ tipo: 'limpiar' }) } catch {}
      window.location.reload()
    })
    return true
  } catch {
    return false
  }
}

/** R131 · Reintentar MANUAL: el usuario pidió otro intento, así que siempre
 *  recarga con las cachés limpias (sin tope: un bucle es imposible porque
 *  cada intento necesita un toque humano). */
function repararSiempre() {
  try { window.sessionStorage.setItem(MARCA_RECARGA, String(Date.now())) } catch {}
  const limpiar = ('caches' in window)
    ? caches.keys().then((ks) => Promise.all(ks.map((k) => caches.delete(k)))).catch(() => {})
    : Promise.resolve()
  limpiar.then(() => {
    try { navigator.serviceWorker?.controller?.postMessage({ tipo: 'limpiar' }) } catch {}
    window.location.reload()
  }).catch(() => {})
}

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    // R131 · si el error huele a chunk viejo (el caso «al apretar en
    // efectivo»), la app SE ARREGLA SOLA: limpia cachés y recarga una vez.
    const msg = `${error?.message || ''} ${error?.digest || ''}`
    if (ES_FALLO_CHUNK.test(msg)) void autorreparar()
  }, [error])

  const reintentar = () => repararSiempre()

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-background p-6">
      <div className="w-full max-w-sm rounded-2xl border bg-card p-6 text-center shadow-soft">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-orange-100 text-2xl">🔧</div>
        <p className="text-base font-bold">Algo se trabó en la app</p>
        <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
          No pudimos abrir esta sección. Suele arreglarse solo: toca <b>Reintentar</b> y la app se recarga fresca. Tus datos están a salvo.
        </p>
        <button
          onClick={reintentar}
          className="mt-4 w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow transition-transform active:scale-95"
        >
          Reintentar
        </button>
        <button
          onClick={() => { try { window.sessionStorage.setItem(MARCA_RECARGA, '0') } catch {} window.location.assign('/') }}
          className="mt-2 w-full rounded-lg px-4 py-2 text-sm font-medium text-muted-foreground hover:bg-muted"
        >
          Volver al inicio
        </button>
      </div>
    </div>
  )
}
