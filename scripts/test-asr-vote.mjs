// Experimento: votación multi-candidato ASR + combinación LLM.
// Genera N transcripciones en paralelo del mismo audio y pide al LLM
// reconstruir la frase más probable combinándolas.
import ZAI from 'z-ai-web-dev-sdk'
import { readFileSync } from 'fs'

const CJK = /[\u4e00-\u9fff\u3400-\u4dbf]/

const SYS = `Recibes varias transcripciones automáticas RUIDOSAS de la MISMA frase hablada en español de Perú, para registrar un movimiento de dinero. El reconocedor deforma el español: palabras cortadas, fonéticas, trozos en chino u sin sentido.

Tu trabajo: reconstruir LA FRASE MÁS PROBABLE combinando las candidatas (una palabra bien transcrita en cualquier candidata es evidencia fuerte).

El dominio es CERRADO, la frase combina:
- acción: gasté, pagué, compré, salió, costó, recibí, me pagaron, me yapearon
- MONTO: cifra («42.50») o palabras («cuarenta y dos soles cincuenta», «un sol veinte», «diez soles»)
- concepto: comida para gato, taxi, omnibus, mercado, farmacia, luz, recarga, colegio…
- medio de pago: yape, plin, efectivo, tarjeta, transferencia, BCP, Interbank

Reglas:
1) NUNCA inventes montos: usa un número SOLO si alguna candidata lo trae (como cifra o palabra-número). Fonética de números mal oídos: «ni es solo» ≈ «a diez soles» solo si otra candidata apoya «diez» o «10»; «vint»=20, «trenta»=30, «cuarenti»=40, «cincu»=50, «saisi»=60, «dosh»=2, «trez»=3. «un sol veinte»=1.20, «cinco soles con treinta»=5.30.
2) Completa palabras cortadas con contexto: «jato»→«gato», «paraja»→«para gato» si alguna candidata menciona «gato»/«mascota».
3) Fragmentos en chino u otro idioma: sustitúyelos por su sonido más probable EN ESPAÑOL del dominio. La salida SIEMPRE es español puro.
4) Conserva toda la info: monto, moneda, medio de pago, concepto, fecha (hoy/ayer) y si es gasto o ingreso.
5) Devuelve SOLO la frase, sin comillas ni explicaciones.`

async function main() {
  const file = process.argv[2] ?? '/tmp/frase1_16k.wav'
  const b64 = readFileSync(file).toString('base64')
  const zai = await ZAI.create()

  const t0 = Date.now()
  const N = 3
  const results = await Promise.allSettled(
    Array.from({ length: N }, () => zai.audio.asr.create({ file_base64: b64 })),
  )
  const cands = results
    .map((r) => (r.status === 'fulfilled' ? (r.value?.text ?? '').trim() : ''))
    .filter(Boolean)
  console.log(`ASR paralelo x${N}: ${((Date.now() - t0) / 1000).toFixed(2)}s`)
  cands.forEach((c, i) => console.log(`  cand${i + 1}:`, JSON.stringify(c)))

  const valid = cands.filter((c) => !CJK.test(c))
  console.log('válidas (sin chino):', valid.length)

  const t1 = Date.now()
  const corr = await zai.chat.completions.create({
    messages: [
      { role: 'system', content: SYS },
      { role: 'user', content: 'Candidatas:\n' + valid.map((c, i) => `${i + 1}. ${c}`).join('\n') },
    ],
    temperature: 0.1,
    max_tokens: 200,
  })
  console.log(`LLM combinación: ${((Date.now() - t1) / 1000).toFixed(2)}s`)
  console.log('FINAL:', JSON.stringify(corr?.choices?.[0]?.message?.content?.trim()))
}
main().catch((e) => { console.error('FAIL:', e?.message ?? e); process.exit(1) })
