'use client'

// R74 · Hook de disposición PC/móvil compartido (antes vivía solo en
// app-shell). Regla R66 INTACTA: en ventanas reales el corte es lg = 1024 px;
// dentro del panel de vista previa incrustado (iframe) basta 500 px para que
// la vista se comporte como PC. Así la vista previa muestra PC/móvil igual
// que la ventana real, y celulares/computadoras REALES quedan intactos.
import { useSyncExternalStore } from 'react'

export const PREVIEW_PC_MIN = 500
export const PC_BREAKPOINT = 1024

export function usePcLayout(): boolean {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener('resize', cb)
      return () => window.removeEventListener('resize', cb)
    },
    () => {
      const inPanel = typeof window !== 'undefined' && window.self !== window.top
      return window.innerWidth >= (inPanel ? PREVIEW_PC_MIN : PC_BREAKPOINT)
    },
    () => false,
  )
}
