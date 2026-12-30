import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { NextRequest, NextResponse } from 'next/server'
import { normText, levenshtein, applyPhoneticAliases } from '@/lib/parse'
import { createZai, healZai, isAuthError, isNetworkError, type ZAIClient } from '@/lib/zai-config'

// POST /api/asr -> transcribe el audio { audio: dataURL, durationSec? } con el
// servicio ASR del servidor. Es el motor de voz de la app: el celular graba el
// audio (recortado y normalizado en el cliente), lo envía aquí y el servidor:
//   1) Transcribe con el servicio ASR (1 candidata; una 2.ª solo si la primera
//      vino casi vacía). El ASR es débil con el español: deforma las palabras
//      («Gastalorenta, why do soles singuenta»).
//   2) RECONSTRUCCIÓN SIEMPRE con el LLM: combinando dominio cerrado
//      (montos, comercios, medios de pago de Perú) y corrección fonética
//      agresiva, el LLM devuelve la frase real («Gasté cuarenta y dos soles
//      cincuenta en comida para gato, pagado con yape»). Probado con audio
//      real: recupera monto, concepto y medio de pago desde la basura fonética.
//   3) Validación EN CÓDIGO anti-invencción suave: se descarta la respuesta del
//      LLM solo si viene vacía, en otro alfabeto (CJK) o disparatadamente larga;
//      el MONTO reconstruido por fonética NUNCA se elimina (perder el monto es
//      peor que un número a corregir a mano).
//   4) Reintentos con espera ante 429 (el servicio limita peticiones seguidas):
//      antes un 429 silencioso dejaba entregar la transcripción cruda sin
//      reconstruir — esa era la causa principal de «no reconoce lo que hablo».
//   5) AUTOCURACIÓN DE CREDENCIALES (R153): si la llamada falla con
//      «401 missing X-Token header» (el config del SDK no existía cuando
//      arrancó el servidor), se recupera SOLO — se borra la copia vieja,
//      el SDK relee /etc/.z-ai-config y se reintenta — en vez de dejar al
//      usuario con «El servicio de voz no respondió» para siempre.
//   6) NORMALIZACIÓN DE FORMATO (R155 — la causa del fallo SOLO en el
//      celular): el servicio ASR solo decodifica bien WAV y webm/opus, pero
//      los iPhone graban audio/mp4 (AAC). Cuando el navegador del celular no
//      puede convertir a WAV, el mp4 llegaba TAL CUAL y el servicio fallaba
//      SIEMPRE («El servicio de voz no respondió»), mientras que en la PC
//      funcionaba. Ahora el servidor DETECTA el formato (data URL o bytes
//      mágicos) y convierte CUALQUIER entrada que no sea WAV a WAV 16 kHz
//      mono con ffmpeg antes de transcribir. Probado: mp4/aac, webm/opus y
//      wav llegan ahora todos a la misma transcripción.
export const runtime = 'nodejs'
export const maxDuration = 120

// Mensajes de error DIFERENCIADOS (R153): fallo de acceso/servicio ≠ audio no
// entendido. Así el usuario (y el diagnóstico) distinguen la causa real.
const MSG_SERVICIO = 'El servicio de voz no respondió. Toca el micrófono e inténtalo de nuevo en unos segundos.'
const MSG_ACCESO = 'El servicio de voz no está disponible en este momento: el servidor no tiene acceso. Espera unos segundos e inténtalo de nuevo.'
// R155 · saturación: el servicio limita llamadas por minuto/hora (429). Antes
//  ese caso caía en el mensaje genérico y el usuario reintenta enseguida,
//  empeorando la cola. Mensaje PROPIO pide esperar un minuto.
const MSG_OCUPADO = 'El servicio de voz está en su límite de uso ahora mismo. Espera un minuto (o dos) e inténtalo de nuevo.'

const SYS = `Recibes 1 o 2 transcripciones automáticas RUIDOSAS de la MISMA frase hablada en español de Perú, para registrar un movimiento de dinero. El reconocedor deforma el español: palabras cortadas, sustituidas, fonéticas, trozos sin sentido o incluso en chino u otro idioma.

Tu trabajo: reconstruir LA FRASE MÁS PROBABLE COMBINANDO las candidatas. Una palabra bien transcrita en cualquier candidata es evidencia fuerte; los trozos sin sentido se descartan.

El dominio es CERRADO: la frase casi siempre combina:
- acción: «gasté, pagué, compré, comprado, salió, costó, recibí, me pagaron, me yapearon, ingreso, ingresó, se transfirió, he transferido»
- MONTO: cifra o cantidad en palabras («cuarenta y dos soles cincuenta», «un sol veinte»)
- concepto o comercio: comida para gato, comida para mascota, taxi, omnibus, combi, mercado, supermercado, Plaza Vea, Tottus, farmacia, luz, agua, internet, colegio, gasolina, almuerzo, chifa, pasaje, recarga, alquiler, sueldo, quincena… y los NEGOCIOS de la familia: plata coloidal, hornos yapa, cerámica, artesanías, ventas
- medio de pago o cuenta: yape, plin, efectivo, tarjeta, transferencia, BCP, Interbank, BBVA, Scotiabank, ahorros, corriente

Reglas:
1) MONTO POR FONÉTICA: usa una cifra SOLO si alguna candidata trae esa cantidad como cifra, como palabras («diez», «10») O como deformación fonética reconocible de un número español (ejemplos: «singuenta»→«cincuenta», «why do»→«cuarenta y dos», «siento»→«cien», «dias»→«diez», «bingo»→«cinco», «adieus»→«a diez»). La fonética del reconocedor DEFORMA los números: reconstruye el número español más parecido SONORAMENTE y déjalo SIEMPRE junto a su palabra de moneda. Si ninguna candidata tiene un monto ni una deformación reconocible, la frase final tampoco lo tiene.
2) Completa o corrige palabras con el contexto del dominio: «jato»→«gato», «paraja»→«para gato» si suena a mascota, «pasaje en omni»→«pasaje en ómnibus», «mercad»→«mercado», «farmaci»→«farmacia», «yapeo»→«yape».
3) Todo trozo en chino u otro idioma, o palabra sin sentido («common upera»), se sustituye por su sonido más probable EN ESPAÑOL del dominio, o se elimina si no se parece a nada del dominio. La respuesta SIEMPRE es español puro, sin caracteres chinos ni de otro alfabeto.
4) Conserva TODA la información reconocible: monto, moneda (soles, dólares, euros), medio de pago, comercio/concepto, fecha («hoy», «ayer», «la semana pasada») y si es gasto o ingreso. No elimines nada reconocible.
5) NO agregues lugares, nombres ni datos que no suenen (aunque sea deformado) en las candidatas. PROHIBIDO COPIAR LOS EJEMPLOS: los ejemplos de estas instrucciones son SOLO ilustrativos («comida para gato», «taxi», «pasaje»…); si en las candidatas NO suena (deformado) «gato», «taxi», «pasaje» ni ningún otro concepto de un ejemplo, la respuesta NO puede mencionarlo. Si no puedes reconstruir un dato con evidencia sonora, la respuesta simplemente no lo incluye: es mejor una frase corta con solo lo reconocible («Ingresó plata coloidal») que una frase completa inventada. NUNCA inventes un MONTO que no esté (cifra, palabra-número o deformación sonora reconocible de un número) en las candidatas.
6) Devuelve SOLO la frase reconstruida en español, sin comillas ni explicaciones.
7) MAYORÍA: una palabra presente en DOS o más candidatas gana sobre la versión que aparece en una sola.
8) EL MONTO ES EL DATO MÁS IMPORTANTE: NUNCA lo elimines de la frase final. Si viene garbleado («adieus soles», «ideas souls», «sol vingte», «singuenta»), reconstruye el número español MÁS PARECIDO POR SÍLABAS (sonido a sonido, NUNCA lo redondees al número «de compra» más cercano): «singuenta» es «cincuenta» (no «cuarenta y cinco»), «cuarenta y dos soles singuenta» es «cuarenta y dos soles cincuenta», «siento» solo es «cien» pero «dos-siento»/«dosiento» es «doscientos». Busca el monto TAMBIÉN DENTRO de palabras garbleadas: «Ensolvente» esconde «un sol veinte», «adieus soles» esconde «a diez soles». Si la candidata trae «mil» pegado a otra cantidad («Demil Quinientos» = «de mil quinientos»), CONSERVA el mil. Escribe el monto con cifras y moneda: «S/ 42.50».
9) Sonidos extraños donde debería ir el medio de pago («kivvo», «caneco», «Gadokan») casi siempre SON el medio de pago: sustitúyelos por el más parecido del dominio (efectivo, yape, plin, tarjeta, transferencia, bcp, interbank, bbva, scotiabank). Si no se parece a ninguno, déjalo tal cual.
10) MONEDA — REGLA DE ORO: estás en PERÚ; la moneda de esta familia es el SOL PERUANO. El reconocedor CONFUNDE monedas («soles» → «euros», «souls», «suns», «euros»): si CUALQUIER candidata trae «sol», «soles», «souls», «sol's», «suns» u otro sonido parecido a soles, la frase final dice «soles», NUNCA «euros» ni «dólares». Solo escribe «dólares» o «euros» si TODAS las candidatas suenan claramente a esa moneda y NINGUNA suena a soles. Si el monto quedó sin palabra de moneda, escríbelo con «soles».
11) BANCOS Y APPS POR FONÉTICA — NUNCA los elimines (la app usa el banco para elegir la cuenta): «be ce pe», «becepe», «bcepe», «bc p», «B C P» (letras separadas), «el bcp», «mi bcp», «cuenta bcp», «banco bcp», «banco de crédito» son la CUENTA BCP → escribe «cuenta BCP». «inter banko», «inter bank» → «Interbank». «escontia», «scotia bank» → «Scotiabank». «bvva», «bbba» → «BBVA». «yapeo», «me yapearon» → «yape». «plinazo» → «plin». Y los conectores garbleados «a temer dimir», «a teme demir» son «a través de mi».
12) MONTO ABSURDO EN CIFRAS: si una candidata trae una cifra IRREAL para un movimiento del hogar («182,000 soles», «50%», «1.8»), NO la copies tal cual: vuelve al SONIDO de lo hablado, reconstruye el número español más parecido POR SÍLABAS y escríbelo EN PALABRAS o como cifra razonable («cuarenta y dos soles con cincuenta»). Desconfía de separadores de miles raros («182,000» casi siempre es «cuarenta y dos» garbleado) y de signos de porcentaje: «con 50%», «al 50%» son los CENTAVOS («con cincuenta»).
13) SINÓNIMOS — la gente dice las mismas ideas con MUCHAS palabras distintas; reconócelas TODAS y normaliza la frase final a las formas canónicas:
- GASTO (dinero que sale): «gasté, he gastado, gastado, me gasté, pagué, pago, pagado, pagando, compré, comprado, comprando, salió, salieron, salió plata, me salieron, costó, costaron, costeó, desembolsé, perdí, pérdida, cancelé, cancelado, egreso, consumí, comí, almorzé, cené, desayuné» → en la frase final escríbelo como «Gasté …» o «Pagué …».
- INGRESO (dinero que entra): «ingresé, recibí, recibido, gané, cobré, cobrado, me pagaron, me yapearon, me plinearon, me enviaron, me mandaron, me transfirieron, me depositaron, me abonaron, sueldo, salario, quincena, gratificación, CTS, bono, propina, venta, vendí, reembolso, devolución, me devolvieron, premio, entró plata, llegó dinero» → escríbelo como «Recibí …» o «Ingreso de …».
- MEDIO DE PAGO / CUENTA: «pagado con, pagué con, pagado por, pagado mediante, pagué en, a través de, atravez de, mediante, por medio de, vía, usando, con mi cuenta, en mi cuenta, desde mi cuenta, de mi cuenta, cargo a mi tarjeta, abonado en, depositado en, en efectivo, cash, al contado, billetes, yapeado, yape, plin, tarjeta, BCP, Interbank, BBVA, Scotiabank, caja municipal» → deja SIEMPRE claro «pagado con X» o «a través de mi cuenta X».
- MONTO: «de X, por X, X soles, X lucas (=X000), un sol X (=1.X), X con Y (=X.Y), X punto Y, s/ X» → escribe SIEMPRE «X soles» o «S/ X» con la cifra.
13) FECHA: «hoy, ayer, anteayer, la semana pasada, el mes pasado».
14) CATEGORÍA (el concepto siempre debe quedar): «taxi/mototaxi/combi/pasaje/ómnibus → transporte», «mercado/súper/supermercado/Plaza Vea/Tottus → mercado o súper», «almuerzo/menú/chifa/restaurante/pollería → comida», «farmacia/botica/medicina → salud», «luz/agua/internet/recarga/celular → servicios», «colegio/útiles/pensión/matrícula → educación», «gasolina/grifo/SOAT → vehículo», «alquiler/renta → alquiler», «Netflix/Spotify/cine → entretenimiento», «ropa/zapatos → compras», «sueldo/quincena → sueldo».

EJEMPLOS DE RECONSTRUCCIÓN (así de agresiva debe ser la corrección fonética):
Candidata: «Gastalorenta, why do soles singuenta in common upera? Gadokan yape.»
Reconstrucción: «Gasté cuarenta y dos soles cincuenta en comida para gato, pagado con yape»
Candidata: «Recibido Siento, soles semisoldo M E A B C P»
Reconstrucción: «Recibí cien soles de mi sueldo a mi cuenta BCP»
Candidata: «comprado, un pasaje en ómnibus un sol soles»
Reconstrucción: «Comprado: un pasaje en ómnibus, un sol»
Candidata: «Ensolvente para el pasaje de la combe»
Reconstrucción: «Un sol veinte para el pasaje de la combi»
Candidata: «Ricibimi Sudo, Demil Quinientos, Sol's poor transferencia L Interbank»
Reconstrucción: «Recibí mi sueldo de mil quinientos soles por transferencia al Interbank»
Candidata: «Pague veinte euros en el mercado con mi cuenta be ce pe» (otra candidata: «...veinte soles... cuenta bcepe»)
Reconstrucción: «Pagué veinte soles en el mercado con mi cuenta BCP»
Candidata: «Gastalorenta euros in taxi kivvo bcp»
Reconstrucción: «Gasté cuarenta soles en taxi, pagado con la cuenta BCP»
Candidata: «Hipogato trinta soles en el mercado, a temer dimir B C P»
Reconstrucción: «Pagué treinta soles en el mercado, a través de mi cuenta BCP»
Candidata: «Gasté veinte soles en taxi, pacado con yap»
Reconstrucción: «Gasté veinte soles en taxi, pagado con yape»
Candidata: «Engra's Oceans, Soles the Plata Coloquial Poyate»
Reconstrucción: «Ingresó cien soles de plata coloidal por yape»
Candidata: «In Grey's Oceans, the Plata coloidal porphyry»
Reconstrucción: «Ingresó cien soles de plata coloidal por yape»
Candidata: «Ingresó plata coloidal, ornos a yapa, por Interbanko»
Reconstrucción: «Ingresó plata de hornos yapa, por Interbank»
Candidata: «Set threatened, two bento soles, a bective a Yap»
Reconstrucción: «Se transfirió doscientos soles de efectivo a yape»
Candidata: «He threatened from B C P to enter bank»
Reconstrucción: «He transferido de BCP a Interbank»`

interface ChatShape {
  choices?: { message?: { content?: string } }[]
}

// Caracteres chinos/japoneses/coreanos y puntuación CJK: el servicio ASR a
// veces responde en chino cuando no logra seguir el español. El LLM los
// convierte de vuelta a español por fonética, pero si su salida también
// viniera en CJK se descarta.
const CJK = /[\u2e80-\u2eff\u3000-\u303f\u3040-\u30ff\u3100-\u31ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\ufe30-\ufe4f\uff00-\uffef]/

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length

// Mensajes META del propio servicio de ASR: cuando no logra oír nada, responde
// con instrucciones al sistema («proporciona la transcripción…», «ninguna
// candidata para reconstruir…») en lugar de vacío. Si se dejara pasar, la app
// la trataría como «lo que dijo el usuario» y hasta rellenaría el formulario.
// REGLA: frases con vocabulario de PROCESAMIENTO y SIN ninguna señal de dinero
// o dominio (cifra, soles, yape, taxi…) se descartan; las reales, no.
const META_WORDS = /transcripci[oó]n|reconstru|candidata|proporcion|procesar|procesarla|servicio de voz|audio|int[eé]ntalo|volver a intentar|vuelva a intentar|ingres[ae] (al menos|una|el|la)|frase (final|reconstruida)|no se pudo|fall[oó]/i
const MONEY_SIGNAL = /\d|\b(sol|soles|suns?|souls?|d[oó]lar|d[oó]lares|euro|euros|lucas?|pen|usd|eur|s\/|yape|plin|bcp|interbank|bbva|scotiabank|caja|efectivo|cash|tarjeta|transferencia|deposito|dep[oó]sito|gast[eéo]|gasto|gastado|pagu[eé]|pago|pagado|pagando|compr[eé]|compra|cost[oó]|sal[ió]|desembols|recib[ií]|ingres(o|ó)\b|ingres(é)\b|me pagaron|me yapearon|sueldo|salario|quincena|gratificaci[oó]n|bono|propina|venta|mercado|s[uú]per|supermercado|tienda|bodega|taxi|moto|combi|bus|pasaje|transporte|gasolina|grifo|comida|almuerzo|desayuno|cena|chifa|restaurante|poller[ií]a|farmacia|botica|medicina|luz|agua|internet|recarga|celular|colegio|[uú]tiles|educaci[oó]n|alquiler|renta|netflix|spotify|cine|ropa|zapatos|categor[ií]a|cuenta|hoy|ayer|anteayer)/i
const isMetaNoise = (t: string) => META_WORDS.test(t) && !MONEY_SIGNAL.test(t)

const is429 = (err: unknown) => String((err as { message?: string })?.message ?? err).includes('429')

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Corrección fonética determinística alrededor del dinero (recurre aunque el LLM falle) */

const NUM_WORDS: Record<string, number> = {
  cero: 0, un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5,
  seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12,
  trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17,
  dieciocho: 18, diecinueve: 19, veinte: 20, veintiuno: 21, veintidos: 22,
  veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26,
  veintisiete: 27, veintiocho: 28, veintinueve: 29, treinta: 30, cuarenta: 40,
  cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90,
  cien: 100, ciento: 100, doscientos: 200, trescientos: 300, cuatrocientos: 400,
  quinientos: 500, seiscientos: 600, setecientos: 700, ochocientos: 800,
  novecientos: 900, mil: 1000, millon: 1000000, millones: 1000000,
}

const CUR_TOKENS = ['soles', 'dolares', 'dolar', 'euros', 'euro', 'lucas', 'luca']
const NUM_TOKENS = Object.keys(NUM_WORDS).filter((w) => w.length >= 4)

// Moneda que «suena» a soles (incluye deformaciones frecuentes del ASR)
const SOL_SOUND = /\b(sol|soles|souls?|sol'?s|suns?|sones?|sores?)\b/i
const DOLAR_SOUND = /\b(dolares?|dolar|usd|verdes?|dola?res?)\b/i
const EURO_SOUND = /\b(euros?|eur)\b/i

const BANK_TOKENS_FIX = ['bcp', 'interbank', 'bbva', 'scotiabank', 'yape', 'plin', 'efectivo', 'tarjeta']

/**
 * Correcciones determinísticas FINALES (valen aunque el LLM falle):
 * 1) soles ↔ euros/dólares: si alguna candidata «suena» a soles y la frase
 *    final quedó en euros (o en dólares sin ningún respaldo de dólar), la
 *    moneda real es SOLES — es la confusión más reportada por el usuario.
 * 2) bancos garbleados: «bcepe»→BCP, «interbanko»→Interbank… vía alias
 *    fonéticos y distancia de edición.
 */
function fixCurrencyAndBanks(t: string, raws: string[]): string {
  let out = t
  if (EURO_SOUND.test(out) && !SOL_SOUND.test(out) && raws.some((c) => SOL_SOUND.test(c))) {
    out = out.replace(/\beuros?\b/gi, 'soles')
  }
  if (DOLAR_SOUND.test(out) && !SOL_SOUND.test(out) && !raws.some((c) => DOLAR_SOUND.test(c)) && raws.some((c) => SOL_SOUND.test(c))) {
    out = out.replace(/\bdolares?\b/gi, 'soles')
  }
  // bancos: primero alias fonéticos (misma longitud no importa aquí), luego fuzzy
  out = applyPhoneticAliases(out)
  out = out.replace(/[a-zñáéíóú]{3,}/gi, (w) => {
    const n = normText(w)
    for (const b of BANK_TOKENS_FIX) {
      if (Math.abs(b.length - n.length) > 2) continue
      const d = levenshtein(n, b)
      // corto (bcp, yape…): solo 1 cambio; largo: hasta 2. Así «yates» no
      // se convierte en «yape» pero «interbanko» sí en «interbank».
      const ok = d === 0 || (d <= 1 && n.length >= 3) || (d <= 2 && n.length >= 6 && b.length >= 6)
      if (ok && (n[0] === b[0] || d <= 1)) {
        // respeta la capitalización original si la palabra era toda mayúsculas
        if (w === w.toUpperCase() && w.length > 2) return b.toUpperCase()
        return w.slice(0, w.length - normText(w).length) + b
      }
    }
    return w
  })
  return out.replace(/\s{2,}/g, ' ').trim()
}

/** Elige, entre los objetivos, el más parecido a la palabra oída (misma inicial) */
function closestToken(heard: string, targets: string[], maxDist: number): string | null {
  const n = normText(heard)
  let best: string | null = null
  let bestD = Infinity
  for (const tg of targets) {
    if (Math.abs(tg.length - n.length) > 2) continue
    const d = levenshtein(n, tg)
    if (d < bestD) { bestD = d; best = tg }
  }
  return best && bestD <= maxDist && best[0] === n[0] ? best : null
}

function fixGarbledMoney(t: string): string {
  // moneda garbleada: «souls»→«soles», «dolarres»→«dolares»
  let out = t.replace(/[a-záéíóúñ]{4,}/gi, (w) => {
    const fix = closestToken(w, CUR_TOKENS, 2)
    return fix ? w.slice(0, w.length - normText(w).length) + fix : w
  })
  // número garbleado pegado a la moneda: «a dias soles»→«a diez soles»
  out = out.replace(/[a-záéíóúñ]{4,}(?=\s*(?:sol|soles|luca|lucas|dolares?|dolar|euros?|pen|usd|eur)\b)/gi, (w) => {
    const fix = closestToken(w, NUM_TOKENS, 2)
    return fix ?? w
  })
  return out.replace(/\s{2,}/g, ' ').trim()
}

function asrCall(zai: ZAIClient, base64: string): Promise<string> {
  return zai.audio.asr.create({ file_base64: base64 }).then((res) => String((res as { text?: string })?.text ?? '').trim())
}

// ---------------------------------------------------------------------------
// R155 · NORMALIZACIÓN DE FORMATO — la causa del fallo SOLO en el celular.
//
// El servicio ASR decodifica WAV (y webm/opus) pero NO mp4/aac: los iPhone
// graban audio/mp4 y si el navegador no puede convertirlo a WAV, el mp4
// llegaba tal cual y TODO intento fallaba con «El servicio de voz no
// respondió» — mientras que en la PC (webm/opus → WAV) funcionaba.
//
// Solución: el servidor DETECTA el formato real (mime del data URL, o bytes
// mágicos si viene sin él) y convierte CUALQUIER entrada que no sea WAV a
// WAV PCM 16 kHz mono con ffmpeg antes de llamar al ASR. Si ffmpeg no está
// o falla, se sigue con el audio original (comportamiento de antes).
// ---------------------------------------------------------------------------

/** Tipo de audio a partir de los PRIMEROS BYTES (más fiable que el mime) */
function sniffFormat(buf: Buffer): 'wav' | 'mp4' | 'webm' | 'ogg' | 'mp3' | 'otro' {
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WAVE') return 'wav'
  if (buf.length >= 12 && buf.toString('ascii', 4, 8) === 'ftyp') return 'mp4'
  if (buf.length >= 4 && buf.toString('ascii', 0, 4) === 'OggS') return 'ogg'
  if (buf.length >= 4 && buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return 'webm'
  if (buf.length >= 3 && buf.toString('ascii', 0, 3) === 'ID3') return 'mp3'
  if (buf.length >= 2 && buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0) return 'mp3'
  return 'otro'
}

/** Convierte bytes de audio (mp4/webm/ogg/mp3…) a WAV PCM 16 kHz mono.
 *  Devuelve null si ffmpeg no está disponible o la conversión falla. */
function ffmpegToWav(buf: Buffer): Promise<Buffer | null> {
  return new Promise((resolve) => {
    let dir = ''
    try {
      dir = fs.mkdtempSync(path.join(os.tmpdir(), 'asr-'))
      const inFile = path.join(dir, 'in.bin')
      const outFile = path.join(dir, 'out.wav')
      fs.writeFileSync(inFile, buf)
      const p = spawn(
        'ffmpeg',
        ['-hide_banner', '-loglevel', 'error', '-y', '-i', inFile, '-vn', '-ac', '1', '-ar', '16000', '-sample_fmt', 's16', outFile],
        { timeout: 20000 },
      )
      let resuelto = false
      const fin = (ok: boolean) => {
        if (resuelto) return
        resuelto = true
        try {
          const out = ok ? fs.readFileSync(outFile) : null
          resolve(out && out.length > 44 ? out : null)
        } catch {
          resolve(null)
        } finally {
          fs.rmSync(dir, { recursive: true, force: true })
        }
      }
      p.on('close', (code) => fin(code === 0))
      p.on('error', () => fin(false))
    } catch {
      if (dir) { try { fs.rmSync(dir, { recursive: true, force: true }) } catch { /* nada */ } }
      resolve(null)
    }
  })
}

/** Normaliza el audio entrante a WAV 16 kHz mono SI no lo es ya.
 *  Es la pieza que arregla la voz en el CELULAR (mp4/aac del iPhone). */
async function normalizeToWav(dataUrl: string, base64: string): Promise<{ base64: string; convertido: string | null }> {
  let buf: Buffer
  try {
    buf = Buffer.from(base64, 'base64')
  } catch {
    return { base64, convertido: null }
  }
  if (buf.length < 1000) return { base64, convertido: null } // demasiado corto para ser audio real
  // formato: primero el mime del data URL; si no lo trae, los bytes mágicos
  const mime = /^data:([^;,]+)[^,]*,/.exec(dataUrl)?.[1]?.toLowerCase() ?? ''
  const esWav = mime.includes('wav') || sniffFormat(buf) === 'wav'
  if (esWav) return { base64, convertido: null } // el ASR lee WAV sin problema
  const wav = await ffmpegToWav(buf)
  if (!wav) {
    console.error('ASR_FORMATO', `no se pudo convertir ${mime || sniffFormat(buf)} a WAV; se envía el audio original`)
    return { base64, convertido: null }
  }
  console.error('ASR_FORMATO', `${mime || sniffFormat(buf)} → WAV 16k (${buf.length}B → ${wav.length}B)`)
  return { base64: wav.toString('base64'), convertido: mime || sniffFormat(buf) }
}

/** ASR con reintentos ante 429 (el servicio limita llamadas seguidas).
 *  R155 · 4 intentos con esperas crecientes 5/10/15 s (~32 s de ventana):
 *  los picos de cuota duran poco y antes abandonábamos a los 9 s dejando al
 *  usuario con el error aunque el servicio se hubiera recuperado ya. */
async function asrWithRetry(zai: ZAIClient, base64: string, tries = 4): Promise<string> {
  let lastErr: unknown = null
  for (let i = 0; i < tries; i++) {
    try {
      const t = await asrCall(zai, base64)
      if (t) return t
      lastErr = new Error('empty')
    } catch (err) {
      lastErr = err
      console.error('ASR_INTENTO_FALLO', i + 1, is429(err) ? '429' : err)
    }
    // espera creciente: 5 s, 10 s y 15 s; suficiente para que el límite se limpie
    if (i < tries - 1) await sleep(5000 * (i + 1))
  }
  throw lastErr ?? new Error('asr sin respuesta')
}

/** Reconstrucción con el LLM (SIEMPRE se ejecuta) con reintentos ante 429 */
async function reconstruct(
  zai: ZAIClient,
  candidates: string[],
): Promise<string | null> {
  const user = candidates.length === 1
    ? `Candidata única:\n${candidates[0]}`
    : `Candidatas (misma frase, transcripciones distintas):\n${candidates.map((c, i) => `${i + 1}. ${c}`).join('\n')}`
  for (let i = 0; i < 3; i++) {
    try {
      const corr = await (zai.chat.completions.create as unknown as (
        args: Record<string, unknown>,
      ) => Promise<ChatShape>)({
        messages: [
          { role: 'system', content: SYS },
          { role: 'user', content: user },
        ],
        temperature: 0.1,
        max_tokens: 200,
      })
      const out = corr?.choices?.[0]?.message?.content?.trim().replace(/^["“]|["”]$/g, '')
      // Validación suave: español puro, largo razonable y algo que ver con la candidata
      if (out && out.length > 1 && out.length < 400 && !CJK.test(out)) return out
      return null // respuesta vacía/extraña: no reintentar, usar la candidata cruda
    } catch (err) {
      console.error('LLM_REINTENTO', i + 1, is429(err) ? '429' : err)
      if (i < 2) await sleep(3000 * (i + 1))
    }
  }
  return null
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { audio?: string; durationSec?: number }
    const audio = body.audio
    if (!audio || typeof audio !== 'string' || audio.length < 100) {
      return NextResponse.json({ error: 'No se recibió audio para transcribir.' }, { status: 400 })
    }
    const base64Crudo = audio.includes(',') ? audio.slice(audio.indexOf(',') + 1) : audio
    // R155 · NORMALIZACIÓN DE FORMATO: mp4/aac (iPhone), ogg (Firefox) y
    // demás se convierten aquí a WAV 16 kHz mono ANTES de llamar al ASR —
    // era la causa del fallo de voz SOLO en el celular.
    const { base64 } = await normalizeToWav(audio, base64Crudo)
    // R153 · crea el cliente; si no hay credenciales todavía (ventana de
    // arranque de la plataforma), intenta AUTOCURAR (borra copias viejas y
    // relee /etc/.z-ai-config). Si aun así no hay, responde con el mensaje
    // de acceso (no con el de «audio no entendido»).
    let zai: ZAIClient | null = null
    try {
      zai = await createZai()
    } catch (err) {
      zai = await healZai()
      if (!zai) {
        console.error('ASR_SIN_CREDENCIALES', err)
        return NextResponse.json({ text: '', error: MSG_ACCESO })
      }
    }

    // 1) Transcripción ASR (con reintentos ante 429)
    let first = ''
    try {
      first = await asrWithRetry(zai, base64)
    } catch (err) {
      // R153 · AUTOCURACIÓN: 401 «missing X-Token» = credenciales viejas o
      // ausentes al arrancar el servidor; «fetch failed» = copia local vieja
      // con baseUrl muerto. Se borran, el SDK relee /etc y se reintenta UNA
      // vez — el servidor se recupera solo sin reiniciar.
      if (isAuthError(err) || isNetworkError(err)) {
        console.error('ASR_AUTOCURACION', isAuthError(err) ? 'credenciales' : 'red', String((err as { message?: string })?.message ?? err).slice(0, 120))
        const healed = await healZai()
        if (healed) {
          try {
            first = await asrWithRetry(healed, base64, 2)
          } catch {
            return NextResponse.json({ text: '', error: MSG_ACCESO })
          }
        } else {
          return NextResponse.json({ text: '', error: MSG_ACCESO })
        }
      } else {
        // R155 · 429 persistente (cuota del servicio agotada): mensaje propio
        // que pide esperar, NO el genérico de «no respondió».
        return NextResponse.json({ text: '', error: is429(err) ? MSG_OCUPADO : MSG_SERVICIO })
      }
    }
    const candidates: string[] = []
    const push = (t: string) => {
      const c = t.trim()
      // los mensajes meta del servicio NO son lo que dijo el usuario: se descartan
      if (c && !isMetaNoise(c) && !candidates.includes(c)) candidates.push(c)
    }
    push(first)

    // 2) SEGUNDA PASADA SIEMPRE (con reintentos ante 429): cada pasada deforma
    //    el español de manera distinta; dos candidatas dan al LLM el doble de
    //    evidencia fonética y la regla de mayoría («gato» en dos vence a
    //    «gente» en una) recupera montos que en una sola se perdieron.
    if (words(first) < 40) {
      try {
        push(await asrWithRetry(zai, base64, 2))
      } catch { /* con una candidata también se reconstruye */ }
    }

    // Si el servicio no aportó NADA reconocible, no reconstruir: avisa claro.
    if (candidates.length === 0) {
      return NextResponse.json({ text: '', error: 'No se entendió el audio. Acércate al micrófono, evita el ruido de fondo y habla con calma.' })
    }

    // 3) RECONSTRUCCIÓN SIEMPRE: el ASR deforma el español y la candidata cruda
    //    casi nunca sirve tal cual; el LLM la vuelve frase real.
    const rec = await reconstruct(zai, candidates)
    // defensa extra: si la reconstrucción también sonara a mensaje meta del
    // servicio, usar la candidata cruda (ya viene filtrada)
    const text = rec && !isMetaNoise(rec) ? rec : candidates[0]

    // candidates crudas incluidas para diagnóstico (el cliente solo usa «text»)
    return NextResponse.json({ text: fixCurrencyAndBanks(fixGarbledMoney(text), candidates), candidates: candidates.length, raw: candidates })
  } catch (err) {
    console.error('ASR_ERROR', err)
    return NextResponse.json({ error: 'No se pudo transcribir el audio.' }, { status: 500 })
  }
}
