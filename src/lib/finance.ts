// ============================================================
// Núcleo financiero: tipos, conversión multidivisa real y
// cálculos derivados (balances, patrimonio, presupuestos).
// Una única fuente de verdad para TODAS las vistas.
// ============================================================

export interface Account {
  id: string
  name: string
  type: string // general | efectivo | corriente | tarjeta | ahorros | bonos | seguros | inversiones | prestamos | hipoteca | sobregiro (+ legacy: banco | digital | otro)
  currency: string
  initialBalance: number
  icon: string
  color: string
  accountNumber: string // número de cuenta o tarjeta
  institution: string // banco o proveedor conectado (p. ej. BCP, Google Pay)
  connected: boolean // cuenta enlazada desde "Encuentra tu banco"
  lastSync: string | null // ISO de la última sincronización
  creditLimit: number | null // límite de crédito / sobregiro (tarjetas)
  balanceDisplay: string // tarjeta: deuda | disponible
  paymentDueDay: number | null // día del mes de vencimiento (1..31)
  minBalanceAlert: boolean // alerta de saldo mínimo
  minBalance: number // cantidad mínima de la alerta
  maxBalanceAlert: boolean // alerta de saldo máximo
  maxBalance: number // cantidad máxima de la alerta
  archived: boolean
  order: number
}

export interface Category {
  id: string
  name: string
  kind: 'expense' | 'income'
  icon: string
  color: string
  parentId: string | null
}

export interface Transaction {
  id: string
  kind: 'expense' | 'income' | 'transfer'
  amount: number // en moneda original
  currency: string
  factor: number // 1 unidad de currency = factor unidades de BASE (tasa editable)
  amountBase: number // monto en moneda base al momento de registrar
  toAmount: number | null // transferencia: monto acreditado en destino
  toCurrency: string | null
  accountId: string
  toAccountId: string | null
  categoryId: string | null
  tagIds: string // ids de Tag separados por coma
  date: string // yyyy-MM-dd
  note: string
  merchant: string
  hasPhoto: boolean
  source: string
  plannedId?: string | null
  paymentMethod?: string // tipo de pago: efectivo | debito | credito | transferencia | cupon | movil | web
  place?: string // lugar de la transacción
  lat?: number | null
  lng?: number | null
}

export interface Tag {
  id: string
  name: string
  color: string
}

// Tipo de pago (como en la app de referencia: Efectivo, Tarjeta de débito,
// Tarjeta de crédito, Transferencia bancaria, Cupón, Pago móvil, Pago web)
export const PAYMENT_METHODS: { key: string; label: string }[] = [
  { key: 'efectivo', label: 'Efectivo' },
  { key: 'debito', label: 'Tarjeta de débito' },
  { key: 'credito', label: 'Tarjeta de crédito' },
  { key: 'transferencia', label: 'Transferencia bancaria' },
  { key: 'cupon', label: 'Cupón' },
  { key: 'movil', label: 'Pago móvil' },
  { key: 'web', label: 'Pago web' },
]

export function paymentLabel(key?: string | null): string {
  if (!key) return ''
  return PAYMENT_METHODS.find((p) => p.key === key)?.label ?? key
}

export interface Goal {
  id: string
  name: string
  target: number
  currency: string
  deadline: string | null
  icon: string
  color: string
  note: string
  status: string // active | paused | done (pestañas Activo/Pausado/Alcanzado)
}

export interface GoalContribution {
  id: string
  goalId: string
  amount: number
  currency: string
  date: string
  note: string
  scheduled: boolean
  frequency: string | null
  nextDate: string | null
}

export interface Debt {
  id: string
  name: string
  direction: 'owe' | 'lend' // owe: yo debo | lend: me deben
  principal: number
  interestRate: number
  currency: string
  installments: number
  startDate: string
  paymentDay: number
  counterparty: string
  note: string
  closed: boolean // Activo / Cerrado
}

export interface DebtPayment {
  id: string
  debtId: string
  amount: number
  currency: string
  date: string
  note: string
}

export interface Investment {
  id: string
  name: string
  kind: string
  quantity: number
  buyPrice: number
  currentPrice: number
  currency: string
  date: string
  note: string
}

export interface Budget {
  id: string
  name: string
  categoryId: string | null
  amount: number
  currency: string
  period: 'daily' | 'weekly' | 'monthly' | 'yearly' | 'onetime'
  startDate?: string | null // solo "onetime": desde cuándo se cuentan los gastos
}

export interface LoyaltyCard {
  id: string
  name: string // tienda o programa
  cardNumber: string
  holder: string
  note: string
  icon: string
  color: string
  archived: boolean
}

export interface Warranty {
  id: string
  productName: string
  store: string
  purchaseDate: string // yyyy-MM-dd
  durationMonths: number
  price: number
  currency: string
  serial: string
  note: string
  icon: string
  color: string
}

export interface Planned {
  id: string
  name: string
  kind: 'expense' | 'income'
  amount: number
  currency: string
  factor: number
  accountId: string
  categoryId: string | null
  frequency: string
  nextDate: string
  remindDays: number
  active: boolean
  autoRegister: boolean
  note: string
}

export interface Template {
  id: string
  name: string
  kind: 'expense' | 'income'
  amount: number
  currency: string
  factor: number
  accountId: string
  categoryId: string | null
  tagIds?: string
  note: string
  merchant: string
  paymentMethod?: string
  place?: string
  lat?: number | null
  lng?: number | null
  icon: string
  color: string
  timesUsed: number
}

export interface Rate {
  code: string
  rate: number // unidades de esta moneda por 1 BASE
  symbol: string
  updatedAt: string
}

export interface Rule {
  id: string
  keyword: string // palabra clave a buscar (sin distinción de mayúsculas)
  field: 'both' | 'merchant' | 'note'
  categoryId: string
  kind: 'any' | 'expense' | 'income'
  active: boolean
  timesApplied: number
}

export interface SavedFilter {
  id: string
  name: string
  query: string
  kind: string
  categoryId: string
  accountId: string
  month: string
  tagId: string
  range: string
}

export interface Member {
  id: string
  name: string
  color: string
  role: string
}

export interface SharedList {
  id: string
  name: string
  kind: string // gastos | compras
  note: string
}

export interface SharedItem {
  id: string
  listId: string
  name: string
  amount: number
  currency: string
  paidById: string | null
  done: boolean
  date: string
}

export interface ShoppingList {
  id: string
  name: string
  note: string
  color: string
  icon: string
  archived: boolean
}

export interface ShoppingItem {
  id: string
  listId: string
  name: string
  qty: number
  unitPrice: number
  currency: string
  done: boolean
}

export interface AppData {
  accounts: Account[]
  categories: Category[]
  transactions: Transaction[]
  goals: Goal[]
  contributions: GoalContribution[]
  debts: Debt[]
  debtPayments: DebtPayment[]
  investments: Investment[]
  budgets: Budget[]
  planned: Planned[]
  rates: Rate[]
  members: Member[]
  sharedLists: SharedList[]
  sharedItems: SharedItem[]
  templates: Template[]
  shoppingLists: ShoppingList[]
  shoppingItems: ShoppingItem[]
  loyaltyCards: LoyaltyCard[]
  warranties: Warranty[]
  tags: Tag[]
  rules: Rule[]
  savedFilters: SavedFilter[]
  settings: Record<string, string>
}

export const DEFAULT_CURRENCIES: { code: string; symbol: string; rate: number }[] = [
  { code: 'USD', symbol: '$', rate: 0.267 },
  { code: 'EUR', symbol: '€', rate: 0.23 },
  { code: 'CLP', symbol: 'CLP$', rate: 253 },
  { code: 'COP', symbol: 'COL$', rate: 1040 },
  { code: 'MXN', symbol: 'MX$', rate: 4.55 },
  { code: 'BRL', symbol: 'R$', rate: 1.35 },
  { code: 'ARS', symbol: 'AR$', rate: 300 },
]

export const BASE_SYMBOL = 'S/'

export function symbolOf(code: string, rates: Rate[]): string {
  if (code === 'PEN') return BASE_SYMBOL
  return rates.find((r) => r.code === code)?.symbol ?? code + ' '
}

/** Convertir un monto a la moneda base. rate = unidades de `from` por 1 BASE. */
export function toBase(amount: number, from: string, rates: Rate[], base = 'PEN'): number {
  if (from === base) return amount
  const r = rates.find((x) => x.code === from)?.rate
  if (!r || r <= 0) return amount
  return amount / r
}

/** Convertir desde la moneda base hacia `to`. */
export function fromBase(baseAmount: number, to: string, rates: Rate[], base = 'PEN'): number {
  if (to === base) return baseAmount
  const r = rates.find((x) => x.code === to)?.rate
  if (!r || r <= 0) return baseAmount
  return baseAmount * r
}

/** Conversión matemática real entre dos monedas (vía la base). */
export function convert(amount: number, from: string, to: string, rates: Rate[], base = 'PEN'): number {
  if (from === to) return amount
  return fromBase(toBase(amount, from, rates, base), to, rates, base)
}

// ---------- Fechas (sin desfases de zona horaria) ----------

export function todayStr(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(y, m - 1, d + days)
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
}

export function addMonths(dateStr: string, months: number, keepDay?: number): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const day = keepDay ?? d
  const dt = new Date(y, m - 1 + months, 1)
  const lastDay = new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate()
  dt.setDate(Math.min(day, lastDay))
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
}

export function advance(dateStr: string, frequency: string): string {
  switch (frequency) {
    case 'weekly': return addDays(dateStr, 7)
    case 'biweekly': return addDays(dateStr, 14)
    case 'monthly': return addMonths(dateStr, 1)
    case 'quarterly': return addMonths(dateStr, 3)
    case 'yearly': return addMonths(dateStr, 12)
    default: return addMonths(dateStr, 1)
  }
}

export function daysBetween(a: string, b: string): number {
  const pa = a.split('-').map(Number)
  const pb = b.split('-').map(Number)
  return Math.round((new Date(pb[0], pb[1] - 1, pb[2]).getTime() - new Date(pa[0], pa[1] - 1, pa[2]).getTime()) / 86400000)
}

const MONTHS_ES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const MONTHS_ES_LONG = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const DAYS_ES = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']

export function fmtDate(dateStr: string, style: 'short' | 'long' = 'short'): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  if (!y || !m || !d) return dateStr
  if (style === 'long') return `${DAYS_ES[new Date(y, m - 1, d).getDay()]}, ${d} de ${MONTHS_ES_LONG[m - 1]} de ${y}`
  return `${d} ${MONTHS_ES[m - 1]}${y !== new Date().getFullYear() ? ' ' + y : ''}`
}

export function monthKey(dateStr: string): string {
  return dateStr.slice(0, 7)
}

export function monthLabel(mKey: string, long = false): string {
  const [y, m] = mKey.split('-').map(Number)
  return long ? `${MONTHS_ES_LONG[m - 1]} ${y}` : `${MONTHS_ES[m - 1]}${y !== new Date().getFullYear() ? " '" + String(y).slice(2) : ''}`
}

// Primer día de la semana (Ajustes avanzados): 'lunes' (por defecto) o 'domingo'.
// Se guarda en localStorage para que las funciones puras de cálculo puedan leerlo.
export function weekStartsMonday(): boolean {
  if (typeof window === 'undefined') return true
  try { return localStorage.getItem('mw-week-start') !== 'domingo' } catch { return true }
}

export function startOfWeek(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  const dow = weekStartsMonday() ? (dt.getDay() + 6) % 7 : dt.getDay() // lunes=0 o domingo=0
  return addDays(dateStr, -dow)
}

// ---------- Formato de dinero ----------

export function formatMoney(amount: number, currency: string, rates: Rate[] = [], opts?: { hide?: boolean; compact?: boolean }): string {
  if (opts?.hide) return `${symbolOf(currency, rates)}•••`
  const abs = Math.abs(amount)
  let num: string
  if (opts?.compact && abs >= 10000) {
    num = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 1 }).format(abs / 1000) + 'k'
  } else {
    num = new Intl.NumberFormat('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(abs)
  }
  const sign = amount < 0 ? '-' : ''
  return `${sign}${symbolOf(currency, rates)}${num}`
}

// ---------- Cálculos derivados (integridad en tiempo real) ----------

export interface DerivedTotals {
  accountBalances: Record<string, number> // balance en la moneda de la cuenta
  accountBalancesBase: Record<string, number>
  totalBalanceBase: number // saldo total de cuentas en base
  incomeMonthBase: number
  expenseMonthBase: number
  netWorthBase: number // cuentas + inversiones - deudas propias + por cobrar
  investmentsValueBase: number
  investmentsCostBase: number
  debtsOwedBase: number // deudas que yo debo (pasivo)
  debtsLendBase: number // dinero que me deben (activo)
  creditAccountsDebtBase: number // deuda viva de tarjetas/préstamos/hipoteca/sobregiro
  goalsProgress: { goal: Goal; saved: number; pct: number }[]
  savingsBase: number
}

export function computeDerived(data: AppData, today = todayStr()): DerivedTotals {
  const base = data.settings.baseCurrency || 'PEN'
  const rates = data.rates
  const accs = data.accounts
  const balances: Record<string, number> = {}
  accs.forEach((a) => { balances[a.id] = a.initialBalance })

  for (const t of data.transactions) {
    const acc = accs.find((a) => a.id === t.accountId)
    if (acc) {
      // efecto en la cuenta origen: el monto siempre impacta en su moneda original
      const delta = convert(t.amount, t.currency, acc.currency, rates, base)
      if (t.kind === 'expense') balances[acc.id] -= delta
      else if (t.kind === 'income') balances[acc.id] += delta
      else balances[acc.id] -= delta
    }
    if (t.kind === 'transfer' && t.toAccountId && t.toAmount != null) {
      const toAcc = accs.find((a) => a.id === t.toAccountId)
      if (toAcc) {
        const cur = t.toCurrency ?? toAcc.currency
        balances[toAcc.id] += convert(t.toAmount, cur, toAcc.currency, rates, base)
      }
    }
  }

  const balancesBase: Record<string, number> = {}
  let totalBalanceBase = 0
  accs.forEach((a) => {
    balancesBase[a.id] = convert(balances[a.id], a.currency, base, rates, base)
    totalBalanceBase += balancesBase[a.id]
  })

  const mKey = monthKey(today)
  let incomeMonthBase = 0
  let expenseMonthBase = 0
  for (const t of data.transactions) {
    if (monthKey(t.date) !== mKey) continue
    if (t.kind === 'income') incomeMonthBase += t.amountBase
    else if (t.kind === 'expense') expenseMonthBase += t.amountBase
  }

  let investmentsValueBase = 0
  let investmentsCostBase = 0
  for (const inv of data.investments) {
    investmentsValueBase += convert(inv.quantity * inv.currentPrice, inv.currency, base, rates, base)
    investmentsCostBase += convert(inv.quantity * inv.buyPrice, inv.currency, base, rates, base)
  }

  let debtsOwedBase = 0
  let debtsLendBase = 0
  for (const d of data.debts) {
    const paid = data.debtPayments.filter((p) => p.debtId === d.id).reduce((s, p) => s + p.amount, 0)
    const remaining = Math.max(0, d.principal - paid)
    const remBase = convert(remaining, d.currency, base, rates, base)
    if (d.direction === 'owe') debtsOwedBase += remBase
    else debtsLendBase += remBase
  }

  // Deuda viva de cuentas de crédito (tarjetas, préstamos, hipoteca, sobregiro):
  // su saldo negativo ES la deuda pendiente.
  let creditAccountsDebtBase = 0
  for (const a of accs) {
    if (!isDebtAccountType(a.type)) continue
    creditAccountsDebtBase += Math.max(0, -convert(balances[a.id], a.currency, base, rates, base))
  }

  let savingsBase = 0
  const goalsProgress = data.goals.map((g) => {
    const saved = data.contributions.filter((c) => c.goalId === g.id).reduce((s, c) => s + convert(c.amount, c.currency, g.currency, rates, base), 0)
    const pct = g.target > 0 ? Math.min(100, (saved / g.target) * 100) : 0
    savingsBase += convert(saved, g.currency, base, rates, base)
    return { goal: g, saved, pct }
  })

  const netWorthBase = totalBalanceBase + investmentsValueBase + debtsLendBase + savingsBase - debtsOwedBase

  return { accountBalances: balances, accountBalancesBase: balancesBase, totalBalanceBase, incomeMonthBase, expenseMonthBase, netWorthBase, investmentsValueBase, investmentsCostBase, debtsOwedBase, debtsLendBase, creditAccountsDebtBase, goalsProgress, savingsBase }
}

/** Gasto acumulado del presupuesto: se suma en base y se convierte a la moneda del presupuesto. */
export function budgetSpentBase(budget: Budget, transactions: Transaction[], rates: Rate[], base = 'PEN', today = todayStr()): { spent: number; limitConverted: number } {
  let from = ''
  if (budget.period === 'daily') from = today
  else if (budget.period === 'weekly') from = startOfWeek(today)
  else if (budget.period === 'yearly') from = `${today.slice(0, 4)}-01-01`
  else if (budget.period === 'onetime') from = budget.startDate || '0000-01-01'
  else from = today.slice(0, 7)
  let spentBase = 0
  for (const t of transactions) {
    if (t.kind !== 'expense') continue
    if (budget.categoryId && t.categoryId !== budget.categoryId) continue
    const inPeriod = budget.period === 'monthly' ? monthKey(t.date) === from : t.date >= from && t.date <= today
    if (!inPeriod) continue
    spentBase += t.amountBase
  }
  const spent = convert(spentBase, base, budget.currency, rates, base)
  const limitConverted = convert(budget.amount, budget.currency, base, rates, base)
  return { spent, limitConverted }
}

export const BUDGET_PERIOD_LABEL: Record<string, string> = {
  daily: 'Diario',
  weekly: 'Semanal',
  monthly: 'Mensual',
  yearly: 'Anual',
  onetime: 'Por única vez',
}

/** Fecha de expiración de una garantía (yyyy-MM-dd) a partir de compra + meses. */
export function warrantyExpiry(purchaseDate: string, months: number): string {
  return addMonths(purchaseDate, months)
}

/** Estado de una garantía respecto a hoy: vigente | pronto (<=30 días) | vencida. */
export function warrantyStatus(purchaseDate: string, months: number, today = todayStr()): 'vigente' | 'pronto' | 'vencida' {
  const expiry = warrantyExpiry(purchaseDate, months)
  const left = daysBetween(today, expiry)
  if (left < 0) return 'vencida'
  if (left <= 30) return 'pronto'
  return 'vigente'
}

export const FREQ_LABEL: Record<string, string> = {
  weekly: 'Semanal',
  biweekly: 'Quincenal',
  monthly: 'Mensual',
  quarterly: 'Trimestral',
  yearly: 'Anual',
}

export const DEBT_KIND_LABEL: Record<string, string> = {
  acciones: 'Acciones',
  cripto: 'Criptomonedas',
  fondo: 'Fondo mutuo',
  bono: 'Bonos',
  metal: 'Metales',
  inmueble: 'Inmueble',
  otro: 'Otro',
}

// Tipos de cuenta (los 11 del selector de la app de referencia + compatibilidad
// con los antiguos: banco y digital siguen siendo válidos en datos existentes).
export const ACCOUNT_TYPE_LABEL: Record<string, string> = {
  general: 'Cuenta general',
  efectivo: 'Efectivo',
  corriente: 'Cuenta corriente',
  tarjeta: 'Tarjeta de crédito',
  ahorros: 'Cuenta de ahorros',
  bonos: 'Bonos',
  seguros: 'Seguros',
  inversiones: 'Inversiones',
  prestamos: 'Préstamos',
  hipoteca: 'Hipoteca',
  sobregiro: 'Sobregiro',
  // legacy
  banco: 'Banco',
  digital: 'Billetera digital',
  otro: 'Otro',
}

/** Tipos cuya deuda (saldo negativo) es lo esperado: el saldo negativo no es un error. */
export function isDebtAccountType(type: string): boolean {
  return type === 'tarjeta' || type === 'prestamos' || type === 'hipoteca' || type === 'sobregiro'
}

/** Icono sugerido por tipo de cuenta. */
export const ACCOUNT_TYPE_ICON: Record<string, string> = {
  general: 'wallet',
  efectivo: 'wallet',
  corriente: 'bank',
  tarjeta: 'creditcard',
  ahorros: 'piggybank',
  bonos: 'trendingup',
  seguros: 'shield',
  inversiones: 'trendingup',
  prestamos: 'bank',
  hipoteca: 'house',
  sobregiro: 'creditcard',
  banco: 'bank',
  digital: 'smartphone',
  otro: 'wallet',
}

// ---------- Cuentas de crédito (tarjetas) ----------

/** Es una tarjeta con límite de crédito configurado. */
export function isCreditAccount(a: Pick<Account, 'creditLimit'>): boolean {
  return a.creditLimit != null && a.creditLimit > 0
}

/** Deuda actual de la tarjeta: monto que se debe (0 si hay saldo a favor). */
export function creditDebt(balance: number): number {
  return Math.max(0, -balance)
}

/** Crédito disponible: límite menos la deuda usada. */
export function creditAvailable(a: Pick<Account, 'creditLimit'>, balance: number): number {
  const limit = a.creditLimit ?? 0
  return Math.max(0, limit + balance)
}

/** Balance crudo de una cuenta a partir de sus movimientos (sin recalcular todo). */
export function accountBalanceRaw(initialBalance: number, transactions: { kind: string; amount: number; amountBase: number }[]): number {
  return transactions.reduce(
    (s, t) => s + (t.kind === 'income' ? t.amountBase : t.kind === 'expense' || t.kind === 'transfer' ? -t.amountBase : 0),
    initialBalance,
  )
}
// touch
