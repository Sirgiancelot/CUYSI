'use client'

// ============================================================
// R116 · SPLASH DE ARRANQUE ANTI-PARPADEO (pedido del usuario:
// «¿por qué aparece a veces esto al cargar la página? … no quiero
// que aparezca eso, solo la pantalla de inicio de mi logo y la
// frase»).
//
// QUÉ PASABA: el HTML inicial trae DOS escenas de la intro (el
// SplashBackdrop y el Splash de splash.tsx, cada una con logo +
// frase). Mientras la hoja de estilos (globals.css) tarda o falla —
// red lenta, un CSS con hash viejo tras un despliegue, el Service
// Worker mezclando cachés — el navegador pinta ese HTML CRUDO:
// fondo blanco, los dos logos del cuy a tamaño natural gigantes y
// la frase en negro (captura de Firefox que envió el usuario). En
// Chrome/Brave casi nunca se ve porque el CSS llega a tiempo; en
// Firefox con mala conexión sí.
//
// LA CURA: una copia EXACTA de la escena de la intro dibujada con
// HTML + CSS EMBEBIDO en el propio documento, sin depender de
// globals.css ni de ninguna fuente externa:
//  · Se ve BIEN desde el primer byte, aunque el CSS externo tarde,
//    falle o nunca llegue — el usuario SIEMPRE ve su logo y su
//    frase, nunca la página cruda.
//  · Cubre TODO el contenido (z-index máximo) mientras tanto: los
//    nodos crudos quedan debajo, invisibles.
//
// RELEVO CON EL SPLASH REAL (lecciones importantes de esta ronda):
//  · Este splash pertenece al árbol que React HIDRATA y NO lleva un
//    <script> inline (un <script> dentro del árbol rompe la
//    hidratación con «Hydration failed», y retirar el nodo antes de
//    hidratar también). La lógica de relevo vive en un useEffect,
//    que React ejecuta DESPUÉS del emparejado — justo cuando el
//    relevo puede actuar con seguridad.
//  · El arranque se funde SOLO cuando la app ya está viva Y con
//    estilos aplicados:
//     1. el splash REAL inicia su fundido (clase opacity-0 que
//        React pone a los 4 s) — el arranque funde A LA PAR;
//     2. o el splash real se DESMONTA (si el JS llegó tarde);
//     3. o aparece la tarjeta «No se pudo cargar la aplicación» —
//        se retira de una para dejar ver el error y su Reintentar.
//    Las señales 1/2 exigen además haber VISTO al splash real con
//    estilos (position fixed): si el CSS externo NUNCA llega,
//    ninguna señal dispara y el arranque bonito se queda en
//    pantalla en vez de dejar ver la página cruda.
//  · Como ambas escenas (arranque y splash real) son idénticas y
//    sus animaciones arrancan en el mismo instante, el relevo es
//    invisible.
//
// DETALLES TÉCNICOS:
//  · Clases propias mb-boot-* para NO chocar con globals.css (los
//    nombres splash-* ya existen allí). Los valores son una copia
//    exacta de .splash-root / .splash-blob-* / .splash-swing-* /
//    .splash-glow / .splash-rule / .splash-phrase-a (R51/R81/R82).
//  · El logo reutiliza WalletGlyph (el mismo SVG de splash.tsx) con
//    el tamaño por clase (11rem móvil, 13rem desde sm) — el propio
//    splash.tsx queda intacto.
//  · Es un componente de cliente que también se pinta en el
//    servidor: se emite en el HTML estático de cualquier ruta y
//    solo existe en cargas de documento completas (las navegaciones
//    internas de la app no lo vuelven a pintar).
//
// R116 · RELEVO AÚN MÁS EXIGENTE (capturas de Brave del usuario:
// «también aparece esto al cargar y no carga bien la página de
// inicio en otro navegador»): con red lenta el navegador llega a
// ver la escena de la intro PINTADA A MEDIAS (manchas sin logo ni
// frase — el centro no llega a rasterizarse mientras el JS sigue
// bajando). Causa: el relevo anterior retiraba el arranque apenas
// el splash real EMPEZABA su fundido, dejando a la vista el fondo
// (SplashBackdrop) cuando todavía no estaba la app. Ahora el
// arranque ES EL DUEÑO de la intro y SOLO se retira cuando detrás
// hay algo digno de verse:
//  · la tarjeta de error (con su Reintentar) — se deja ver de una;
//  · o LA APP MONTADA de verdad (marcador #mw-app-ready que page.tsx
//    emite junto al AppShell cuando ya hay datos) + el splash real
//    YA DESMONTADO (los 4 s de la intro se respetan igual) + estilos
//    externos vistos (sonda --mw-css-ok en :root o splash real con
//    position fixed).
//  Mientras nada de eso ocurra, el usuario SIGUE viendo su logo y
//  su frase — nunca una pantalla a medias, nunca la página cruda.
//  (Desde R117 el atasco eterno es imposible: ver escape JS/CSS abajo.)
//
// R117 · RED DE SEGURIDAD ANTI-ATASCO (capturas de Brave del usuario:
// «ahora aparece esto y no carga la aplicación» — el arranque se quedó
// en el logo y la frase MÁS DE 17 s y la app jamás abrió). El relevo
// R116 exige tres señales a la vez (splash real fuera + CSS visto +
// marcador #mw-app-ready); en un navegador SIN caché local esa última
// depende de /api/data, que en red móvil lenta puede quedar COLGADO
// minutos sin éxito ni error — y si los chunks de JS fallan, el propio
// efecto de relevo ni siquiera llega a correr. Dos escapatorias:
//  · ESCAPE JS (18 s): si el arranque sigue en pantalla, se funde de
//    una (detrás hay app montada, la escena idéntica del SplashBackdrop
//    o la tarjeta de error). Si el CSS externo TAMPOCO llegó, se
//    recarga UNA sola vez por sesión (sessionStorage): típico despliegue
//    a medio servir que se arregla al reintento; si ya se recargó y
//    sigue sin CSS, se funde igual — mejor ver algo que atascarse.
//  · ESCAPE CSS PURO (30 s): animación embebida que funde el arranque
//    a los 30 s aunque el JS nunca llegue (solo opacidad, lección
//    R75). Cubre el caso chunks muertos: sin JS no hay efecto ni
//    timeout, y sin esto el usuario se quedaría mirando el logo horas.
//  La cura raíz vive en store.ts: /api/data ahora se aborta a los
//  15 s y acaba en tarjeta de error con Reintentar.
//
// R120 · ESCENA ESTÁTICA E IMPERTURBABLE (capturas del usuario en
//  Brave 07:16 y Chrome 06:45: el splash se veía bien al abrir y a
//  los segundos se DEGRADABA — manchas convertidas en RECTÁNGULOS
//  DE BORDES DUROS, un manchón borroso y el LOGO DESAPARECIDO; en
//  Chrome se veía la costura vertical de una tesela). Las 6 manchas
//  DIV gigantes animadas (40-48 rem) obligan a Chromium con GPU
//  floja/raster por software a re-rasterizar teselas sin parar, y
//  bajo la presión de memoria de la descarga la GPU deja teselas a
//  media pintura y hasta la capa del logo (filter drop-shadow) sin
//  rasterizar. CURA: manchas HORNEADAS en UN solo background
//  estático (BOOT_BG abajo) + logo SIN filter — la escena es una
//  sola imagen que se pinta una vez y ya está; imposible que se
//  degrade en cualquier motor. El logo y la frase siguen saliendo
//  juntos desde el primer byte (regla del usuario intacta).
//  · BLINDAJE DE CAPAS: las manchas llevan z-index 1 y el centro
//    (logo + frase) z-index 2 dentro de una escena aislada
//    (isolation:isolate) — así el centro JAMÁS puede quedar debajo
//    de una mancha compuesta (bug de compositor en móviles justos);
//    se quita will-change de las manchas para aligerar la GPU.
//
// R127/R128/R129 · LOS COLORES DEL FONDO VUELVEN A VIAJAR (usuario
// R129: «los colores se movian de un lado al otro, que parte no
// entiendes» — la onda de 12 s era demasiado lenta para percibirse en
// los ~4 s de la intro). La escena horneada R120 sigue INTACTA —
// ninguna capa se traslada ni se filtra, nada se re-rasteriza (los
// artefactos de R119/R120 siguen siendo imposibles). El movimiento es
// SOLO por opacidad (la propiedad segura ya demostrada por el pulso
// del glow y por R127/R128 en el dispositivo del usuario sin un solo
// artefacto): DOS capas ::before/::after con LA MISMA escena en
// posiciones REFLEJADAS (BOOT_BG_B horizontal y BOOT_BG_C vertical)
// laten en la misma onda de 8 s en FASE CONTRARIA (tramos de 4 s) —
// cada mancha cruza COMPLETA de su sitio al espejo horizontal, al
// vertical y de vuelta DENTRO de la intro: los colores cruzan de lado
// a lado alrededor del logo sin que un píxel se mueva. Capas pintadas
// UNA vez; el ciclo lo hace el compositor. EXACTAMENTE las mismas
// duración/curva/fases que .splash-scene-bg::before/::after en
// globals.css y MISMO arranque (ambas nacen en la primera pintura: el
// CSS externo es render-blocking) → el relevo boot->intro sigue
// viendo LA MISMA mezcla de colores y sigue siendo invisible (R120).
// No añade ni un byte por la red y los tiempos (intro 4 s, relevo
// 420 ms, escapes 18/30 s) quedan intactos.
// R133 · ARTE NUEVO SIN CÍRCULOS VISIBLES (usuario: «los colores no
// deben verse como círculos... debe difuminarse mucho más y mezclarse
// entre colores de forma dinámica»): las manchas dejan de ser discos
// con núcleo sólido (color plano hasta el 48 % del radio = círculo
// legible) y pasan a manchas ELÍPTICAS GIGANTES con caída ACAMPANADA
// desde el propio centro (sin núcleo, sin borde: difuminado puro) y
// con SEGUNDO color en la cola (amarillo→melocotón, aqua→menta,
// óxido→naranja) para que los colores SE MEZCLEN entre sí. La
// arquitectura R130 queda intacta: tres sábanas (+10vw/vh) con
// deriva translate3d (5.6/6.8/8.2 s) + morph de opacidad 8 s en
// contraste 0/-4 s — SOLO transform y opacidad, nada se
// re-rasteriza (el difuminado está horneado en el gradiente, sin
// filter: blur()). MISMAS cadenas que .splash-scene-base y sus
// espejos en globals.css → el relevo boot→intro sigue viendo LA
// MISMA escena y sigue siendo invisible. Los tiempos de la intro
// (4 s, relevo 420 ms, escapes 18/30 s) quedan intactos.
// ============================================================
import { useEffect } from 'react'
import { WalletGlyph } from '@/components/splash'

// Fondo EXACTO de la escena de la intro (R120): las 6 manchas + el
// degradado cálido base, HORNEADOS como capas de UN solo background
// estático — mismos colores, tamaños, posiciones y opacidades que
// usaban las manchas DIV de globals.css (clase .splash-scene-bg).
// Una sola imagen estática = una sola pasada de pintura: en GPUs
// flojas (Brave/Chrome del usuario) no hay teselas que re-rasterizar
// ni costuras/rectángulos posibles, y sin JS también se pinta igual.
// El contenedor es fixed inset-0 = el viewport, así que los anclajes
// porcentuales van en vw/vh exactos.
// Manchas de la capa base VIAJERA (.mb-boot-base): R133 — las 9
// manchas elípticas acampanadas (6 de color con cola de segundo color
// + 1 brillo blanco central + 2 lavados), SIN el degradado crema (ese
// lo sostiene el contenedor, estático). MISMAS cadenas que
// .splash-scene-base en globals.css.
const BOOT_BG =
  'radial-gradient(46rem 34rem at 74% 22%, rgba(255,217,79,.9) 0%, rgba(247,166,90,.5) 38%, rgba(255,217,79,0) 80%), ' +
  'radial-gradient(40rem 32rem at 16% 38%, rgba(247,201,127,.88) 0%, rgba(255,236,200,.45) 40%, rgba(247,201,127,0) 80%), ' +
  'radial-gradient(36rem 28rem at 12% 82%, rgba(47,201,167,.75) 0%, rgba(126,224,195,.4) 38%, rgba(47,201,167,0) 78%), ' +
  'radial-gradient(38rem 30rem at 88% 84%, rgba(166,63,14,.62) 0%, rgba(200,90,30,.35) 40%, rgba(166,63,14,0) 80%), ' +
  'radial-gradient(30rem 24rem at 60% 62%, rgba(245,165,74,.8) 0%, rgba(255,190,110,.4) 40%, rgba(245,165,74,0) 78%), ' +
  'radial-gradient(26rem 22rem at 38% 12%, rgba(255,231,160,.85) 0%, rgba(255,217,79,.4) 40%, rgba(255,231,160,0) 76%), ' +
  'radial-gradient(30rem 26rem at 50% 44%, rgba(255,255,255,.85) 0%, rgba(255,255,255,.35) 45%, rgba(255,255,255,0) 75%), ' +
  'radial-gradient(100% 75% at 25% 20.8%, #fff8f0 0%, transparent 60%), ' +
  'radial-gradient(91.7% 66.7% at 79.2% 75%, #ffedd3 0%, transparent 55%)'

// R130 · La base crema del contenedor (estática, nunca viaja: así no
// puede verse jamás un borde).
const BOOT_BASE =
  'linear-gradient(160deg, #fdf2e4 0%, #fcf4ea 50%, #fdf0dc 100%)'

// R127/R128/R129/R133 · LAS DOS POSICIONES EXTRA DE LAS MANCHAS (los
// espejos): MISMO arte R133 y misma paleta que BOOT_BG, posiciones
// reflejadas. B = espejo HORIZONTAL (izquierda↔derecha, brillos
// espejados); C = espejo VERTICAL (arriba↔abajo). Las animan
// #boot-splash::before y ::after (reglas en BOOT_CSS) con SOLO
// opacidad, en la misma onda de 8 s pero en fase contraria (C lleva
// delay -4 s; cada tramo dura 4 s).
//
// R130 · MOVIMIENTO REAL (mantenido íntegro): tres sábanas
// sobredimensionadas (+10vw/vh) trasladadas por el compositor con
// translate3d en vectores y duraciones distintas (5.6/6.8/8.2 s +
// delays negativos). El morph de opacidad queda EXACTO y las
// duraciones/curvas/delays de las derivas son LAS MISMAS que las de
// globals.css, así el relevo boot→intro ve LA MISMA escena.
const BOOT_BG_B =
  'radial-gradient(46rem 34rem at 26% 22%, rgba(255,217,79,.9) 0%, rgba(247,166,90,.5) 38%, rgba(255,217,79,0) 80%), ' +
  'radial-gradient(40rem 32rem at 84% 38%, rgba(247,201,127,.88) 0%, rgba(255,236,200,.45) 40%, rgba(247,201,127,0) 80%), ' +
  'radial-gradient(36rem 28rem at 88% 82%, rgba(47,201,167,.75) 0%, rgba(126,224,195,.4) 38%, rgba(47,201,167,0) 78%), ' +
  'radial-gradient(38rem 30rem at 12% 84%, rgba(166,63,14,.62) 0%, rgba(200,90,30,.35) 40%, rgba(166,63,14,0) 80%), ' +
  'radial-gradient(30rem 24rem at 40% 62%, rgba(245,165,74,.8) 0%, rgba(255,190,110,.4) 40%, rgba(245,165,74,0) 78%), ' +
  'radial-gradient(26rem 22rem at 62% 12%, rgba(255,231,160,.85) 0%, rgba(255,217,79,.4) 40%, rgba(255,231,160,0) 76%), ' +
  'radial-gradient(30rem 26rem at 50% 44%, rgba(255,255,255,.85) 0%, rgba(255,255,255,.35) 45%, rgba(255,255,255,0) 75%), ' +
  'radial-gradient(100% 75% at 75% 20.8%, #fff8f0 0%, transparent 60%), ' +
  'radial-gradient(91.7% 66.7% at 20.8% 75%, #ffedd3 0%, transparent 55%)'

const BOOT_BG_C =
  'radial-gradient(46rem 34rem at 74% 78%, rgba(255,217,79,.9) 0%, rgba(247,166,90,.5) 38%, rgba(255,217,79,0) 80%), ' +
  'radial-gradient(40rem 32rem at 16% 62%, rgba(247,201,127,.88) 0%, rgba(255,236,200,.45) 40%, rgba(247,201,127,0) 80%), ' +
  'radial-gradient(36rem 28rem at 12% 18%, rgba(47,201,167,.75) 0%, rgba(126,224,195,.4) 38%, rgba(47,201,167,0) 78%), ' +
  'radial-gradient(38rem 30rem at 88% 16%, rgba(166,63,14,.62) 0%, rgba(200,90,30,.35) 40%, rgba(166,63,14,0) 80%), ' +
  'radial-gradient(30rem 24rem at 60% 38%, rgba(245,165,74,.8) 0%, rgba(255,190,110,.4) 40%, rgba(245,165,74,0) 78%), ' +
  'radial-gradient(26rem 22rem at 38% 88%, rgba(255,231,160,.85) 0%, rgba(255,217,79,.4) 40%, rgba(255,231,160,0) 76%), ' +
  'radial-gradient(30rem 26rem at 50% 56%, rgba(255,255,255,.85) 0%, rgba(255,255,255,.35) 45%, rgba(255,255,255,0) 75%), ' +
  'radial-gradient(100% 75% at 25% 79.2%, #fff8f0 0%, transparent 60%), ' +
  'radial-gradient(91.7% 66.7% at 79.2% 20.8%, #ffedd3 0%, transparent 55%)'

// Copia exacta de los estilos de la escena (globals.css) con
// prefijo mb-boot-; R120: las manchas ya NO existen como nodos ni
// animaciones — el fondo completo llega horneado en BOOT_BG. Solo
// queda animado el pulso de opacidad del glow (barato, no
// re-rasteriza), la capa espejo del ciclo de color (R127, solo
// opacidad) y el escape anti-atasco (solo opacidad).
const BOOT_CSS = `
.mb-boot-scene{position:relative;display:flex;flex-direction:column;align-items:center;isolation:isolate}
.mb-boot-center{position:relative;z-index:2;display:flex;flex-direction:column;align-items:center}
.mb-boot-glow-wrap{position:relative}
.mb-boot-glow{position:absolute;inset:-2.75rem;border-radius:9999px;background:radial-gradient(closest-side,rgba(154,74,18,.45),rgba(154,74,18,.18) 55%,rgba(154,74,18,0) 100%);animation:mb-boot-glow-pulse 2.8s ease-in-out infinite alternate}
@keyframes mb-boot-glow-pulse{from{opacity:.8}to{opacity:1}}
/* R130 · TRES CAPAS VIAJERAS + morph de opacidad intacto: la base real
   (.mb-boot-base) y los dos espejos ::before/::after son sábanas
   sobredimensionadas (+10vw/vh) que el compositor traslada con
   translate3d en vectores y duraciones distintas (5.6/6.8/8.2 s,
   delays negativos = deriva que se ve aleatoria) — EXACTAMENTE las
   mismas duraciones/curvas/delays que .splash-scene-base y
   .splash-scene-bg::before/::after en globals.css (ambas escenas
   nacen en la primera pintura con el mismo reloj: el relevo a la
   intro real ve LA MISMA escena y sigue siendo invisible). El morph
   R129 (8 s, contrafase 0/-4 s) no cambia ni un milivolt. Solo
   transform y opacidad: sin re-rasterizado, sin filtros, sin
   costuras (cura R120 intacta); el contenedor recorta con overflow
   hidden y las manchas SIEMPRE debajo del centro (z -2/-1 vs 2). */
.mb-boot-base{position:absolute;inset:-10vh -10vw;z-index:-2;pointer-events:none;background:${BOOT_BG};animation:mb-boot-drift-a 5.6s ease-in-out -1.3s infinite alternate}
#boot-splash::before{content:'';position:absolute;inset:-10vh -10vw;z-index:-1;pointer-events:none;background:${BOOT_BG_B};animation:mb-boot-morph 8s ease-in-out infinite,mb-boot-drift-b 6.8s ease-in-out -2.2s infinite alternate}
#boot-splash::after{content:'';position:absolute;inset:-10vh -10vw;z-index:-1;pointer-events:none;background:${BOOT_BG_C};animation:mb-boot-morph 8s ease-in-out -4s infinite,mb-boot-drift-c 8.2s ease-in-out -3.1s infinite alternate}
@keyframes mb-boot-morph{0%{opacity:0}50%{opacity:1}100%{opacity:0}}
@keyframes mb-boot-drift-a{from{transform:translate3d(-6vw,-4.5vh,0)}to{transform:translate3d(6vw,4.5vh,0)}}
@keyframes mb-boot-drift-b{from{transform:translate3d(7vw,3.5vh,0)}to{transform:translate3d(-7vw,-3.5vh,0)}}
@keyframes mb-boot-drift-c{from{transform:translate3d(-4vw,6vh,0)}to{transform:translate3d(4vw,-6vh,0)}}
.mb-boot-logo{position:relative;display:block;width:11rem;height:11rem}
@media (min-width:640px){.mb-boot-logo{width:13rem;height:13rem}}
.mb-boot-tagline{margin-top:1.5rem;display:flex;width:100%;max-width:28rem;flex-direction:column;align-items:center;padding:0 1.5rem;text-align:center}
@media (min-width:640px){.mb-boot-tagline{max-width:36rem}}
@media (min-width:1024px){.mb-boot-tagline{margin-top:2rem}}
.mb-boot-rule{width:8rem;height:2px;border-radius:999px;background:linear-gradient(90deg,transparent,#c88a2b 22%,#7a2d06 50%,#c88a2b 78%,transparent)}
@media (min-width:1024px){.mb-boot-rule{width:11rem;height:2.5px}}
.mb-boot-phrase{margin:0;padding-top:1.5rem;font-family:var(--font-splash-sans),'Segoe UI','Helvetica Neue',sans-serif;font-size:1.125rem;font-weight:700;line-height:1.3;letter-spacing:.01em;color:#a6430e}
@media (min-width:640px){.mb-boot-phrase{padding-top:1.75rem}}
@media (min-width:1024px){.mb-boot-phrase{font-size:1.5rem;line-height:1.3}}
/* R117 · ESCAPE CSS PURO: si el JS nunca llega (chunks muertos), el
   arranque se funde SOLO a los 30 s (27 s quieto + 3 s de fundido de
   opacidad). En operación normal el nodo ya se retiró a los ~5 s y
   esta animación ni se nota. fundir() la cancela con animation:none
   para que el fundido de relevo (420 ms) no se pelee con los
   keyframes — mientras una animación corre, su valor pisa al estilo
   inline y bloquearía el fundido. */
#boot-splash{animation:mb-boot-autohide 30s linear 0s 1 normal forwards}
@keyframes mb-boot-autohide{0%,90%{opacity:1;pointer-events:auto}100%{opacity:0;pointer-events:none}}
`

export function BootSplash() {
  // RELEVO R116 (ver cabecera): el nodo NUNCA se retira antes del
  // emparejado de React; el efecto corre después y SOLO se retira
  // cuando detrás hay tarjeta de error o LA APP MONTADA de verdad.
  useEffect(() => {
    const boot = document.getElementById('boot-splash')
    if (!boot) return
    let vimosEstilos = false
    let raf = 0
    let n = 0
    let timer = 0
    const fundir = () => {
      if (!boot.isConnected) return
      // R117: cancelar la animación de escape CSS — mientras corre pisa
      // al estilo inline y el fundido de relevo no surtiría efecto.
      boot.style.animation = 'none'
      boot.style.opacity = '0'
      timer = window.setTimeout(() => {
        if (boot.parentNode) boot.parentNode.removeChild(boot)
      }, 430)
    }
    const cssExternoOk = () => {
      if (vimosEstilos) return true
      // Sonda --mw-css-ok (globals.css :root): existe solo con la hoja aplicada.
      try {
        if (getComputedStyle(document.documentElement).getPropertyValue('--mw-css-ok').trim() === '1') {
          vimosEstilos = true
        }
      } catch (_) {}
      return vimosEstilos
    }
    const listo = () => {
      if (!boot.isConnected) return
      n++
      // Estilos externos: sonda en :root o el splash real con position fixed.
      const s = document.querySelector('.splash-root')
      if (s) {
        try {
          if (getComputedStyle(s).position === 'fixed') vimosEstilos = true
        } catch (_) {}
      }
      // Tarjeta de error de la app (estado terminal con Reintentar):
      // se deja ver de una, aunque el CSS no haya llegado.
      if (n % 24 === 0) {
        const t = document.body ? document.body.textContent : ''
        if (t && t.indexOf('No se pudo cargar la aplicación') > -1) {
          if (boot.parentNode) boot.parentNode.removeChild(boot)
          return
        }
      }
      // REVELAR LA APP: splash real YA DESMONTADO (la intro cumplió sus
      // 4 s) + app montada (#mw-app-ready) + estilos externos vistos.
      // Mientras no se cumplan las tres, el arranque sigue en pantalla:
      // el usuario ve su logo y su frase, nunca una escena a medias.
      if (!s && cssExternoOk() && document.getElementById('mw-app-ready')) {
        fundir()
        return
      }
      raf = requestAnimationFrame(listo)
    }
    raf = requestAnimationFrame(listo)
    // R117 · ESCAPE JS (18 s, ver cabecera): el arranque JAMÁS se queda
    // en pantalla más que esto. Si el CSS llegó, funde y listo (detrás
    // hay app, escena idéntica o tarjeta de error). Si el CSS no llegó,
    // recarga UNA vez por sesión (despliegue a medio servir suele
    // arreglarse al reintento) y, si ya se recargó, funde igual.
    const escape = window.setTimeout(() => {
      if (!boot.isConnected) return
      if (cssExternoOk()) {
        fundir()
        return
      }
      try {
        if (!window.sessionStorage.getItem('mw-boot-escape')) {
          window.sessionStorage.setItem('mw-boot-escape', '1')
          window.location.reload()
          return
        }
      } catch (_) {}
      fundir()
    }, 18000)
    return () => {
      cancelAnimationFrame(raf)
      if (timer) window.clearTimeout(timer)
      window.clearTimeout(escape)
    }
  }, [])

  return (
    <div
      id="boot-splash"
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 2147483000,
        overflow: 'hidden',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: BOOT_BASE,
        // Fundido de SALIDA propio (solo opacidad, lección R75): se
        // usa cuando el arranque se retira tras las señales de la app.
        transition: 'opacity 420ms ease-out',
      }}
    >
      <style dangerouslySetInnerHTML={{ __html: BOOT_CSS }} />
      {/* R130 · capa base de manchas: elemento real sobredimensionado
          (+10vw/vh) que viaja con translate3d detrás del logo; el
          contenedor (crema estático + overflow hidden) la recorta. */}
      <div className="mb-boot-base" aria-hidden="true" />
      {/* MISMA composición de SplashScene (splash.tsx): logo con halo
          + línea + UNA frase, juntos desde t=0. R120: sin manchas DIV
          (el fondo completo viene horneado en BOOT_BG) y sin filtro
          en el logo (capa que podía no rasterizarse nunca). */}
      <div className="mb-boot-scene">
        <div className="mb-boot-center">
          <div className="mb-boot-glow-wrap">
            <div className="mb-boot-glow" />
            <WalletGlyph className="mb-boot-logo" />
          </div>
          <div className="mb-boot-tagline">
            <span className="mb-boot-rule" />
            <p className="mb-boot-phrase">El orden en tus números es la paz en tu mente.</p>
          </div>
        </div>
      </div>
    </div>
  )
}
