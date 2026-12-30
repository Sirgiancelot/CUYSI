// Prueba E2E de voz en español: TTS -> ASR crudo -> /api/asr completo.
// Mide latencia de cada etapa y detecta caracteres CJK (chino) en la salida.
const BASE = 'http://localhost:3000'

const FRASES = [
  'He comprado comida para gato a 10 soles y lo pagué con efectivo.',
  'Gasté cuarenta y dos soles cincuenta en taxi por Yape.',
  'Ayer pagué la recarga móvil de quince soles con Plin.',
]

const isCjk = (s) => /[\u4e00-\u9fff\u3400-\u4dbf]/.test(s)

async function timed(label, fn) {
  const t0 = Date.now()
  const out = await fn()
  console.log(`  [tiempo ${label}: ${((Date.now() - t0) / 1000).toFixed(2)}s]`)
  return out
}

async function main() {
  const ZAI = (await import('z-ai-web-dev-sdk')).default
  const zai = await ZAI.create()

  for (const frase of FRASES) {
    console.log('\n=== FRASE:', frase)
    let audioB64 = null
    try {
      const tts = await timed('TTS', () => zai.audio.tts.create({ input: frase, voice: 'tongtong' }))
      audioB64 = tts?.audio ?? tts?.data ?? tts?.audio_base64 ?? null
      if (audioB64 && audioB64.includes(',')) audioB64 = audioB64.slice(audioB64.indexOf(',') + 1)
      console.log('  [TTS bytes:', audioB64 ? Buffer.from(audioB64, 'base64').length : 'NO AUDIO', ']')
    } catch (e) {
      console.log('  [TTS falló:', e?.message ?? e, ']')
      continue
    }
    if (!audioB64) continue

    // 1) ASR crudo (sin corrección LLM)
    try {
      const raw = await timed('ASR crudo', () => zai.audio.asr.create({ file_base64: audioB64 }))
      const txt = (raw?.text ?? '').trim()
      console.log('  RAW:', JSON.stringify(txt))
      if (isCjk(txt)) console.log('  >>> CONTIENE CARACTERES CHINOS <<<')
    } catch (e) {
      console.log('  RAW falló:', e?.message ?? e)
    }

    // 2) Ruta completa /api/asr (con reintento + reconstrucción LLM)
    try {
      const res = await timed('/api/asr', () =>
        fetch(`${BASE}/api/asr`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ audio: 'data:audio/mpeg;base64,' + audioB64, durationSec: 5 }),
        }))
      const json = await res.json()
      console.log('  ROUTE:', JSON.stringify(json).slice(0, 400))
      if (json.text && isCjk(json.text)) console.log('  >>> RUTA CON CHINOS <<<')
    } catch (e) {
      console.log('  ROUTE falló:', e?.message ?? e)
    }
  }
}
main().catch((e) => { console.error('FAIL', e); process.exit(1) })
