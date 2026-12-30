import fs from 'fs'

// Lectura de CLAVES DE PAGO del servidor (R156, antes culqi-env.ts).
//
// El config de pago vive en variables de entorno: process.env primero
// (Next.js carga .env en dev y `next start`) y, como respaldo — porque el
// entorno puede reiniciarse sin conservarlos — el archivo
// /home/z/my-project/db/pagos-keys.env (antes db/culqi-keys.env), que NUNCA
// se sube al git (db/*.env está en .gitignore): las llaves jamás quedan
// escritas en el código.
//
// Claves que vive aquí:
//   DLOCAL_X_LOGIN        -> código de comercio de DLocal (x_login)
//   DLOCAL_X_TRANS_KEY    -> llave de acceso de DLocal (x_trans_key)
//   DLOCAL_SECRET_KEY     -> llave secreta de DLocal (firma HMAC)
//   DLOCAL_ENV            -> 'sandbox' | 'production'
//   PAYPAL_CLIENT_ID / PAYPAL_CLIENT_SECRET / PAYPAL_WEBHOOK_ID / PAYPAL_ENV
//   PANEL_CENTRAL_URL     -> URL del panel central de pagos (POST /api/events)
//   PANEL_API_KEY         -> llave compartida del panel (header x-api-key)
//   PRO_RESET_MODE        -> 'true' SOLO en modo edición del dueño
//   PAYPAL_USD_PEN_RATE   -> soles por dólar para convertir precios PayPal

const RUTA_RESPALDO = '/home/z/my-project/db/pagos-keys.env'

type CacheEnv = Record<string, string>

let cache: CacheEnv | null = null

/** Lee el archivo respaldo UNA VEZ por proceso (síncrono: cero carreras). */
function leerRespaldo(): CacheEnv {
  if (cache) return cache
  const valores: CacheEnv = {}
  try {
    const texto = fs.readFileSync(RUTA_RESPALDO, 'utf8')
    for (const linea of texto.split(/\r?\n/)) {
      const limpia = linea.trim()
      if (!limpia || limpia.startsWith('#')) continue
      const i = limpia.indexOf('=')
      if (i <= 0) continue
      valores[limpia.slice(0, i).trim()] = limpia.slice(i + 1).trim().replace(/^"|"$/g, '')
    }
  } catch {
    // Sin respaldo (archivo no existe): se usa solo process.env
  }
  cache = valores
  return valores
}

/** Versión síncrona usada por TODAS las rutas de pago (DLocal, PayPal, panel). */
export function envFromFile(key: string): string {
  const directo = process.env[key]?.trim()
  if (directo) return directo
  const respaldo = leerRespaldo()
  return respaldo[key] ?? ''
}

/** Compatibilidad con quien la esperaba async (la lectura es síncrona igual). */
export async function precargarEnvPago(): Promise<void> {
  leerRespaldo()
}
