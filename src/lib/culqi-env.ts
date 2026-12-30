import { readFileSync } from 'fs'
import { join } from 'path'

// Fallback robusto para las llaves de Culqi.
//
// Normalmente basta con process.env (Next carga .env en dev y `next start`),
// pero el servidor standalone no siempre ve el .env del proyecto: en ese caso
// leemos el archivo directamente de rutas conocidas. Así la pasarela nunca
// aparece "no configurada" solo por la forma en que se arrancó el proceso.

let cache: Record<string, string> | null = null

function leerDotEnv(): Record<string, string> {
  if (cache) return cache
  cache = {}
  const candidatos = [
    '/home/z/my-project/.env',
    // Respaldo que sobrevive a reinicios del entorno (el .env del proyecto
    // llegó a perderse una vez y la pasarela apareció "no configurada").
    '/home/z/my-project/db/culqi-keys.env',
    join(process.cwd(), '.env'),
    join(process.cwd(), '..', '.env'),
    join(process.cwd(), '..', '..', '.env'),
  ]
  for (const ruta of candidatos) {
    try {
      const texto = readFileSync(ruta, 'utf8')
      for (const linea of texto.split('\n')) {
        const m = linea.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
        if (m && m[1] && !(m[1] in cache)) cache[m[1]] = m[2].trim()
      }
      if (cache['CULQI_PUBLIC_KEY'] || cache['CULQI_SECRET_KEY']) break
    } catch {
      // archivo inexistente: probamos el siguiente candidato
    }
  }
  return cache
}

export function culqiKeys(): { publicKey: string; secret: string } {
  const env = leerDotEnv()
  const publicKey = process.env.CULQI_PUBLIC_KEY?.trim() || env['CULQI_PUBLIC_KEY'] || ''
  const secret = process.env.CULQI_SECRET_KEY?.trim() || env['CULQI_SECRET_KEY'] || ''
  return { publicKey, secret }
}

/** Lector genérico del mismo .env con fallback: para otras claves del
 *  servidor (p. ej. PANEL_CENTRAL_URL / PANEL_API_KEY del panel central de
 *  pagos) que también deben sobrevivir a reinicios del entorno. */
export function envFromFile(key: string): string {
  const env = leerDotEnv()
  return process.env[key]?.trim() || env[key] || ''
}
