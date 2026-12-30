'use client'

// ============================================================
// Pantalla de carga (splash) de Mi Billetera.
//  · R82 · UNA SOLA FRASE (pedido explícito del usuario: «en la
//    intro solo debe estar la primera frase, la segunda ya no»):
//    la intro muestra únicamente «El orden en tus números es la
//    paz en tu mente.» — «Bienvenido al control total» se retiró.
//  · R82 · DURACIÓN FIJA DE 4 SEGUNDOS: la presentación dura
//    EXACTAMENTE 4 s y al terminar SE ABRE LA APP SOLA, se haya
//    terminado de cargar o no. La intro JAMÁS espera a los datos
//    (eso la estiraba a 9/14 s) y el reloj está anclado al MOMENTO
//    DEL CLIC (inicio de la navegación con performance.now()),
//    no a cuando termina de hidratarse el JS — si el teléfono
//    tarda en arrancar el código, el cierre IGUAL cae a los 4 s
//    del clic. La frase se ve los 4 s ENTEROS: el fundido va de los
//    4,00 a los 4,35 s (splash-root-life en CSS y el desmonte de
//    React coinciden). Con la caché local de datos (store.ts) la app ya
//    está lista detrás: abierta y operativa entre el 4.º y el
//    5.º segundo, tal cual pidió el usuario.
//  · El LOGO y LA FRASE aparecen JUNTOS desde el primer fotograma
//    (usuario: «el logo y la palabra deben salir juntos»).
//  · Fondo animado con naranjas, dorados y blancos que se mueven
//    de forma suave y agradable (manchas difuminadas flotando).
//  · R60 · LOGO: el CUY blanco de perfil —la mascota elegida entre
//    las tandas de propuestas— con la moneda de oro apoyada en el
//    lomo, directo sobre el degradado diagonal de la marca (un
//    poquito más intenso). Sin fondo redondo y sin punto en el
//    hocico: el único punto oscuro es el ojo.
//  · R85 · MONEDA DE ORO (pedido del usuario): fuera la moneda aqua
//    con el símbolo "S/" — ahora es UNA MONEDA DE ORO lisa, dorada,
//    levemente inclinada (18°) para que se vea el GROSOR (canto en
//    dos tonos de bronce), y el grosor GENERA SOMBRA sobre el lomo
//    (mancha suave + sombra de contacto). MISMO PORTE: mismo centro
//    y mismo radio de la moneda anterior.
//  · R86 · LOMO REDONDO + RANURA (pedido del usuario): la esquina
//    de arriba de la grupa desapareció — el lomo pasa por un hombro
//    REDONDO (el cuy no tiene esquinas); las orejitas son REDONDAS;
//    y debajo de la moneda, en la zona de su sombra (que se
//    conserva), hay una RANURA de alcancía: el cuy ES una alcancía.
//  · R87 · OREJAS CAÍDAS + RANURA MÁS LARGA: la oreja se pliega
//    hacia atrás como un cuy de verdad y la ranura creció a 52.
//  · R88 · OREJA CAÍDA JUNTO AL OJO + RANURA AÚN MÁS LARGA: la
//    oreja ya NO asoma por encima de la cabeza — NADA sobresale del
//    contorno; desde la base (pegada a la coronilla) CAE hasta la
//    punta, a la altura del ojo. La ranura creció de 52 a 60.
//  · R89 · RANURA HACIA ATRÁS + OREJA MÁS GRANDE + SIN PANTALLA
//    INTERMEDIA (pedido del usuario): la ranura crece 60 -> 70 por
//    el lado de ATRÁS del cuy (el contrario a la cara) y la oreja
//    es un poco MÁS GRANDE en la misma posición. Y el estado de
//    «primera carga» ya NO es una pantalla blanca con logo: se ve
//    EXACTAMENTE igual a la intro (SplashBackdrop), así el fundido
//    de los 4 s revela la misma escena y la app aparece enseguida.
// ============================================================
import { useEffect, useState } from 'react'

/** Glifo del logo — R135 · LOGO NUEVO (el usuario escogió el diseño 2
 *  «kawaii» de las 5 propuestas y pidió: «enderesalo un poquito y utiliza
 *  este logo para toda la aplicacion, reemplaza todo los sitios que
 *  requieren el logo por este nuevo logo»).
 *  · El arte es el cuy de la FOTO REAL del usuario: pelaje naranja-canela
 *    con blaze blanco en cara y pecho, abrazando la moneda de oro, postura
 *    RECTA y centrada (enderezado con image-edit sobre el diseño elegido).
 *  · SIN contorno oscuro («no quiero esa linea oscura alrededor del cuy»)
 *    y SIN recuadro ni fondo («quita completamente el recuadro…»): PNG con
 *    alfa puro recortado al contenido; el borde contaminado del arte se
 *    eliminó con erosión de 4 px + feather y TODO el escalado usa alfa
 *    premultiplicada — cero halo claro sobre fondos oscuros.
 *  · Se sirve como data-URI WebP (256 px, 15.6 KB) INCRUSTADO en el
 *    bundle: el splash y el boot-splash pintan el logo en el PRIMER
 *    fotograma, sin esperar red, caché ni Service Worker (lección
 *    R116/R134: en la GPU floja del usuario cualquier retraso se ve como
 *    pantalla vacía o logo que nunca llega).
 *  · Misma firma de siempre ({className}): splash (h-44/52), boot-splash
 *    (mb-boot-logo) y la cabecera (h-4.5) lo usan sin cambios. */
const LOGO_KAWAII_DATA_URI =
  'data:image/webp;base64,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'

export function WalletGlyph({ className }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={LOGO_KAWAII_DATA_URI}
      alt=""
      aria-hidden="true"
      draggable={false}
      className={className}
      style={{ objectFit: 'contain' }}
    />
  )
}

// R82 · Duración FIJA: 4 segundos de presentación + 350 ms de
// fundido. NO depende de la carga de datos y el conteo arranca en
// el momento del CLIC (performance.now() = ms desde el inicio de la
// navegación): si el JS tarda en hidratarse, el retardo se recorta
// para que el cierre siga siendo a los 4 s desde el clic. Respaldo
// extra: splash-root-life en globals.css funde la intro a los 4 s
// desde la primera pintura aunque React se retrase. Fundidos 100 %
// de opacidad: cero movimiento, cero temblores (lección R75).
const SPLASH_TOTAL_MS = 4000
const FADE_MS = 350

// R89 · ESCENA COMPARTIDA de la intro: logo con halo + la frase (R120:
// las manchas ya no son capas DIV sino el fondo horneado del
// contenedor). La usa el Splash (con su reloj de 4 s) y el
// SplashBackdrop (fondo de la primera carga) para que AMBAS se vean
// EXACTAMENTE igual — el fundido del splash revela la misma imagen.
function SplashScene() {
  return (
    <>
      {/* R120 · LAS MANCHAS YA NO SON CAPAS DIV: el fondo completo de la
          intro (las 6 manchas + el degradado cálido base) se HORNEA en
          UNA sola imagen de background estático (clase .splash-scene-bg
          en globals.css, aplicada al contenedor). Las 6 capas gigantes
          animadas provocaban en Brave/Chrome del usuario (GPU floja o
          raster por software) costuras de teselas, rectángulos de
          bordes duros y hasta el logo que desaparecía — capturas del
          23-nov 06:45/07:16 — y Firefox (WebRender) aguantaba por
          rasterizar distinto. Una sola imagen: una sola pasada de
          pintura, nada que re-rasterizar, artefactos imposibles. */}

      {/* R130 · LA CAPA BASE VIAJERA: las manchas dejan de ser el fondo
          del contenedor y pasan a este elemento real sobredimensionado
          (+10vw/vh por lado) que el CSS anima con translate3d — las
          manchas SE MUEVEN de verdad por todo el fondo, siempre detrás
          del logo (z -2). El contenedor (.splash-scene-bg) conserva el
          degradado crema y overflow-hidden recorta la sábana viajera. */}
      <div className="splash-scene-base" aria-hidden="true" />

      {/* Logo (R53 + ajustes R54): el glifo YA INCLUYE su recuadro
          redondeado blanco. Detrás queda el glow naranja suave como halo.
          R120 · SIN drop-shadow: el filter del logo es una capa propia
          que en esa misma GPU justa llega a NO rasterizarse (el logo
          DESAPARECÍA en la captura de Brave de las 07:16:57) — el halo
          del glow ya da la profundidad. R82 · UNA SOLA frase debajo del
          logo: aparece JUNTO con él desde el primer fotograma (visible
          de una, sin espera) y se queda los 4 s enteros; al cumplirse,
          la intro se funde y la app queda abierta. Sin PowerPoint, sin
          temblores — solo opacidad. */}
      <div className="relative flex flex-col items-center">
        <div className="relative">
          <div className="splash-glow" />
          <WalletGlyph className="relative h-44 w-44 sm:h-52 sm:w-52" />
        </div>
        <div className="splash-tagline mt-6 flex w-full max-w-md flex-col items-center px-6 text-center sm:max-w-xl lg:mt-8 lg:max-w-3xl">
          <span className="splash-rule" aria-hidden="true" />
          <p className="splash-phrase splash-phrase-a pt-6 lg:pt-7">El orden en tus números es la paz en tu mente.</p>
        </div>
      </div>
    </>
  )
}

// R89 · FONDO DE ARRANQUE — SIN PANTALLA INTERMEDIA (pedido del
// usuario: «no quiero esa pantalla… que no tiene texto»). Mientras
// la primera carga de datos no llega, detrás del splash se pinta
// EXACTAMENTE la misma escena de la intro (mismo degradado con
// manchas, mismo logo, misma frase). Así:
//  · El fundido de los 4 s revela la MISMA imagen — nunca una
//    pantalla blanca con logo pulsando.
//  · En cuanto los datos están (instantáneo con la caché local del
//    dispositivo, mw-data-cache-v1), la app aparece de una.
//  · Queda DEBAJO del splash (z-0 vs z-[100]) y comparte el montaje:
//    las manchas arrancan al mismo tiempo, sin salto visible.
export function SplashBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="splash-scene-bg fixed inset-0 z-0 flex items-center justify-center overflow-hidden"
    >
      <SplashScene />
    </div>
  )
}

export function Splash() {
  const [fading, setFading] = useState(false)
  const [gone, setGone] = useState(false)

  // R82 · Cierre con RELOJ PROPIO anclado al CLIC: performance.now()
  // devuelve los ms transcurridos desde el inicio de la navegación
  // (el toque en el icono), así que el fundido cae a los 4 s EXACTOS
  // desde ese momento aunque el hidratado del JS haya tardado. La
  // intro NO mira el estado de la carga (eso la estiraba a 9/14 s).
  // Actualizaciones de estado solo DENTRO de callbacks de
  // temporizadores, nunca síncronas en el cuerpo del efecto.
  useEffect(() => {
    const elapsed = performance.now()
    const wait = Math.max(0, SPLASH_TOTAL_MS - elapsed)
    const t1 = setTimeout(() => setFading(true), wait)
    const t2 = setTimeout(() => setGone(true), wait + FADE_MS)
    return () => {
      clearTimeout(t1)
      clearTimeout(t2)
    }
  }, [])

  if (gone) return null

  return (
    <div
      aria-hidden="true"
      className="splash-root splash-scene-bg fixed inset-0 z-[100] flex items-center justify-center overflow-hidden"
      style={{ transitionDuration: `${FADE_MS}ms` }}
    >
      <SplashScene />
    </div>
  )
}
