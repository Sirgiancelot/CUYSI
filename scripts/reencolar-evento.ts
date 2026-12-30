// Re-encola en Setting.panelCentralQueue el evento REAL de un pago sandbox
// anterior (chr_test_mnlFPJthsPjHVSk8) cuyo registro en la cola se perdió por
// la limpieza del test offline. Reconstruye el evento desde la respuesta de la
// API de Culqi (/tmp/culqi-charge.json) y lo agrega al final de la cola.
//
//   bun run scripts/reencolar-evento.ts
//
import { readFileSync } from 'fs'
import { PrismaClient } from '@prisma/client'

const COLA_KEY = 'panelCentralQueue'

const db = new PrismaClient()
const cargo = JSON.parse(readFileSync('/tmp/culqi-charge.json', 'utf8')) as {
  id?: string
  amount?: number
  currency_code?: string
  creation_date?: number
  email?: string
  metadata?: { plan?: string }
  source?: { card_number?: string; card_brand?: string }
  outcome?: { type?: string }
}

function isoDeEpoch(epoch?: number): string {
  if (!epoch || epoch <= 0) return new Date().toISOString()
  // Culqi devuelve creation_date en segundos (POST) o milisegundos (GET);
  // más de 10^12 claramente son milisegundos.
  const ms = epoch > 1e12 ? epoch : epoch * 1000
  const d = new Date(ms)
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString()
}

const digitos = String(cargo.source?.card_number ?? '').replace(/\D/g, '')
const ultimos4 = digitos.length >= 4 ? digitos.slice(-4) : ''

const evento = {
  txId: cargo.id ?? 'desconocido',
  status: cargo.outcome?.type === 'venta_exitosa' ? 'PAID' : 'FAILED',
  userEmail: cargo.email ?? '',
  userName: 'giancarlo PZ',
  plan: cargo.metadata?.plan ?? 'mensual',
  amount: Math.round(((cargo.amount ?? 0) / 100) * 100) / 100,
  currency: cargo.currency_code ?? 'PEN',
  method: cargo.source?.card_brand ? `Tarjeta ${cargo.source.card_brand}` : 'Tarjeta Visa',
  paidAt: isoDeEpoch(cargo.creation_date),
  ...(ultimos4 ? { cardLast4: ultimos4 } : {}),
}

const fila = await db.setting.findUnique({ where: { key: COLA_KEY } })
const cola = (JSON.parse(fila?.value ?? '[]') as unknown[]) ?? []
if (cola.some((e) => (e as { txId?: string }).txId === evento.txId)) {
  console.log('el evento ya estaba en la cola; no se duplica')
} else {
  const nueva = [...cola, evento]
  const value = JSON.stringify(nueva)
  if (fila) await db.setting.update({ where: { key: COLA_KEY }, data: { value } })
  else await db.setting.create({ data: { key: COLA_KEY, value } })
  console.log(`evento ${evento.txId} re-encolado (total en cola: ${nueva.length})`)
}
await db.$disconnect()
