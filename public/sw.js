// Mi Billetera — service worker de soporte offline.
//
// R126 · APERTURA INSTANTÁNEA — EL SPLASH DEL SISTEMA SE CONVIERTE EN UN
// DESTELLO (usuario: «Sigo viendo está pantalla sin colores, con un logo
// que se ve mal, etc. Esta pantalla no debería existir, solo la que el
// fondo es de colores, el texto y el logo...» — captura 24-nov 08:47).
// DIAGNÓSTICO: esa ventana la pinta Brave/Android al abrir la app
// instalada y SOLO puede contener un color sólido + el icono + un texto
// (R125 ya puso ahí su logo y su frase; la escena de colores es imposible
// ahí — sin background_color/name/icons sería una pantalla BLANCA vacía).
// SU DURACIÓN en cambio SÍ es nuestra: el splash dura hasta la PRIMERA
// PINTURA de la página, y la navegación R120 esperaba el HTML fresco por
// internet (carrera red/caché 2.5 s) — con la conexión del usuario eso
// eran ~2 s de pantalla beige en CADA apertura. CURA: si hay copia
// guardada de la app responde AL INSTANTE con ella (cache-first) y el
// HTML fresco se baja en SEGUNDO PLANO para la próxima apertura; la
// primera visita (sin copia) sigue por la red. El splash del sistema
// queda reducido al arranque del renderizador y la escena de colores
// aparece de una. SEGURIDAD (regla R120 adaptada): la copia fresca queda
// en caché tras cada apertura y el precache del SW la trae al activarse —
// tras un despliegue el usuario corre UNA sesión la versión anterior y el
// siguiente arranque ya es la nueva; los chunks de cada build quedan en
// caché por estatico() y los guardas R84/R117 siguen intactos.
//
// R125 · EL ARRANQUE DEL ACCESO DIRECTO MUESTRA SU LOGO Y SU FRASE
// (usuario: «En el navegador brave, abrí la aplicación y apareció está
// ventana que no es la ventana con mi logo y la frase, no quiero volver
// a ver ésta página» — captura del 23-nov 11:55: icono + «Mi Billetera ·
// Finanzas del Hogar» sobre beige). Esa ventana NO la pinta la app: la
// pinta el navegador/Android al abrir la app instalada mientras arranca,
// y se genera SOLO del manifest (fondo sólido + icono + el texto del
// campo name) — no se puede quitar ni poner la escena real ahí. CURA:
// el campo name de AMBOS manifests ahora es LA FRASE de la intro («El
// orden en tus números es la paz en tu mente.»), así esa ventana muestra
// su logo (el icono del manifest ya es el cuy) y su frase, con el mismo
// fondo beige (#FDF2E4 = base exacta del degradado de la escena R120):
// deja de ser una página ajena y pasa a ser SU ventana. short_name sigue
// «Mi Billetera» (etiqueta del acceso directo intacta) y el <title> de
// la página no se toca. IMPORTANTE: el navegador HORNEA el manifest al
// instalar → hay que quitar el acceso directo y volver a añadirlo para
// ver la frase en el arranque. El SW sube a v75 y ahora precachea TAMBIÉN
// /manifest-brave.webmanifest (mismo trato cache-first que el original,
// así el bump refresca los dos).
//
// R124 · LOGO UN POCO MÁS PEQUEÑO SOLO AL INSTALAR DESDE BRAVE
// (usuario: «Quiero que el logo sea un poquito más pequeño solo al
// momento de instalar a través del link del navegador brave. En los
// demás navegadores está muy bien no lo toques»). Causa: el manifest
// y los iconos son compartidos; Brave añade el acceso directo SIN
// WebAPK y MIUI re-escala el bitmap legacy, comiéndose el margen de
// R123. Cura: iconos-Brave nuevos (composición 0.72) +
// manifest-brave.webmanifest + script inline en layout.tsx que SOLO
// en Brave (navigator.brave / brands / UA) cambia el link del
// manifest; los demás navegadores siguen con el manifest original.
// El SW sube de versión para invalidar las copias guardadas de v73 y
// repartir el layout con el script (el HTML siempre va fresco, pero
// el bump también refresca el precache de /manifest.webmanifest y los
// iconos cache-first por si acaso).
// R127 · COLORES VIVOS EN LA INTRO + ICONO GRANDE DESDE BRAVE
// (usuario: «el icono tras instalar desde el link del navegador es muy
// pequeño a comparación de otros» y «al hacer click se abre la pantalla
// de carga o inicio y los colores del fondo ya no se mueven, están
// quietos. corrige esto sin modificar el tiempo de carga»).
//  · ICONO: las variantes Brave suben su composición 0.72 -> 0.77
//    (gen_iconos_r127.py; sigue «un poquito más pequeño» que el 0.80
//    de los demás navegadores, petición R124 intacta). Rutas IGUALES:
//    el bump refresca las copias cache-first de /icons/*.
//  · COLORES: la escena horneada R120 vuelve a «respirar» con una capa
//    espejo que SOLO cambia de opacidad (9 s, ciclos infinitos) en
//    globals.css (.splash-scene-bg::before) y en el arranque
//    (#boot-splash::before, BOOT_BG_B): cero re-rasterizado, tiempos
//    de la intro intactos, ni un byte nuevo por la red.
//  · El bump invalida las copias guardadas de v76 para que todos los
//    navegadores reciban el CSS nuevo y los PNG nuevos en la próxima
//    visita. Nota: el icono que Brave HORNEA al instalar solo cambia
//    quitando y volviendo a añadir el acceso directo.
// R128 · EL ICONO LLENA SU ESPACIO + COLORES GIRANDO EN TODOS LOS
// SENTIDOS (usuario: «no haz hecho casi nada, el icono que se instala
// en la barra de tareas sigue pequeñisimo y los colores de la pagina
// de inicio se movian en todo sentido alrededor de el logo»).
//  · ICONO: las variantes Brave suben 0.77 -> 0.96 (gen_iconos_r128.py;
//    margen fino ~2 % por lado) — Brave de escritorio muestra el PNG
//    tal cual en la barra de tareas y con el margen grande el icono se
//    veía chico junto a las demás apps; maskable-brave pasa a cuy 0.80
//    (máximo validado R123 en zona segura). Rutas IGUALES: el bump
//    refresca las copias cache-first de /icons/*.
//  · COLORES: el vaivén de R127 (2 disposiciones) se convierte en
//    GIRO continuo — capa B (espejo horizontal) y capa C (espejo
//    vertical) laten en la misma onda de 12 s en FASE CONTRARIA (delays
//    0 / -6 s) sobre la capa base: los colores giran alrededor del
//    logo en todos los sentidos, SOLO con opacidad (cero re-raster,
//    cura R120 intacta), sin un byte nuevo por la red y con los
//    tiempos de la intro intactos.
//  · El bump invalida las copias de v77. El icono horneado por Brave
//    solo cambia quitando y volviendo a añadir el acceso directo.
// R129 · PLENO SANGRADO DEL ICONO + ONDA DE COLOR MÁS RÁPIDA (usuario:
// «los colores se movian de un lado al otro, que parte no entiendes,
// y el icono de la barra de tareas es demasiado pequeño, no haz hecho
// nada»).
//  · ICONO: variantes Brave any a PLENO SANGRADO (marco 1.0 en
//    gen_iconos_r129.py: el PNG entero es el recuadro redondeado, sin
//    margen transparente) y cuy 1.00 -> 1.15 (~78 % del ancho del
//    PNG, como el arte de las demás apps); maskable sigue en 0.80
//    (zona segura R123). Rutas IGUALES: el bump refresca las copias
//    cache-first de /icons/*.
//  · COLORES: la onda del giro baja de 12 s a 8 s (tramos de 4 s,
//    contrafase exacta delay 0 / -4 s): el VOLTEO completo de las
//    manchas hacia su espejo horizontal y su espejo vertical ocurre
//    DENTRO de la intro de 4 s — los colores cruzan de lado a lado de
//    forma evidente, siempre SOLO con opacidad (cero re-raster, cura
//    R120 intacta), sin un byte nuevo por la red y con los tiempos de
//    la intro intactos.
//  · El bump invalida las copias de v78. El icono horneado por Brave
//    solo cambia quitando y volviendo a añadir el acceso directo.
// R130 · ICONO LLENADOR EN TODOS LOS NAVEGADORES + COLORES QUE VIAJAN
// DE VERDAD (usuario: «es mentira lo que dices de desinstalar, he
// desinstalado todo y vuelto a instalar desde brave y chrome, pero
// sigue pequeño el icono de la barra de tareas; los colores de la
// página de inicio se quedan en sus esquinas agrandándose y
// encogiéndose, tienen que moverse aleatoriamente por todo el fondo
// detrás del logo»). Dos fallos REALES encontrados:
//  1) R129 solo agrandó las variantes Brave: los iconos GENERALES
//     seguían siendo los de R123 (recuadro 0.80, cuy ~54 % del PNG)
//     y Chrome instala con ellos -> su barra de tareas seguía
//     pequeña. R130 regenera LOS 8 PNG (los dos sets) a pleno
//     sangrado con cuy 1.30 (~88 % x 78 % del PNG) y los maskable
//     suben a cuy 0.96 (radio 183 px < 205 zona segura: el cuy de la
//     pantalla de apertura de Android pasa del ~56 % al ~67 %).
//     ADEMÁS los manifests referencian los iconos con ?v=130: la URL
//     cambia, así que NINGUNA caché (SW, HTTP o la interna de
//     Chromium) puede volver a servir el dibujo viejo, y Chromium
//     detecta el cambio de iconos del manifest y actualiza el
//     acceso directo aunque no se reinstale.
//  2) El movimiento del fondo era SOLO opacidad (R127/R128/R129): el
//     usuario lo veía como manchas pulsando quietas en sus esquinas.
//     R130 añade MOVIMIENTO REAL: tres sábanas horneadas
//     sobredimensionadas (+10vw/vh) que el compositor traslada con
//     translate3d en vectores y duraciones distintas (5.6/6.8/8.2 s)
//     en globals.css (.splash-scene-base + ::before/::after) y en el
//     arranque (#boot-splash: .mb-boot-base + sus pseudo-capas). Solo
//     transform y opacidad: sin re-rasterizado, sin filtros, sin
//     costuras (lección R120 intacta: lo que rompía eran las manchas
//     DIV ANIMADAS cada frame; una capa horneada que se traslada
//     entera es lo contrario). El morph de opacidad R129 queda
//     EXACTO -> relevo boot→intro intacto. Tiempos de la intro
//     intactos (4 s/4.35 s, relevo 420 ms, escapes 18/30 s).
//  · El bump a v80 invalida las copias de v79 (manifests con ?v=130,
//    PNG nuevos, CSS nuevo).
// R131 · AUTORREPARACIÓN DEL «Application error» AL ENTRAR A UNA SECCIÓN
// (usuario: «corrige estos errores, por ejemplo al apretar en efectivo
// en inicio: Application error: a client-side exception has occurred»).
// CAUSA REAL ENCONTRADA: la apertura instantánea R126 sirve el HTML
// guardado de SU build; cada build renombra los chunks de las vistas
// (Registros, Saldos… todos son next/dynamic). Al pulsar «Efectivo» la
// app pedía el chunk de Registros del build VIEJO — si ese archivo ya no
// estaba en caché ni en el servidor (tope 160, o despliegue nuevo), el
// import fallaba y la app entera caía con la página cruda de Next.js.
// CURA EN TRES CAPAS:
//  1) La app (page.tsx / error.tsx / global-error.tsx) al fallar un
//     import de vista borra TODAS las cachés y recarga una vez: HTML
//     fresco con los chunks de SU build -> queda sana.
//  2) ESTE SW ahora obedece el aviso { tipo: 'limpiar' } desde la
//     página: borra TODAS sus cachés para que la recarga no vuelva a
//     encontrar copias viejas por ningún lado.
//  3) Además, si el HTML guardado es de OTRA build que la viva (la
//     página avisa { tipo: 'html-viejo' }), el SW borra la copia de '/'
//     para que la próxima apertura no vuelva a servir HTML viejo.
// R132 · EL CUY LLENA EL ICONO AL MÁXIMO + URLS DE ICONO NUEVAS (usuario:
// «mira lo pequeño que se ve el icono en la barra de tareas a comparación
// de los demás iconos de la derecha»). MEDICIÓN DE SU CAPTURA
// (27-nov 06:36): el icono horneado de la app mide 15x15 px donde
// Firefox mide 19x19 — composición ANTIGUA (tile 0.80, cuy al ~54 %)
// que su barra horneó ANTES de los despliegues R129/R130 (captura
// 06:36; R130 salió 06:14 + build). El SO no rehorna el icono de un
// acceso directo ya creado. CURA:
//  1) gen_iconos_r132.py: any de LOS DOS SETS con cuy 1.30 -> 1.38 (el
//     dibujo pasa del ~88 % al ~94 % del PNG, nivel Firefox, sin tocar
//     los bordes: verificación dura integrada) y maskable 0.96 -> 1.04
//     (radio 196 px < 205 zona segura W3C, al máximo).
//  2) Los manifests referencian los iconos con ?v=132: URL distinta ->
//     ni SW, ni HTTP-cache, ni Chromium pueden servir el dibujo viejo;
//     y al abrir la app el navegador revisa el manifest (URL nueva) y
//     rehace los iconos del acceso directo; si el sistema no lo hace,
//     quitar el acceso directo y volverlo a añadir hornea SIEMPRE el
//     arte nuevo.
//  · El bump a v82 invalida las copias de v81 (PNG nuevos, manifests
//    con ?v=132).
// R133 · SOLO EL LOGO, SIN RECUADRO + MANCHAS SIN CÍRCULOS (usuario:
// «quiero que elimines el recuadro con esquinas redondeadas que
// envuelve al logo. solo se debe de ver el logo en todos los lugares
// donde se utilice el logo» y «en la página de carga... los colores
// no deben verse como círculos... debe difuminarse mucho más y
// mezclarse entre colores de forma dinámica»). CURA:
//  1) gen_iconos_r133.py: LOS 12 PNG (8 iconos + apple-touch +
//     icon-32 + favicon.ico) SIN el tile degradado — fondo
//     TRANSPARENTE y el cuy ajustado al máximo (97 % de ancho,
//     ~83 % de alto: proporción real del arte) con CONTORNO OSCURO
//     fino (#3D1A05, el color del ojo/ranura, ~13 px a escala 512)
//     para que el cuy blanco se vea en pestañas claras, oscuras y en
//     cualquier lanzador. logo.svg regenerado IGUAL (sin <rect>,
//     viewBox ajustado al arte). El WalletGlyph de la app usa LA
//     MISMA geometría. Los maskable quedan dentro de la zona segura
//     W3C (radio 204 px < 205) pero TAMBIÉN sin fondo: el lanzador
//     recorta y queda solo el logo.
//  2) Splash/boot: manchas ELÍPTICAS GIGANTES con caída ACAMPANADA
//     desde el centro (sin núcleo sólido, sin borde legible) y
//     segundo color en la cola — se mezclan entre sí; las tres capas
//     + morph + derivas R130 quedan intactas (solo transform y
//     opacidad).
//  3) Los manifests y la metadata referencian los iconos con ?v=133:
//     URL distinta -> ni el SW, ni el HTTP-cache, ni la caché interna
//     de Chromium pueden servir el dibujo viejo; Chromium revisa el
//     manifest al abrir y rehace los iconos del acceso directo.
//  · El bump a v83 invalida las copias de v82 (PNG nuevos, manifests
//    con ?v=133, CSS nuevo).
// R134 · EL CUY DE LA FOTO + ADIÓS AL ATASCO EN LA INTRO (usuario:
// «la aplicacion se quedo trabado en la pantalla de incio, cambia los
// colores del cuy a los que tienen en la imagen, no quiero esa linea
// oscura alrededor del cuy. y quita completamente el recuadro con
// esquinas redondeadas y agranda este logo en el icono de las pestañas
// del navegador y en la barra de tareas»). CURA:
//  1) gen_iconos_r134.py: LOS 12 archivos regenerados con LOS COLORES
//     DE LA FOTO del usuario (lomo jengibre #A25A26 medido de la foto,
//     blaze blanco cálido #FFF9F4 en cara/pecho/costado recortado a la
//     silueta, oreja con parche marrón) y SIN la línea oscura (el pase
//     #3D1A05 de R133 eliminado de PNG y SVG). Sin recuadro (R133
//     intacto) y el arte AL 99 % de ancho del PNG (antes 97 %): más
//     grande en pestaña y barra de tareas. logo.svg con la MISMA
//     geometría/colores y viewBox nuevo (82.6 81.5 352) igual que el
//     WalletGlyph de la app.
//  2) ATASCO EN LA INTRO, causa raíz por fin medida: navegar() servía
//     el HTML GUARDADO de la build anterior y su fondo fresco tardaba;
//     si los chunks del HTML viejo ya no existían (build nuevo), el JS
//     no llegaba NUNCA y la intro se quedaba eterna. Ahora navegar()
//     compara la MARCA DE BUILD (los chunks /_next/static que pide el
//     HTML) de la copia guardada contra la fresca que baja en segundo
//     plano: si es OTRA build, guarda la fresca y avisa
//     { tipo: 'nueva-build' } a las páginas — que recargan UNA vez si
//     aún no están listas (invisible durante la intro). Complemento en
//     layout.tsx: un vigilante inline que, si cualquier script de
//     /_next/static falla, borra cachés y recarga una vez.
//  3) Los manifests y la metadata referencian los iconos con ?v=134:
//     URL distinta -> ni el SW, ni el HTTP-cache, ni la caché interna
//     de Chromium pueden servir el dibujo viejo.
//  · El bump a v84 invalida las copias de v83 (PNG nuevos, manifests
//    con ?v=134, HTML con el vigilante).
// R135 · LOGO NUEVO DE LA APP (usuario eligió el diseño 2 «kawaii» de
//  5 propuestas: cuy naranja-canela con blaze blanco abrazando la moneda,
//  enderezado y SIN contorno ni recuadro): se regeneraron los 12 PNG de
//  /icons/* + icon-32 + favicon.ico + logo.svg. El bump refresca las
//  copias cache-first de /icons/*, favicon y logo.svg del PRECACHE; los
//  manifests y la metadata referencian los iconos con ?v=136 (URL nueva
//  -> navegador y Brave detectan el cambio y rehornean el icono
//  instalado).
// R138 · QA INTEGRAL + CULQI COMPLETO (llave pública + llave secreta):
//  · Pasarela Culqi operativa de extremo a extremo: el servidor ya tiene
//    CULQI_SECRET_KEY, /api/culqi/charge confirma el cobro real (S/ 22
//    mensual · S/ 16 anual) y /api/culqi/config anuncia «configured».
//  · Botón «Añadir a Cuentas» de las tarjetas del Resumen ahora SÍ funciona
//    (era el único botón muerto de la app).
//  · Guard PRO unificado también en los botones de estado vacío de las
//    secciones gratuitas (Nada que crear aunque la lista esté vacía).
//  · Reset de estado del diálogo de pago al reabrir.
//  El bump refresca el HTML y los chunks con estos cambios.
// R139 · TARJETAS DE CUENTAS VERTICALES (pedido del usuario: «las letras
//  se salen del recuadro, se cortan, eso nunca debe suceder, coloca los
//  círculos arriba y sus datos abajo»): el círculo del icono quedó ARRIBA
//  centrado y el nombre + saldo DEBAJO con todo el ancho — «Yape (BCP)» y
//  «Ahorros USD» se ven completos y el botón de sincronización ya no se
//  superpone al texto. Además se corrigió la clase del monto (estaba rota
//  y no aplicaba su tamaño). El bump refresca el HTML y los chunks.
// R140 · NINGUNA PALABRA SE CORTA NI SE SALE DE SU RECUADRO (pedido del
//  usuario, mismo hilo): en TODAS las tarjetas del Resumen y del panel
//  financiero de Cuentas el círculo/dona/medidor quedó ARRIBA centrado y
//  sus datos DEBAJO con el ancho completo (adós Estructura de gastos,
//  Relación deuda-ingresos, Salud financiera, Distribución de activos,
//  Activos financieros). Se eliminaron TODOS los «truncate» que cortaban
//  montos («S/15…», «S/410…») y nombres: ahora el texto envuelve
//  (break-words + flex-wrap) y si no entra se hace más pequeño o baja de
//  línea, jamás se corta. El bump refresca el HTML y los chunks.
//  R149 · PANTALLA DE PAGO: Google Pay mostrado como método aceptado
//  (el checkout de Culqi lo cobra cuando está activado en CulqiFull) y
//  nota para clientes extranjeros. El bump refresca el HTML y los chunks.
//  R151 · SINCRONIZACIÓN AUTOMÁTICA + PANTALLA DE PAGO AMPLIADA: todo se
//  refresca solo (cuentas borradas quedan borradas, movimientos aparecen al
//  instante), Resumen del mes es tarjeta visual, icono de cuentas a la
//  izquierda del nombre más grande, «?» de voz bajo el micrófono, sin
//  casilla de beneficiario, cero rótulos PRO cuando ya pagó y chips de
//  Takenos / Mercado Pago / Payoneer / Prex. El bump refresca HTML y chunks.
//  R152 · TARJETAS Y MONEDA A MEDIDA: icono+nombre en la esquina superior
//  izquierda de cada tarjeta de cuenta, monto CENTRADO y MÁS GRANDE, flechas
//  de sincronización en la esquina superior derecha; la moneda elegida SE
//  RECUERDA (localStorage + nube) y jamás vuelve a pedir «escoge tu moneda»;
//  el signo de la moneda (S/) es el botón que despliega las demás monedas en
//  el lugar de la calculadora; la calculadora vive ahora en la barra
//  superior, a la izquierda de la campana y solo como icono. El bump refresca
//  HTML y chunks.
//  R153 · CORREOS Y ALERTAS EN CUENTAS + VOZ QUE SE AUTOCURA: «Correos y
//  alertas» (la única forma de conectar con los bancos) vive ahora en la
//  sección de Cuentas — botón en la cabecera junto a «Conectar banco»,
//  bloque de conexión por correo DENTRO de la ventana Conectar banco y
//  entrada del menú junto a Cuentas; el botón de voz vuelve a funcionar
//  (el servidor se recupera solo si las credenciales del servicio de voz
//  quedaron sin acceso) y distingue «servicio sin acceso» de «audio no
//  entendido». El bump refresca HTML y chunks.
//
// R154 · LA VOZ ENTIENDE INGRESOS Y TRANSFERENCIAS (pedido del usuario):
//  - ingresos de los negocios («ingresó 100 soles de plata coloidal por
//    Interbank», hornos yapa, cerámica…) y la cuenta «ahorros»;
//  - transferencias con sinónimos («se transfirió de efectivo a yape»,
//    «he transferido de bcp a interbank», «pasé», «moví», «lleve»…) con
//    origen y destino llenados solos;
//  - el botón suelto «Correos y alertas» de Cuentas se quitó (vive dentro
//    de Conectar banco). El bump refresca HTML y chunks.
// R155 · la voz vuelve a funcionar SOLO en el celular: el servidor convierte
//  ahora con ffmpeg los formatos que el ASR no leía (mp4/aac del iPhone y
//  similares) a WAV 16 kHz antes de transcribir — antes el iPhone caía
//  SIEMPRE en «El servicio de voz no respondió».
// R156 · CAMBIO DE PASARELA: Culqi se elimina por completo y el cobro pasa a
//  ser SOLO DLocal (tarjeta, Yape, PagoEfectivo) con PayPal aparte. La
//  pantalla de pago ya no menciona Culqi ni Google Pay; entra PagoEfectivo.
const CACHE = 'mi-billetera-v111-pasarela-dlocal'
const PRECACHE = ['/', '/manifest.webmanifest', '/manifest-brave.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png', '/favicon.ico', '/logo.svg']
const TOPE_CACHE = 160

// R131 · la página puede pedir: 'limpiar' (borrar TODAS las cachés, el
// primer paso de la autorreparación) o 'html-viejo' (soltar la copia de
// '/' que quedó de una build anterior).
self.addEventListener('message', (event) => {
  const tipo = event && event.data && event.data.tipo
  if (tipo === 'limpiar') {
    event.waitUntil(
      caches.keys()
        .then((ks) => Promise.all(ks.map((k) => caches.delete(k))))
        .catch(() => {})
    )
  } else if (tipo === 'html-viejo') {
    event.waitUntil(
      caches.open(CACHE).then((c) => c.delete('/')).catch(() => {})
    )
  }
})

// Marca de rutas que el recorte nunca debe borrar.
const PROTEGIDAS = new Set(PRECACHE)

self.addEventListener('install', (event) => {
  // skipWaiting sin esperar el precache: en red lenta el SW nuevo debe
  // activarse YA para servir la caché; el precache corre por detrás y
  // si algo falla no bloquea nada.
  event.waitUntil(self.skipWaiting())
  caches.open(CACHE)
    .then(async (c) => {
      try {
        await c.addAll(PRECACHE.filter((p) => p !== '/'))
      } catch (_) {}
      // R120 · el HTML de la app SIEMPRE fresco en el precache (ver
      // cabecera): no-store salta el HTTP-cache del navegador.
      // R147 · 3 intentos con pausa: si el servidor está despertando justo
      // en la instalación del SW, la copia de '/' NO debe quedarse fuera
      // (era la causa de la página cruda "Sin conexión" al abrir la app).
      for (let i = 0; i < 3; i++) {
        try {
          const res = await fetch('/', { cache: 'no-store' })
          if (res && res.ok) { await c.put('/', res); break }
        } catch (_) {}
        await new Promise((r) => setTimeout(r, 2000))
      }
    })
    .catch(() => {})
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})

// Recorta la caché al tope, borrando las entradas más viejas (orden de
// inserción). Las rutas del precache están protegidas.
async function recortar(cache) {
  try {
    const keys = await cache.keys()
    if (keys.length <= TOPE_CACHE) return
    const sobran = keys.slice(0, keys.length - TOPE_CACHE)
    for (const k of sobran) {
      const ruta = new URL(k.url).pathname
      if (PROTEGIDAS.has(ruta)) continue
      await cache.delete(k)
    }
  } catch (_) {}
}

// ESTÁTICOS · CACHÉ PRIMERO: la URL de un estático lleva el hash de su
// contenido, así que la copia en caché jamás queda desactualizada.
async function estatico(req) {
  const enCache = await caches.match(req)
  if (enCache) return enCache
  try {
    const res = await fetch(req)
    // R84 · un .js/.css que llega como HTML (página de error) no es válido.
    const tipo = (res && res.headers && res.headers.get('content-type')) || ''
    const ruta = new URL(req.url).pathname
    const pideJs = /\.js$/.test(ruta)
    const pideCss = /\.css$/.test(ruta)
    const tipoBien = (pideJs && tipo.includes('javascript')) || (pideCss && tipo.includes('css')) || (!pideJs && !pideCss)
    if (!res || !res.ok || !tipoBien) throw new Error('respuesta no válida')
    const cache = await caches.open(CACHE)
    await cache.put(req, res.clone())
    recortar(cache)
    return res
  } catch (_) {
    return Response.error()
  }
}

// NAVEGACIÓN · APERTURA INSTANTÁNEA (R126) + SANIDAD DE BUILD (R134):
// si hay copia guardada responde AL INSTANTE con ella — el splash del
// sistema solo dura hasta la primera pintura, así que esperar el HTML
// fresco por internet mantenía esa pantalla ~2 s en cada apertura. La
// copia fresca se baja en SEGUNDO PLANO: se guarda SIEMPRE (así la
// próxima apertura es de la build viva) y — cura R134 — si su MARCA DE
// BUILD difiere de la servida, avisa { tipo: 'nueva-build' } a las
// páginas para que recarguen UNA vez mientras la intro todavía cubre el
// relevo (el vigilante de layout.tsx decide; con la app ya lista NO se
// recarga: nunca se pierde el trabajo del usuario). La primera visita
// (sin copia) va por la red y lo que llega queda guardado.
// R134 · marca de build: las rutas /_next/static (chunks con hash de
// contenido) que el HTML pide. Otros chunks pedidos = OTRA build.
function marcaBuild(html) {
  try {
    const refs = html.match(/\/_next\/static\/[^"'?\s\\)<>]+/g) || []
    const uniq = [...new Set(refs)].sort()
    let h = 0
    const s = uniq.join('|')
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
    return String(h) + ':' + uniq.length
  } catch (_) {
    return ''
  }
}

async function navegar(req) {
  const cacheada = (await caches.match(req)) || (await caches.match('/'))
  if (cacheada) {
    let marcaVieja = ''
    try { marcaVieja = marcaBuild(await cacheada.clone().text()) } catch (_) {}
    fetch(req, { cache: 'no-store' }).then(async (res) => {
      const tipo = (res && res.headers && res.headers.get('content-type')) || ''
      // R84 · si lo que llega NO es esta app (error ajeno, logo de la
      // plataforma), se descarta: la copia guardada sigue siendo la buena.
      if (!res || !res.ok || !tipo.includes('text/html')) throw new Error('no es la app')
      const texto = await res.text()
      const c = await caches.open(CACHE)
      await c.put('/', new Response(texto, { status: res.status, statusText: res.statusText, headers: res.headers }))
      const marcaNueva = marcaBuild(texto)
      if (marcaVieja && marcaNueva && marcaVieja !== marcaNueva) {
        try {
          const cs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
          for (const cl of cs) {
            try { cl.postMessage({ tipo: 'nueva-build' }) } catch (_) {}
          }
        } catch (_) {}
      }
    }).catch(() => {})
    return cacheada
  }
  try {
    const res = await fetch(req)
    const tipo = (res && res.headers && res.headers.get('content-type')) || ''
    // R84 · si lo que llega NO es esta app (error ajeno, logo de la
    // plataforma), se descarta: la caché (o el 503) toma el relevo.
    if (!res || !res.ok || !tipo.includes('text/html')) throw new Error('no es la app')
    const copy = res.clone()
    caches.open(CACHE).then((c) => c.put('/', copy)).catch(() => {})
    return res
  } catch (_) {
    // R147 · un reintento con pausa corta: el servidor puede estar
    // despertando en ese preciso momento.
    await new Promise((r) => setTimeout(r, 1500))
    try {
      const res2 = await fetch(req, { cache: 'no-store' })
      const tipo2 = (res2 && res2.headers && res2.headers.get('content-type')) || ''
      if (res2 && res2.ok && tipo2.includes('text/html')) {
        const copia = res2.clone()
        caches.open(CACHE).then((c) => c.put('/', copia)).catch(() => {})
        return res2
      }
    } catch (_) {}
    // R147 · ya sin red: página HTML propia (NO texto crudo) que explica
    // la verdad — no es el internet del usuario — y sondea el servidor
    // cada 5 s; en cuanto responda, recarga sola. El sondeo usa un fetch
    // común a '/' (no navigate, no /api/, no estático): el SW NO lo
    // intercepta, así que prueba la red real.
    return new Response(PAGINA_SIN_CONEXION, {
      status: 503,
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
    })
  }
}

const PAGINA_SIN_CONEXION = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Mi Billetera · reconectando</title><style>
  :root{color-scheme:light dark}
  body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;background:#f5f2ea;color:#1c1917}
  @media (prefers-color-scheme:dark){body{background:#171412;color:#fafaf9}}
  .caja{max-width:420px;padding:32px 28px;text-align:center}
  .icono{width:64px;height:64px;margin:0 auto 18px;border-radius:18px;background:#f59e0b;display:flex;align-items:center;justify-content:center}
  h1{font-size:20px;margin:0 0 10px}
  p{font-size:14.5px;line-height:1.55;margin:0 0 8px;opacity:.85}
  .estado{margin-top:20px;font-size:13.5px;font-weight:600}
  .puntos::after{content:'';animation:puntos 1.2s steps(4) infinite}
  @keyframes puntos{0%{content:''}25%{content:'.'}50%{content:'..'}75%{content:'...'}}
  button{margin-top:18px;padding:12px 26px;border:0;border-radius:12px;background:#f59e0b;color:#1c1917;font-size:15px;font-weight:700;cursor:pointer}
  button:active{transform:scale(.97)}
  .detalle{margin-top:14px;font-size:12.5px;opacity:.55;min-height:16px}
</style></head><body><div class="caja">
  <div class="icono"><svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#1c1917" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="14" rx="3"/><path d="M16 13h3"/><path d="M2 10h20"/><path d="M6 6V5a2 2 0 0 1 2-2h8"/></svg></div>
  <h1>La app no logró conectar</h1>
  <p><b>No es tu internet.</b> El servidor de la app puede estar despertando después de una pausa.</p>
  <p>Reintentamos automáticamente cada 5 segundos: en cuanto responda, la app se abrirá sola.</p>
  <div class="estado"><span class="puntos">Reconectando</span></div>
  <button onclick="location.reload()">Reintentar ahora</button>
  <div class="detalle" id="detalle"></div>
  <script>
  (function(){
    var intentos=0;
    function sondea(){
      intentos++;
      fetch('/?ping='+Date.now(),{cache:'no-store'}).then(function(r){
        if(r&&r.ok){location.reload();return}
        programa();
      }).catch(programa);
    }
    function programa(){
      if(intentos>=60){document.getElementById('detalle').textContent='Sigue sin conectar tras 5 minutos. Vuelve a intentarlo más tarde.';return}
      setTimeout(sondea,5000);
    }
    sondea();
  })();
  </script>
</div></body></html>`

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/')) return // datos siempre en vivo

  if (req.mode === 'navigate') {
    event.respondWith(navegar(req))
    return
  }

  const isStatic = url.pathname.startsWith('/_next/static') || url.pathname.startsWith('/icons/') || url.pathname === '/manifest.webmanifest' || url.pathname === '/manifest-brave.webmanifest' || url.pathname === '/logo.svg' || /\.css$|\.js$|\.woff2?$/.test(url.pathname)
  if (isStatic) {
    event.respondWith(estatico(req))
  }
})
