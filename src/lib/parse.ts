// ============================================================
// Procesamiento de lenguaje: entrada por voz / texto y
// categorización automática basada en el concepto o comercio.
//
// Entiende frases naturales en español peruano como:
//   «agrega un pasaje en omnibus que me costó un sol 20
//    através de yape que es una aplicación del banco BCP»
//   -> gasto · S/ 1.20 · Transporte · cuenta Yape · pago móvil
//
// Soporta montos en palabras («un sol 20», «cinco soles con
// treinta», «veinte lucas», «dos mil quinientos soles»),
// medios de pago (Yape, Plin, efectivo, tarjetas, bancos) y
// detección de la cuenta correspondiente.
// ============================================================

import type { Category, Rule } from './finance'

export interface ParsedTx {
  kind: 'expense' | 'income' | 'transfer' | null
  amount: number | null
  currency: string | null
  concept: string
  daysAgo: number // 0 = hoy, 1 = ayer...
  paymentMethod: string | null // efectivo | debito | credito | transferencia | movil | web
  accountHint: string | null // 'yape' | 'plin' | 'efectivo' | 'bcp'... para buscar la cuenta (origen en transferencias)
  toAccountHint: string | null // R154: destino de la TRANSFERENCIA («de efectivo a yape» → 'yape')
  categoryId: string | null // categoría/subcategoría detectada en la frase (ya seleccionable)
  categoryLabel: string | null // nombre legible para el aviso «Detectado: …»
  matched: string[]
}

/** Normaliza conservando 1 carácter por letra (los índices del texto original quedan válidos). */
export function normText(s: string): string {
  return s
    .toLowerCase()
    .replace(/[áàâä]/g, 'a')
    .replace(/[éèêë]/g, 'e')
    .replace(/[íìîï]/g, 'i')
    .replace(/[óòôö]/g, 'o')
    .replace(/[úùûü]/g, 'u')
    .replace(/ñ/g, 'n')
}

/** Distancia de Levenshtein (usada para rescatar bancos mal oídos). */
export function levenshtein(a: string, b: string): number {
  const m = a.length
  const n = b.length
  if (!m) return n
  if (!n) return m
  let prev = Array.from({ length: n + 1 }, (_, j) => j)
  for (let i = 1; i <= m; i++) {
    const cur = [i]
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    prev = cur
  }
  return prev[n]
}

// ---------- Alias fonéticos del ASR (bancos y apps de pago) ----------
// El reconocedor deforma los nombres: «bcepe», «be ce pe», «escontiabank»,
// «inter banko», «bvva»… Si no se rescatan, la CUENTA nunca se selecciona
// aunque el usuario la haya dicho bien. Cada alias se reemplaza por el token
// canónico RELLENADO con espacios a la misma longitud: así los índices del
// texto original siguen válidos y los tramos se pueden quitar del concepto.
export const PHONETIC_ALIASES: [RegExp, string][] = [
  [/\bbe\s*ce\s*pe\b/gi, 'bcp'],
  [/\bbecepe\b/gi, 'bcp'],
  [/\bbcepe\b/gi, 'bcp'],
  [/\bbecpe\b/gi, 'bcp'],
  // iniciales separadas como las dice la voz y las escribe el ASR: «B C P»
  [/\bb\s*c\s*p\b/gi, 'bcp'],
  [/\bb\s*b\s*v\s*a\b/gi, 'bbva'],
  [/\bbanco\s+de\s+credito\b/gi, 'bcp'],
  [/\bbankos?\s+de\s+credito\b/gi, 'bcp'],
  [/\binter\s*bank(s)?\b/gi, 'interbank'],
  [/\binterbanko\b/gi, 'interbank'],
  [/\b(?:es|e)?[cs]cotia\s*bank\b/gi, 'scotiabank'],
  [/\b(?:escontiabank|scotibank|escotiabank)\b/gi, 'scotiabank'],
  [/\bb(?:b|v)(?:b|v)a\b/gi, 'bbva'],
  [/\byape(?:ando|ador|aron|aste|amos|asteis|a|o|os|on|ar|eo|e|s)?\b/gi, 'yape'],
  [/\bplin(?:azo|eo|ea|e|s)?\b/gi, 'plin'],
  [/\bplim\b/gi, 'plin'],
  // «cash» y «en cash» son efectivo; «banco bcp» se reduce para limpiar el concepto
  [/\bcash\b/gi, 'efectivo'],
  [/\bban\s?co\s+bcp\b/gi, 'bcp'],
  [/\bbankos?\s+bcp\b/gi, 'bcp'],
]

/** Aplica los alias fonéticos conservando la longitud exacta del texto. */
export function applyPhoneticAliases(s: string): string {
  let out = s
  for (const [re, canonical] of PHONETIC_ALIASES) {
    out = out.replace(re, (m) => canonical.padEnd(m.length, ' '))
  }
  return out
}

/** Pasa a minúsculas SIN cambiar la longitud (el ASR devuelve «BCP», «Soles»…). */
function lowerKeepLen(s: string): string {
  let out = ''
  for (const word of s.split(' ')) {
    const lo = word.toLowerCase()
    // a nivel de palabra: toLowerCase solo cambia longitud en casos Unicode raros
    out += (lo.length === word.length ? lo : word) + ' '
  }
  return out.endsWith(' ') ? out.slice(0, -1) : out
}

/** Texto de búsqueda: minúsculas + alias fonéticos, MISMA longitud que el original. */
function voiceSearchText(s: string): string {
  return applyPhoneticAliases(lowerKeepLen(s))
}

interface Span {
  start: number
  end: number
}

function spansOverlap(a: Span, b: Span): boolean {
  return a.start < b.end && b.start < a.end
}

// ---------- Números en palabras ----------

const UNITS: Record<string, number> = {
  cero: 0, un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5,
  seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12,
  trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17,
  dieciocho: 18, diecinueve: 19, veinte: 20, veintiuno: 21, veintiun: 21,
  veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25,
  veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29,
  treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70,
  ochenta: 80, noventa: 90, cien: 100, ciento: 100, doscientos: 200,
  doscientas: 200, trescientos: 300, trescientas: 300, cuatrocientos: 400,
  cuatrocientas: 400, quinientos: 500, quinientas: 500, seiscientos: 600,
  seiscientas: 600, setecientos: 700, setecientas: 700, ochocientos: 800,
  ochocientas: 800, novecientos: 900, novecientas: 900, mil: 1000,
  millon: 1000000, millones: 1000000,
}

const INT_WORDS = Object.keys(UNITS).filter((k) => !['cero'].includes(k)).join('|')

/** Convierte «treinta y cinco» / «dos mil quinientos» -> 35 / 2500. */
function wordsToNumber(tokens: string[]): number | null {
  let total = 0
  let current = 0
  let saw = false
  for (const raw of tokens) {
    const t = normText(raw)
    if (t === 'y') continue
    const v = UNITS[t]
    if (v == null) return null
    saw = true
    if (v === 1000 || v === 1000000) {
      current = (current || 1) * v
      total += current
      current = 0
    } else {
      current += v
    }
  }
  if (!saw) return null
  const n = total + current
  return n > 0 ? n : null
}

/** Interpreta cifras con separadores ambiguos: 1.200,50 / 1,200.50 / 42.50 / 1200 */
export function parseAmountStr(s: string): number {
  let t = s.replace(/[.,]+$/, '')
  if (t.includes(',') && t.includes('.')) {
    const lastComma = t.lastIndexOf(',')
    const lastDot = t.lastIndexOf('.')
    const decSep = lastComma > lastDot ? ',' : '.'
    const idx = Math.max(lastComma, lastDot)
    const intPart = t.slice(0, idx).replace(/[.,]/g, '')
    const decPart = t.slice(idx + 1)
    const v = Number(`${intPart}.${decPart}`)
    if (!isNaN(v)) return v
  }
  if (t.includes(',')) {
    const parts = t.split(',')
    if (parts.length === 2 && parts[1].length <= 2) {
      const v = Number(`${parts[0]}.${parts[1]}`)
      if (!isNaN(v)) return v
    }
    if (parts.length === 2 && parts[1].length === 4) {
      // «3,4420»: coma decimal de 4 cifras = tipo de cambio, jamás miles (R96)
      const v = Number(`${parts[0]}.${parts[1]}`)
      if (!isNaN(v)) return v
    }
    t = t.replace(/,/g, '')
  } else if (t.includes('.')) {
    const parts = t.split('.')
    if (parts.length === 2) {
      if (parts[1].length === 3) {
        // «1.450» / «34.420»: los grupos de miles SIEMPRE tienen 3 dígitos
        t = t.replace(/\./g, '')
      } else {
        // «6.50» / «1.89» / «3.4420»: decimal. CRÍTICO (R96): un punto con 4
        // decimales es un TIPO DE CAMBIO («3.4420» = 3 soles con 4420), jamás
        // miles — antes «3.4420» se leía como 34,420 soles. Nunca más.
        const v = Number(t)
        if (!isNaN(v)) return v
      }
    } else {
      t = t.replace(/\./g, '')
    }
  }
  return Number(t) || 0
}

// ---------- Tipo de movimiento (gasto / ingreso) ----------

function detectKind(text: string): 'expense' | 'income' | null {
  const t = normText(text)
  // SINÓNIMOS DE INGRESO (dinero que entra): la voz dice «recibí», «me yapearon»,
  // «cobré», «gané», «me abonaron», «me mandaron», «entró plata», la quincena…
  if (/\b(ingreso|ingresos|ingrese|ingresa|ingresando|sueldo|salario|quincena|gratificacion|liquidacion|cts|utilidades|honorarios|cobre|cobrado|cobrando|cobraste|cobramos|recibi|recibido|recibiste|recibimos|recibiendo|me\s+abonaron|abonado|abono|me\s+depositaron|depositaron|deposito|me\s+enviaron|me\s+envio|me\s+mandaron|me\s+mando|me\s+transfirieron|transfirieron|me\s+pagaron|me\s+pagaste|me\s+yape(?:aron|o|a|e|ando|aste)?|me\s+plin(?:aron|o|a|e|ando|aste)?|venta|ventas|vend[i]|vendido|vendio|vendes|gane|gano|ganancia|ganado|ganando|ganancias|bono|bonificacion|propina|regalia|premio|premiaron|reembolso|reembolsado|devolucion|devuelto|me\s+devolvieron|devolvieron|rifa|rifado|entr[oa]\s+(?:plata|dinero)|entrada\s+de\s+(?:plata|dinero)|lleg[oa]\s+(?:plata|dinero)|plata\s+que\s+(?:entre|entro|llego)|aguinaldo|comision\s+de\s+venta|me\s+dieron|me\s+regalaron\s+(?:plata|dinero))\b/.test(t)) return 'income'
  // SINÓNIMOS DE GASTO (dinero que sale): participios («comprado», «pagado»),
  // verbos («salieron», «desembolsé», «perdí», «cancelé»), perífrasis («me gasté»).
  if (/\b(gasto|gastos|gastando|gaste|gastado|gastandome|me\s+gast[oe]|me\s+gastando|pagado|pagando|pagu[e]|pago|pag[o]|pagamos|desembolse|desembolso|compr[e]|compra|compras|compro|comprado|comprando|sal[i]|salio|salieron|salida|salen|salio\s+plata|me\s+salieron|costo|costaron|coste|costeo|costando|cuesta|cuestan|cueste|vale|valio|perdi|perdida|perdidas|cancele|cancelado|cancelando|egreso|egresos|egrese|consumi|consumo|consumiendo|comi|almorce|cene|desayune|merende|desbolse|desbolsille)\b/.test(t)) return 'expense'
  return null
}

// ---------- R154 · TRANSFERENCIA entre cuentas propias ----------
// La voz dice «se transfirió 500 de efectivo a yape», «he transferido de tal
// a tal», «pase de ahorros a efectivo», «moví 300 de interbank a yape». Antes
// nada de eso se entendía: el parser solo sabía gasto/ingreso.

/** Verbos y palabras que anuncian una transferencia ENTRE cuentas propias. */
const TRANSFER_VERB_RE = new RegExp(
  `\\b(?:transfer[io]|transferir|transferido|transferimos|transfiere|transfieren|transfiero|transferencias?|pase|paso|pasando|mov[iio]|muevo|llev[eo]|llevado|enviado\\s+(?:de|desde)|mandado\\s+(?:de|desde))\\b`,
  'i',
)

/**
 * «me transfirieron» / «me hicieron una transferencia» = INGRESO (alguien me
 * manda plata), jamás transferencia entre mis propias cuentas.
 */
const FORCED_INCOME_RE = /\bme\s+(?:transfirieron|hicieron\s+(?:una\s+)?transferencia|abonaron|depositaron)\b/i

interface TransferHit {
  from: string | null
  to: string | null
  spans: Span[]
}

/**
 * Detecta transferencias entre cuentas propias y sus SINÓNIMOS (pedido del
 * usuario: «varios sinónimos, por favor, no solamente uno»), en dos niveles:
 *  1. detectTransferStructure — estructura «de X a Y» con dos cuentas
 *     conocidas (con o sin verbo): «de efectivo a yape»,
 *     «de mi cuenta de ahorros hacia el bcp», «pase 100 de efectivo a yape»
 *  2. detectTransferVerb — verbo de transferencia + destino/origen sueltos:
 *     «transferí 200 a yape», «he transferido 300 desde el bcp»
 * La dirección SIEMPRE es: lo que sigue a «de/desde» es el ORIGEN y lo que
 * sigue a «a/al/hacia/para» es el DESTINO.
 */
/**
 * Detecta la estructura «de X a Y» con dos cuentas conocidas (la señal MÁS
 * fuerte de transferencia entre cuentas propias, con o sin verbo):
 * «de efectivo a yape», «de mi cuenta de ahorros hacia el bcp»,
 * «se transfirió de tal a tal», «pase 300 de ahorros a efectivo».
 * La dirección SIEMPRE es: lo que sigue a «de/desde» es el ORIGEN y lo que
 * sigue a «a/al/hacia/para» es el DESTINO.
 */
function detectTransferStructure(text: string): TransferHit | null {
  const spans: Span[] = []
  // Piezas reutilizables: determinantes, «cuenta de crédito» (el complemento
  // NUNCA puede ser una cuenta: «cuenta de ahorros» → la cuenta es AHORROS) y
  // conectores de dirección.
  const DEW = `(?:\\s+de\\s+(?!${ACC_WORDS_RE}\\b)[a-zñ]+)?`
  const CTARE = `(?:(?:cuenta|cuentas|billetera|wallet)${DEW}\\s+)?`
  const FILL = `(?:(?:mi|mis|el|la|los|las)\\s+)?`
  const reFromTo = new RegExp(
    `\\b(?:de|del|desde)\\s+${FILL}${CTARE}(${ACC_WORDS_RE})\\b` +
    `\\s*(?:\\s+(?:mi|mis|el|la|los|las|un|una|unas|unos)\\s+)?${CTARE}` +
    `(?:a|al|hacia|para|hasta)\\s+${FILL}${CTARE}(${ACC_WORDS_RE})\\b`,
    'gi',
  )
  for (const m of text.matchAll(reFromTo)) {
    const from = normText(m[1])
    const to = normText(m[2])
    if (from === to) continue // «de efectivo a efectivo» no es transferencia
    spans.push({ start: m.index, end: m.index + m[0].length })
    return { from, to, spans }
  }
  return null
}

/**
 * Verbo de transferencia + origen/destino sueltos («transferí 200 a yape»,
 * «he transferido 300 desde el bcp», «moví 100 para ahorros»). Solo se llama
 * cuando la frase NO es claramente gasto ni ingreso: «cobré … por
 * transferencia al interbank» sigue siendo INGRESO.
 */
function detectTransferVerb(text: string): TransferHit | null {
  if (!TRANSFER_VERB_RE.test(text)) return null
  const spans: Span[] = []
  const DEW = `(?:\\s+de\\s+(?!${ACC_WORDS_RE}\\b)[a-zñ]+)?`
  const CTARE = `(?:(?:cuenta|cuentas|billetera|wallet)${DEW}\\s+)?`
  const FILL = `(?:(?:mi|mis|el|la|los|las)\\s+)?`
  let from: string | null = null
  let to: string | null = null
  const reTo = new RegExp(`\\b(?:a|al|hacia|para|hasta)\\s+${FILL}${CTARE}(${ACC_WORDS_RE})\\b`, 'gi')
  const mTo = reTo.exec(text)
  if (mTo) {
    to = normText(mTo[1])
    spans.push({ start: mTo.index, end: mTo.index + mTo[0].length })
  }
  const reFrom = new RegExp(`\\b(?:de|del|desde)\\s+${FILL}${CTARE}(${ACC_WORDS_RE})\\b`, 'gi')
  const mFrom = reFrom.exec(text)
  if (mFrom) {
    from = normText(mFrom[1])
    spans.push({ start: mFrom.index, end: mFrom.index + mFrom[0].length })
  }
  if (from === to) { from = null; to = null }
  if (from || to) return { from, to, spans }
  return null
}

/** Detecta moneda por palabras: soles -> PEN, dólares -> USD, euros -> EUR */
function detectCurrency(text: string): string | null {
  const t = normText(text)
  if (/\b(soles?|sol\s+peruanos?|soles?\s+peruanos?|moneda\s+peruana|lucas?|pen)\b/.test(t)) return 'PEN'
  if (/\b(dolares?|dolar|usd|verdes?)\b/.test(t)) return 'USD'
  if (/\b(euros?|eur)\b/.test(t)) return 'EUR'
  if (/\b(pesos? chilenos?|clp)\b/.test(t)) return 'CLP'
  if (/\b(pesos? colombianos?|cop)\b/.test(t)) return 'COP'
  if (/\b(pesos? mexicanos?|mxn)\b/.test(t)) return 'MXN'
  if (/\b(reales?|brl)\b/.test(t)) return 'BRL'
  return null
}

// ---------- Medio de pago / cuenta ----------

// R154 · «ahorros» y «corriente» son nombres de cuenta que la voz dice
// («ingresó 100 soles a mis ahorros», «pase de ahorros a corriente») y antes
// ni se detectaban ni se quitaban del concepto.
const PAYMENT_WORDS = 'yape|plin|efectivo|tarjeta|bcp|interbank|bbva|scotiabank|caja|ahorros|corriente|transferencia|movil'

const BANK_TOKENS = ['bcp', 'interbank', 'bbva', 'scotiabank']

/**
 * R154 · CUENTAS PROPIAS que la voz puede nombrar en una transferencia:
 * efectivo, Yape, Plin, bancos, caja, ahorros y cuenta corriente.
 * «Se transfirió 500 de efectivo a yape» necesita reconocer AMBOS lados.
 */
const ACC_WORDS = ['efectivo', 'yape', 'plin', 'bcp', 'interbank', 'bbva', 'scotiabank', 'caja', 'ahorros', 'corriente']
const ACC_WORDS_RE = ACC_WORDS.join('|')

/**
 * R154 · ¿la palabra está pegada a un NOMBRE propio? («hornos yapa» dicho
 * «hornos yape», «plata coloidal»): si DELANTE hay una palabra con contenido
 * que no sea un conector ni «banco/cuenta», la mención es parte del nombre de
 * un negocio y NO debe quitarse del concepto ni usarse como pista de cuenta.
 */
function gluedToContent(text: string, start: number): boolean {
  let i = start - 1
  while (i >= 0 && /\s/.test(text[i])) i--
  if (i < 0) return false
  const end = i + 1
  while (i >= 0 && /[a-zñáéíóúü0-9]/i.test(text[i])) i--
  const prev = text.slice(i + 1, end).toLowerCase()
  if (!prev) return false
  if (FILLER_WORDS.has(prev) || DROP_WORDS.has(prev)) return false
  if (['banco', 'cuenta', 'cuentas', 'app', 'aplicacion', 'aplicaciones', 'wallet', 'billetera'].includes(prev)) return false
  return true
}

/**
 * Respaldo FONÉTICO de bancos: una palabra deformada que suena a un banco
 * («bcepe» → BCP, «interbanko» → Interbank) también cuenta como pista de
 * cuenta. Exigimos misma inicial y poca distancia para evitar falsos positivos.
 */
function fuzzyBankMatch(text: string): { bank: string; span: Span } | null {
  for (const m of text.matchAll(/[a-zñ]+/gi)) {
    const w = m[0]
    if (w.length < 3) continue
    for (const b of BANK_TOKENS) {
      if (Math.abs(b.length - w.length) > 2) continue
      const d = levenshtein(w, b)
      const ok = d === 0 || (d <= 1 && w.length >= 3) || (d <= 2 && w.length >= 5)
      if (ok && (w[0] === b[0] || d <= 1)) {
        return { bank: b, span: { start: m.index, end: m.index + m[0].length } }
      }
    }
  }
  return null
}

function detectPayment(text: string, original?: string): { method: string | null; hint: string | null; spans: Span[] } {
  const spans: Span[] = []
  // Texto ORIGINAL (sin alias): los alias fonéticos acortan palabras en `text`
  // («yapearon»→«yape», «be ce pe»→«bcp»); los tramos que se quitan del concepto
  // deben cubrir la palabra completa del original para no dejar residuos.
  const orig = original ?? text
  // Conectores ampliados: «pagado con/por/mediante», «pagué con», «a través de»,
  // «por medio de», «con mi cuenta», «en mi cuenta», «desde mi cuenta», «cargo a»,
  // «abonado en», «depositado en»… todo lo que la gente dice antes de la cuenta.
  const conn = [
    'a\\s*traves\\s*de', 'atravez\\s*de', 'atravez', 'atraves\\s*de', 'atraves',
    'mediante', 'por\\s+medio\\s+de', 'via', 'usando',
    'pagad[oa]s?\\s+(?:con|por|mediante|en|a)', 'pague\\s+(?:con|por|mediante|en)',
    'lo\\s+pague\\s+con', 'lo\\s+pag[oe]\\s+con',
    'cargo\\s+a', 'abonad[oa]\\s+en', 'depositad[oa]\\s+en', 'transferido\\s+a',
    'en\\s+mi\\s+cuenta(?:\\s+de)?', 'desde\\s+mi\\s+cuenta(?:\\s+de)?', 'de\\s+mi\\s+cuenta(?:\\s+de)?',
    'con\\s+mi\\s+cuenta(?:\\s+de)?', 'mi\\s+cuenta(?:\\s+de)?', 'cuenta\\s+(?:de\\s+)?(?:banco\\s+)?',
    'en\\s+mi\\s+(?:banco\\s+)?', 'de\\s+mi\\s+(?:banco\\s+)?', 'con\\s+mi\\s+(?:banco\\s+)?',
    'desde', 'con', 'por', 'en',
  ].join('|')
  const re = new RegExp(`\\b(?:${conn})\\s+(yape|plin|bcp|interbank|bbva|scotiabank|efectivo|tarjeta|caja)\\b`, 'gi')
  const hits: string[] = []
  for (const m of text.matchAll(re)) {
    spans.push({ start: m.index, end: m.index + m[0].length })
    hits.push(m[1])
  }
  let method: string | null = null
  let hint: string | null = null
  // R154 · hasFree: la palabra cuenta como pista SOLO si no viene pegada a un
  // nombre de negocio («hornos yape» no es la cuenta Yape); las menciones tras
  // un conector («por yape», «en mi cuenta de ahorros») siempre valen.
  const hasFree = (w: string) => {
    if (hits.includes(w)) return true
    const re = new RegExp(`\\b${w}\\b`, 'gi')
    for (const m of text.matchAll(re)) {
      if (!gluedToContent(text, m.index)) return true
    }
    return false
  }

  if (hasFree('yape')) { method = 'movil'; hint = 'yape' }
  else if (hasFree('plin')) { method = 'movil'; hint = 'plin' }
  else if (hasFree('efectivo')) { method = 'efectivo'; hint = 'efectivo' }
  else if (/\btarjeta\s+de\s+credito\b/i.test(text)) method = 'credito'
  else if (hasFree('tarjeta')) method = 'debito'
  else if (/\bcaja\b/i.test(text)) { method = method ?? 'debito'; if (!hint) hint = 'caja' }
  else if (/\btransferencia\b|\btransfer[i]\b|\btransferi\b/i.test(text)) method = 'transferencia'
  else if (/\bpago\s+(web|online|en\s+linea)\b/i.test(text)) method = 'web'

  if (!hint) {
    for (const bank of BANK_TOKENS) {
      if (hasFree(bank)) { hint = bank; break }
    }
  }
  // R154 · «a mis ahorros», «en la cuenta de ahorros»: pista de cuenta
  // NUEVA (pedido del usuario: sus ahorros son una cuenta más). Va DESPUÉS
  // de los bancos para que «cuenta de ahorros del BCP» prefiera «bcp».
  if (!hint && hasFree('ahorros')) hint = 'ahorros'
  if (!hint && hasFree('corriente')) hint = 'corriente'
  // «cuenta BCP», «mi BCP», «desde el BCP»: si el banco se dijo sin conector,
  // igual es pista de cuenta; y una cuenta bancaria sin método declarado es
  // pago con débito de esa cuenta.
  if (method == null && hint && BANK_TOKENS.includes(hint)) method = 'debito'
  // «que es una aplicación del banco X…» y frases colgantes similares: se eliminan
  const expl = /\b(?:que\s+es\s+un[ao]?\s+(?:aplicacion|app)\b[\s\S]*|aplicacion\s+de[l\s][\s\S]*|app\s+de[l\s][\s\S]*)$/gi
  for (const m of text.matchAll(expl)) spans.push({ start: m.index, end: m.index + m[0].length })
  // los alias fonéticos completos («be ce pe», «yapearon», «banco bcp», «cash»,
  // «interbanko»…) también se quitan del concepto: el alias acorta la palabra
  // en el texto de búsqueda y el tramo corto dejaría residuos («aron», «pe»).
  // R154 · salvo que venga PEGADA a un nombre de negocio («hornos yape»): ahí
  // es parte del nombre y se queda en el concepto.
  for (const [re] of PHONETIC_ALIASES) {
    for (const m of orig.matchAll(re)) {
      if (gluedToContent(orig, m.index)) continue
      if (!spans.some((s) => s.start <= m.index && m.index + m[0].length <= s.end)) {
        spans.push({ start: m.index, end: m.index + m[0].length })
      }
    }
  }
  // menciones sueltas de la palabra de pago: se quitan del concepto; el final se
  // extiende hasta el fin de la palabra REAL del original (alias acortados).
  // R154 · salvo que venga PEGADA a un nombre («hornos yape»): ahí es parte
  // del negocio y se queda en el concepto.
  const wordOnly = new RegExp(`\\b(?:${PAYMENT_WORDS})\\b(?:\\s+de\\s+(?:credito|debito))?`, 'gi')
  for (const m of text.matchAll(wordOnly)) {
    if (gluedToContent(text, m.index)) continue
    let end = m.index + m[0].length
    while (end < text.length && /[a-zñáéíóúü]/i.test(text[end])) end++
    if (!spans.some((s) => s.start <= m.index && end <= s.end)) {
      spans.push({ start: m.index, end })
    }
  }
  return { method, hint, spans }
}

// ---------- Monto ----------

const CENT_WORDS = 'cero|un|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|dieciseis|veinte|veintiuno|veintiun|veintidos|veintitres|veinticuatro|veinticinco|veintiseis|veintisiete|veintiocho|veintinueve|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa'
const MONTHS = 'enero|febrero|marzo|abril|mayo|junio|julio|agosto|setiembre|septiembre|octubre|noviembre|diciembre'

function detectAmount(text: string, blocked: Span[]): { amount: number | null; currency: string | null; spans: Span[] } {
  const spans: Span[] = []
  const free = (s: number, e: number) => !blocked.some((b) => spansOverlap({ start: s, end: e }, b))

  const consider = (val: number, s: number, e: number, cur: string | null): { amount: number; currency: string | null; span: Span } | null => {
    if (!(val > 0) || !free(s, e)) return null
    return { amount: val, currency: cur, span: { start: s, end: e } }
  }

  // 1) cifra con prefijo de moneda: «s/ 42.50», «$1.200», «S/1,200.50»
  for (const m of text.matchAll(/(?:s\/|\$)\s*([\d][\d.,]{0,11})/gi)) {
    const v = parseAmountStr(m[1])
    const cur = m[0].trim().startsWith('$') ? 'USD' : 'PEN'
    const hit = consider(v, m.index, m.index + m[0].length, cur)
    if (hit) return { amount: hit.amount, currency: hit.currency, spans: [hit.span] }
  }

  // 2) cifra + palabra de moneda o lucas: «50 soles», «5 lucas», «1.200,50 dolares».
  //    Incluye los CÉNTIMOS hablados tras la moneda, forma peruanísima de decir
  //    el precio: «42 soles cincuenta», «42 soles con cincuenta» → 42.50
  const reCents = `(?:(?:\\s+(?:con\\s+)?(${CENT_WORDS}|\\d{1,2}))(?![\\w]))?`
  for (const m of text.matchAll(new RegExp(`([\\d][\\d.,]{0,11})\\s*(lucas?|soles?|dolares?|dolar|euros?|pen|usd|eur|clp|cop|mxn|brl|ars)\\b${reCents}`, 'gi'))) {
    const word = normText(m[2])
    const base = parseAmountStr(m[1])
    const isLucas = /^lucas?$/.test(word)
    const centsRaw = m[3]
    const cents = centsRaw ? (/^\d{1,2}$/.test(centsRaw) ? Number(centsRaw) : wordsToNumber([centsRaw])) : null
    let v = isLucas ? base * 1000 : base
    if (cents != null && !isLucas) v += cents / 100
    const cur = isLucas || /^soles?$|^pen$/.test(word) ? 'PEN' : /^dolar/.test(word) || word === 'usd' ? 'USD' : /^euro/.test(word) || word === 'eur' ? 'EUR' : word.toUpperCase()
    const hit = consider(v, m.index, m.index + m[0].length, cur)
    if (hit) return { amount: hit.amount, currency: hit.currency, spans: [hit.span] }
  }

  // 3) palabras + «sol»: «un sol 20», «sol veinte», «un sol, veinte» (el ASR deja comas),
  //    «cinco soles con treinta», «dos mil quinientos soles»
  const reSol = new RegExp(`\\b((?:${INT_WORDS})(?:\\s+(?:y\\s+)?(?:${INT_WORDS}))*)?\\s*(sol|soles|luca|lucas)\\b[.,]?\\s*(?:con\\s*|y\\s*)?(${CENT_WORDS}|\\d{1,2})?\\b`, 'gi')
  for (const m of text.matchAll(reSol)) {
    const plural = m[2] !== 'sol'
    const isLucas = /lucas?/.test(m[2])
    let intPart = m[1] ? wordsToNumber(m[1].split(/\s+/)) : null
    const centsRaw = m[3]
    const cents = centsRaw ? (/^\d{1,2}$/.test(centsRaw) ? Number(centsRaw) : wordsToNumber([centsRaw])) : null
    if (intPart == null && !plural) intPart = 1 // «sol 20» -> 1.20
    if (intPart == null) continue
    let v = isLucas ? intPart * 1000 : intPart
    if (cents != null && !isLucas) v += cents / 100
    if (cents != null && isLucas) continue
    const hit = consider(v, m.index, m.index + m[0].length, 'PEN')
    if (hit) return { amount: hit.amount, currency: hit.currency, spans: [hit.span] }
  }

  // 4) número en palabras con moneda implícita (último recurso): «gasté treinta en celular»
  const reWords = new RegExp(`\\b((?:${INT_WORDS})(?:\\s+(?:y\\s+)?(?:${INT_WORDS}))*)\\b`, 'gi')
  for (const m of text.matchAll(reWords)) {
    const v = wordsToNumber(m[1].split(/\s+/))
    if (v == null || v < 10) continue
    const hit = consider(v, m.index, m.index + m[0].length, null)
    if (hit) return { amount: hit.amount, currency: hit.currency, spans: [hit.span] }
  }

  // 5) cifra suelta: «gasto 50 en taxi» (evita horas 12:20 y fechas 12/11/2026)
  const reLoose = new RegExp(`(?<![\\d\\/.,])([\\d][\\d.,]{0,11})(?![\\/:\\d])(?!\\s*de\\s+(?:${MONTHS}))`, 'gi')
  for (const m of text.matchAll(reLoose)) {
    const v = parseAmountStr(m[1])
    const hit = consider(v, m.index, m.index + m[0].length, null)
    if (hit) return { amount: hit.amount, currency: hit.currency, spans: [hit.span] }
  }
  return { amount: null, currency: null, spans }
}

// ---------- Fecha relativa ----------

function detectDaysAgo(text: string): number {
  const t = normText(text)
  if (/\banteayer\b/.test(t)) return 2
  if (/\bayer\b/.test(t)) return 1
  if (/\b(?:la\s+|el\s+)?semana\s+pasada\b/.test(t)) return 7
  return 0
}

// ---------- Concepto ----------

const DROP_WORDS = new Set([
  // comandos
  'agrega', 'agregar', 'agregame', 'anota', 'anotar', 'anotame', 'registra', 'registrar', 'apunta', 'apuntar',
  'mete', 'meter', 'pon', 'poner', 'quiero', 'deseo', 'hazme', 'hazlo', 'ponme', 'meteme', 'nuevo', 'nueva',
  // tipo de movimiento (verbos y participios, con sinónimos)
  'gasto', 'gastos', 'gaste', 'gastando', 'gastado', 'pago', 'pagos', 'pague', 'pagado', 'pagando', 'pagaron',
  'compra', 'compre', 'compras', 'compro', 'comprado', 'comprando', 'transferencia', 'transferencias', 'transferi',
  'cancele', 'cancelado', 'desembolse', 'desembolso', 'salida', 'salio', 'salieron', 'sali', 'salen', 'egreso', 'egresos', 'egrese',
  'perdi', 'perdida', 'perdidas', 'coste', 'costeo', 'costando', 'consumi', 'consumo', 'consumiendo', 'comi', 'almorce',
  'cene', 'desayune', 'merende', 'he', 'ha', 'han', 'me han', 'ingrese', 'ingresando',
  'ingreso', 'ingresos', // R154: «ingresó 100 soles de plata coloidal»
  'hicieron', 'hice', 'dieron', // «me dieron», «me hicieron una transferencia»
  // R154: verbos de transferencia entre cuentas propias
  'transferi', 'transferir', 'transferimos', 'transfiero', 'transfiere', 'transfieren', 'transfirio',
  'pase', 'paso', 'pasando', 'movi', 'muevo', 'movio', 'lleve', 'llevo', 'llevado',
  'origen', 'destino',
  // R154: nombres de cuenta genéricos (ya detectados como pista de cuenta)
  'ahorros', 'corriente',
  // dinero
  'sol', 'soles', 'luca', 'lucas', 'dolar', 'dolares', 'euro', 'euros', 'pen', 'usd', 'eur', 'clp', 'cop',
  'mxn', 'brl', 'ars', 'costo', 'costaron', 'cuesta', 'cuestan', 'vale', 'valio', 's/', 'cash', 'cuenta',
  // temporales
  'hoy', 'ayer', 'anteayer', 'semana', 'pasada', 'pasado', 'mes',
  // medios de pago (ya detectados)
  'yape', 'yapeo', 'yapearon', 'yapeaste', 'yapeando', 'plin', 'efectivo', 'tarjeta', 'credito', 'debito', 'bcp', 'interbank', 'bbva',
  'scotiabank', 'caja', 'aplicacion', 'app', 'recibi', 'recibiste', 'recibido', 'recibimos', 'cobrado', 'cobre', 'cobraste',
  'cobrando', 'deposito', 'depositaron', 'depositado', 'abonado', 'abono', 'abonaron', 'enviaron', 'envie', 'envio',
  'mandaron', 'mande', 'mando', 'transfirieron', 'transferido', 'recargue', 'vendido', 'vendi', 'vendio', 'gane', 'gano',
  'ganado', 'devolucion', 'devuelto', 'reembolsado', 'premiaron', 'rifado', 'desayune', 'merende',
  // conectores de dinero que entra/sale
  'entro', 'entra', 'llego', 'llega', 'hubo', 'plata', 'dinero', 'quede',
])

const CONNECT_WORDS = new Set(['en', 'con', 'de', 'y', 'para'])

const FILLER_WORDS = new Set([
  'de', 'del', 'por', 'para', 'al', 'a', 'un', 'una', 'unos', 'unas', 'el', 'la', 'los', 'las', 'que', 'me',
  'mi', 'mis', 'su', 'sus', 'se', 'es', 'era', 'te', 'le', 'lo', 'les', 'este', 'esta', 'esto', 'eso', 'esa',
  'ese', 'esas', 'esos', 'via', 'mediante', 'traves', 'atravez', 'atraves', 'usando', 'desde', 'hacia', 'entre',
  'sobre', 'sin', 'muy', 'ya', 'tambien', 'pero', 'o', 'u', 'conmigo', 'otro', 'otra', 'mas',
  // conectores: se conservan solo entre dos palabras con contenido («pasaje en omnibus»)
  'en', 'con', 'y',
  // R154: conectores de dirección en transferencias («de efectivo a yape»)
  'hasta',
  // R154: muletilla de transferencia difusa («de tal a tal»)
  'tal',
])

/** R154 · palabras de CUENTA que pueden formar parte de un nombre de negocio
 * («hornos yape», «bodega bcp»): si vienen detrás de una palabra con contenido
 * se conservan en el concepto aunque estén en DROP_WORDS. */
const ACC_NAME_WORDS = new Set(['yape', 'plin', 'bcp', 'interbank', 'bbva', 'scotiabank', 'caja', 'ahorros', 'corriente', 'efectivo'])

function buildConcept(raw: string, spans: Span[]): string {
  // fusiona los tramos solapados (un «pagado con be ce pe» genera varios) y
  // descarta tramos fuera de rango: el texto de búsqueda conserva la longitud
  // del original, pero por seguridad se valida cada tramo
  const sorted = spans
    .filter((s) => s.start >= 0 && s.end > s.start && s.start <= raw.length)
    .sort((a, b) => a.start - b.start)
  const merged: Span[] = []
  for (const s of sorted) {
    const last = merged[merged.length - 1]
    if (last && s.start <= last.end) last.end = Math.max(last.end, Math.min(s.end, raw.length))
    else merged.push({ start: s.start, end: Math.min(s.end, raw.length) })
  }
  // quita los tramos detectados (monto, medio de pago, explicaciones)
  let out = ''
  let pos = 0
  for (const s of merged) {
    if (s.start < pos) continue // solapado: ya eliminado
    out += raw.slice(pos, s.start) + ' '
    pos = s.end
  }
  out += raw.slice(pos)
  return filterConcept(out)
}

/** Filtra comandos, dinero y conectores del texto y capitaliza el resultado. */
function filterConcept(cleaned: string): string {
  const n = normText(cleaned.replace(/[¿¡]/g, '').replace(/\s+/g, ' ').trim())
  // quita la puntuación de cada token: el ASR suele dejar comas pegadas («soles,»)
  const tokens = n.split(' ').map((t) => t.replace(/[.,;:!?”"']/g, '')).filter(Boolean)

  const isContent = (t: string) => !DROP_WORDS.has(t) && !FILLER_WORDS.has(t)
  const kept: string[] = []
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]
    // R154 · cifras sueltas (montos ya detectados): nunca son concepto
    if (/^\d+([.,]\d+)?$/.test(t)) continue
    if (t === 'plata' || t === 'dinero') {
      // R154 · «plata coloidal» es el nombre del NEGOCIO (pedido del usuario:
      // «ingresó 100 soles de plata coloidal») y debe QUEDAR en el concepto;
      // «entró plata» suelto sí se quita. Se conserva solo si detrás viene
      // otra palabra con contenido (el nombre sigue).
      const next = tokens[i + 1]
      if (next && !DROP_WORDS.has(next) && !FILLER_WORDS.has(next)) {
        kept.push(t)
        continue
      }
      continue
    }
    // R154 · «hornos yape» / «bodega bcp»: la palabra de cuenta pegada a un
    // nombre de negocio se conserva (la pista de cuenta ya se descartó)
    if (ACC_NAME_WORDS.has(t) && kept.length > 0 && isContent(kept[kept.length - 1])) {
      kept.push(t)
      continue
    }
    if (DROP_WORDS.has(t)) continue
    if (FILLER_WORDS.has(t)) {
      const prev = tokens[i - 1]
      const next = tokens[i + 1]
      // conectores como «en»/«con» se conservan entre dos palabras con contenido
      if (CONNECT_WORDS.has(t) && prev && next && isContent(prev) && isContent(next) && !kept.includes(t)) {
        // solo si el token anterior también quedó
        if (kept.length > 0 && kept[kept.length - 1] === prev) kept.push(t)
      }
      continue
    }
    kept.push(t)
  }
  let concept = kept.join(' ').trim()
  if (concept.length > 60) concept = concept.slice(0, 57).trim() + '…'
  if (concept.length >= 2) return concept.charAt(0).toUpperCase() + concept.slice(1)
  return ''
}

// ---------- Categoría detectada en la frase de voz ----------

/** Prueba un nombre en el texto: palabra completa (singular/plural) y, para
 *  raíces largas («poller» → pollería), también como substring. */
function mentionCount(t: string, name: string): boolean {
  const n = normText(name).trim()
  if (n.length < 3) return false // nombres demasiado cortos dan falsos positivos
  const esc = n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  // formas: exacta, plural (s/es) y singular si el nombre viene en plural
  const forms = [esc]
  if (n.endsWith('es') && n.length >= 5) forms.push(n.slice(0, -2))
  else if (n.endsWith('s') && n.length >= 4) forms.push(n.slice(0, -1))
  if (!n.endsWith('s')) { forms.push(`${esc}s`); forms.push(`${esc}es`) }
  for (const f of forms) {
    if (new RegExp(`(?:^|[^a-z])${f}(?:[^a-z]|$)`, 'i').test(t)) return true
  }
  // raíces largas: «veterinar» dentro de «veterinaria», «poller» en «pollería»
  if (n.length >= 6 && t.includes(n)) return true
  return false
}

/**
 * Detecta la categoría (o subcategoría) del usuario que mejor encaja con la
 * frase completa de voz. Primero prueba con los NOMBRES reales de las
 * categorías (prioriza la coincidencia más larga y las subcategorías sobre
 * las categorías padre); si nada encaja, usa las reglas semánticas del parser
 * (taxi → Transporte, farmacia → Salud…) para encontrar la categoría sembrada.
 */
export function matchCategoryFromText(
  text: string,
  categories: Category[],
  kind: 'expense' | 'income',
): { id: string; name: string; isSub: boolean } | null {
  const t = normText(text)
  const pool = categories.filter((c) => c.kind === kind)
  let best: { id: string; name: string; isSub: boolean; score: number } | null = null
  // Puntaje: coincidencia más larga gana; las SUBCATEGORÍAS llevan bonificación
  // porque son la elección más específica («compras de ropa» → Ropa, no Compras)
  const better = (cand: { id: string; name: string; isSub: boolean }, score: number) => {
    const pts = score + (cand.isSub ? 8 : 0)
    if (!best || pts > best.score) best = { ...cand, score: pts }
  }
  // 1) nombres reales de las categorías del usuario
  for (const c of pool) {
    if (mentionCount(t, c.name)) better({ id: c.id, name: c.name, isSub: !!c.parentId }, normText(c.name).length)
  }
  if (best) return best
  // 2) reglas semánticas del parser (palabra clave → categoría sembrada)
  for (const rule of RULES) {
    const hit = rule.words.find((w) => mentionCount(t, w))
    if (!hit) continue
    const cat = pool.find((c) => !c.parentId && normText(c.name).match(rule.cat))
    if (!cat) continue
    // si el texto menciona además una subcategoría de esa padre, gana la sub
    const sub = pool.find((c) => c.parentId === cat.id && mentionCount(t, c.name))
    const found = sub ?? cat
    better({ id: found.id, name: found.name, isSub: !!found.parentId }, normText(hit).length)
    break // las reglas están ordenadas: la primera que encaja es suficiente
  }
  return best
}

/**
 * Analiza texto de voz/escrito. Ejemplos:
 *  - «Gasto de 50 soles en supermercado»
 *  - «agrega un pasaje en omnibus que me costó un sol 20 através de yape»
 *  - «recibí doscientos soles de mi jefa por yape»
 *  - «ingresó 100 soles de plata coloidal por Interbank» (R154)
 *  - «se transfirió 500 de efectivo a yape» (R154)
 * Con `categories`, además detecta la categoría/subcategoría mencionada.
 */
export function parseTxText(text: string, categories?: Category[]): ParsedTx {
  // Texto de búsqueda: minúsculas y alias fonéticos a la MISMA longitud, así
  // «BCP», «Soles» o «bcepe» se detectan igual y los índices siguen válidos.
  const st = voiceSearchText(text)
  // R154 · TRANSFERENCIAS: se detectan ANTES del tipo de movimiento, porque
  // «se transfirió de efectivo a yape» no es gasto ni ingreso: plata que se
  // mueve ENTRE cuentas propias. «me transfirieron» sigue siendo ingreso.
  const tn = normText(st)
  const forcedIncome = FORCED_INCOME_RE.test(tn)
  // 1) estructura «de X a Y» con dos cuentas: señal MÁS fuerte, gana a todo
  const trStructure = forcedIncome ? null : detectTransferStructure(tn)
  let tr: TransferHit | null = null
  let kind: ParsedTx['kind']
  if (trStructure) {
    tr = trStructure
    kind = 'transfer'
  } else {
    kind = detectKind(st)
    // 2) «cobré … por transferencia al interbank» = INGRESO aunque diga
    //    transferencia; el verbo de transferencia solo decide si la frase no
    //    es claramente gasto ni ingreso
    if (!kind && forcedIncome) kind = 'income'
    if (!kind && !forcedIncome) {
      tr = detectTransferVerb(tn)
      if (tr) {
        kind = 'transfer'
      } else if (/\b(?:transfer[io]|transferir|transferido|transferimos|transfiere|transfieren|transfiero|transferencias?)\b/.test(tn)) {
        // «transferí 200», «he transferido de tal a tal» sin nombrar las
        // dos cuentas: igual es transferencia, no gasto ni ingreso
        kind = 'transfer'
      }
    }
  }
  const payment = detectPayment(st, text)
  // Respaldo fonético de bancos: si tras los alias no hay pista de cuenta,
  // una palabra deformada que suena a un banco la rescata (y se quita del concepto)
  if (!payment.hint) {
    const fz = fuzzyBankMatch(st)
    if (fz) {
      payment.hint = fz.bank
      payment.spans.push(fz.span)
      if (payment.method == null) payment.method = 'debito'
    }
  }
  const amt = detectAmount(st, [...payment.spans, ...(tr?.spans ?? [])])
  const allSpans = [...payment.spans, ...amt.spans, ...(tr?.spans ?? [])]
  const currency = amt.currency ?? detectCurrency(st)
  const daysAgo = detectDaysAgo(st)
  let concept = buildConcept(text, allSpans)
  // R154 · el último recurso SOLO si no se reconoció NADA (sin tramos): si los
  // tramos ya consumieron toda la frase (transferencias: «se transfirió 500 de
  // efectivo a yape» no deja concepto y está BIEN), no se re-arma con el texto
  // completo porque metería basura («Quinientos»).
  if (!concept && allSpans.length === 0) {
    // último recurso: el mismo filtro limpio sobre TODO el texto (sin tramos)
    concept = filterConcept(text
      .replace(/(gasto|ingreso|pago|compra)\s+(de|por)?\s*/gi, ''))
  }
  const matched: string[] = []
  if (amt.amount != null) matched.push('monto')
  if (currency) matched.push('moneda')
  if (kind) matched.push(kind === 'income' ? 'ingreso' : kind === 'transfer' ? 'transferencia' : 'gasto')
  if (concept) matched.push('concepto')
  if (payment.method) matched.push('pago')
  // R154 · en transferencias la pista de cuenta es SOLO el ORIGEN (el destino
  // viaja aparte en toAccountHint) para llenar los dos selectores del diálogo;
  // sin fallback a payment.hint: «transferí 100 a yape» no debe poner Yape
  // como cuenta de ORIGEN.
  const accountHint = tr ? tr.from : payment.hint
  const toAccountHint = tr ? tr.to : null
  if (accountHint) matched.push('cuenta')
  if (toAccountHint) matched.push(`destino: ${toAccountHint}`)
  if (daysAgo > 0) matched.push('fecha')

  // Categoría mencionada en la frase (se busca en el texto completo, no en el
  // concepto recortado, para que «ha habido compras…» también la detecte)
  let categoryId: string | null = null
  let categoryLabel: string | null = null
  if (categories && categories.length > 0) {
    const tryKinds: ('expense' | 'income')[] = kind === 'expense' || kind === 'income' ? [kind] : ['expense', 'income']
    for (const k of tryKinds) {
      const hit = matchCategoryFromText(text, categories, k)
      if (hit) {
        categoryId = hit.id
        categoryLabel = hit.name
        matched.push(`categoría: ${hit.name}`)
        break
      }
    }
  }

  return {
    kind,
    amount: amt.amount,
    currency,
    concept,
    daysAgo,
    paymentMethod: payment.method,
    accountHint,
    toAccountHint,
    categoryId,
    categoryLabel,
    matched,
  }
}

// ---------- Categorización automática ----------

interface RuleGroup {
  cat: string // regex sobre el nombre de la categoría sembrada
  words: string[]
}

const RULES: RuleGroup[] = [
  // Mascotas PRIMERO: sus palabras son inconfundibles (gato, perro, mascota,
  // veterinaria) y así «comida para gato» no la captura la regla de supermercado
  // por la palabra «comida».
  { cat: 'mascota', words: ['mascota', 'mascotas', 'perro', 'perrito', 'gato', 'gatito', 'comida para mascota', 'petshop', 'pet shop', 'veterinar', 'alimento para', 'comida para', 'alimento de gato', 'alimento de perro', 'arena para gato', 'croquetas', 'cachorro'] },
  { cat: 'supermercado|mercado|alimentaci[oó]n|comida', words: ['supermercado', 'super', 'mercado', 'plaza vea', 'tottus', 'wong', 'metro', 'carrefour', 'vivanda', 'makro', 'bodega', 'tambo', 'oxxo', 'mass', 'minimarket', 'abarrotes', 'comestibles', 'verduras', 'frutas', 'carne', 'poller', 'panader', 'comida', 'despensa', 'mercado libre', 'tienda de barrio', 'verduleria', 'carniceria', 'pescaderia', 'huevos', 'leche', 'pan ', 'arroz', 'aceite', 'azucar', 'fideos', 'atun', 'gaseosa', 'snacks', 'lista de compras', 'delivery de mercado'] },
  { cat: 'restaurante|comida fuera|delivery', words: ['restaurant', 'chifa', 'pizza', 'hamburguesa', 'burger', 'kfc', 'mcdonald', 'bembos', 'rokys', 'norkys', 'popeyes', 'cafe', 'cafeter', 'starbucks', 'juan valdez', 'dunkin', 'menu', 'almuerzo', 'almorce', 'cena', 'cene', 'desayuno', 'desayune', 'delivery', 'rappi', 'pedidosya', 'ubereats', 'bar ', 'ceviche', 'cevicheria', 'piqueo', 'pollada', 'tamales', 'tamal', 'emoliente', 'jugueria', 'sangucheria', 'picanteria', 'polleria', 'broaster', 'salchipapa', 'anticucho', 'sushi', 'ramen', 'sandwich', 'menu del dia', 'parrilla', 'cerveza', 'chela', 'comida rapida', 'papa rellena'] },
  { cat: 'transporte|pasajes|p[uú]blico', words: ['taxi', 'uber', 'didi', 'indriver', 'in driver', 'cabify', 'beat', 'pasaje', 'pasajes', 'omnibus', 'bus', 'micro', 'combi', 'colectivo', 'metropolitano', 'corredor', 'mototaxi', 'motocar', 'peaje', 'estacionamiento', 'parqueo', 'parking', 'transporte', 'tren', 'metro', 'ferrocarril', 'atahora', 'mi ruta', 'terminal', 'terrapuerto', 'plataforma', 'cruz del sur', 'oltursa', 'movil tour', 'linea amarilla', 'bici'] },
  { cat: 'veh[ií]culo', words: ['vehiculo', 'auto', 'moto', 'motocicleta', 'soat', 'revision tecnica', 'gasolina', 'grifo', 'primax', 'repla', 'petroperu', 'shell', 'luber', 'llanta', 'llantera', 'lavado de auto', 'combustible', 'gasohol', 'glp', 'gnv', 'taller', 'mecanico', 'bateria', 'aceite de motor', 'parabrisas', 'lavadero'] },
  { cat: 'servicio|luz|agua|internet|tel[eé]fono', words: ['luz', 'enel', 'pluz', 'luz del sur', 'electr', 'agua', 'sedapal', 'seda', 'saneamiento', 'recibo de luz', 'recibo de agua', 'internet', 'wifi', 'claro', 'entel', 'movistar', 'bitel', 'win ', 'recarga', 'recarga movil', 'recarga celular', 'saldo', 'plan ', 'plan de datos', 'paquete de datos', 'telefono', 'celular', 'cable', 'directv', 'gas', 'gas natural', 'calidda', 'garrafa', 'botella de gas', 'servicio'] },
  { cat: 'salud', words: ['farmacia', 'inkafarma', 'mifarma', 'botica', 'boticas', 'clinica', 'doctor', 'medico', 'dentista', 'odontolog', 'medicina', 'pastilla', 'pastillas', 'jarabe', 'inyeccion', 'vacuna', 'hospital', 'laboratorio', 'analisis', 'psicolog', 'terapia', 'nutricion', 'gimnasio', 'gym', 'smartfit', 'bodytech', 'crossfit', 'yoga', 'essalud', 'optica', 'lentes', 'anteojos', 'gafas', 'medicamento'] },
  { cat: 'hogar|alquiler|renta|vivienda', words: ['alquiler', 'renta', 'arriendo', 'inquilino', 'mantenimiento del edificio', 'mantenimiento', 'condominio', 'conserje', 'mueble', 'muebles', 'electrodomestic', 'ferreter', 'sodimac', 'promart', 'maestro', 'decoracion', 'cortina', 'limpieza', 'aseo', 'ninera', 'empleada del hogar', 'colchon', 'silla', 'mesa', 'pintura', 'cemento', 'ladrillo', 'plomeria', 'gasfiter', 'electricista', 'albanil', 'detergente', 'lavanderia'] },
  { cat: 'educaci[oó]n|colegio|universidad', words: ['colegio', 'universidad', 'instituto', 'academia', 'preuniversitaria', 'senati', 'matricula', 'pension', 'mensualidad', 'colegiatura', 'cuota', 'libro', 'libros', 'utiles', 'utiles escolares', 'uniforme', 'curso', 'cursos', 'curso online', 'idiomas', 'ingles', 'udemy', 'coursera', 'certificado', 'tutor', 'clases'] },
  { cat: 'entretenimiento|ocio|vida y entretenimiento', words: ['netflix', 'spotify', 'disney', 'hbo', 'prime video', 'youtube premium', 'crunchyroll', 'vix', 'paramount', 'cine', 'cinemark', 'cineplanet', 'pelicula', 'peliculas', 'teatro', 'concierto', 'entrada', 'videojuego', 'steam', 'playstation', 'xbox', 'nintendo', 'juego', 'paseo', 'discoteca', 'karaoke', 'bowling', 'boliche', 'parque', 'zoologico', 'museo', 'amazon'] },
  { cat: 'compra|ropa|tienda', words: ['ropa', 'falabella', 'ripley', 'oechsle', 'paris', 'zapatos', 'zapatilla', 'calzado', 'polo', 'camisa', 'camiseta', 'pantalon', 'jean', 'vestido', 'casaca', 'chompa', 'chaqueta', 'botas', 'sandalias', 'bolso', 'cartera', 'perfume', 'perfumeria', 'maquillaje', 'belleza', 'salon', 'peluquer', 'barber', 'corte de pelo', 'manicure', 'pedicure', 'unas', 'cosmetica', 'crema', 'tatuaje', 'joyeria', 'reloj', 'celular', 'laptop', 'computadora', 'notebook', 'audifono', 'accesorio', 'tienda'] },
  { cat: 'viaje|vacaciones', words: ['vuelo', 'aereolinea', 'aerolinea', 'latam', 'sky', 'jetsmart', 'hotel', 'airbnb', 'hostal', 'alojamiento', 'hospedaje', 'resort', 'turismo', 'tour', 'excursion', 'maleta', 'pasaporte', 'aeropuerto', 'vacacion'] },
  { cat: 'beb[eé]|hijo', words: ['bebe', 'guagua', 'panal', 'panales', 'leche', 'mamadera', 'chupon', 'cuna', 'formula', 'juguete', 'cochecito', 'guarderia'] },
  { cat: 'regalo|celebraci[oó]n', words: ['regalo', 'regalito', 'cumpleanos', 'fiesta', 'boda', 'matrimonio', 'aniversario', 'navidad', 'san valentin', 'torta', 'pastel', 'flores', 'pinata', 'salon de fiestas'] },
  { cat: 'gastos financieros|financiero', words: ['comision', 'comision bancaria', 'mantenimiento de cuenta', 'mantenimiento bancario', 'itu', 'porte', 'impuesto', 'sunat', 'multa', 'papeleta', 'infraccion', 'interes', 'intereses', 'prestamo', 'cuota del prestamo', 'cuota bancaria', 'leasing', 'gate fee', 'cheque'] },
  { cat: 'seguro|banco', words: ['seguro', 'seguro de vida', 'seguro vehicular', 'rimac', 'pacifico', 'positiva', 'mapfre', 'interamericana'] },
  { cat: 'sueldo|salario|negocio', words: ['sueldo', 'salario', 'planilla', 'quincena', 'gratificacion', 'cts', 'utilidades', 'liquidacion', 'bonificacion', 'honorarios', 'recibo por honorarios', 'factura', 'cliente', 'clientes', 'proyecto', 'freelance', 'emprendimiento', 'ventas del negocio'] },
]

/** Sugiere una categoría a partir del concepto o comercio ingresado. */
export function guessCategory(concept: string, categories: Category[], kind: 'expense' | 'income'): Category | null {
  if (!concept) return null
  const t = normText(concept)
  let best: { cat: Category; score: number } | null = null
  for (const rule of RULES) {
    for (const w of rule.words) {
      if (mentionCount(t, w)) {
        const cat = categories.find((c) => !c.parentId && normText(c.name).match(rule.cat) && c.kind === kind)
        const parent = cat ?? categories.find((c) => !c.parentId && normText(c.name).match(rule.cat))
        const sub = categories.find((c) => c.parentId === parent?.id && t.includes(normText(c.name)))
        const found = sub ?? parent
        if (found && (!best || w.length > best.score)) best = { cat: found, score: w.length }
      }
    }
  }
  return best?.cat ?? null
}

/**
 * Reglas automáticas del usuario (con prioridad sobre la sugerencia genérica):
 * si el concepto o la nota contiene la palabra clave, devuelve la categoría
 * configurada. Respeta el campo de búsqueda y el tipo de movimiento.
 */
export function matchRules(concept: string, note: string, rules: Rule[], kind: 'expense' | 'income'): { categoryId: string; keyword: string } | null {
  const merchant = normText(concept || '')
  const noteText = normText(note || '')
  for (const r of rules) {
    if (!r.active) continue
    if (r.kind !== 'any' && r.kind !== kind) continue
    const kw = normText(r.keyword.trim())
    if (!kw) continue
    const hit = r.field === 'merchant' ? merchant.includes(kw) : r.field === 'note' ? noteText.includes(kw) : merchant.includes(kw) || noteText.includes(kw)
    if (hit) return { categoryId: r.categoryId, keyword: r.keyword }
  }
  return null
}
