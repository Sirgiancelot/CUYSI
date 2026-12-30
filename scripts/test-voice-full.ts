// Prueba de integración completa: TTS en español → /api/asr → parseTxText.
// Verifica que el texto reconstruido llene el formulario (monto, tipo,
// categoría, medio de pago, cuenta) sin que el usuario toque nada.
import ZAI from 'z-ai-web-dev-sdk'
import fs from 'fs'

const PHRASES = [
  'Gasté cuarenta y dos soles cincuenta en comida para gato pagado con yape',
  'Pagué la recarga móvil de diez soles con plin',
  'Gasté veinte soles en el mercado con efectivo',
  'Un sol veinte para el pasaje de la combi',
  'Recibí mi sueldo de mil quinientos soles por transferencia al Interbank',
]

function decodeWav(buf: Buffer): { rate: number; samples: Float32Array } {
  let pos = 12
  let rate = 24000
  let bits = 16
  let channels = 1
  let dataOff = -1
  let dataLen = 0
  while (pos + 8 <= buf.length) {
    const id = buf.subarray(pos, pos + 4).toString('ascii')
    const size = buf.readUInt32LE(pos + 4)
    if (id === 'fmt ') {
      channels = buf.readUInt16LE(pos + 10)
      rate = buf.readUInt32LE(pos + 12)
      bits = buf.readUInt16LE(pos + 22)
    } else if (id === 'data') {
      dataOff = pos + 8
      dataLen = size
      break
    }
    pos += 8 + size + (size % 2)
  }
  if (dataOff < 0) throw new Error('WAV sin data')
  const bytesPer = bits / 8
  const n = Math.floor(dataLen / bytesPer / channels)
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const off = dataOff + i * bytesPer * channels
    if (bits === 16) out[i] = buf.readInt16LE(off) / 32768
    else out[i] = buf.readFloatLE(off)
  }
  return { rate, samples: out }
}

function resampleTo16k(samples: Float32Array, rate: number): Float32Array {
  const TARGET = 16000
  if (rate === TARGET) return samples
  const n = Math.ceil((samples.length * TARGET) / rate)
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const t = (i * rate) / TARGET
    const j = Math.floor(t)
    const frac = t - j
    out[i] = (samples[j] ?? 0) + ((samples[j + 1] ?? samples[j] ?? 0) - (samples[j] ?? 0)) * frac
  }
  return out
}

function encodeWav(samples: Float32Array, sampleRate: number): Buffer {
  const buf = Buffer.alloc(44 + samples.length * 2)
  buf.write('RIFF', 0, 'ascii')
  buf.writeUInt32LE(36 + samples.length * 2, 4)
  buf.write('WAVE', 8, 'ascii')
  buf.write('fmt ', 12, 'ascii')
  buf.writeUInt32LE(16, 16)
  buf.writeUInt16LE(1, 20)
  buf.writeUInt16LE(1, 22)
  buf.writeUInt32LE(sampleRate, 24)
  buf.writeUInt32LE(sampleRate * 2, 28)
  buf.writeUInt16LE(2, 32)
  buf.writeUInt16LE(16, 34)
  buf.write('data', 36, 'ascii')
  buf.writeUInt32LE(samples.length * 2, 40)
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]))
    buf.writeInt16LE(s < 0 ? s * 0x8000 : s * 0x7fff, 44 + i * 2)
  }
  return buf
}

async function main() {
  const zai = await ZAI.create()
  // categorías semilla parecidas a las de la app
  const cats = [
    { id: 'c1', name: 'Alimentación', kind: 'expense', parentId: null },
    { id: 'c2', name: 'Transporte', kind: 'expense', parentId: null },
    { id: 'c3', name: 'Mascotas', kind: 'expense', parentId: null },
    { id: 'c4', name: 'Servicios', kind: 'expense', parentId: null },
    { id: 'c5', name: 'Sueldo', kind: 'income', parentId: null },
    { id: 'c6', name: 'Otros ingresos', kind: 'income', parentId: null },
  ] as never[]
  const { parseTxText } = await import('../src/lib/parse')
  let good = 0
  for (const frase of PHRASES) {
    const resp = await zai.audio.tts.create({ input: frase, voice: 'tongtong', speed: 0.9, response_format: 'wav', stream: false })
    const raw = Buffer.from(new Uint8Array(await resp.arrayBuffer()))
    const { rate, samples } = decodeWav(raw)
    const s16 = resampleTo16k(samples, rate)
    const wav = encodeWav(s16, 16000)
    const dur = s16.length / 16000
    const dataUrl = `data:audio/wav;base64,${wav.toString('base64')}`
    const r = await fetch('http://localhost:3000/api/asr', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ audio: dataUrl, durationSec: dur }),
    })
    const json = (await r.json()) as { text?: string; error?: string; candidates?: number }
    const text = json.text ?? ''
    const p = text ? parseTxText(text, cats) : null
    const parsedSummary = p
      ? `tipo=${p.kind ?? '-'} monto=${p.amount ?? '-'} moneda=${p.currency ?? '-'} cat=${p.categoryLabel ?? '-'} pago=${p.paymentMethod ?? '-'} cuenta=${p.accountHint ?? '-'} concepto="${p.concept.slice(0, 40)}"`
      : `SIN TEXTO (${json.error ?? ''})`
    const ok = text.length > 0 && !json.error
    if (ok) good++
    console.log(`\nFRASE : ${frase}`)
    console.log(`ASR   : «${text || json.error}» (cand=${json.candidates ?? '-'})`)
    console.log(`PARSE : ${parsedSummary}`)
  }
  console.log(`\n${good}/${PHRASES.length} frases transcritas`)
  process.exit(0)
}

void main()
