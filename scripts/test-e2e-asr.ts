// Prueba E2E del motor de voz: TTS (español) → WAV → POST /api/asr → parser.
// Corre con: bun scripts/test-e2e-asr.ts  (el servidor debe estar en :3000)
import ZAI from 'z-ai-web-dev-sdk'

interface AsrResp {
  text?: string
  candidates?: number
  raw?: string[]
  error?: string
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function tts(zai: Awaited<ReturnType<typeof ZAI.create>>, text: string, out: string) {
  const fs = await import('fs')
  if (fs.existsSync(out)) {
    console.log(`TTS reutilizado: ${out}`)
    return
  }
  for (let i = 0; i < 5; i++) {
    try {
      const res = await zai.audio.tts.create({
        input: text,
        voice: 'tongtong',
        speed: 0.9,
        response_format: 'wav',
        stream: false,
      })
      const buf = Buffer.from(new Uint8Array(await res.arrayBuffer()))
      fs.writeFileSync(out, buf)
      console.log(`TTS ${Math.round(buf.length / 1024)} KB -> ${out}`)
      return
    } catch (err) {
      const msg = String((err as Error).message ?? err)
      const retryable = msg.includes('429') || msg.includes('ECONNRESET') || msg.includes('socket') || msg.includes('fetch failed')
      if (i < 4 && retryable) {
        const wait = 20000 + i * 15000
        console.log(`TTS falló (${msg.slice(0, 60)}), reintento ${i + 1} en ${wait / 1000}s…`)
        await sleep(wait)
        continue
      }
      throw err
    }
  }
}

async function asr(audioPath: string): Promise<AsrResp> {
  const fs = await import('fs')
  const b64 = fs.readFileSync(audioPath).toString('base64')
  const t0 = Date.now()
  const res = await fetch('http://localhost:3000/api/asr', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ audio: `data:audio/wav;base64,${b64}`, durationSec: 6 }),
  })
  const json = (await res.json()) as AsrResp
  console.log(`POST /api/asr -> ${res.status} en ${((Date.now() - t0) / 1000).toFixed(1)}s`)
  return json
}

// Mini-parser en el cliente para validar el resultado final de la cadena completa
function quickParse(text: string) {
  const t = text.toLowerCase()
  const mDigit = t.match(/(\d+(?:[.,]\d{1,2})?)\s*(soles?|sol\b)/)
  const mWords = t.match(/(treinta|cuarenta y dos|veinte|cincuenta)\s+soles?/)
  const map: Record<string, number> = { treinta: 30, veinte: 20, cincuenta: 50, 'cuarenta y dos': 42 }
  const amount = mDigit ? parseFloat(mDigit[1].replace(',', '.')) : mWords ? map[mWords[1]] : null
  return {
    amount,
    saysSoles: /\bsol(es)?\b/.test(t),
    saysEuros: /\beuros?\b/.test(t),
    saysBcp: /\bbcp\b|\bbe\s*ce\s*pe\b|\bbcepe\b|\bbanco de credito\b/.test(t),
    saysYape: /\byape\b/.test(t),
  }
}

async function main() {
  await sleep(30000) // dejar enfriar el límite de peticiones
  const zai = await ZAI.create()
  const frases = [
    { said: 'He pagado treinta soles en el mercado a través de mi cuenta BCP', file: '/tmp/asr_bcp.wav', want: { amount: 30, bcp: true } },
    { said: 'Gasté veinte soles en taxi, pagado con yape', file: '/tmp/asr_yape.wav', want: { amount: 20, bcp: false } },
  ]
  let ok = 0
  let bad = 0
  for (const f of frases) {
    console.log(`\n=== Frase hablada: «${f.said}» ===`)
    try {
      await tts(zai, f.said, f.file)
      const resp = await asr(f.file)
      if (resp.error || !resp.text) {
        console.log(`ERROR ASR: ${resp.error ?? '(sin texto)'}`)
        bad++
        continue
      }
      console.log(`Candidatas: ${resp.candidates}`)
      console.log(`Crudas: ${JSON.stringify(resp.raw)}`)
      console.log(`Final: «${resp.text}»`)
      const parsed = quickParse(resp.text)
      console.log(`Parseado: ${JSON.stringify(parsed)}`)
      const good =
        parsed.amount === f.want.amount &&
        parsed.saysSoles &&
        !parsed.saysEuros &&
        (f.want.bcp ? parsed.saysBcp : true) &&
        (f.said.includes('yape') ? parsed.saysYape : true)
      if (good) {
        ok++
        console.log('RESULTADO: OK (monto, moneda soles y cuenta correctos)')
      } else {
        bad++
        console.log('RESULTADO: MISMATCH')
      }
    } catch (err) {
      bad++
      console.log('EXCEPCIÓN:', (err as Error).message)
    }
  }
  console.log(`\nE2E: ${ok} ok · ${bad} fail`)
  process.exit(bad > 0 ? 1 : 0)
}

void main()
