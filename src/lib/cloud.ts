// ============================================================
// Respaldo en la nube vinculado a la cuenta de Google.
//  · buildBackupPayload(): snapshot completo (todas las tablas + ajustes)
//  · restoreBackupPayload(): borra y repuebla la base con un snapshot
//  · currentGoogleEmail(): sesión activa guardada en Settings
//  · saveCloudBackup(email): guarda/actualiza el CloudBackup del correo
//  · maybeAutoCloudBackup(): auto-respaldo con tope de 60 s tras cambios
// El formato del JSON es el MISMO que el respaldo por archivo (GET /api/backup),
// así un respaldo de nube y un archivo .json son intercambiables.
// ============================================================
import { db } from '@/lib/db'

type Row = Record<string, unknown>

// campos por modelo para restaurar sin sorpresas (se recortan del JSON)
const FIELDS: Record<string, string[]> = {
  account: ['id', 'name', 'type', 'currency', 'initialBalance', 'icon', 'color', 'accountNumber', 'institution', 'connected', 'creditLimit', 'balanceDisplay', 'paymentDueDay', 'minBalanceAlert', 'minBalance', 'maxBalanceAlert', 'maxBalance', 'archived', 'order', 'createdAt'],
  category: ['id', 'name', 'kind', 'icon', 'color', 'parentId', 'createdAt'],
  transaction: ['id', 'kind', 'amount', 'currency', 'factor', 'amountBase', 'toAmount', 'toCurrency', 'accountId', 'toAccountId', 'categoryId', 'tagIds', 'date', 'note', 'merchant', 'paymentMethod', 'place', 'lat', 'lng', 'hasPhoto', 'photo', 'source', 'plannedId', 'createdAt'],
  goal: ['id', 'name', 'target', 'currency', 'deadline', 'icon', 'color', 'note', 'status', 'createdAt'],
  goalContribution: ['id', 'goalId', 'amount', 'currency', 'date', 'note', 'scheduled', 'frequency', 'nextDate', 'createdAt'],
  debt: ['id', 'name', 'direction', 'principal', 'interestRate', 'currency', 'installments', 'startDate', 'paymentDay', 'counterparty', 'note', 'closed', 'createdAt'],
  debtPayment: ['id', 'debtId', 'amount', 'currency', 'date', 'note', 'createdAt'],
  investment: ['id', 'name', 'kind', 'quantity', 'buyPrice', 'currentPrice', 'currency', 'date', 'note', 'createdAt'],
  budget: ['id', 'name', 'categoryId', 'amount', 'currency', 'period', 'startDate', 'createdAt'],
  planned: ['id', 'name', 'kind', 'amount', 'currency', 'factor', 'accountId', 'categoryId', 'frequency', 'nextDate', 'remindDays', 'active', 'autoRegister', 'note', 'createdAt'],
  rate: ['code', 'rate', 'symbol', 'updatedAt'],
  member: ['id', 'name', 'color', 'role', 'createdAt'],
  sharedList: ['id', 'name', 'kind', 'note', 'createdAt'],
  sharedItem: ['id', 'listId', 'name', 'amount', 'currency', 'paidById', 'done', 'date', 'createdAt'],
  template: ['id', 'name', 'kind', 'amount', 'currency', 'factor', 'accountId', 'categoryId', 'tagIds', 'note', 'merchant', 'paymentMethod', 'place', 'lat', 'lng', 'icon', 'color', 'timesUsed', 'createdAt'],
  shoppingList: ['id', 'name', 'note', 'color', 'icon', 'archived', 'createdAt'],
  shoppingItem: ['id', 'listId', 'name', 'qty', 'unitPrice', 'currency', 'done', 'createdAt'],
  loyaltyCard: ['id', 'name', 'cardNumber', 'holder', 'note', 'icon', 'color', 'archived', 'createdAt'],
  warranty: ['id', 'productName', 'store', 'purchaseDate', 'durationMonths', 'price', 'currency', 'serial', 'note', 'icon', 'color', 'createdAt'],
  tag: ['id', 'name', 'color', 'createdAt'],
  rule: ['id', 'keyword', 'field', 'categoryId', 'kind', 'active', 'timesApplied', 'createdAt'],
  savedFilter: ['id', 'name', 'query', 'kind', 'categoryId', 'accountId', 'month', 'tagId', 'range', 'createdAt'],
}

// orden de repoblación: primero tablas independientes, luego las que dependen de ids
const ORDER = ['account', 'member', 'category', 'rate', 'goal', 'template', 'transaction', 'goalContribution', 'debt', 'debtPayment', 'investment', 'budget', 'planned', 'sharedList', 'sharedItem', 'shoppingList', 'shoppingItem', 'loyaltyCard', 'warranty', 'tag', 'rule', 'savedFilter']

interface Delegate {
  findMany?: (a?: unknown) => Promise<Row[]>
  createMany?: (a: { data: Row[] }) => Promise<unknown>
  deleteMany?: (a?: unknown) => Promise<unknown>
  count?: () => Promise<number>
}

function delegate(name: string): Delegate | undefined {
  return (db as unknown as Record<string, Delegate>)[name]
}

/** Snapshot completo de la app (mismo formato que el respaldo por archivo). */
export async function buildBackupPayload(): Promise<Record<string, unknown>> {
  const out: Record<string, Row[]> = {}
  out.account = await db.account.findMany({ orderBy: { order: 'asc' } })
  out.category = await db.category.findMany({ orderBy: { createdAt: 'asc' } })
  out.transaction = await db.transaction.findMany({ orderBy: { date: 'desc' } })
  out.goal = await db.goal.findMany()
  out.goalContribution = await db.goalContribution.findMany()
  out.debt = await db.debt.findMany()
  out.debtPayment = await db.debtPayment.findMany()
  out.investment = await db.investment.findMany()
  out.budget = await db.budget.findMany()
  out.planned = await db.planned.findMany()
  out.rate = await db.rate.findMany()
  out.member = await db.member.findMany()
  out.sharedList = await db.sharedList.findMany()
  out.sharedItem = await db.sharedItem.findMany()
  out.template = await db.template.findMany()
  out.shoppingList = await db.shoppingList.findMany()
  out.shoppingItem = await db.shoppingItem.findMany()
  out.loyaltyCard = await db.loyaltyCard.findMany()
  out.warranty = await db.warranty.findMany()
  out.tag = await db.tag.findMany()
  out.rule = await db.rule.findMany()
  out.savedFilter = await db.savedFilter.findMany()
  const settingRows = await db.setting.findMany()
  const settings: Record<string, string> = {}
  for (const s of settingRows) {
    // claves internas de sesión/nube NO se exportan en el respaldo
    if (s.key === 'google_user_email' || s.key === 'cloud_auto_at') continue
    settings[s.key] = s.value
  }
  return { app: 'mi-wallet', version: 2, exportedAt: new Date().toISOString(), settings, ...out }
}

/** Restaura un snapshot (borra todo y repuebla). Devuelve conteos por tabla. */
export async function restoreBackupPayload(
  body: Record<string, unknown>,
): Promise<{ counts: Record<string, number> }> {
  const payload = body as Record<string, Row[] | Record<string, string> | string>
  if (payload.app !== 'mi-wallet') {
    throw new Error('El respaldo no es de Mi Billetera')
  }
  // Validar ANTES de borrar: las tablas clave deben venir como listas
  for (const t of ORDER) {
    if (payload[t] !== undefined && !Array.isArray(payload[t])) {
      throw new Error(`El respaldo tiene un formato inválido (${t})`)
    }
  }
  // Borrar todo (hijos primero) — pero conservar la sesión de Google activa:
  // el respaldo no la trae (es interna) y el usuario no debe perderla al restaurar
  const session = await db.setting.findUnique({ where: { key: 'google_user_email' } })
  for (const t of [...ORDER].reverse()) {
    await delegate(t)?.deleteMany?.({})
  }
  await db.setting.deleteMany({})
  // Repoblar en orden seguro (SQLite no soporta skipDuplicates)
  for (const t of ORDER) {
    const rows = (payload[t] as Row[] | undefined) ?? []
    const fields = FIELDS[t] ?? []
    const clean = rows.map((r) => {
      const o: Record<string, unknown> = {}
      for (const f of fields) if (r[f] !== undefined) o[f] = r[f]
      return o
    })
    if (clean.length) await delegate(t)?.createMany?.({ data: clean })
  }
  const settings = (payload.settings as Record<string, string> | undefined) ?? {}
  const settingRows = Object.entries(settings).map(([key, value]) => ({ key, value: String(value) }))
  if (settingRows.length) await db.setting.createMany({ data: settingRows })
  if (session?.value?.includes('@')) {
    await db.setting.create({ data: { key: 'google_user_email', value: session.value } })
  }
  const counts: Record<string, number> = {}
  for (const t of ORDER) counts[t] = (await delegate(t)?.count?.()) ?? 0
  return { counts }
}

/** Correo de la sesión de Google activa (null si nadie inició sesión). */
export async function currentGoogleEmail(): Promise<string | null> {
  const s = await db.setting.findUnique({ where: { key: 'google_user_email' } })
  const email = s?.value?.trim().toLowerCase() ?? ''
  return email.includes('@') ? email : null
}

/** Guarda (crea o actualiza) el respaldo en la nube de un correo. */
export async function saveCloudBackup(email: string): Promise<{ updatedAt: Date; sizeBytes: number }> {
  const payload = await buildBackupPayload()
  const data = JSON.stringify(payload)
  const sizeBytes = Buffer.byteLength(data, 'utf8')
  const existing = await db.cloudBackup.findUnique({ where: { email } })
  let saved
  if (existing) {
    saved = await db.cloudBackup.update({ where: { email }, data: { data, sizeBytes } })
  } else {
    saved = await db.cloudBackup.create({ data: { email, data, sizeBytes } })
  }
  return { updatedAt: saved.updatedAt, sizeBytes }
}

const AUTO_BACKUP_MIN_MS = 60_000

/** Auto-respaldo tras cambios de datos: respeta la sesión y un tope de 60 s. */
export async function maybeAutoCloudBackup(): Promise<void> {
  try {
    const email = await currentGoogleEmail()
    if (!email) return
    const last = await db.setting.findUnique({ where: { key: 'cloud_auto_at' } })
    if (last && Date.now() - Number(last.value) < AUTO_BACKUP_MIN_MS) return
    await db.setting.upsert({
      where: { key: 'cloud_auto_at' },
      update: { value: String(Date.now()) },
      create: { key: 'cloud_auto_at', value: String(Date.now()) },
    })
    await saveCloudBackup(email)
  } catch (err) {
    // el auto-respaldo NUNCA rompe la operación principal
    console.error('AUTO_BACKUP_ERROR', err)
  }
}
