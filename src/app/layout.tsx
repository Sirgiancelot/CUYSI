import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import './globals.css'
import { Toaster } from '@/components/ui/sonner'
import { ThemeProvider } from 'next-themes'
import { BootSplash } from '@/components/boot-splash'

const appFont = localFont({
  variable: '--font-geist-sans',
  src: [
    { path: './fonts/Carlito-Regular.ttf', weight: '400', style: 'normal' },
    { path: './fonts/Carlito-Bold.ttf', weight: '700', style: 'normal' },
  ],
  display: 'swap',
})

// R73 · La pantalla de carga ahora usa UNA sola fuente para ambas frases:
// Nunito (redondeada y amable, la de la última frase — la que al usuario
// le gustó). Fraunces se retiró por completo; así el splash carga más
// ligero y la tipografía queda unificada.
const splashSans = localFont({
  variable: '--font-splash-sans',
  src: [{ path: './fonts/Nunito-Variable.ttf', weight: '200 1000', style: 'normal' }],
  display: 'swap',
})

export const metadata: Metadata = {
  title: 'Mi Billetera · Finanzas del Hogar',
  description: 'Gestión financiera integral del hogar: cuentas ilimitadas, metas de ahorro, deudas, inversiones, presupuestos, multidivisa real, asistente con IA y más. 100% desbloqueado y gratis.',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/favicon.ico?v=136', sizes: 'any' },
      { url: '/icon-32.png?v=136', sizes: '32x32', type: 'image/png' },
      { url: '/icons/icon-192.png?v=136', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png?v=136', sizes: '512x512', type: 'image/png' },
    ],
    apple: '/icons/apple-touch-icon.png?v=136',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Mi Billetera',
  },
}

// R134 · VIGILANTE DE ARRANQUE CONTRA EL ATASCO EN LA INTRO (usuario:
// «la aplicacion se quedo trabado en la pantalla de incio»). CAUSA REAL:
// el SW abre la app con el HTML GUARDADO de SU build (apertura
// instantánea R126); tras un despliegue ese HTML pide chunks que YA NO
// EXISTEN (renombrados en el build nuevo, fuera de la caché por el tope
// o borrados del servidor). El JS nunca llega: la intro no se hidrata,
// el escape de 18 s de boot-splash TAMPOCO (es JS) y el de 30 s solo
// funde hacia la MISMA escena sin JS — el usuario se queda mirando el
// splash para siempre. CURA DOBLE:
//  1) AQUÍ (corre al parsear, antes que nada): si CUALQUIER script o
//     estilo de /_next/static FALLA al cargar, se borran TODAS las
//     cachés y se recarga UNA vez (tope 1 recarga / 30 s, la MISMA
//     marca «mw-recarga-chunk» que la reparación de vistas de page.tsx
//     para que los dos caminos nunca se peleen por recargar).
//  2) EN EL SW (v84): al servir la copia guardada baja la fresca en
//     segundo plano y si es OTRA build (otros chunks) avisa
//     { tipo: 'nueva-build' }; si la app aún no está lista
//     (#mw-app-ready) se recarga UNA vez — durante la intro el relevo
//     es invisible. Con el usuario ya dentro NO se recarga (nunca se
//     pierde trabajo); la próxima apertura ya nace sana.
const VIGILANTE_ARRANQUE_R134 = `(function () {
  var MARCA = 'mw-recarga-chunk'
  var PLAZO = 30000
  function reparar() {
    try {
      var ahora = Date.now()
      var ultima = Number(sessionStorage.getItem(MARCA) || '0')
      if (ahora - ultima < PLAZO) return
      sessionStorage.setItem(MARCA, String(ahora))
    } catch (e) { return } // sin sessionStorage no hay guardián: no recargar jamás
    var listo = function () { try { window.location.reload() } catch (e) {} }
    try {
      try {
        var sw = navigator.serviceWorker
        if (sw && sw.controller) sw.controller.postMessage({ tipo: 'limpiar' })
      } catch (e) {}
      if (!window.caches) { listo(); return }
      window.caches.keys().then(function (ks) {
        return Promise.all(ks.map(function (k) { return window.caches.delete(k) }))
      }).then(listo, listo)
    } catch (e) { listo() }
  }
  window.addEventListener('error', function (e) {
    var t = e && e.target
    if (!t || !t.tagName) return
    if (t.tagName !== 'SCRIPT' && t.tagName !== 'LINK') return
    var u = t.src || t.href || ''
    if (u.indexOf('/_next/static') > -1) reparar()
  }, true)
  window.addEventListener('message', function (e) {
    if (e && e.data && e.data.tipo === 'nueva-build') {
      if (!document.getElementById('mw-app-ready')) reparar()
    }
  })
})()`

// R124 · MANIFEST ALTERNATIVO SOLO PARA BRAVE (pedido del usuario:
// «Quiero que el logo sea un poquito más pequeño solo al momento de
// instalar a través del link del navegador brave. En los demás
// navegadores está muy bien no lo toques»). El manifest y los PNG son
// compartidos por todos los navegadores; Brave añade el acceso
// directo SIN WebAPK y MIUI re-escala el bitmap legacy comiéndose el
// margen de R123. Este script corre AL PARSEAR EL HTML (antes de que
// el usuario pueda abrir el menú de instalación) y SOLO si el
// navegador es Brave (navigator.brave, brands de userAgentData o UA —
// Chrome/Firefox/Safari no definen nada de eso) cambia el
// <link rel="manifest"> a manifest-brave.webmanifest, que apunta a
// iconos-Brave con la composición un pelín más pequeña (0.72 vs 0.80).
// Los demás navegadores NUNCA lo cambian: siguen con el manifest
// original byte a byte.
const SWAP_MANIFEST_BRAVE = `(function () {
  var N = 0;
  function esBrave() {
    try { if (navigator.brave) return true } catch (e) {}
    try { var b = (navigator.userAgentData && navigator.userAgentData.brands) || [];
      for (var i = 0; i < b.length; i++) {
        if (String(b[i].brand).toLowerCase().indexOf('brave') > -1) return true;
      } } catch (e) {}
    try { if (/brave/i.test(navigator.userAgent)) return true } catch (e) {}
    return false;
  }
  function cambiar() {
    var l = document.querySelector('link[rel="manifest"]');
    if (l && l.getAttribute('href') === '/manifest.webmanifest') {
      l.setAttribute('href', '/manifest-brave.webmanifest');
    }
  }
  function run() {
    if (!esBrave()) return;
    if (document.querySelector('link[rel="manifest"]')) { cambiar(); return; }
    if (++N < 40) setTimeout(run, 50);
  }
  run();
  window.__mbManifestSwap = function () { if (esBrave()) { cambiar(); return true } return false };
})()`

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  themeColor: '#9a4a12',
}

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es" suppressHydrationWarning>
      <body className={`${appFont.variable} ${splashSans.variable} font-sans antialiased`}>
        {/* R134 · el VIGILANTE de arranque corre AL PARSEAR, antes que
            cualquier chunk: si un script de la build guardada falla,
            limpia cachés y recarga una vez (ver VIGILANTE_ARRANQUE_R134) */}
        <script dangerouslySetInnerHTML={{ __html: VIGILANTE_ARRANQUE_R134 }} />
        {/* R124 · el cambio de manifest para Brave corre en un script
            inline al parsear: ver SWAP_MANIFEST_BRAVE arriba */}
        <script dangerouslySetInnerHTML={{ __html: SWAP_MANIFEST_BRAVE }} />
        {/* R115 · SPLASH DE ARRANQUE ANTI-PARPADEO (pedido del usuario:
            «aparece a veces esto al cargar la página… solo la pantalla
            de inicio de mi logo y la frase»): copia EXACTA de la escena
            de la intro dibujada con HTML+CSS embebido, sin depender de
            globals.css. Se ve bien desde el primer byte aunque la hoja
            de estilos tarde o falle — antes se pintaba el HTML crudo
            (fondo blanco, dos logos gigantes y la frase en negro, el
            SplashBackdrop y el Splash sin estilos) — y se retira sola
            cuando el splash real queda con estilos aplicados. */}
        <BootSplash />
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false} disableTransitionOnChange>
          {children}
          <Toaster position="top-center" richColors />
        </ThemeProvider>
      </body>
    </html>
  )
}
