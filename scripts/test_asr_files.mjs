// Re-test /api/asr con los archivos YA generados en /tmp/asr-test (sin TTS):
// comprueba que WAV, WEBM/OPUS y MP4/AAC transcriban tras la normalización
// ffmpeg del servidor (R155).
import fs from 'node:fs'

const OUT = '/tmp/asr-test'
const CASOS = [
  ['ingreso', 'wav16', `${OUT}/ingreso_16k.wav`, 'audio/wav'],
  ['ingreso', 'webm', `${OUT}/ingreso.webm`, 'audio/webm'],
  ['ingreso', 'mp4', `${OUT}/ingreso.mp4`, 'audio/mp4'],
  ['gasto', 'wav16', `${OUT}/gasto_16k.wav`, 'audio/wav'],
  ['gasto', 'webm', `${OUT}/gasto.webm`, 'audio/webm'],
  ['gasto', 'mp4', `${OUT}/gasto.mp4`, 'audio/mp4'],
]

async function postAsr(file, mime, label) {
  const b64 = fs.readFileSync(file).toString('base64')
  const t0 = Date.now()
  try {
    const res = await fetch('http://localhost:3000/api/asr', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ audio: `data:${mime};base64,${b64}`, durationSec: 4 }),
    })
    const ms = Date.now() - t0
    const json = await res.json()
    const ok = res.ok && json.text ? 'OK ' : 'FALLA'
    console.log(`${ok} | ${label} | HTTP ${res.status} ${ms}ms | text="${json.text ?? ''}" | error="${json.error ?? ''}"`)
    if (json.raw?.[0]) console.log(`     raw[0]="${json.raw[0]}"`)
  } catch (e) {
    console.log(`EXCEP | ${label} | ${String(e)}`)
  }
}

for (const [id, fmt, file, mime] of CASOS) {
  if (!fs.existsSync(file)) { console.log(`(sin archivo ${file}, se omite)`); continue }
  await postAsr(file, mime, `${id} · ${fmt}`)
  await new Promise((r) => setTimeout(r, 1500)) // evita el 429 del servicio
}
console.log('FIN')
