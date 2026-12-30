import ZAI from 'z-ai-web-dev-sdk'
import fs from 'fs'
const wav = fs.readFileSync('/tmp/test-audio.wav')
const b64 = wav.toString('base64')
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
// frase: «Gasté cuarenta y dos soles cincuenta en comida para gato pagado con yape»
const MODELS = ['glm-asr', 'glm-4-asr', 'caas-audio-asr']
async function main() {
  const zai = await ZAI.create()
  for (const m of MODELS) {
    try {
      const res = await zai.audio.asr.create({ file_base64: b64, model: m } as never)
      console.log(`asr[${m}]:`, String((res as { text?: string }).text ?? JSON.stringify(res)).slice(0, 160))
    } catch (e) {
      console.log(`asr[${m}]: ERROR ${String(e).slice(0, 90).replace(/\n/g, ' ')}`)
    }
    await sleep(30000)
  }
}
void main()
