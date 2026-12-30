// FUENTE ÚNICA DE LOS PRECIOS PRO (R146) — compartida por el cliente y por
// el servidor. El servidor calcula y valida los montos SOLO desde aquí:
// nunca se acepta un precio que llegue desde la pantalla del cliente.
//
//  · Plan mensual -> S/ 22.00 -> 2200 centavos (DLocal) -> 30 días
//  · Plan anual   -> S/ 16.00 -> 1600 centavos (DLocal) -> 365 días
//
// IMPORTANTE: si algún día cambias un precio, cámbialo SOLO aquí y
// despliega: /api/pagos/dlocal/* y /api/paypal/* lo toman automáticamente.

export type ProPlan = 'mensual' | 'anual'

export interface PrecioPlan {
  soles: number
  centavos: number
  label: string
  periodo: string
  dias: number
}

export const PRECIOS_PRO: Record<ProPlan, PrecioPlan> = {
  mensual: { soles: 22, centavos: 2200, label: 'S/ 22', periodo: 'mes', dias: 30 },
  anual: { soles: 16, centavos: 1600, label: 'S/ 16', periodo: 'año', dias: 365 },
}

/** Monto válido para un plan (centavos) o undefined si el plan es desconocido. */
export function centavosDePlan(plan: string): number | undefined {
  return (PRECIOS_PRO as Record<string, PrecioPlan | undefined>)[plan]?.centavos
}

/** Convierte centavos de soles a USD (2 decimales, string de API) usando
 *  la tasa soles por dólar que el dueño configura en el servidor. */
export function usdDesdeCentavos(centavos: number, tasaSolUsd: number): string {
  const usd = (centavos / 100) / (tasaSolUsd > 0 ? tasaSolUsd : 3.40)
  return (Math.round(usd * 100) / 100).toFixed(2)
}

/** Convierte un monto USD (string de PayPal) a soles redondeados a 2 decimales. */
export function solesDesdeUsd(usd: number, tasaSolUsd: number): number {
  return Math.round(usd * (tasaSolUsd > 0 ? tasaSolUsd : 3.40) * 100) / 100
}
