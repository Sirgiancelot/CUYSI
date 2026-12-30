// ============================================================
// Lector de correos y NOTIFICACIONES de TODOS los bancos y de
// Yape/Plin (Perú y más). R52: además del lector original de
// Yape/BCP, ahora se detectan avisos de BCP, Interbank, BBVA,
// Scotiabank, BanBif, cajas municipales y cualquier correo que
// traiga un monto con «S/ 0.00»: saldos, retiros, abonos,
// ingresos de dinero, compras y cargos.
//  · parseBankAlert() analiza el texto de un correo o de una
//    notificación (push) y extrae tipo, monto, contraparte,
//    fecha, hora, banco y saldo disponible si viene.
//  · demoAlerts() genera NOTIFICACIONES de ejemplo (simuladas)
//    para probar la función sin esperar avisos reales.
// ============================================================

import { parseAmountStr, normText } from './parse'
import { parseYapeEmail, type YapeEmailTx } from './yape-email'

export type BankChannel = 'correo' | 'notificacion'

export interface BankAlert extends YapeEmailTx {
  bank: string // «Yape», «BCP», «Interbank», «BBVA», «Scotiabank»… («» si no se detecta)
  balance: number | null // saldo disponible si el aviso lo trae
  channel: BankChannel
}

/** Bancos y billeteras que la app sabe reconocer en correos y notificaciones. */
export const ALERT_BANKS: { id: string; name: string; color: string; keywords: string[] }[] = [
  { id: 'yape', name: 'Yape', color: '#742384', keywords: ['yape', 'yapeaste', 'yapearon', 'yapeo'] },
  { id: 'plin', name: 'Plin', color: '#D97706', keywords: ['plin', 'plinaron'] },
  { id: 'bcp', name: 'BCP', color: '#15348B', keywords: ['bcp', 'banco de credito'] },
  { id: 'interbank', name: 'Interbank', color: '#00A650', keywords: ['interbank'] },
  { id: 'bbva', name: 'BBVA', color: '#004481', keywords: ['bbva'] },
  { id: 'scotiabank', name: 'Scotiabank', color: '#EC111A', keywords: ['scotiabank', 'scotia'] },
  { id: 'banbif', name: 'BanBif', color: '#0072BC', keywords: ['banbif'] },
  { id: 'pichincha', name: 'Banco Pichincha', color: '#EAB308', keywords: ['pichincha'] },
  { id: 'compartamos', name: 'Compartamos', color: '#15803D', keywords: ['compartamos'] },
  { id: 'cajas', name: 'Caja municipal', color: '#0D9488', keywords: ['caja arequipa', 'caja huancayo', 'caja trujillo', 'caja piura', 'caja cusco', 'caja sullana', 'mibanco'] },
]

// ---------------------------------------------------------------------
// R96: dominios OFICIALES desde los que cada banco/billetera envía sus
// avisos de movimiento. El reconocimiento ya NO es solo Yape y BCP:
// cualquier remitente de estos dominios se reconoce, y TODO remitente
// desconocido (publicidad, phishing, otras cosas) se ignora SIEMPRE.
// ---------------------------------------------------------------------
export const BANK_SENDER_DOMAINS: { domain: string; name: string }[] = [
  { domain: 'yape.pe', name: 'Yape' },
  { domain: 'notificacionesbcp.com.pe', name: 'BCP' },
  { domain: 'bcp.com.pe', name: 'BCP' },
  { domain: 'interbank.pe', name: 'Interbank' },
  { domain: 'interbank.com.pe', name: 'Interbank' },
  { domain: 'bbva.pe', name: 'BBVA' },
  { domain: 'bbva.com.pe', name: 'BBVA' },
  { domain: 'scotiabank.com.pe', name: 'Scotiabank' },
  { domain: 'scotiabank.pe', name: 'Scotiabank' },
  { domain: 'pichincha.com', name: 'Banco Pichincha' },
  { domain: 'banbif.com.pe', name: 'BanBif' },
  { domain: 'cajaarequipa.com.pe', name: 'Caja Arequipa' },
  { domain: 'cajahuancayo.com.pe', name: 'Caja Huancayo' },
  { domain: 'cajapiura.com.pe', name: 'Caja Piura' },
  { domain: 'cajatrujillo.com.pe', name: 'Caja Trujillo' },
  { domain: 'cajacusco.com.pe', name: 'Caja Cusco' },
  { domain: 'cajasullana.com.pe', name: 'Caja Sullana' },
  { domain: 'mibanco.com.pe', name: 'MiBanco' },
  { domain: 'compartamos.com.pe', name: 'Compartamos' },
]

// ---------------------------------------------------------------------
// R100 · SOLO LOS DOS REMITENTES CONFIRMADOS (orden del usuario, firme):
// el usuario dio EXACTAMENTE dos direcciones y advirtió que TODO lo demás
// es propaganda — por ejemplo bcp.comunica@email.bcp.com.pe (publicidad
// del BCP) NUNCA se lee ni se registra. La búsqueda IMAP y el filtro por
// envelope usan estas direcciones EXACTAS; nada más pasa.
// ---------------------------------------------------------------------
export const CONFIRMED_SENDERS = ['notificaciones@yape.pe', 'notificaciones@notificacionesbcp.com.pe'] as const

/** ¿El remitente real del envelope es uno EXACTO de los confirmados?
 *  `from` viene como direcciones separadas por coma, ya en minúsculas. */
export function isConfirmedSender(from: string): boolean {
  const addrs = from.toLowerCase().split(',').map((s) => s.trim()).filter(Boolean)
  return addrs.some((a) => (CONFIRMED_SENDERS as readonly string[]).includes(a))
}

// ---------------------------------------------------------------------
// R97: un BOTÓN por banco en la vista Correos y alertas. Los botones salen
// de las cuentas que el usuario ya registró en la app; al abrir cada botón
// se ven SUS especificaciones: su remitente oficial, los avisos que se
// reconocen y sus ayudas. Yape y BCP comparten UNA sola configuración
// (Yape es la billetera del BCP), así que ambos van en un solo botón
// «BCP / Yape»; el lector de correos sigue distinguiendo Yape y BCP por el
// remitente real para poner cada movimiento en su cuenta correcta.
// R100 · `confirmed`: SOLO los bancos con remitente confirmado por el
// usuario se leen de verdad; los demás muestran sus dominios oficiales a
// título informativo pero JAMÁS entran en la lectura (todo lo demás es
// propaganda, orden del usuario).
// ---------------------------------------------------------------------
export interface EmailBankSpec {
  id: string
  label: string
  color: string
  /** Reconoce la cuenta del usuario por su nombre o institución. */
  match: RegExp
  /** Remitentes oficiales de este banco (dirección exacta o dominio oficial). */
  senders: string
  /** Qué avisos de este banco se reconocen. */
  alerts: string[]
  /** R100 · ¿tiene remitente CONFIRMADO por el usuario? Solo esos se leen. */
  confirmed: boolean
}

/** Dominios oficiales de un banco (los que ya están en la lista de confianza). */
function domainsOf(name: string): string {
  return BANK_SENDER_DOMAINS.filter((d) => d.name === name)
    .map((d) => '@' + d.domain)
    .join(' · ')
}

const AVISOS_GENERICOS = [
  'Saldo disponible, compras con tarjeta, pagos de servicios, transferencias, retiros y abonos que llegan a tu buzón.',
]

// R107 · Avisos de las ASEGURADORAS y de las BILLETERAS DIGITALES que se
// agregaron al catálogo (pedido del usuario: «también seguros… y Google
// Pay, PayPal o Prex son como bancos digitales, inclúyelos»). Sus avisos
// llegan al buzón igual que los de un banco.
const AVISOS_SEGUROS = [
  'Pólizas y certificados, pagos de prima, vencimientos, siniestros, SOAT y recibos que llegan a tu buzón.',
]
const AVISOS_BILLETERA = [
  'Compras, pagos, envíos y recargas hechas con la billetera, según los avisos que llegan a tu buzón.',
]

export const EMAIL_BANK_SPECS: EmailBankSpec[] = [
  {
    id: 'bcp-yape',
    label: 'BCP / Yape',
    color: '#15348B',
    match: /\b(bcp|yape)\b|banco\s+de\s+cr[ée]dito/i,
    senders: 'notificaciones@yape.pe (Yape) · notificaciones@notificacionesbcp.com.pe (BCP)',
    alerts: [
      'Yape: yapeos que envías o recibes, cobros con QR y movimientos de tu Yape.',
      'BCP: saldo, gastos con tarjeta, pagos, transferencias y retiros.',
    ],
    confirmed: true,
  },
  { id: 'interbank', label: 'Interbank', color: '#00A650', match: /interbank/i, senders: domainsOf('Interbank'), alerts: AVISOS_GENERICOS, confirmed: false },
  { id: 'bbva', label: 'BBVA', color: '#004481', match: /bbva/i, senders: domainsOf('BBVA'), alerts: AVISOS_GENERICOS, confirmed: false },
  { id: 'scotiabank', label: 'Scotiabank', color: '#EC111A', match: /scotiabank|scotia/i, senders: domainsOf('Scotiabank'), alerts: AVISOS_GENERICOS, confirmed: false },
  { id: 'banbif', label: 'BanBif', color: '#0072BC', match: /banbif/i, senders: domainsOf('BanBif'), alerts: AVISOS_GENERICOS, confirmed: false },
  { id: 'pichincha', label: 'Banco Pichincha', color: '#EAB308', match: /pichincha/i, senders: domainsOf('Banco Pichincha'), alerts: AVISOS_GENERICOS, confirmed: false },
  { id: 'caja-arequipa', label: 'Caja Arequipa', color: '#0D9488', match: /caja\s+arequipa/i, senders: domainsOf('Caja Arequipa'), alerts: AVISOS_GENERICOS, confirmed: false },
  { id: 'caja-huancayo', label: 'Caja Huancayo', color: '#0D9488', match: /caja\s+huancayo/i, senders: domainsOf('Caja Huancayo'), alerts: AVISOS_GENERICOS, confirmed: false },
  { id: 'caja-piura', label: 'Caja Piura', color: '#0D9488', match: /caja\s+piura/i, senders: domainsOf('Caja Piura'), alerts: AVISOS_GENERICOS, confirmed: false },
  { id: 'caja-trujillo', label: 'Caja Trujillo', color: '#0D9488', match: /caja\s+trujillo/i, senders: domainsOf('Caja Trujillo'), alerts: AVISOS_GENERICOS, confirmed: false },
  { id: 'caja-cusco', label: 'Caja Cusco', color: '#0D9488', match: /caja\s+cusco/i, senders: domainsOf('Caja Cusco'), alerts: AVISOS_GENERICOS, confirmed: false },
  { id: 'caja-sullana', label: 'Caja Sullana', color: '#0D9488', match: /caja\s+sullana/i, senders: domainsOf('Caja Sullana'), alerts: AVISOS_GENERICOS, confirmed: false },
  { id: 'mibanco', label: 'MiBanco', color: '#0EA5E9', match: /\bmi\s?banco\b/i, senders: domainsOf('MiBanco'), alerts: AVISOS_GENERICOS, confirmed: false },
  { id: 'compartamos', label: 'Compartamos', color: '#15803D', match: /compartamos/i, senders: domainsOf('Compartamos'), alerts: AVISOS_GENERICOS, confirmed: false },
  // -----------------------------------------------------------------
  // R107 · SEGUROS (pedido del usuario: «también seguros»): las
  // aseguradoras también mandan avisos por correo. Sus dominios
  // oficiales (verificados) se muestran a título informativo; la
  // LECTURA sigue limitada a los remitentes confirmados (R100).
  // -----------------------------------------------------------------
  { id: 'rimac', label: 'Rimac Seguros', color: '#E4002B', match: /rimac/i, senders: '@rimac.com.pe (correos oficiales de Rimac)', alerts: AVISOS_SEGUROS, confirmed: false },
  { id: 'pacifico', label: 'Pacífico Seguros', color: '#E87722', match: /pac[íi]fico/i, senders: '@pacifico.com.pe (correos oficiales de Pacífico)', alerts: AVISOS_SEGUROS, confirmed: false },
  { id: 'mapfre', label: 'Mapfre', color: '#C8102E', match: /mapfre/i, senders: '@mapfre.com.pe (correos oficiales de Mapfre)', alerts: AVISOS_SEGUROS, confirmed: false },
  { id: 'interseguro', label: 'Interseguro', color: '#0089D0', match: /interseguro/i, senders: '@interseguro.pe (correos oficiales de Interseguro)', alerts: AVISOS_SEGUROS, confirmed: false },
  { id: 'la-positiva', label: 'La Positiva', color: '#0F4C81', match: /la\s+positiva/i, senders: '@lapositiva.com.pe (correos oficiales de La Positiva)', alerts: AVISOS_SEGUROS, confirmed: false },
  { id: 'sura', label: 'SURA', color: '#E8820C', match: /\bsura\b/i, senders: '@sura.pe (correos oficiales de SURA)', alerts: AVISOS_SEGUROS, confirmed: false },
  // -----------------------------------------------------------------
  // R107 · BILLETERAS DIGITALES (pedido del usuario: «Google Pay, PayPal
  // o Prex son como bancos digitales, así que también inclúyelos»): sus
  // avisos llegan al buzón como los de cualquier banco.
  // -----------------------------------------------------------------
  { id: 'google-pay', label: 'Google Pay', color: '#4285F4', match: /google\s*pay|g\s?pay|gpay/i, senders: 'noreply@google.com · payments-noreply@google.com (avisos de Google Pay)', alerts: AVISOS_BILLETERA, confirmed: false },
  { id: 'paypal', label: 'PayPal', color: '#0070BA', match: /paypal/i, senders: 'service@paypal.com (avisos de PayPal)', alerts: AVISOS_BILLETERA, confirmed: false },
  { id: 'prex', label: 'Prex / Prexpe', color: '#2D50E6', match: /prexpe?/i, senders: '@prexpe.com.pe · @prexcard.com (avisos de Prex)', alerts: AVISOS_BILLETERA, confirmed: false },
]

/** Banco detectado por el REMITENTE real del correo (más fiable que el texto). */
export function bankFromSender(from: string): string {
  const low = normText(from)
  for (const d of BANK_SENDER_DOMAINS) if (low.includes(d.domain)) return d.name
  return ''
}

// ---------------------------------------------------------------------
// R98 · Conexión del buzón y bancos que reciben avisos por correo.
//  · IMAP_STORAGE_KEY: credenciales del buzón (solo en el dispositivo).
//  · AUTO_SINCE_KEY: momento EXACTO en que se activó el registro
//    automático. En modo automático SOLO se registran los avisos que
//    llegan DESPUÉS de ese momento — los correos anteriores no se tocan
//    (el pasado se revisa solo con la sincronización MANUAL, pedido del
//    usuario). El valor vive en el dispositivo, no en la base de datos.
//  · mailboxConfigured(): ¿hay correo + contraseña de aplicación?
//  · isEmailBankAccount(): ¿la cuenta recibe avisos por correo? — R102:
//    SÍ por TIPO (los 11 productos de banco/seguro que el usuario enumeró:
//    general, corriente, banco, tarjeta, ahorros, bonos, seguros,
//    inversiones, préstamos, hipoteca y sobregiro) o por nombre/
//    institución reconocido (Yape…) — con mailboxConfigured() decide el
//    check de las filas y tarjetas de cuentas.
// ---------------------------------------------------------------------
export const IMAP_STORAGE_KEY = 'mw-yape-imap'
export const AUTO_SINCE_KEY = 'mw-email-auto-since'

export function mailboxConfigured(): boolean {
  if (typeof window === 'undefined') return false
  try {
    const cfg = JSON.parse(window.localStorage.getItem(IMAP_STORAGE_KEY) ?? '{}') as { email?: string; password?: string }
    return !!(cfg.email?.trim() && cfg.password?.trim())
  } catch {
    return false
  }
}

// ---------------------------------------------------------------------
// R106 · ESTADO REAL DE LA CONEXIÓN POR CORREO (pedido del usuario):
// poner el correo y la contraseña NO es estar conectado. El buzón está
// REALMENTE conectado y leyendo avisos SOLO cuando ya hubo al menos una
// sincronización exitosa (el botón «Sincronizar ahora» / el registro
// automático revisó el buzón y guardó su «lastSync»). Ese estado es el
// que mueve o detiene el circulito de flechas de las cuentas.
// ---------------------------------------------------------------------
/** Fecha de la última sincronización exitosa del buzón (o null si nunca). */
export function mailboxLastSync(): string | null {
  if (typeof window === 'undefined') return null
  try {
    const cfg = JSON.parse(window.localStorage.getItem(IMAP_STORAGE_KEY) ?? '{}') as { email?: string; password?: string; lastSync?: string }
    return cfg.email?.trim() && cfg.password?.trim() && cfg.lastSync ? cfg.lastSync : null
  } catch {
    return null
  }
}

/** ¿El buzón ya está TOTALMENTE conectado y leyendo avisos? */
export function mailboxSynced(): boolean {
  return mailboxLastSync() != null
}

// ---------------------------------------------------------------------
// R107 · SEMÁFORO DEFINITIVO del circulito de flechas (pedido del
// usuario: «ningún banco ahorita está conectado… cuando esté conectado
// recién da vueltas… si está en modo manual el correo y no se sincroniza
// de forma manual y no está activada la sincronización automática, no
// debe dar vueltas»). GIRAR = estar CONECTADO y EN VIVO:
//  · Conectado: correo + contraseña guardados y una sincronización
//    exitosa ya hecha (lastSync) — poner solo los datos NO basta.
//  · En vivo: la sincronización AUTOMÁTICA está activada (el buzón se
//    revisa solo) o hay una sincronización en marcha ahora mismo.
// En modo MANUAL, sin pulsar «Sincronizar ahora» y sin automático, el
// circulito NO gira. El estado se anuncia con MAILBOX_EVENT para que
// TODAS las vistas (Inicio, Cuentas, tarjetas de conexión) se pongan
// al día al instante.
// ---------------------------------------------------------------------
export const MAILBOX_EVENT = 'mw-mailbox-sync'

let syncingNow = false

/** Marca si hay una sincronización del buzón EN CURSO (manual o automática). */
export function setMailboxSyncing(v: boolean): void {
  if (syncingNow === v) return
  syncingNow = v
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(MAILBOX_EVENT))
}

/** ¿Hay una sincronización del buzón en marcha ahora mismo? */
export function mailboxSyncing(): boolean {
  return syncingNow
}

/** ¿La sincronización AUTOMÁTICA está activada (con credenciales guardadas)? */
export function mailboxAutoEnabled(): boolean {
  if (typeof window === 'undefined') return false
  try {
    const cfg = JSON.parse(window.localStorage.getItem(IMAP_STORAGE_KEY) ?? '{}') as { email?: string; password?: string; auto?: boolean }
    return !!(cfg.email?.trim() && cfg.password?.trim() && cfg.auto)
  } catch {
    return false
  }
}

/** ¿El circulito debe GIRAR? Solo con el buzón totalmente conectado y en vivo. */
export function mailboxLive(): boolean {
  return mailboxSynced() && (mailboxAutoEnabled() || syncingNow)
}

/** Avisa a todas las vistas que el estado del buzón cambió (credenciales,
 *  interruptor automático o lastSync) para que el circulito se actualice
 *  al instante, sin recargar la página. */
export function emitMailboxChange(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(MAILBOX_EVENT))
}

// ---------------------------------------------------------------------
// R102 · PRODUCTOS DE BANCO O SEGURO = SINCRONIZABLES POR CORREO (pedido
// del usuario): estas clases de cuenta pertenecen a un banco o a una
// aseguradora y TODAS envían correos con avisos, así que son elegibles
// AUTOMÁTICAMENTE por su TIPO, sin importar el nombre que les ponga el
// usuario (p. ej. «Mi Portafolio» de inversiones o «Banco principal» de
// banco). Efectivo no envía correos y las billeteras digitales (Yape)
// siguen entrando por su nombre/institución, como hasta ahora.
// La LECTURA del buzón NO cambia: solo los 2 remitentes confirmados
// (CONFIRMED_SENDERS) se leen — nada de propaganda.
// ---------------------------------------------------------------------
export const EMAIL_ELIGIBLE_TYPES: readonly string[] = [
  'general', 'corriente', 'banco', 'tarjeta', 'ahorros', 'bonos',
  'seguros', 'inversiones', 'prestamos', 'hipoteca', 'sobregiro',
]

// R106 · Billeteras que también envían AVISOS POR CORREO con cada
// transacción (Google Pay, PayPal y Prex/Prexpe, además de Yape/Plin que
// ya entraba por sus especificaciones): la conexión NO es a su cuenta —
// es a los avisos que llegan al buzón — pero sus cuentas sí ganan el
// circulito de sincronización y aparecen en «Cuentas que reciben avisos».
export const EMAIL_WALLET_RE = /\b(google\s*pay|g\s?pay|gpay|paypal|prexpe?|plin)\b/i

export function isEmailBankAccount(a: { name: string; institution?: string; type?: string }): boolean {
  // POR TIPO: los 11 productos de banco/seguro que el usuario enumeró son
  // sincronizables por correo SIEMPRE, se llamen como se llamen.
  if (a.type && EMAIL_ELIGIBLE_TYPES.includes(a.type)) return true
  const id = `${a.name} ${a.institution ?? ''}`
  // POR NOMBRE: billeteras que avisan por correo (Yape, Google Pay, PayPal, Prex…).
  if (EMAIL_WALLET_RE.test(id)) return true
  // POR NOMBRE/INSTITUCIÓN: bancos reconocidos con remitente confirmado.
  return EMAIL_BANK_SPECS.some((b) => b.confirmed && b.match.test(id))
}

/** Detecta el banco o billetera que envió el aviso. */
export function detectBank(text: string): string {
  const low = normText(text)
  for (const b of ALERT_BANKS) {
    if (b.keywords.some((k) => low.includes(k))) return b.name
  }
  return ''
}

// Palabras extra (fuera del lector de Yape) que delatan el tipo de movimiento
const EXTRA_EXPENSE_RE = /\b(retiro|retiraste|retiraron|cajero|cajeros|atm|cargo|cobraron|cobranza|comision|mantenimiento|compra|compraste|consumo|uso de (?:la )?tarjeta|debito automatico|cuota)\b/i
const EXTRA_INCOME_RE = /\b(abono|abonaron|abonamos|deposito|depositaron|depositado|reembolso|rendimiento|intereses|devolucion|sueldo|planilla)\b/i

/** Extrae el «Saldo disponible: S/ 1,234.56» si el aviso lo trae. */
function detectBalance(text: string): number | null {
  const m = text.match(/saldo(?:\s+(?:disponible|total|actual))*[^\dS$€\-\n]{0,28}(?:S\/\s*|US\$\s*|\$\s*|€\s*)?([\d][\d.,]{0,11})/i)
  if (!m) return null
  const v = parseAmountStr(m[1])
  return Number.isFinite(v) && v !== 0 ? v : null
}

/**
 * Analiza el texto de un correo o de una NOTIFICACIÓN de cualquier banco
 * (o de Yape/Plin). Reutiliza el lector de Yape y agrega: retiros, abonos,
 * depósitos, cargos, compras con tarjeta y saldo disponible.
 * `sender` es la dirección real del remitente (R96): si es el dominio oficial
 * de un banco, ese banco queda detectado aunque el texto no lo nombre.
 */
export function parseBankAlert(text: string, channel: BankChannel = 'correo', sender = ''): BankAlert {
  const base = parseYapeEmail(text)
  let kind = base.kind
  const matched = [...base.matched]

  if (!kind) {
    const inc = text.match(EXTRA_INCOME_RE)
    const exp = text.match(EXTRA_EXPENSE_RE)
    if (inc && (!exp || (inc.index ?? 0) < (exp.index ?? 0))) {
      kind = 'income'
      matched.push(`«${inc[0].trim()}»`)
    } else if (exp) {
      kind = 'expense'
      matched.push(`«${exp[0].trim()}»`)
    }
  }

  const balance = detectBalance(text)
  if (balance != null) matched.push('saldo disponible')

  const bank = bankFromSender(sender) || detectBank(text)
  return { ...base, kind, balance, bank, channel, matched }
}

// ==================== Notificaciones de EJEMPLO (simuladas) ====================

export interface SimulatedAlert {
  id: string
  bank: string
  channel: BankChannel
  title: string
  text: string
  minutesAgo: number
}

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

function todaySlash(): string {
  const d = new Date()
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`
}

/** Hora actual menos «minutesAgo», en formato HH:mm */
function timeMinus(minutes: number): string {
  const d = new Date(Date.now() - minutes * 60000)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/**
 * NOTIFICACIONES simuladas (push del celular) de cada banco y de Yape,
 * para probar la lectura sin esperar avisos reales. El texto imita el
 * formato real de cada entidad.
 */
export function demoAlerts(): SimulatedAlert[] {
  const d = todaySlash()
  return [
    {
      id: 'demo-yape-1', bank: 'Yape', channel: 'notificacion', minutesAgo: 4,
      title: 'Yape · ¡Te yapearon!',
      text: `¡Te yapearon! Recibiste un yapeo de S/ 80.00 de LUIS RAMOS CASTRO el ${d} a las ${timeMinus(4)}. Saldo disponible: S/ 640.50`,
    },
    {
      id: 'demo-yape-2', bank: 'Yape', channel: 'notificacion', minutesAgo: 38,
      title: 'Yape · ¡Yapeaste!',
      text: `¡Yapeaste! Enviaste S/ 25.50 a PLAZA VEA el ${d} a las ${timeMinus(38)}. Medio: Yape · Banco de Crédito BCP`,
    },
    {
      id: 'demo-yape-3', bank: 'Yape', channel: 'notificacion', minutesAgo: 130,
      title: 'Yape · Cobro recibido',
      text: `Cobraste un Yape de S/ 120.00 de MARIA FLORES el ${d} a las ${timeMinus(130)}`,
    },
    {
      id: 'demo-bcp-1', bank: 'BCP', channel: 'notificacion', minutesAgo: 65,
      title: 'BCP · Retiro de efectivo',
      text: `BCP: Retiro de efectivo de S/ 200.00 en cajero Av. Javier Prado el ${d} a las ${timeMinus(65)}. Saldo disponible: S/ 1,850.40`,
    },
    {
      id: 'demo-bcp-2', bank: 'BCP', channel: 'notificacion', minutesAgo: 240,
      title: 'BCP · Compra con tarjeta',
      text: `BCP: Compra con tarjeta ••4291 por S/ 89.90 en TOTTUS SAN MIGUEL el ${d} a las ${timeMinus(240)}. Saldo disponible: S/ 1,760.50`,
    },
    {
      id: 'demo-interbank-1', bank: 'Interbank', channel: 'notificacion', minutesAgo: 320,
      title: 'Interbank · Abono recibido',
      text: `Interbank: Abonamos S/ 2,500.00 a tu cuenta Ahorro Sueldo el ${d} a las ${timeMinus(320)}. Saldo disponible: S/ 3,120.75`,
    },
    {
      id: 'demo-bbva-1', bank: 'BBVA', channel: 'notificacion', minutesAgo: 480,
      title: 'BBVA · Pago de servicio',
      text: `BBVA: Pagaste S/ 78.30 de Luz (Enel) el ${d} a las ${timeMinus(480)}. Saldo disponible: S/ 940.10`,
    },
    {
      id: 'demo-scotia-1', bank: 'Scotiabank', channel: 'notificacion', minutesAgo: 600,
      title: 'Scotiabank · Cargo',
      text: `Scotiabank: Cargo de comisión de mantenimiento S/ 7.50 el ${d} a las ${timeMinus(600)}. Saldo disponible: S/ 512.25`,
    },
    {
      id: 'demo-plin-1', bank: 'Plin', channel: 'notificacion', minutesAgo: 700,
      title: 'Plin · Plin recibido',
      text: `¡Te plinaron! Recibiste S/ 45.00 de CARLA MENDOZA el ${d} a las ${timeMinus(700)} via Plin`,
    },
    {
      id: 'demo-banbif-1', bank: 'BanBif', channel: 'notificacion', minutesAgo: 1500,
      title: 'BanBif · Depósito',
      text: `BanBif: Depositaron S/ 350.00 en tu cuenta el ${d} a las ${timeMinus(1500)}. Saldo disponible: S/ 1,040.00`,
    },
  ]
}

/** Analiza una notificación de ejemplo con el mismo lector universal. */
export function parseSimulated(a: SimulatedAlert): BankAlert {
  return parseBankAlert(a.text, a.channel)
}
