import { db } from '@/lib/db'

// R146/R156 · REGISTRO COMPARTIDO DE PAGOS YA PROCESADOS (anti cobros duplicados).
//
// Todo pago confirmado (DLocal o PayPal) queda registrado en la tabla Setting
// con clave «processedPayments»: txId de la pasarela, método, plan, monto y
// fecha. Antes de cobrar se consulta:
//   · DLocal -> si la MISMA orden/token ya fue cobrada, se devuelve el recibo
//               original sin tocar la pasarela (idempotencia).
//   · PayPal -> si la MISMA orden/captura ya fue procesada, se devuelve su
//               recibo (idempotencia por orderId/captureId).
// Así un reintento por timeout, un doble toque o un webhook repetido jamás
// generan un segundo cobro ni una segunda notificación al panel.
// Los pagos VIEJOS de la pasarela anterior quedan registrados con su
// provider histórico y NO se tocan: solo cambia el cobro nuevo.

export interface PagoRegistrado {
  txId: string
  tokenId?: string
  provider: 'dlocal' | 'paypal' | 'culqi'
  method: string
  plan: string
  amount: number
  currency: string
  paidAt: string
}

const PAGOS_KEY = 'processedPayments'
const MAX_PAGOS = 500

export async function leerPagos(): Promise<PagoRegistrado[]> {
  try {
    const fila = await db.setting.findUnique({ where: { key: PAGOS_KEY } })
    const lista = JSON.parse(fila?.value ?? '[]') as PagoRegistrado[]
    return Array.isArray(lista) ? lista : []
  } catch {
    return []
  }
}

export async function registrarPago(pago: PagoRegistrado): Promise<void> {
  try {
    const lista = await leerPagos()
    const value = JSON.stringify([...lista.filter((p) => p.txId !== pago.txId), pago].slice(-MAX_PAGOS))
    const existente = await db.setting.findUnique({ where: { key: PAGOS_KEY } })
    if (existente) await db.setting.update({ where: { key: PAGOS_KEY }, data: { value } })
    else await db.setting.create({ data: { key: PAGOS_KEY, value } })
  } catch (err) {
    console.error('PAGOS_REGISTRO_ERROR', err)
  }
}

export async function pagoPorToken(token: string): Promise<PagoRegistrado | undefined> {
  try {
    return (await leerPagos()).find((p) => (p.provider === 'dlocal' || p.provider === 'culqi') && p.tokenId === token)
  } catch {
    return undefined
  }
}

export async function pagoPorTxId(txId: string): Promise<PagoRegistrado | undefined> {
  try {
    return (await leerPagos()).find((p) => p.txId === txId)
  } catch {
    return undefined
  }
}
