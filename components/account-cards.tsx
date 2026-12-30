'use client'

// ============================================================
// Rejilla de tarjetas de cuentas de Inicio → Mis cuentas.
//
// R151 · ENCABEZADO HORIZONTAL (pedido del usuario): el círculo del icono
// queda AL COSTADO IZQUIERDO del nombre, los DOS a la MISMA ALTURA (una sola
// línea), y el nombre es MÁS GRANDE (16 px, antes ~12-14 px).
//
// R152 · EL PAR ICONO+NOMBRE VA PEGADO A LA ESQUINA SUPERIOR IZQUIERDA de la
// tarjeta (pedido del usuario): la fila se alinea a la IZQUIERDA (justify-
// start) y el nombre queda a la izquierda; el MONTO vive CENTRADO en la
// tarjeta y MÁS GRANDE (se ve en dashboard.tsx).
//
// Regla anti-cortes (R79/R100 adaptada): los nombres de VARIAS palabras
// bajan a una segunda línea por PALABRAS COMPLETAS (jamás se parte una
// palabra) y la rejilla mide la PALABRA MÁS LARGA de todos los nombres para
// fijar UNA SOLA fuente común — así ninguna palabra se sale del recuadro
// aunque el usuario cree cuentas con palabras muy largas.
// ============================================================

import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { Icon } from '@/lib/icons'
import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Fuente de referencia del nombre (R151 · 16 px, más grande que antes). */
const NAME_REF_PX = 16

/** Rejilla (3 por fila en móvil; auto-ajustable en PC) que mide la PALABRA
 *  más larga de CADA nombre y fija su fuente para que ninguna palabra se
 *  corte ni se salga del recuadro.
 *  R152 · fuente POR TARJETA (antes UNA sola para todas): con el icono de
 *  sincronización arriba a la derecha reservando hueco, las tarjetas muy
 *  estrechas (3 por fila en móvil) apretaban TODAS las fuentes hasta partir
 *  palabras («Interban|k»). Ahora cada tarjeta se ajusta a SU nombre: si
 *  todas caben a 16 px van idénticas; la que necesita menos, baja solo ella. */
export function AccountCardsGrid({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement | null>(null)

  const recompute = useCallback(() => {
    const grid = ref.current
    if (!grid) return
    const cards = Array.from(grid.querySelectorAll<HTMLElement>('[data-acc-card]'))
    if (cards.length === 0) return
    const ctx = document.createElement('canvas').getContext('2d')
    if (!ctx) return
    for (const card of cards) {
      const nameEl = card.querySelector<HTMLElement>('[data-acc-name]')
      const rowEl = card.querySelector<HTMLElement>('[data-acc-row]')
      const iconEl = card.querySelector<HTMLElement>('[data-acc-icon]')
      if (!nameEl || !rowEl || !iconEl) continue
      // R152 · El icono de sincronización vive en la ESQUINA SUPERIOR DERECHA
      // de la tarjeta; las tarjetas que lo llevan ponen pr-8 en la fila del
      // nombre (dashboard.tsx) y así el hueco queda RESERVADO en el ancho
      // real de envoltura. Aquí se mide el ancho CONTENIDO real de la fila:
      // clientWidth menos sus paddings (incluido ese pr-8) menos el icono.
      const rowCs = getComputedStyle(rowEl)
      const rowPad = (parseFloat(rowCs.paddingLeft) || 0) + (parseFloat(rowCs.paddingRight) || 0)
      const avail = rowEl.clientWidth - rowPad - iconEl.offsetWidth - 4
      const cs = getComputedStyle(nameEl)
      ctx.font = `${cs.fontWeight} ${NAME_REF_PX}px ${cs.fontFamily}`
      // La PALABRA más larga es la única que no puede partirse jamás
      let widest = 0
      for (const word of (nameEl.textContent ?? '').split(/\s+/)) {
        if (!word) continue
        widest = Math.max(widest, ctx.measureText(word).width)
      }
      // Piso 0.45 como salvaguarda extrema (con el hueco del icono de
      // sincronización reservado, nombres largos en tarjetas estrechas de
      // móvil pueden necesitar bajar de 0.55 para NO partirse); el tope es
      // la fuente de referencia. El -1 px es margen de seguridad subpíxel:
      // la palabra ajustada EXACTA nunca debe tocar el borde.
      const scale = widest > 4 && avail > 4 ? Math.max(0.45, Math.min(1, (avail - 1) / widest)) : 1
      nameEl.style.fontSize = `calc(${scale} * 1rem)`
    }
  }, [])

  // Antes de pintar: recalcula en cada render (cuentas, check del buzón…)
  useLayoutEffect(() => {
    recompute()
  })

  useEffect(() => {
    const grid = ref.current
    if (!grid) return
    const ro = new ResizeObserver(() => recompute())
    ro.observe(grid)
    // La escala global de la app (Configuración) cambia los rem: la rejilla
    // avisa por evento y aquí se vuelve a medir.
    const onScale = () => recompute()
    window.addEventListener('mw-scale-changed', onScale)
    // Cuando las fuentes terminan de cargar, las medidas cambian.
    document.fonts?.ready.then(() => recompute()).catch(() => {})
    return () => {
      ro.disconnect()
      window.removeEventListener('mw-scale-changed', onScale)
    }
  }, [recompute])

  return (
    <div
      ref={ref}
      className={cn('grid grid-cols-3 gap-2 max-lg:gap-2.5 lg:grid-cols-[repeat(auto-fill,minmax(min(100%,7.75rem),1fr))] lg:gap-1.5', className)}
    >
      {children}
    </div>
  )
}

/** Círculo del icono de la cuenta (a la izquierda del nombre). */
export function AccIcon({ icon }: { icon: string }) {
  return (
    <span data-acc-icon className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/25">
      <Icon name={icon} className="h-3 w-3 text-white" />
    </span>
  )
}

/** Nombre de la cuenta: MÁS GRANDE (R151 · hasta 16 px). Los nombres de
 *  varias palabras envuelven por palabras completas; la rejilla achica la
 *  fuente común lo justo si alguna palabra sola no cabe — nada se corta. */
export function AccName({ name }: { name: string }) {
  return (
    <span
      data-acc-name
      className="min-w-0 break-words text-left font-semibold leading-tight"
      // R152 · la rejilla fija la fuente POR TARJETA aquí mismo (inline); el
      // valor inicial de 1 rem vale hasta la primera medición (pre-pintado).
      style={{ fontSize: '1rem' }}
    >
      {name}
    </span>
  )
}

/** Check de banco conectado por correo (insignia en la esquina del círculo). */
export function AccCheck({ name }: { name: string }) {
  return (
    <span
      data-acc-check
      className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-white/30"
      title="Banco conectado por correo: recibe avisos oficiales y los registra solo"
      aria-label={`${name} recibe avisos por correo`}
    >
      <Check className="h-2.5 w-2.5 text-white" strokeWidth={3} />
    </span>
  )
}

/** Encabezado HORIZONTAL de la tarjeta (R151 · pedido del usuario: «el ícono
 *  al costado izquierdo del nombre, los dos a la misma altura y el nombre más
 *  grande»): círculo del icono a la izquierda y el nombre a su derecha,
 *  centrados EN LA MISMA LÍNEA. R152 · el par va PEGADO A LA IZQUIERDA (esquina
 *  superior izquierda de la tarjeta, pedido del usuario): justify-start.
 *  El check de banco conectado por correo sigue como insignia de la esquina
 *  del círculo (no roba espacio al nombre). */
export function AccHeader({ icon, name, check }: { icon: string; name: string; check?: ReactNode }) {
  return (
    <span data-acc-row className="flex w-full min-w-0 flex-row items-center justify-start gap-1 text-left">
      <span
        data-acc-icon
        className="relative flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/25 lg:h-[1.125rem] lg:w-[1.125rem]"
      >
        <Icon name={icon} className="h-3 w-3 text-white lg:h-2.5 lg:w-2.5" />
        {check && (
          <span className="absolute -bottom-0.5 -right-1 z-10 flex items-center justify-center">
            {check}
          </span>
        )}
      </span>
      <AccName name={name} />
    </span>
  )
}
