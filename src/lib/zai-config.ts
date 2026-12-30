import fs from 'fs/promises'
import os from 'os'
import path from 'path'
import ZAI from 'z-ai-web-dev-sdk'

// ============================================================
// Cliente Z-AI con AUTOCURACIÓN de credenciales (R153).
//
// El SDK z-ai-web-dev-sdk lee su configuración (baseUrl + apiKey) del
// PRIMER archivo que exista de esta lista:
//   1) <proyecto>/.z-ai-config
//   2) ~/.z-ai-config
//   3) /etc/.z-ai-config   (la fuente que instala la plataforma)
//
// Hubo una ventana (12-2026) en la que el archivo oficial /etc/.z-ai-config
// no existía todavía mientras el servidor ya corría: TODO intento de voz
// fallaba con «API request failed with status 401: missing X-Token header»
// y el usuario veía «El servicio de voz no respondió» SIEMPRE.
//
// Estrategia de curación: si la llamada falla por credenciales (401 /
// X-Token), se eliminan las copias VIEJAS del proyecto y del home (jamás la
// oficial de /etc) para que el SDK vuelva a leer la fuente oficial, se
// vuelve a crear el cliente y se reintenta. Así el servidor se recupera
// SOLO, sin reiniciar, en cuanto la plataforma restaura /etc/.z-ai-config.
// ============================================================

export type ZAIClient = Awaited<ReturnType<typeof ZAI.create>>

const CONFIG_SOURCES = [
  path.join(process.cwd(), '.z-ai-config'),
  path.join(os.homedir(), '.z-ai-config'),
  '/etc/.z-ai-config',
]

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** ¿El error es de credenciales/acceso (401, X-Token, unauthorized)? */
export function isAuthError(err: unknown): boolean {
  const m = String((err as { message?: string })?.message ?? err)
  return /401|X-Token|unauthorized|missing.*[Tt]oken|invalid.*api.?key|api.?key.*(invalid|rechaz|expir)/i.test(m)
}

/** ¿El error es de RED hacia el servicio (una copia local vieja del config
 *  puede apuntar a un baseUrl muerto: «fetch failed», ENOTFOUND…)? */
export function isNetworkError(err: unknown): boolean {
  const m = String((err as { message?: string; code?: string })?.message ?? err)
  return /fetch failed|ENOTFOUND|ECONNREFUSED|ECONNRESET|getaddrinfo/i.test(m)
}

/** Crea el cliente del SDK (reintento corto ante 429 de creación). */
export async function createZai(): Promise<ZAIClient> {
  let lastErr: unknown = null
  for (let i = 0; i < 2; i++) {
    try {
      return await ZAI.create()
    } catch (err) {
      lastErr = err
      if (i < 1) await sleep(1000)
    }
  }
  throw lastErr ?? new Error('No se pudo crear el cliente de voz')
}

/**
 * Autocuración: borra las copias locales viejas del config SOLO si existe la
 * fuente oficial (/etc/.z-ai-config) a la que el SDK puede caerse, y devuelve
 * un cliente nuevo. Si no hay nada que recuperar devuelve null.
 */
export async function healZai(): Promise<ZAIClient | null> {
  // ¿Existe la fuente oficial? Sin ella no hay credenciales a las que caer.
  try {
    await fs.readFile(CONFIG_SOURCES[2], 'utf-8')
  } catch {
    return null
  }
  // Quita SOLO las copias del proyecto y del home (las 2 primeras fuentes,
  // que sombrean a /etc); la oficial NUNCA se toca.
  for (const p of CONFIG_SOURCES.slice(0, 2)) {
    await fs.rm(p, { force: true }).catch(() => {})
  }
  try {
    return await ZAI.create()
  } catch {
    return null
  }
}

/** Llamada con autocuración integrada: fn(client) se reintenta 1 vez con el cliente curado. */
export async function withZaiHeal<T>(fn: (client: ZAIClient) => Promise<T>, errContext: string): Promise<T> {
  let client = await createZai()
  try {
    return await fn(client)
  } catch (err) {
    if (!isAuthError(err) && !isNetworkError(err)) throw err
    console.error(`ZAI_HEAL ${errContext}: credenciales/acceso rechazado, intentando autocuración`)
    const healed = await healZai()
    if (!healed) throw err
    client = healed
    return await fn(client)
  }
}
