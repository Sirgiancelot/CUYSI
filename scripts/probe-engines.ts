// Sonda: ¿qué motor del SDK transcribe mejor el español?
// 1) /audio/asr con distintos parámetros model
// 2) chat.completions.createVision con el audio como file_url (multimodal)
import ZAI from 'z-ai-web-dev-sdk'
import fs from 'fs'

const wav = fs.readFileSync('/tmp/test-audio.wav')
const b64 = wav.toString('base64')
// frase original: «Gasté cuarenta y dos soles cincuenta en comida para gato pagado con yape»

async function tryModel(zai: Awaited<ReturnType<typeof ZAI.create>>, model: string | undefined) {
  const label = model ?? '(default)'
  try {
    const body: Record<string, unknown> = { file_base64: b64 }
    if (model) body.model = model
    const res = await zai.audio.asr.create(body as never)
    const text = String((res as { text?: string })?.text ?? JSON.stringify(res))
    console.log(`  asr[${label}]: «${text.slice(0, 120)}»`)
  } catch (err) {
    console.log(`  asr[${label}]: ERROR ${String(err).slice(0, 100)}`)
  }
}

async function main() {
  const zai = await ZAI.create()
  console.log('--- /audio/asr con distintos model ---')
  for (const m of [undefined, 'glm-asr', 'glm-4-asr', 'glm-4-voice', 'whisper-1', 'asr']) {
    await tryModel(zai, m)
  }

  console.log('\n--- createVision con audio como file_url ---')
  const prompts = [
    'Transcribe EXACTAMENTE lo que se dice en este audio, en español, sin corregir ni añadir nada.',
  ]
  for (const p of prompts) {
    try {
      const res = await zai.chat.completions.createVision({
        model: 'glm-4.6v',
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: p },
              { type: 'file_url', file_url: { url: `data:audio/wav;base64,${b64}` } },
            ],
          },
        ],
      } as never)
      console.log(`  vision: ${JSON.stringify(res).slice(0, 300)}`)
    } catch (err) {
      console.log(`  vision: ERROR ${String(err).slice(0, 200)}`)
    }
  }
}

void main()
