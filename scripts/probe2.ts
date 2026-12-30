import ZAI from 'z-ai-web-dev-sdk'
import fs from 'fs'
const wav = fs.readFileSync('/tmp/test-audio.wav')
const b64 = wav.toString('base64')
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function main() {
  const zai = await ZAI.create()
  // 1) default model (con pausa)
  try {
    const res = await zai.audio.asr.create({ file_base64: b64 } as never)
    console.log('asr[default]:', String((res as { text?: string }).text ?? JSON.stringify(res)).slice(0, 150))
  } catch (e) { console.log('asr[default] ERROR:', String(e).slice(0, 120)) }
  await sleep(8000)
  // 2) vision multimodal con audio
  try {
    const res = await zai.chat.completions.createVision({
      model: 'glm-4.6v',
      messages: [{ role: 'user', content: [
        { type: 'text', text: 'Transcribe exactamente el contenido hablado de este audio en español. Devuelve solo la transcripción.' },
        { type: 'file_url', file_url: { url: `data:audio/wav;base64,${b64}` } },
      ] }],
    } as never)
    console.log('vision[glm-4.6v]:', JSON.stringify(res).slice(0, 400))
  } catch (e) { console.log('vision ERROR:', String(e).slice(0, 200)) }
}
void main()
