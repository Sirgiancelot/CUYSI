import ZAI from 'z-ai-web-dev-sdk'
import fs from 'fs'
const PHRASES = [
  'Un sol veinte para el pasaje de la combi',
  'Recibí mi sueldo de mil quinientos soles por transferencia al Interbank',
]
function decodeWav(buf: Buffer): { rate: number; samples: Float32Array } {
  let pos = 12; let rate = 24000; let bits = 16; let channels = 1; let dataOff = -1; let dataLen = 0
  while (pos + 8 <= buf.length) {
    const id = buf.subarray(pos, pos + 4).toString('ascii')
    const size = buf.readUInt32LE(pos + 4)
    if (id === 'fmt ') { channels = buf.readUInt16LE(pos + 10); rate = buf.readUInt32LE(pos + 12); bits = buf.readUInt16LE(pos + 22) }
    else if (id === 'data') { dataOff = pos + 8; dataLen = size; break }
    pos += 8 + size + (size % 2)
  }
  const n = Math.floor(dataLen / (bits / 8) / channels)
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) out[i] = buf.readInt16LE(dataOff + i * (bits / 8) * channels) / 32768
  return { rate, samples: out }
}
function encodeWav(samples: Float32Array, rate: number): Buffer {
  const buf = Buffer.alloc(44 + samples.length * 2)
  buf.write('RIFF', 0, 'ascii'); buf.writeUInt32LE(36 + samples.length * 2, 4); buf.write('WAVE', 8, 'ascii')
  buf.write('fmt ', 12, 'ascii'); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22)
  buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34)
  buf.write('data', 36, 'ascii'); buf.writeUInt32LE(samples.length * 2, 40)
  for (let i = 0; i < samples.length; i++) { const s = Math.max(-1, Math.min(1, samples[i])); buf.writeInt16LE(s < 0 ? s * 0x8000 : s * 0x7fff, 44 + i * 2) }
  return buf
}
async function main() {
  const zai = await ZAI.create()
  for (const frase of PHRASES) {
    const resp = await zai.audio.tts.create({ input: frase, voice: 'tongtong', speed: 0.9, response_format: 'wav', stream: false })
    const raw = Buffer.from(new Uint8Array(await resp.arrayBuffer()))
    const { rate, samples } = decodeWav(raw)
    const n = Math.ceil((samples.length * 16000) / rate)
    const out = new Float32Array(n)
    for (let i = 0; i < n; i++) { const t = (i * rate) / 16000; const j = Math.floor(t); out[i] = (samples[j] ?? 0) + ((samples[j + 1] ?? samples[j] ?? 0) - (samples[j] ?? 0)) * (t - j) }
    const dataUrl = `data:audio/wav;base64,${encodeWav(out, 16000).toString('base64')}`
    const r = await fetch('http://localhost:3000/api/asr', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ audio: dataUrl, durationSec: out.length / 16000 }) })
    const json = (await r.json()) as { text?: string; error?: string; raw?: string[] }
    console.log(`\nFRASE: ${frase}\nASR  : «${json.text || json.error}»\nCRUDA: ${(json.raw ?? []).join(' | ').slice(0, 140)}`)
    await new Promise((r2) => setTimeout(r2, 25000))
  }
}
void main()
