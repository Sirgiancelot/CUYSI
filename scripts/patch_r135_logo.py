"""R135 · Reemplaza el logo antiguo (SVG alcancía) por el cuy kawaii nuevo
en TODOS los puntos de la app:
  1. splash.tsx — WalletGlyph pasa de SVG inline a <img> con el arte nuevo
     incrustado como data-URI WebP (render instantáneo del splash)
  2. layout.tsx — bump ?v=134 -> ?v=135 (favicon + iconos)
  3. manifest*.webmanifest — bump ?v=134 -> ?v=135
  4. sw.js — bump de caché v84 -> v85
"""
import base64, re, os

BASE64_WEBP = base64.b64encode(open('/tmp/logo-256.webp', 'rb').read()).decode()
print('base64 webp:', len(BASE64_WEBP), 'chars')

# ---------- 1. splash.tsx ----------
p = '/home/z/my-project/src/components/splash.tsx'
src = open(p).read()

inicio = src.index('/** Glifo del logo (mismo diseño que el icono instalado).')
fin = src.index('// R82 · Duración FIJA:')

nuevo = '''/** Glifo del logo — R135 · LOGO NUEVO (el usuario escogió el diseño 2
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
  'data:image/webp;base64,@B64@'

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

'''.replace('@B64@', BASE64_WEBP)

src = src[:inicio] + nuevo + src[fin:]
open(p, 'w').write(src)
print('splash.tsx OK, WalletGlyph reemplazado,', os.path.getsize(p), 'bytes')

# ---------- 2. layout.tsx ----------
p = '/home/z/my-project/src/app/layout.tsx'
src = open(p).read()
n = src.count('?v=134')
src = src.replace('?v=134', '?v=135')
open(p, 'w').write(src)
print(f'layout.tsx OK: {n} referencias v=134 -> v=135')

# ---------- 3. manifests ----------
for mf in ['manifest.webmanifest', 'manifest-brave.webmanifest']:
    p = f'/home/z/my-project/public/{mf}'
    src = open(p).read()
    n = src.count('?v=134')
    src = src.replace('?v=134', '?v=135')
    open(p, 'w').write(src)
    print(f'{mf} OK: {n} referencias v=134 -> v=135')

# ---------- 4. sw.js ----------
p = '/home/z/my-project/public/sw.js'
src = open(p).read()
viejo = "const CACHE = 'mi-billetera-v84-cuy-color-foto'"
nuevo_cache = "const CACHE = 'mi-billetera-v85-logo-kawaii'"
assert viejo in src, 'CACHE v84 no encontrada'
nota = '''// R135 · LOGO NUEVO DE LA APP (usuario eligió el diseño 2 «kawaii» de
//  5 propuestas: cuy naranja-canela con blaze blanco abrazando la moneda,
//  enderezado y SIN contorno ni recuadro): se regeneraron los 12 PNG de
//  /icons/* + icon-32 + favicon.ico + logo.svg. El bump refresca las
//  copias cache-first de /icons/*, favicon y logo.svg del PRECACHE; los
//  manifests y la metadata referencian los iconos con ?v=135 (URL nueva
//  -> navegador y Brave detectan el cambio y rehornean el icono
//  instalado).
'''
src = src.replace(viejo, nota + nuevo_cache)
open(p, 'w').write(src)
print('sw.js OK: caché v84 -> v85')
print('LISTO')
