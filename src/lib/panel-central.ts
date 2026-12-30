import { db } from '@/lib/db'
import { envFromFile } from '@/lib/pagos-env'

// COPIA DE EVENTOS DE PAGO -> PANEL CENTRAL DE PAGOS (R143, pasarela R156).
//
// Cuando la pasarela DLocal confirma un cargo (PAID), lo rechaza (FAILED),
// lo deja pendiente (PENDING) o lo anula/reembolsa (REFUNDED) — y también
// PayPal —, las rutas de cobro llaman a enviarAlPanel() para mandar una COPIA
// del evento al panel central donde el usuario revisa los ingresos de TODAS
// sus apps en un solo lugar.
//
// Configuración (SOLO variables de entorno, jamás en el código):
//   PANEL_CENTRAL_URL  -> https://…/api/events
//   PANEL_API_KEY      -> llave compartida del panel (header x-api-key)
// Ambas se leen además del respaldo db/pagos-keys.env, que sobrevive a los
// reinicios del entorno (misma estrategia que las llaves de DLocal).
//
// Fiabilidad (no se pierde ningún pago):
//   · 3 intentos por evento con retraso creciente (800 ms, 2 s).
//   · Si los 3 fallan, el evento queda en COLA PERSISTENTE (tabla Setting,
//     clave «panelCentralQueue») y se reenvía solo más tarde:
//     al llegar el siguiente evento y cada 5 minutos.
//   · El envío corre EN SEGUNDO PLANO: nunca bloquea ni rompe la respuesta
//     del pago al usuario.
//
// Privacidad: solo sale del servidor el número de tarjeta ENMASCARADO a
// 4 dígitos (soloDígitosFinales); jamás un PAN completo (además el servidor
// nunca recibe el número completo: el checkout oficial de DLocal/PayPal lo
// cifra y solo entrega ids de transacción).

export type EstadoPago = 'PAID' | 'PENDING' | 'FAILED' | 'REFUNDED'

export interface EventoPagoPanel {
  txId: string
  status: EstadoPago
  userEmail: string
  userName: string
  plan: string
  amount: number
  currency: string
  method: string
  cardLast4?: string
  paidAt: string
}

const COLA_KEY = 'panelCentralQueue'
const MAX_COLA = 500
const INTENTOS = 3
const RETRASOS_MS = [0, 800, 2000]
const TIMEOUT_MS = 10_000
const INTERVALO_COLA_MS = 5 * 60 * 1000

export function panelConfig(): { url: string; apiKey: string } {
  return { url: envFromFile('PANEL_CENTRAL_URL'), apiKey: envFromFile('PANEL_API_KEY') }
}

/** De «411111******1111» / «****1111» / «4111111111111111» (no debería llegar
 *  nunca completo) extrae SOLO los últimos 4 dígitos. Devuelve '' si no hay
 *  al menos 4 dígitos que mostrar. */
export function soloDígitosFinales(valor?: string | number | null): string {
  if (!valor) return ''
  const limpio = String(valor).replace(/\D/g, '')
  return limpio.length >= 4 ? limpio.slice(-4) : ''
}

/** Envía el evento al panel central: 3 intentos y, si todos fallan, el
 *  evento se encola de forma persistente para reenviarlo después. */
export async function enviarAlPanel(evento: EventoPagoPanel): Promise<boolean> {
  const { url, apiKey } = panelConfig()
  if (!url || !apiKey) {
    // Panel no configurado: no es error del pago; se avisa una sola vez por proceso.
    if (!(globalThis as Record<string, unknown>).__panelAviso) {
      ;(globalThis as Record<string, unknown>).__panelAviso = true
      console.warn('PANEL_CENTRAL_SKIP: PANEL_CENTRAL_URL o PANEL_API_KEY no están configuradas en el servidor')
    }
    return false
  }

  let enviado = false
  for (let intento = 1; intento <= INTENTOS; intento++) {
    if (RETRASOS_MS[intento - 1] > 0) await dormir(RETRASOS_MS[intento - 1])
    try {
      const ok = await intentarEnvio(url, apiKey, evento)
      if (ok) {
        enviado = true
        // REGISTRO EN LOGS DEL ENVÍO EXITOSO (pedido del usuario).
        console.log(`PANEL_CENTRAL_OK · evento ${evento.txId} (${evento.status}, ${evento.plan}, ${evento.currency} ${evento.amount}) entregado al panel central en el intento ${intento}`)
        break
      }
      console.warn(`PANEL_CENTRAL_INTENTO_${intento}_FALLO · ${evento.txId} · respuesta no válida del panel`)
    } catch (err) {
      console.warn(`PANEL_CENTRAL_INTENTO_${intento}_FALLO · ${evento.txId} ·`, err instanceof Error ? err.message : err)
    }
  }

  if (!enviado) {
    await encolar(evento)
    programarCola()
  } else {
    // Aprovechamos el buen momento: si hubiera eventos pendientes de
    // envíos anteriores (el panel estuvo caído), se reenvían ahora.
    // Sin bloquear la respuesta del pago ni este flujo.
    void procesarCola().catch(() => {})
  }
  return enviado
}

/** Un intento de POST con timeout propio. true si el panel aceptó (2xx). */
async function intentarEnvio(url: string, apiKey: string, evento: EventoPagoPanel): Promise<boolean> {
  const ctrl = new AbortController()
  const reloj = setTimeout(() => ctrl.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey },
      body: JSON.stringify(evento),
      signal: ctrl.signal,
    })
    return res.ok
  } finally {
    clearTimeout(reloj)
  }
}

/* ------------------------------------------------------------------ */
/* Cola persistente de eventos pendientes                              */
/* ------------------------------------------------------------------ */

async function leerCola(): Promise<EventoPagoPanel[]> {
  try {
    const fila = await db.setting.findUnique({ where: { key: COLA_KEY } })
    const lista = JSON.parse(fila?.value ?? '[]') as EventoPagoPanel[]
    return Array.isArray(lista) ? lista : []
  } catch {
    return []
  }
}

async function guardarCola(lista: EventoPagoPanel[]): Promise<void> {
  const value = JSON.stringify(lista.slice(-MAX_COLA))
  const existente = await db.setting.findUnique({ where: { key: COLA_KEY } })
  if (existente) await db.setting.update({ where: { key: COLA_KEY }, data: { value } })
  else await db.setting.create({ data: { key: COLA_KEY, value } })
}

async function encolar(evento: EventoPagoPanel): Promise<void> {
  try {
    const cola = await leerCola()
    await guardarCola([...cola, evento])
    console.warn(`PANEL_CENTRAL_EN_COLA · ${evento.txId} quedará pendiente (${cola.length + 1} en cola) y se reenviará solo`)
  } catch (err) {
    console.error('PANEL_CENTRAL_COLA_ERROR', err)
  }
}

/** Reenvía todo lo que quedó en la cola. Devuelve cuántos se entregaron. */
export async function procesarCola(): Promise<number> {
  const { url, apiKey } = panelConfig()
  if (!url || !apiKey) return 0
  let cola: EventoPagoPanel[]
  try {
    cola = await leerCola()
  } catch {
    return 0
  }
  if (cola.length === 0) return 0

  const pendientes: EventoPagoPanel[] = []
  let entregados = 0
  for (const ev of cola) {
    let ok = false
    try {
      ok = await intentarEnvio(url, apiKey, ev)
    } catch {
      ok = false
    }
    if (ok) {
      entregados++
      console.log(`PANEL_CENTRAL_OK · evento ${ev.txId} (${ev.status}) ENTREGADO DESDE LA COLA al panel central`)
    } else {
      pendientes.push(ev)
    }
  }
  try {
    await guardarCola(pendientes)
  } catch { /* la cola persiste aunque falle la escritura */ }
  if (pendientes.length > 0) {
    console.warn(`PANEL_CENTRAL_COLA · quedan ${pendientes.length} eventos pendientes por reenviar`)
    programarCola()
  }
  return entregados
}

/** Temporizador único por proceso: vacía la cola cada 5 minutos si hay algo. */
let temporizadorIniciado = false
export function programarCola(): void {
  if (temporizadorIniciado) return
  temporizadorIniciado = true
  const g = globalThis as Record<string, unknown>
  if (g.__panelColaTimer) return
  const t = setInterval(() => {
    void procesarCola().catch(() => {})
  }, INTERVALO_COLA_MS)
  if (typeof t === 'object' && t && 'unref' in t) (t as { unref: () => void }).unref()
  g.__panelColaTimer = t
}

function dormir(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms))
}

// R143 · El temporizador de la cola se arma SIEMPRE al cargar el módulo en
// el servidor: así, aunque el proceso se reinicie con eventos pendientes en
// la BD, se reenviarán solos en el siguiente tick (máx. 5 min) sin depender
// de que llegue un nuevo pago fallido. En el navegador este módulo no corre.
if (typeof window === 'undefined') programarCola()
