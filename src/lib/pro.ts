'use client'

// Suscripción PRO de Mi Billetera (R136).
//
// Modo gratuito: las secciones de «Ahorro y deudas», «Organización» y
// «Familia y ayuda» quedan DESHABILITADAS para escribir — se puede entrar a
// ver y leer, pero NADA se puede crear, editar ni borrar (pedido del
// usuario). Cada una de estas secciones lleva una pequeña palabra «PRO» al
// costado en el menú.
//
// Modo PRO: S/22 al mes o S/16 al año, con todos los beneficios, pagados por
// la pasarela Culqi (cargo único por el período). El estado vive en los
// ajustes de la app (proPlan / proExpiresAt), así que sobrevive recargas y
// se comparte con el servidor, que también valida (403 en la API si venció).

import { create } from 'zustand'
import type { ViewKey } from '@/lib/store'

// R146 · Los precios viven en UNA SOLA fuente (src/lib/precios.ts) que
// también lee el servidor para calcular y validar montos: si algún día
// cambias un precio, se cambia allí y cliente y API quedan de acuerdo.
// IMPORTANTE: importarlo (no solo re-exportarlo) porque nuevaVencimiento()
// usa PRO_PLANS dentro de ESTE módulo — con `export { } from` el nombre no
// existiría aquí y la activación del pago fallaría en runtime.
import { PRECIOS_PRO as PRO_PLANS, type ProPlan } from './precios'
export { PRO_PLANS }
export type { ProPlan }

/** Secciones que en modo gratuito solo se pueden VER y LEER. */
export const PRO_GATED_VIEWS: ViewKey[] = ['budgets', 'goals', 'debts', 'planned', 'lists', 'warranties', 'loyalty', 'shared', 'assistant', 'email']

/** Entidades de datos que SOLO se escriben desde las secciones PRO. */
export const PRO_GATED_ENTITIES = [
  'goals', 'contributions', 'debts', 'debtPayments', 'budgets', 'planned',
  'shoppingLists', 'shoppingItems', 'warranties', 'loyaltyCards',
  'members', 'sharedLists', 'sharedItems',
] as const

/** Grupos del menú marcados con la palabra PRO en modo gratuito. */
export const PRO_GATED_GROUPS = ['Ahorro y deudas', 'Organización', 'Familia y ayuda']

export function isGatedView(v: ViewKey | string): boolean {
  return (PRO_GATED_VIEWS as string[]).includes(v)
}

/** ¿La suscripción PRO está vigente? Se guía por la fecha de vencimiento. */
export function isProActive(settings?: Record<string, string> | null): boolean {
  const raw = settings?.proExpiresAt
  if (!raw) return false
  const t = Date.parse(raw)
  return Number.isFinite(t) && t > Date.now()
}

/** Días restantes de PRO (0 si no está activo). */
export function proDaysLeft(settings?: Record<string, string> | null): number {
  const raw = settings?.proExpiresAt
  if (!raw) return 0
  const t = Date.parse(raw)
  if (!Number.isFinite(t)) return 0
  return Math.max(0, Math.ceil((t - Date.now()) / 86400000))
}

/** Nueva fecha de vencimiento al pagar: desde hoy, o desde la vigencia
 *  actual si todavía queda tiempo (así renovar no pierde días). */
export function nuevaVencimiento(settings: Record<string, string> | null | undefined, plan: ProPlan): string {
  const actual = settings?.proExpiresAt ? Date.parse(settings.proExpiresAt) : NaN
  const base = Number.isFinite(actual) && actual > Date.now() ? actual : Date.now()
  return new Date(base + PRO_PLANS[plan].dias * 86400000).toISOString()
}

interface ProUiState {
  /** Ventana de precios / suscripción abierta. */
  open: boolean
  openPro: () => void
  closePro: () => void
}

/** Store de UI: cualquier parte de la app puede abrir la ventana PRO. */
export const useProUi = create<ProUiState>((set) => ({
  open: false,
  openPro: () => set({ open: true }),
  closePro: () => set({ open: false }),
}))
