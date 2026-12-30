'use client'

// Registro del service worker para soporte offline (PWA).
// Silencioso: si algo falla, la app sigue funcionando con normalidad.
// R83 · ACTUALIZACIÓN SOLA: cuando el navegador instala una versión nueva
// del servicio mientras la app está abierta, la página se recarga para
// mostrar la versión nueva sin cerrar y abrir dos veces.
// R95 · SIN EL DOBLE INICIO: la recarga ya NO interrumpe la sesión — antes
// se disparaba location.reload() a los ~3-6 s de abrir la app (justo cuando
// la versión nueva terminaba de instalarse) y el usuario veía la pantalla
// de inicio DOS veces seguidas. Ahora la recarga se DIFIERE hasta que la
// app quede en segundo plano (cambio a otra app o pestaña): el salto jamás
// se ve y, al volver, la app abre ya actualizada con su intro normal. Si el
// usuario nunca la deja en segundo plano, la versión vieja sigue en memoria
// hasta el siguiente cierre natural. La marca por sesión en sessionStorage
// evita recargas repetidas (mejor viejo que en bucle).
import { useEffect } from 'react'

const SW_RELOAD_KEY = 'mw-sw-reload-r95'

export function PwaRegister() {
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return

    let wantsReload = false
    // Recarga SÓLO cuando la app está oculta: el usuario jamás ve el salto.
    const maybeReload = () => {
      if (!wantsReload || document.visibilityState !== 'hidden') return
      document.removeEventListener('visibilitychange', maybeReload)
      wantsReload = false
      try {
        if (sessionStorage.getItem(SW_RELOAD_KEY) === '1') return
        sessionStorage.setItem(SW_RELOAD_KEY, '1')
      } catch {
        return
      }
      window.location.reload()
    }
    // Un service worker NUEVO tomó el control de esta página (se acaba de
    // instalar/activar una actualización): agendar la recarga diferida.
    const onTakeover = () => {
      try {
        if (sessionStorage.getItem(SW_RELOAD_KEY) === '1') return
      } catch {
        return
      }
      wantsReload = true
      document.addEventListener('visibilitychange', maybeReload)
      maybeReload() // por si ya está en segundo plano justo ahora
    }
    navigator.serviceWorker.addEventListener('controllerchange', onTakeover)
    const t = setTimeout(() => {
      navigator.serviceWorker.register('/sw.js').catch(() => {})
    }, 2500)
    return () => {
      clearTimeout(t)
      navigator.serviceWorker.removeEventListener('controllerchange', onTakeover)
      document.removeEventListener('visibilitychange', maybeReload)
    }
  }, [])
  return null
}
