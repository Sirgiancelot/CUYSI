// ¿Puede el LLM reconstruir la frase original desde transcripciones ASR basura?
// Usa el mismo prompt del route /api/asr contra candidatas reales de la prueba e2e.
import ZAI from 'z-ai-web-dev-sdk'

const SYS = `Recibes 1 o 2 transcripciones automáticas RUIDOSAS de la MISMA frase hablada en español de Perú, para registrar un movimiento de dinero. El reconocedor deforma el español: palabras cortadas, sustituidas, fonéticas o trozos en chino u otro idioma.

Tu trabajo: reconstruir LA FRASE MÁS PROBABLE COMBINANDO las candidatas. Una palabra bien transcrita en cualquier candidata es evidencia fuerte; los trozos sin sentido se descartan.

El dominio es CERRADO: la frase casi siempre combina:
- acción: «gasté, pagué, compré, comprado, salió, costó, recibí, me pagaron, me yapearon, ingreso»
- MONTO: cifra o cantidad en palabras («cuarenta y dos soles cincuenta», «un sol veinte»)
- concepto o comercio: comida para gato, comida para mascota, taxi, omnibus, combi, mercado, supermercado, Plaza Vea, Tottus, farmacia, luz, agua, internet, colegio, gasolina, almuerzo, chifa, pasaje, recarga, alquiler…
- medio de pago: yape, plin, efectivo, tarjeta, transferencia, BCP, Interbank, BBVA, Scotiabank

Reglas:
1) MONTO SOLO DESDE LAS CANDIDATAS: usa una cifra SOLO si alguna candidata trae esa cantidad como cifra o como palabras («diez», «10») O como deformación fonética reconocible de un número español (ejemplos: «singuenta»→«cincuenta», «why do»→«cuarenta y dos», «siento»→«cien» o «doscientos» según el resto, «dias»→«diez», «bingo»→«cinco»). La fonética del reconocedor DEFORMA los números: reconstruye el número español más parecido SONORAMENTE. Si ninguna candidata tiene un monto ni una deformación reconocible, la frase final tampoco lo tiene. NUNCA inventes un número sin base fonética.
2) Completa o corrige palabras con el contexto del dominio: «jato»→«gato», «paraja»→«para gato», «pasaje en omni»→«pasaje en ómnibus», «mercad»→«mercado», «farmaci»→«farmacia», «yapeo»→«yape».
3) Todo trozo en chino u otro idioma, o palabra sin sentido («common upera», «Gadokan»), se sustituye por su sonido más probable EN ESPAÑOL del dominio, o se elimina si no se parece a nada del dominio. La respuesta SIEMPRE es español puro.
4) Conserva TODA la información reconocible: monto, moneda, medio de pago, comercio/concepto, fecha («hoy», «ayer») y si es gasto o ingreso.
5) NO agregues lugares, nombres ni datos que no suenen (aunque sea deformado) en las candidatas.
6) Devuelve SOLO la frase reconstruida en español, sin comillas ni explicaciones.
7) MAYORÍA: una palabra presente en DOS o más candidatas gana sobre la versión que aparece en una sola.
8) EL MONTO ES EL DATO MÁS IMPORTANTE: NUNCA lo elimines. Si viene garbleado («adieus soles», «ideas souls», «sol vingte», «singuenta»), reconstruye el número español más cercano por sonido y déjalo SIEMPRE junto a su palabra de moneda.
9) Sonidos extraños donde debería ir el medio de pago («kivvo», «caneco», «Gadokan») casi siempre SON el medio de pago: sustitúyelos por el más parecido del dominio (efectivo, yape, plin, tarjeta, transferencia, bcp, interbank, bbva, scotiabank). Si no se parece a ninguno, déjalo tal cual.

EJEMPLOS DE RECONSTRUCCIÓN (así de agresiva debe ser la corrección fonética):
- «Gastalorenta, why do soles singuenta in common upera? Gadokan yape.» → «Gasté cuarenta y dos soles cincuenta en comida para gato, pagado con yape»
- «Recibido Siento, soles semisoldo M E A B C P» → «Recibí cien soles de mi sueldo a mi cuenta BCP»
- «comprado, un pasaje en ómnibus un sol soles» → «Comprado: un pasaje en ómnibus, un sol. Pagado en soles» (o mejor: conserva lo reconocible sin inventar medios de pago)`

interface ChatShape {
  choices?: { message?: { content?: string } }[]
}

const CASES: { frase: string; cands: string[] }[] = [
  { frase: 'Gasté cuarenta y dos soles cincuenta en comida para gato pagado con yape', cands: ['Gastalorenta, why do soles singuenta in common upera? Gadokan yape.'] },
  { frase: 'Recibí doscientos soles de mi sueldo a mi cuenta BCP', cands: ['Recibido Siento, Sol Semisoldo M E A B C P'] },
  { frase: 'He comprado un pasaje en ómnibus que costó cinco soles en efectivo', cands: ['comprado, un pasaje en ómnibus un sol soles.'] },
]

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function main() {
  const zai = await ZAI.create()
  for (const c of CASES) {
    try {
      const res = await (zai.chat.completions.create as unknown as (a: Record<string, unknown>) => Promise<ChatShape>)({
        messages: [
          { role: 'system', content: SYS },
          { role: 'user', content: `Candidata única:\n${c.cands[0]}` },
        ],
        temperature: 0.1,
        max_tokens: 200,
      })
      const out = res.choices?.[0]?.message?.content?.trim()
      console.log(`\nFRASE REAL: ${c.frase}\nASR BRUTO:  ${c.cands[0]}\nLLM:        ${out}`)
    } catch (e) {
      console.log(`LLM ERROR: ${String(e).slice(0, 120)}`)
    }
    await sleep(15000)
  }
}
void main()
