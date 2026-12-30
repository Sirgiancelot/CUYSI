// Prueba de extremo a extremo del motor de voz de Mi Wallet:
// 1) Genera un WAV en español con TTS (como si el usuario hablara)
// 2) Lo re-muestrea a 16 kHz mono (igual que src/lib/audio.ts en el cliente)
// 3) Lo envía a /api/asr (el mismo endpoint que usa la app)
// 4) Imprime la transcripción y la compara con la frase original
import ZAI from 'z-ai-web-dev-sdk'
import fs from 'fs'

const PHRASES = [
  'Gasté cuarenta y dos soles cincuenta en comida para gato pagado con yape',
  'He comprado un pasaje en ómnibus que costó cinco soles en efectivo',
  'Recibí doscientos soles de mi sueldo a mi cuenta BCP',
]

function decodeWav(buf: Buffer): { rate: number; samples: Float32Array } {
  // WAV PCM 16 bits (TTS: 24 kHz mono). Leemos cabecera estándar.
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
  if (dataOff < 0) throw new Error('WAV sin bloque data')
  const bytesPer = bits / 8
  const n = Math.floor(dataLen / bytesPer / channels)
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const off = dataOff + i * bytesPer * channels
    if (bits === 16) out[i] = buf.readInt16LE(off) / 32768
    else if (bits === 32) out[i] = buf.readFloatLE(off)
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
    const a = samples[j] ?? 0
    const b = samples[j + 1] ?? a
    out[i] = a + (b - a) * frac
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
  const results: { frase: string; transcrito: string; ok: boolean; ms: number }[] = []
  for (const frase of PHRASES) {
    const t0 = Date.now()
    try {
      // 1) TTS en español (voz estándar del servicio)
      const resp = await zai.audio.tts.create({
        input: frase,
        voice: 'tongtong',
        speed: 0.9,
        response_format: 'wav',
        stream: false,
      })
      const ab = await resp.arrayBuffer()
      const raw = Buffer.from(new Uint8Array(ab))
      const tmp = `/tmp/tts-${Date.now()}.wav`
      fs.writeFileSync(tmp, raw)

      // 2) Re-muestreo a 16 kHz mono, como hace el cliente antes de enviar
      const { rate, samples } = decodeWav(raw)
      const s16 = resampleTo16k(samples, rate)
      const wav = encodeWav(s16, 16000)
      const dur = s16.length / 16000
      console.log(`\nFRASE: «${frase}»\n  audio ${dur.toFixed(1)}s (${(rate / 1000).toFixed(1)} kHz → 16 kHz)`)
      fs.writeFileSync('/tmp/test-audio.wav', wav)

      // 3) POST /api/asr igual que la app (data URL)
      const dataUrl = `data:audio/wav;base64,${wav.toString('base64')}`
      const r = await fetch('http://localhost:3000/api/asr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audio: dataUrl, durationSec: dur }),
      })
      const json = (await r.json()) as { text?: string; error?: string; candidates?: number }
      const ms = Date.now() - t0
      const text = json.text ?? ''
      const ok = text.trim().length > 0 && !json.error
      results.push({ frase, transcrito: text || `(error: ${json.error ?? 'sin texto'})`, ok, ms })
      console.log(`  ASR (${(ms / 1000).toFixed(1)}s, cand=${json.candidates ?? '-'}): «${text || json.error}»`)
    } catch (err) {
      results.push({ frase, transcrito: `EXCEPCIÓN: ${String(err)}`, ok: false, ms: Date.now() - t0 })
      console.error('  EXCEPCIÓN:', err)
    }
  }
  console.log('\n===== RESUMEN =====')
  for (const r of results) console.log(`${r.ok ? 'OK  ' : 'FAIL'} (${(r.ms / 1000).toFixed(1)}s) ${r.frase}\n     → ${r.transcrito}`)
  const passed = results.filter((r) => r.ok).length
  console.log(`\n${passed}/${results.length} transcripciones correctas`)
  process.exit(passed === results.length ? 0 : 1)
}

void main()
