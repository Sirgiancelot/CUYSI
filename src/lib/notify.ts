// ============================================================
// Notificaciones inteligentes + seguridad (PIN/biométrico) +
// respaldos locales automáticos. Todo calculado con datos reales.
// ============================================================

import { budgetSpentBase, computeDerived, isDebtAccountType, daysBetween, todayStr, addDays, warrantyStatus, warrantyExpiry, fmtDate, type AppData, type Budget } from '@/lib/finance'
import type { ViewKey } from '@/lib/store'

export interface AppNotification {
  id: string // id estable para recordar "leídas"
  kind: 'budget' | 'planned' | 'goal' | 'reminder' | 'backup' | 'account' | 'debt' | 'warranty' | 'pending' | 'income' | 'rates'
  title: string
  body: string
  view?: ViewKey
  tone: 'warn' | 'danger' | 'info'
}

const READ_KEY = 'mw-notif-read'
const DISMISS_KEY = 'mw-notif-dismissed'

export function readNotifIds(): string[] {
  if (typeof window === 'undefined') return []
  try { return JSON.parse(localStorage.getItem(READ_KEY) || '[]') as string[] } catch { return [] }
}

export function markNotifsRead(ids: string[]) {
  if (typeof window === 'undefined') return
  const prev = new Set(readNotifIds())
  ids.forEach((id) => prev.add(id))
  localStorage.setItem(READ_KEY, JSON.stringify([...prev]))
  window.dispatchEvent(new Event('mw-notif-read-change'))
}

export function subscribeNotifRead(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  window.addEventListener('mw-notif-read-change', onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener('mw-notif-read-change', onChange)
    window.removeEventListener('storage', onChange)
  }
}

// ---------------- Descartar notificaciones (x como en la app de referencia) ----------------

export function dismissedNotifIds(): string[] {
  if (typeof window === 'undefined') return []
  try { return JSON.parse(localStorage.getItem(DISMISS_KEY) || '[]') as string[] } catch { return [] }
}

export function markNotifDismissed(id: string) {
  if (typeof window === 'undefined') return
  const prev = new Set(dismissedNotifIds())
  prev.add(id)
  // acotar el almacenamiento: conserva solo los últimos 300
  const arr = [...prev].slice(-300)
  localStorage.setItem(DISMISS_KEY, JSON.stringify(arr))
  markNotifsRead([id])
  window.dispatchEvent(new Event('mw-notif-dismissed-change'))
}

export function subscribeNotifDismissed(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  window.addEventListener('mw-notif-dismissed-change', onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener('mw-notif-dismissed-change', onChange)
    window.removeEventListener('storage', onChange)
  }
}

export function buildNotifications(data: AppData, now = new Date()): AppNotification[] {
  const out: AppNotification[] = []
  const base = data.settings.baseCurrency || 'PEN'
  const today = todayStr()
  const derived = computeDerived(data)
  // Preferencias de notificación por tipo (Ajustes → Notificaciones).
  // Sin la clave guardada se asume activado ('1') para no perder avisos.
  const on = (key: string) => data.settings[key] !== '0'

  // 1) Presupuestos cerca del límite o pasados (umbral configurable en Ajustes avanzados)
  if (on('notifPresupuestos')) {
    const alertPct = Number(data.settings.budgetAlertPct || '80')
    for (const b of data.budgets as Budget[]) {
      if (b.amount <= 0) continue
      const { spent, limitConverted } = budgetSpentBase(b, data.transactions, data.rates, base, today)
      const pct = (spent / Math.max(1, limitConverted)) * 100
      if (pct >= alertPct) {
        out.push({
          id: `budget-${b.id}-${today}`,
          kind: 'budget',
          title: pct >= 100 ? 'Presupuesto rebasado' : 'Presupuesto cerca del límite',
          body: `${b.name || data.categories.find((c) => c.id === b.categoryId)?.name || 'Presupuesto'}: ${Math.round(pct)}% usado`,
          view: 'budgets',
          tone: pct >= 100 ? 'danger' : 'warn',
        })
      }
    }
  }

  // 2) Pagos planificados que vencen pronto
  if (on('notifPagos')) {
    for (const p of data.planned) {
      if (!p.active) continue
      const days = daysBetween(today, p.nextDate)
      if (days >= 0 && days <= Math.max(p.remindDays, 3)) {
        out.push({
          id: `planned-${p.id}-${p.nextDate}`,
          kind: 'planned',
          title: days === 0 ? 'Pago planificado vence hoy' : `Pago planificado en ${days} día${days === 1 ? '' : 's'}`,
          body: `${p.name} · ${p.kind === 'income' ? 'Ingreso' : 'Gasto'} programado`,
          view: 'planned',
          tone: days <= 1 ? 'warn' : 'info',
        })
      }
    }
  }

  // 2b) Deudas: recordatorio del día de pago mensual (como "Deudas" en la app de referencia)
  if (on('notifDeudas')) {
    for (const d of data.debts) {
      if (d.closed) continue
      const paid = data.debtPayments.filter((p) => p.debtId === d.id).reduce((s, p) => s + p.amount, 0)
      if (paid >= d.principal) continue
      const dayOfMonth = now.getDate()
      const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
      const dueDay = Math.min(d.paymentDay, lastDay)
      const daysLeft = dueDay - dayOfMonth
      if (daysLeft >= 0 && daysLeft <= 5) {
        const pending = Math.max(0, d.principal - paid)
        out.push({
          id: `debt-${d.id}-${today}`,
          kind: 'debt',
          title: daysLeft === 0 ? `Pago de deuda «${d.name}» vence hoy` : `Pago de deuda «${d.name}» en ${daysLeft} día${daysLeft === 1 ? '' : 's'}`,
          body: `Saldo pendiente ${pending.toFixed(2)} ${d.currency} · día de pago: ${d.paymentDay} de cada mes`,
          view: 'debts',
          tone: daysLeft <= 1 ? 'warn' : 'info',
        })
      }
    }
  }

  // 3) Metas con fecha límite cercana
  for (const g of data.goals) {
    if (!g.deadline) continue
    const days = daysBetween(today, g.deadline)
    const saved = data.contributions.filter((c) => c.goalId === g.id).reduce((s, c) => s + c.amount, 0)
    if (days >= 0 && days <= 15 && saved < g.target) {
      out.push({
        id: `goal-${g.id}-${g.deadline}`,
        kind: 'goal',
        title: days === 0 ? 'Meta con vencimiento hoy' : `Meta vence en ${days} día${days === 1 ? '' : 's'}`,
        body: `${g.name}: aún faltan ${Math.max(0, g.target - saved)} ${g.currency}`,
        view: 'goals',
        tone: 'warn',
      })
    }
  }

  // 3b) Garantías por vencer (últimos 30 días de cobertura)
  for (const w of data.warranties) {
    const status = warrantyStatus(w.purchaseDate, w.durationMonths, today)
    if (status !== 'pronto') continue
    const expiry = warrantyExpiry(w.purchaseDate, w.durationMonths)
    const left = daysBetween(today, expiry)
    out.push({
      id: `warranty-${w.id}-${expiry}`,
      kind: 'warranty',
      title: left === 0 ? `Garantía de ${w.productName} vence hoy` : `Garantía de ${w.productName} vence en ${left} día${left === 1 ? '' : 's'}`,
      body: `Vence el ${fmtDate(expiry)}. Si el producto tiene un defecto, aprovecha la cobertura antes de esa fecha.`,
      view: 'warranties',
      tone: 'warn',
    })
  }

  // 4) Cuentas en negativo (integridad en tiempo real). Las cuentas de deuda
  //    (tarjetas, préstamos, hipoteca, sobregiro) quedan excluidas porque su
  //    saldo negativo ES la deuda normal de ese tipo de cuenta.
  if (on('notifCuentas')) {
    for (const a of data.accounts) {
      if (isDebtAccountType(a.type)) continue
      const bal = derived.accountBalances[a.id]
      if (bal < 0) {
        out.push({
          id: `account-${a.id}-neg`,
          kind: 'account',
          title: `${a.name} está en negativo`,
          body: `Saldo: ${bal.toFixed(2)} ${a.currency} · revisa movimientos o ajusta el saldo inicial`,
          view: 'accounts',
          tone: 'danger',
        })
      }
    }
  }

  // 4b) Alertas de saldo mínimo configuradas por el usuario en cada cuenta.
  //     · Con límite de crédito (tarjeta/sobregiro): se compara el CRÉDITO DISPONIBLE.
  //     · Cuentas de deuda sin límite (hipoteca/préstamo): se avisa cuando la DEUDA supera el umbral.
  //     · Cuentas normales: se avisa cuando el saldo cae por debajo del umbral.
  if (on('notifCuentas')) {
    for (const a of data.accounts) {
      if (!a.minBalanceAlert) continue
      const bal = derived.accountBalances[a.id]
      const debtType = isDebtAccountType(a.type)
      const hasLimit = debtType && a.creditLimit != null && a.creditLimit > 0
      if (hasLimit) {
        const available = a.creditLimit! + bal
        if (available < a.minBalance) {
          const pct = a.creditLimit! > 0 ? Math.round((Math.max(0, -bal) / a.creditLimit!) * 100) : null
          out.push({
            id: `account-${a.id}-min`,
            kind: 'account',
            title: 'Crédito casi agotado',
            body: `${a.name}: crédito disponible ${Math.max(0, available).toFixed(2)} de ${a.creditLimit!.toFixed(2)} ${a.currency}${pct != null ? ` (${pct}% usado)` : ''}`,
            view: 'accounts',
            tone: available <= 0 ? 'danger' : 'warn',
          })
        }
      } else if (debtType) {
        const debt = Math.max(0, -bal)
        if (debt > a.minBalance) {
          out.push({
            id: `account-${a.id}-min`,
            kind: 'account',
            title: 'Deuda por encima del umbral',
            body: `${a.name}: deuda ${debt.toFixed(2)} ${a.currency}, por encima de ${a.minBalance.toFixed(2)}.`,
            view: 'accounts',
            tone: 'warn',
          })
        }
      } else if (bal < a.minBalance) {
        out.push({
          id: `account-${a.id}-min`,
          kind: 'account',
          title: 'Saldo mínimo alcanzado',
          body: `${a.name}: saldo ${bal.toFixed(2)} ${a.currency}, por debajo de ${a.minBalance.toFixed(2)}.`,
          view: 'accounts',
          tone: bal <= 0 ? 'danger' : 'warn',
        })
      }
    }
  }

  // 4c) Alertas de saldo máximo: avisa cuando una cuenta acumula más de lo
  //     esperado, ideal para mover el excedente a una meta de ahorro.
  if (on('notifCuentas')) {
    for (const a of data.accounts) {
      if (!a.maxBalanceAlert) continue
      const bal = derived.accountBalances[a.id]
      if (bal > a.maxBalance && a.maxBalance > 0) {
        out.push({
          id: `account-${a.id}-max-${today}`,
          kind: 'account',
          title: 'Saldo máximo superado',
          body: `${a.name}: saldo ${bal.toFixed(2)} ${a.currency}, por encima de tu máximo de ${a.maxBalance.toFixed(2)}. Considera mover el excedente a una meta de ahorro.`,
          view: 'accounts',
          tone: 'info',
        })
      }
    }
  }

  // 4d) Registros por confirmar (importados o generados automáticamente en los
  //     últimos 7 días, como "Registros no confirmados" de la app de referencia)
  if (on('notifPendientes')) {
    const cutoff = addDays(today, -7)
    const pending = data.transactions.filter(
      (t) => (t.source === 'importado' || t.source === 'programado') && t.date >= cutoff && t.date <= today,
    )
    if (pending.length > 0) {
      out.push({
        id: `pending-review-${today}`,
        kind: 'pending',
        title: `${pending.length} registro${pending.length === 1 ? '' : 's'} por confirmar`,
        body: 'Hay movimientos importados o automáticos recientes. Revísalos y corrige categoría o cuenta si hace falta.',
        view: 'records',
        tone: 'info',
      })
    }
  }

  // 4e) Ingresos importantes del día (como "Ingreso" en la app de referencia)
  if (on('notifIngresos')) {
    const todayIncome = data.transactions.filter((t) => t.kind === 'income' && t.date === today)
    if (todayIncome.length > 0) {
      const total = todayIncome.reduce((s, t) => s + t.amountBase, 0)
      out.push({
        id: `income-today-${today}`,
        kind: 'income',
        title: `Ingreso registrado hoy (${todayIncome.length})`,
        body: `Total de ingresos de hoy: ${total.toFixed(2)} ${base}. Bien visto, sigue así.`,
        view: 'records',
        tone: 'info',
      })
    }
  }

  // 4f) Tasas de cambio desactualizadas (más de 7 días desde la última actualización)
  if (on('notifTasas') && data.rates.length > 0) {
    const newest = data.rates.reduce((max, r) => {
      const ts = (r as unknown as { updatedAt?: string | Date }).updatedAt
      if (!ts) return max
      const t = new Date(ts).getTime()
      return Number.isNaN(t) ? max : Math.max(max, t)
    }, 0)
    if (newest > 0 && Date.now() - newest > 7 * 86400000) {
      out.push({
        id: `rates-stale-${today}`,
        kind: 'rates',
        title: 'Tasas de cambio desactualizadas',
        body: 'Hace más de 7 días que no se actualizan las tasas. Actualízalas para mantener las conversiones precisas.',
        view: 'rates',
        tone: 'info',
      })
    }
  }

  // 5) Recordatorio para registrar gastos (configurable)
  if (on('notifRecordatorio') && data.settings.expenseReminder === '1') {
    const hour = Number(data.settings.expenseReminderHour || '20')
    const nowHour = now.getHours()
    const hasExpenseToday = data.transactions.some((t) => t.kind === 'expense' && t.date === today)
    if (nowHour >= hour && !hasExpenseToday) {
      out.push({
        id: `reminder-expenses-${today}`,
        kind: 'reminder',
        title: '¿Ya registraste tus gastos de hoy?',
        body: 'No veo gastos tuyos hoy. Toma 10 segundos y registra el primero con el botón +.',
        view: 'dashboard',
        tone: 'info',
      })
    }
  }

  // 6) Respaldo automático con más de 7 días
  if (data.settings.autoBackup === '1' && typeof window !== 'undefined') {
    const last = localStorage.getItem('mw-backup-last-at')
    const days = last ? Math.floor((Date.now() - Number(last)) / 86400000) : 999
    if (days >= 7) {
      out.push({
        id: `backup-nudge-${today}`,
        kind: 'backup',
        title: 'Respaldo pendiente',
        body: 'Tu último respaldo automático tiene más de 7 días. Se guardará uno nuevo al recargar.',
        view: 'settings',
        tone: 'info',
      })
    }
  }

  return out.sort((a, b) => {
    const rank = { danger: 0, warn: 1, info: 2 } as const
    return rank[a.tone] - rank[b.tone]
  })
}

// ---------------- Seguridad: PIN + biométrico ----------------

export async function hashPin(pin: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${pin}`)
  const buf = await crypto.subtle.digest('SHA-256', data)
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export function randomSalt(): string {
  return [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export function biometricAvailable(): boolean {
  if (typeof window === 'undefined') return false
  return !!window.PublicKeyCredential && typeof navigator.credentials?.get === 'function'
}

const BIOMETRIC_KEY = 'mw-biometric-cred-id'

export async function registerBiometric(): Promise<boolean> {
  if (!biometricAvailable()) return false
  try {
    const cred = await navigator.credentials.create({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        rp: { name: 'Mi Billetera' },
        user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'mi-wallet-local', displayName: 'Mi Billetera local' },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { userVerification: 'required', residentKey: 'preferred' },
        timeout: 60000,
      },
    }) as PublicKeyCredential | null
    if (cred) localStorage.setItem(BIOMETRIC_KEY, cred.id)
    return !!cred
  } catch {
    return false
  }
}

export async function verifyBiometric(): Promise<boolean> {
  if (!biometricAvailable()) return false
  try {
    await navigator.credentials.get({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        userVerification: 'required',
        timeout: 60000,
      },
    })
    return true
  } catch {
    return false
  }
}

// ---------------- Respaldos locales automáticos ----------------

export interface BackupSnapshot {
  at: number
  data: Record<string, unknown>
}

const SNAP_PREFIX = 'mw-backup-'
const MAX_SNAPSHOTS = 3

export function localSnapshots(): BackupSnapshot[] {
  if (typeof window === 'undefined') return []
  const snaps: BackupSnapshot[] = []
  for (let i = 0; i < MAX_SNAPSHOTS; i++) {
    const raw = localStorage.getItem(`${SNAP_PREFIX}${i}`)
    if (!raw) continue
    try { snaps.push(JSON.parse(raw) as BackupSnapshot) } catch { /* slot corrupto: se ignora */ }
  }
  return snaps.sort((a, b) => b.at - a.at)
}

export async function saveAutoSnapshot(fetchBackup: () => Promise<Record<string, unknown>>) {
  if (typeof window === 'undefined') return
  try {
    const data = await fetchBackup()
    const snap: BackupSnapshot = { at: Date.now(), data }
    // desplazar: 2 -> 1 -> 0
    const prev0 = localStorage.getItem(`${SNAP_PREFIX}0`)
    const prev1 = localStorage.getItem(`${SNAP_PREFIX}1`)
    if (prev1 !== null) localStorage.setItem(`${SNAP_PREFIX}2`, prev1)
    if (prev0 !== null) localStorage.setItem(`${SNAP_PREFIX}1`, prev0)
    localStorage.setItem(`${SNAP_PREFIX}0`, JSON.stringify(snap))
    localStorage.setItem('mw-backup-last-at', String(Date.now()))
  } catch {
    // sin espacio u otro error: no interrumpe la app
  }
}
