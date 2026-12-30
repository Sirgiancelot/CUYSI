// Llama DIRECTO al servicio ASR (sin pasar por /api/asr) para ver el ERROR
// crudo: ¿429 de cuota? ¿otra cosa? Usa el mp4 y el wav de gasto.
import fs from 'node:fs'
import ZAI from 'z-ai-web-dev-sdk'

const OUT = '/tmp/asr-test'

async function intenta(file, label) {
  const zai = await ZAI.create()
  const b64 = fs.readFileSync(file).toString('base64')
  try {
    const res = await zai.audio.asr.create({ file_base64: b64 })
    console.log(`OK   ${label}: "${String(res?.text ?? '').slice(0, 80)}"`)
  } catch (e) {
    console.log(`ERR  ${label}: ${String(e).slice(0, 300)}`)
  }
}

await intenta(`${OUT}/gasto_16k.wav`, 'wav16')
await new Promise((r) => setTimeout(r, 8000))
await intenta(`${OUT}/gasto.mp4`, 'mp4')
