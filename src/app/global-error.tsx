'use client'

// R131 · ÚLTIMA RED de seguridad: si la excepción de cliente escapa incluso
// de la frontera de error.tsx (p. ej. fallo dentro del layout), Next.js
// muestra su página cruda «Application error: a client-side exception has
// occurred». Esta frontera GLOBAL la reemplaza por una pantalla amable en
// español con autorreparación: borra las cachés del service worker y
// recarga una sola vez (tope 1 recarga / 30 s para no entrar en bucle).
// Debe pintar su propio <html>/<body> porque sustituye todo el árbol.
import { useEffect } from 'react'

const MARCA_RECARGA = 'mw-recarga-chunk'
const PLAZO_RECARGA_MS = 30000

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

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    // Fallo de chunk viejo tras un despliegue: arreglar sola, sin molestar
    // (tope 1 recarga automática / 30 s). El botón Reintentar es MANUAL y
    // siempre repara.
    const msg = `${error?.message || ''} ${error?.digest || ''}`
    if (/chunk|dynamic import|dynamically imported module|Failed to fetch|importing a module|Loading/i.test(msg)) {
      try {
        const ultima = Number(window.sessionStorage.getItem(MARCA_RECARGA) || '0')
        if (Date.now() - ultima >= PLAZO_RECARGA_MS) repararSiempre()
      } catch {}
    }
  }, [error])

  const reintentar = () => repararSiempre()

  return (
    <html lang="es">
      <body style={{ margin: 0, background: '#FFF7EE', fontFamily: 'system-ui, sans-serif' }}>
        <div style={{ position: 'fixed', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <div style={{ width: '100%', maxWidth: 380, background: '#fff', border: '1px solid #eadfce', borderRadius: 16, padding: 24, textAlign: 'center', boxShadow: '0 8px 30px rgba(120,72,20,.12)' }}>
            <div style={{ margin: '0 auto 12px', width: 48, height: 48, borderRadius: 999, background: '#FFEDD5', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 24 }}>🔧</div>
            <p style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#3a2c1e' }}>Algo se trabó en la app</p>
            <p style={{ margin: '8px 0 0', fontSize: 14, lineHeight: 1.5, color: '#7c6a55' }}>
              No pudimos abrir esta sección. Toca <b>Reintentar</b> y la app se recarga fresca. Tus datos están a salvo.
            </p>
            <button
              onClick={reintentar}
              style={{ marginTop: 16, width: '100%', border: 0, borderRadius: 10, background: '#9a4a12', color: '#fff', padding: '11px 16px', fontSize: 15, fontWeight: 600 }}
            >
              Reintentar
            </button>
            <button
              onClick={() => { try { window.sessionStorage.setItem(MARCA_RECARGA, '0') } catch {} window.location.assign('/') }}
              style={{ marginTop: 8, width: '100%', border: 0, borderRadius: 10, background: 'transparent', color: '#7c6a55', padding: '8px 16px', fontSize: 14 }}
            >
              Volver al inicio
            </button>
          </div>
        </div>
      </body>
    </html>
  )
}
