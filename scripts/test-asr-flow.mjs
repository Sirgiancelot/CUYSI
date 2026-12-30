// Prueba del pipeline de voz: genera WAV (tono/TTS) y llama a /api/asr local.
// 1) Tono puro: el ASR no debe transcribir nada y la ruta NO debe caer.
// 2) TTS -> ASR: valida que audio real pasa por la doble pasada + reconstrucción.
const BASE = 'http://localhost:3000'

function toneWav(seconds = 1.5, freq = 440, rate = 16000) {
  const n = Math.floor(seconds * rate)
  const buf = Buffer.alloc(44 + n * 2)
  buf.write('RIFF', 0)
  buf.writeUInt32LE(36 + n * 2, 4)
  buf.write('WAVE', 8)
  buf.write('fmt ', 12)
  buf.writeUInt32LE(16, 16)
  buf.writeUInt16LE(1, 20)
  buf.writeUInt16LE(1, 22)
  buf.writeUInt32LE(rate, 24)
  buf.writeUInt32LE(rate * 2, 28)
  buf.writeUInt16LE(2, 32)
  buf.writeUInt16LE(16, 34)
  buf.write('data', 36)
  buf.writeUInt32LE(n * 2, 40)
  for (let i = 0; i < n; i++) {
    const s = Math.sin((2 * Math.PI * freq * i) / rate) * 0.5
    buf.writeInt16LE(Math.round(s * 32767), 44 + i * 2)
  }
  return buf
}

async function callAsr(buf, label, durationSec) {
  const res = await fetch(`${BASE}/api/asr`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ audio: 'data:audio/wav;base64,' + buf.toString('base64'), durationSec }),
  })
  const json = await res.json()
  console.log(`[${label}] status=${res.status} ->`, JSON.stringify(json).slice(0, 220))
}

async function main() {
  await callAsr(toneWav(2), 'TONO 2s', 2)

  // TTS -> ASR (ronda completa; la voz del TTS puede no ser española nativa,
  // esto solo valida que el audio atraviesa ASR + reconstrucción)
  try {
    const ZAI = (await import('z-ai-web-dev-sdk')).default
    const zai = await ZAI.create()
    const tts = await zai.audio.tts.create({ input: 'Gasto de veinte soles en taxi por yape', voice: 'tongtong' })
    const audioB64 = tts?.audio ?? tts?.data ?? tts?.audio_base64 ?? null
    console.log('[TTS] claves:', Object.keys(tts ?? {}))
    if (audioB64 && typeof audioB64 === 'string') {
      const buf = Buffer.from(audioB64.includes(',') ? audioB64.slice(audioB64.indexOf(',') + 1) : audioB64, 'base64')
      console.log('[TTS] bytes:', buf.length)
      await callAsr(buf, 'TTS->ASR', Math.round(buf.length / 32000))
    }
  } catch (e) {
    console.log('[TTS] no disponible:', e?.message ?? e)
  }
}
main().catch((e) => { console.error('FAIL', e); process.exit(1) })
