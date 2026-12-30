// ============================================================
// Lector de correos de Yape / Plin / BCP (Perú).
// Cuando pagas o te pagan por Yape llega un correo de aviso al
// correo registrado en el BCP. Este módulo extrae el tipo de
// movimiento, el monto, la contraparte y la fecha del texto del
// correo para registrar el movimiento automáticamente.
// ============================================================

import { parseAmountStr, normText } from './parse'

export interface YapeEmailTx {
  kind: 'expense' | 'income' | null
  amount: number | null
  currency: string
  counterparty: string
  date: string | null // yyyy-MM-dd
  time: string | null // HH:mm
  isYape: boolean
  matched: string[]
  rate: number | null // tipo de cambio detectado (p. ej. 3.4420): SOLO referencia, jamás monto
  amountNote: string | null // «Monto transferido: US$ 1.89 · TC 3.442 · Registrado: S/ 6.50» para transparencia
}

const MONTHS: Record<string, number> = {
  enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6,
  julio: 7, agosto: 8, setiembre: 9, septiembre: 9, octubre: 10,
  noviembre: 11, diciembre: 12,
}

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

function todayStr(): string {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Extrae el texto visible de un correo (HTML o plano) para poder analizarlo. */
export function emailToText(raw: string): string {
  let t = raw
  // bloques que no aportan
  t = t.replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<script[\s\S]*?<\/script>/gi, ' ')
  // citaciones largas de respuesta (Gmail/Outlook)
  t = t.replace(/\nOn .*(wrote|escribi[oó]):?[\s\S]*$/i, ' ')
  // saltos HTML legibles
  t = t.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|tr|h\d)>/gi, '\n')
  // entidades comunes
  t = t
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&macute;/gi, 'ú')
  // etiquetas restantes
  t = t.replace(/<[^>]+>/g, ' ')
  // espacios repetidos
  t = t.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n')
  return t.trim()
}

function detectDate(text: string): { date: string | null; time: string | null } {
  const now = new Date()
  let date: string | null = null
  // dd/mm/yyyy o dd-mm-yyyy (con posible hora)
  const m1 = text.match(/\b(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})(?:\s+(?:a\s+las\s+)?(\d{1,2}):(\d{2}))?/)
  if (m1) {
    const d = Number(m1[1])
    const mo = Number(m1[2])
    let y = Number(m1[3])
    if (y < 100) y += 2000
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
      date = `${y}-${pad(mo)}-${pad(d)}`
      if (m1[4] != null) return { date, time: `${pad(Number(m1[4]))}:${m1[5]}` }
    }
  }
  // «12 de noviembre de 2026»
  const m2 = text.match(/\b(\d{1,2})\s+de\s+([a-záéíóúñ]+)(?:\s+de\s+(\d{4}))?/i)
  if (m2 && !date) {
    const mo = MONTHS[normText(m2[2])]
    if (mo) {
      const y = m2[3] ? Number(m2[3]) : now.getFullYear()
      date = `${y}-${pad(mo)}-${pad(Number(m2[1]))}`
    }
  }
  // ISO yyyy-mm-dd
  const m3 = text.match(/\b(\d{4})-(\d{2})-(\d{2})\b/)
  if (m3 && !date) date = `${m3[1]}-${m3[2]}-${m3[3]}`
  // hora suelta
  const mt = text.match(/\b(?:a\s+las\s+)?(\d{1,2}):(\d{2})\b/)
  const time = mt ? `${pad(Number(mt[1]))}:${mt[2]}` : null
  return { date, time }
}

const INCOME_RE = /\b(recibiste|te\s+(?:han\s+)?yapeado|te\s+yapearon|te\s+plinaron|yapeo\s+recibido|plin\s+recibido|cobraste|cobraste\s+un|te\s+enviaron|te\s+mandaron|dep[oó]sito\s+recibido|ingreso\s+de\s+dinero|me\s+aportaron|abonado|acreditado|transferencia\s+recibida)\b/i
const EXPENSE_RE = /\b(yapeaste|enviaste|pagaste|realizaste|transferiste|transferencia(?!\s+recibida)|pago\s+realizado|pagaste\s+a|compraste|recargaste|pago\s+de\s+servicio)\b/i

// ---------- R96: montos CON CONTEXTO (el error grave del tipo de cambio) ----------
// El correo de una transferencia entre dólares y soles trae TRES cifras:
//   «Monto transferido: US$ 1.89 · Tipo de cambio: 3.4420 · Total cobrado al
//   tipo de cambio: S/ 6.50». Antes la app tomaba la PRIMERA cifra con S/ —
//   que era el TIPO DE CAMBIO — y encima leía «3.4420» como 34,420 soles.
//   Ahora: 1) el monto REAL es el «total cobrado»; 2) el tipo de cambio se
//   guarda solo como referencia y JAMÁS se registra como monto; 3) una cifra
//   pegada a «tipo de cambio:» nunca se toma como monto.
const CUR_TOKEN = '(S\\/\\.?|US\\$|US\\s*\\$|\\$|€|USD|PEN)'
const TOTAL_RES: { re: RegExp; withCur: boolean }[] = [
  { re: new RegExp(`total\\s+(?:cobrado|abonado|debitado|acreditado|cargado|depositado|a\\s+cobrar|a\\s+abonar)[^\\d\\n]{0,60}?${CUR_TOKEN}\\s*([\\d][\\d.,]{0,11})`, 'i'), withCur: true },
  { re: /total\s+(?:cobrado|abonado|debitado|acreditado|cargado|depositado)\s*[:\-]\s*([\d][\d.,]{0,11})/i, withCur: false },
  { re: new RegExp(`total\\s+(?:cobrado|abonado|debitado|acreditado|cargado)[^\\d\\n]{0,24}tipo\\s*de\\s*cambio[^\\d\\n]{0,20}?${CUR_TOKEN}?\\s*([\\d][\\d.,]{0,11})`, 'i'), withCur: true },
  { re: new RegExp(`cargo\\s+total[^\\d\\n]{0,24}?${CUR_TOKEN}?\\s*([\\d][\\d.,]{0,11})`, 'i'), withCur: true },
]
const TRANSFER_RES: { re: RegExp; withCur: boolean }[] = [
  { re: new RegExp(`(?:monto\\s+transferido|importe\\s+transferido|monto\\s+retirado|importe\\s+retirado)[^\\d\\n]{0,60}?${CUR_TOKEN}\\s*([\\d][\\d.,]{0,11})`, 'i'), withCur: true },
  { re: /(?:monto\s+transferido|importe\s+transferido|monto\s+retirado)\s*[:\-]\s*([\d][\d.,]{0,11})/i, withCur: false },
  { re: new RegExp(`transferencia\\s+por\\s*${CUR_TOKEN}?\\s*([\\d][\\d.,]{0,11})`, 'i'), withCur: true },
]
const RATE_RE = /tipo\s*de\s*cambio[^\d\n]{0,40}?([\d][\d.,]{0,11})/gi
const RATE_CTX_RE = /(?:tipo\s*de\s*cambio|t\.?\s*c\.?)\s*[:\-]?\s*(?:de\s*)?$/i

/** Extrae la contraparte: quién recibió (gasto) o quién envió (ingreso). */
function detectCounterparty(text: string, kind: 'expense' | 'income', amountIdx: number): string {
  const tail = text.slice(amountIdx)
  let m: RegExpMatchArray | null = null
  if (kind === 'expense') {
    // «a JUAN PEREZ», «a favor de PLAZA VEA», «a Nombre de X»
    m = tail.match(/\b(?:a|para)\s+(?:favor\s+de\s+|nombre\s+de\s+)?([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ&.\- ]{1,60})/)
  } else {
    // «de CARLOS RAMOS», «de parte de MARIA»
    m = tail.match(/\bde\s+(?:parte\s+de\s+)?([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ&.\- ]{1,60})/)
  }
  if (!m) return ''
  let name = m[1].replace(/\s+/g, ' ').trim()
  // corta en la primera frase de contexto después del nombre
  name = name.split(/\s+(?:el\b|a\s+las\b|a\s+la\s+fecha|mediante\b|v[ií]a\b|desde\b|con\b|en\s+tu\b|por\s+el\b|saldo\b|comprobante\b|\d{1,2}\/\d|\d{4}\b|[.;,:¡!¿?])/i)[0].trim()
  // evita capturar frases que no son nombres
  if (!name || /^(el|la|los|las|tu|su|este|esta|mi)\b/i.test(name)) return ''
  const words = name.split(' ').filter(Boolean)
  // recorta palabras de contexto que hayan quedado pegadas al final
  while (words.length > 1 && /^(el|la|de|del|a|para|con|en|y|su|tu)$/.test(words[words.length - 1].toLowerCase())) words.pop()
  return words.slice(0, 5).join(' ')
}

/**
 * Analiza el texto (visible) de un correo de Yape/Plin/BCP o de CUALQUIER
 * banco (R96). Ejemplos reales:
 *  - «¡Yapeaste! Enviaste S/ 50.00 a JUAN PEREZ el 12/11/2026 a las 12:20»
 *  - «¡Te yapearon! Recibiste un yapeo de S/ 100.00 de MARIA LOPEZ»
 *  - Transferencia de divisas: «Monto transferido: US$ 1.89 · Tipo de cambio:
 *    3.4420 · Total cobrado al tipo de cambio: S/ 6.50» → registra S/ 6.50
 */
export function parseYapeEmail(text: string): YapeEmailTx {
  const t = text.replace(/\s+/g, ' ')
  const low = normText(t)
  const isYape = /\b(yape|yapeaste|yapearon|yapeo|plin|bcp)\b/.test(low)

  const incomeHit = t.match(INCOME_RE)
  const expenseHit = t.match(EXPENSE_RE)
  let kind: 'expense' | 'income' | null = null
  const matched: string[] = []
  if (incomeHit && (!expenseHit || (incomeHit.index ?? 0) < (expenseHit.index ?? 0))) {
    kind = 'income'
    matched.push(`«${incomeHit[0].trim()}»`)
  } else if (expenseHit) {
    kind = 'expense'
    matched.push(`«${expenseHit[0].trim()}»`)
  }

  // ---------- monto (R96): CON CONTEXTO — jamás el tipo de cambio ----------
  let amount: number | null = null
  let currency = 'PEN'
  let amountIdx = -1
  let rate: number | null = null
  let amountNote: string | null = null

  const isRateCtx = (idx: number): boolean =>
    RATE_CTX_RE.test(t.slice(Math.max(0, idx - 36), idx))

  const curOf = (tok: string | undefined, tail: string): string => {
    const p = (tok ?? '').trim().toUpperCase()
    if (p === 'PEN') return 'PEN'
    if (p === 'USD' || p === 'US$' || p === '$' || p.startsWith('US')) return 'USD'
    if (p === 'EUR') return 'EUR'
    if (p.startsWith('S')) return 'PEN'
    if (p === '€') return 'EUR'
    if (p === '$') return 'USD'
    if (/d[oó]lares|usd/i.test(tail)) return 'USD'
    if (/soles/i.test(tail)) return 'PEN'
    if (/euros/i.test(tail)) return 'EUR'
    return 'PEN'
  }

  const fmtCur = (c: string, v: number) => `${c === 'USD' ? 'US$' : c === 'EUR' ? '€' : 'S/'} ${v.toFixed(2)}`

  // Tipo de cambio: SOLO referencia (nunca monto). Los TC reales traen 3-4
  // decimales («3.4420»); si no hay ninguno así, el primero dentro del rango
  // creíble para soles/dólares (1–10); «17/11/2026» y fechas quedan fuera.
  {
    RATE_RE.lastIndex = 0
    const cands: number[] = []
    let rm: RegExpExecArray | null
    while ((rm = RATE_RE.exec(t)) !== null) {
      const v = parseAmountStr(rm[1])
      if (v > 1 && v < 10) cands.push(v)
    }
    rate = cands.find((v) => (String(v).split('.')[1] ?? '').length >= 3) ?? cands[0] ?? null
  }

  // 1) «Total cobrado/abonado …» = la cifra que SE REGISTRA (la de verdad).
  //    El verbo manda: cobrado/cargado/debitado → gasto; abonado/acreditado → ingreso.
  let totalMatch: RegExpMatchArray | null = null
  let totalWithCur = false
  for (const cand of TOTAL_RES) {
    const m = t.match(cand.re)
    if (m) {
      totalMatch = m
      totalWithCur = cand.withCur
      break
    }
  }
  if (totalMatch) {
    const val = totalWithCur ? totalMatch[2] : totalMatch[1]
    const curTok = totalWithCur ? totalMatch[1] : ''
    const end = (totalMatch.index ?? 0) + totalMatch[0].length
    amount = parseAmountStr(val)
    currency = curOf(curTok, t.slice(end, end + 14))
    amountIdx = end
    matched.push('total cobrado')
    const tot = totalMatch[0].toLowerCase()
    if (/abonado|acreditado|depositado|a\s+abonar/.test(tot)) kind = 'income'
    else if (/cobrado|cargado|debitado|a\s+cobrar/.test(tot)) kind = 'expense'
  }

  // 2) «Monto transferido: US$ 1.89» — la cifra en la OTRA moneda (referencia)
  let transMatch: RegExpMatchArray | null = null
  let transWithCur = false
  for (const cand of TRANSFER_RES) {
    const m = t.match(cand.re)
    if (m) {
      transMatch = m
      transWithCur = cand.withCur
      break
    }
  }
  let transferVal: number | null = null
  let transferCur = ''
  if (transMatch) {
    const val = transWithCur ? transMatch[2] : transMatch[1]
    const end = (transMatch.index ?? 0) + transMatch[0].length
    transferVal = parseAmountStr(val)
    transferCur = transWithCur ? curOf(transMatch[1], '') : curOf('', t.slice(end, end + 14))
    if (amount == null && !isRateCtx(transMatch.index ?? 0)) {
      amount = transferVal
      currency = transferCur || 'PEN'
      amountIdx = end
    }
  }

  // 3) Sin «total cobrado» ni «monto transferido»: la PRIMERA cifra con
  //    símbolo/código/palabra de moneda que NO venga pegada al tipo de cambio.
  if (amount == null) {
    const symRe = /(S\/\.?|US\$|US\s*\$|\$|€)\s*([\d][\d.,]{0,11})/gi
    let hm: RegExpExecArray | null
    while ((hm = symRe.exec(t)) !== null) {
      if (isRateCtx(hm.index)) continue // «tipo de cambio: S/ 3.4420» → es el TC, NO el monto
      amount = parseAmountStr(hm[2])
      const s = hm[1].trim()
      currency = s.startsWith('€') ? 'EUR' : s.startsWith('S') ? 'PEN' : 'USD'
      amountIdx = hm.index + hm[0].length
      break
    }
  }
  if (amount == null) {
    const mCode = t.match(/\b(PEN|USD|EUR|CLP|COP|MXN|BRL|ARS)\s*([\d][\d.,]{0,11})/i)
    if (mCode && !isRateCtx(mCode.index ?? 0)) {
      amount = parseAmountStr(mCode[2])
      currency = mCode[1]
      amountIdx = (mCode.index ?? 0) + mCode[0].length
    }
  }
  if (amount == null) {
    const mWord =
      t.match(/([\d][\d.,]{0,11})\s*(d[oó]lares|soles|euros)/i) ??
      t.match(/\b(d[oó]lares|soles|euros)\s*([\d][\d.,]{0,11})/i)
    if (mWord && !isRateCtx(mWord.index ?? 0)) {
      const numFirst = /\d/.test(mWord[1])
      amount = parseAmountStr(numFirst ? mWord[1] : mWord[2])
      const word = numFirst ? mWord[2] : mWord[1]
      currency = /d[oó]lares/i.test(word) ? 'USD' : /euros/i.test(word) ? 'EUR' : 'PEN'
      amountIdx = (mWord.index ?? 0) + mWord[0].length
    }
  }

  if (amount != null) matched.push(`monto ${fmtCur(currency, amount)}`)
  if (rate != null) matched.push(`TC ${rate}`)
  if (transferVal != null || rate != null) {
    const parts2: string[] = []
    if (transferVal != null) parts2.push(`Monto transferido: ${fmtCur(transferCur || 'PEN', transferVal)}`)
    if (rate != null) parts2.push(`TC ${rate}`)
    if (amount != null) parts2.push(`Registrado: ${fmtCur(currency, amount)}`)
    amountNote = parts2.join(' · ')
  }

  const counterparty = amountIdx >= 0 && kind ? detectCounterparty(t, kind, amountIdx) : ''
  if (counterparty) matched.push(`«${counterparty}»`)

  const { date, time } = detectDate(t)
  if (date) matched.push('fecha')
  if (time) matched.push('hora')

  return { kind, amount, currency, counterparty, date, time, isYape, matched, rate, amountNote }
}

/** Huella anti-duplicados de un correo ya registrado. */
export function yapeEmailHash(tx: Pick<YapeEmailTx, 'amount' | 'date' | 'counterparty' | 'kind'>): string {
  return [tx.kind ?? '-', tx.amount ?? '-', tx.date ?? '-', normText(tx.counterparty)].join('|')
}

/** Ejemplo de correo para el botón «Ver ejemplo» de la interfaz. */
export const YAPE_EXAMPLE = [
  'Yape',
  '¡Yapeaste! 🎉',
  '',
  'Hola MARÍA,',
  'Enviaste S/ 42.50 a JUAN PEREZ QUISPE',
  'el 17/11/2026 a las 12:23',
  '',
  'Medio: Yape · Banco de Crédito BCP',
  'Saldo disponible en tu cuenta: S/ 1,340.20',
].join('\n')

export const YAPE_EXAMPLE_INCOME = [
  'Yape',
  '¡Te yapearon! 🎉',
  '',
  'Hola MARÍA,',
  'Recibiste un yapeo de S/ 150.00 de CARLOS RAMOS TORRES',
  'el 17/11/2026 a las 09:41',
  '',
  'Medio: Yape · Banco de Crédito BCP',
].join('\n')
