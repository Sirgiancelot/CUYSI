// Prueba cruda del ASR sin la corrección LLM (para comparar calidad)
import ZAI from 'z-ai-web-dev-sdk'
import { readFileSync } from 'fs'

async function main() {
  const file = process.argv[2] ?? '/tmp/voz_prueba.webm'
  const b64 = readFileSync(file).toString('base64')
  const zai = await ZAI.create()
  const res = await zai.audio.asr.create({ file_base64: b64 })
  console.log('RAW:', JSON.stringify(res))
}
main().catch((e) => { console.error('FAIL:', e?.message ?? e); process.exit(1) })
