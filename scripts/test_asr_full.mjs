// Genera el audio de la frase de TRANSFERENCIA con TTS (reintenta ante 429),
// lo convierte a WAV16k/webm/mp4 y prueba TODOS los casos en /api/asr:
// ingreso (wav/webm/mp4), gasto (wav/webm/mp4) y transferencia (wav/webm/mp4).
import { execSync } from 'node:child_process'
import fs from 'node:fs'

const OUT = '/tmp/asr-test'
fs.mkdirSync(OUT, { recursive: true })

// 1) TTS de transferencia con reintentos
const wav24 = `${OUT}/transfer.wav`
if (!fs.existsSync(wav24)) {
  const txt = 'Se transfirió quinientos soles de efectivo a Yape'
  for (let i = 0; i < 5; i++) {
    try {
      execSync(`z-ai tts --input ${JSON.stringify(txt)} --output ${wav24}`, { stdio: 'pipe' })
      break
    } catch (e) {
      console.log(`TTS intento ${i + 1} falló (¿429?); espero 12 s…`)
      if (i === 4) throw e
      await new Promise((r) => setTimeout(r, 12000))
    }
  }
}
if (!fs.existsSync(`${OUT}/transfer_16k.wav`)) {
  execSync(`ffmpeg -y -i ${wav24} -ac 1 -ar 16000 -sample_fmt s16 ${OUT}/transfer_16k.wav`, { stdio: 'pipe' })
  execSync(`ffmpeg -y -i ${wav24} -c:a libopus -b:a 128k ${OUT}/transfer.webm`, { stdio: 'pipe' })
  execSync(`ffmpeg -y -i ${wav24} -c:a aac -b:a 128k ${OUT}/transfer.mp4`, { stdio: 'pipe' })
}

// 2) Prueba de todos los casos
const CASOS = [
  ['ingreso', 'wav16', `${OUT}/ingreso_16k.wav`, 'audio/wav'],
  ['ingreso', 'webm', `${OUT}/ingreso.webm`, 'audio/webm'],
  ['ingreso', 'mp4', `${OUT}/ingreso.mp4`, 'audio/mp4'],
  ['gasto', 'wav16', `${OUT}/gasto_16k.wav`, 'audio/wav'],
  ['gasto', 'mp4', `${OUT}/gasto.mp4`, 'audio/mp4'],
  ['transfer', 'wav16', `${OUT}/transfer_16k.wav`, 'audio/wav'],
  ['transfer', 'webm', `${OUT}/transfer.webm`, 'audio/webm'],
  ['transfer', 'mp4', `${OUT}/transfer.mp4`, 'audio/mp4'],
]

for (const [id, fmt, file, mime] of CASOS) {
  if (!fs.existsSync(file)) { console.log(`(sin ${file})`); continue }
  const b64 = fs.readFileSync(file).toString('base64')
  const t0 = Date.now()
  const res = await fetch('http://localhost:3000/api/asr', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ audio: `data:${mime};base64,${b64}`, durationSec: 4 }),
  })
  const ms = Date.now() - t0
  const json = await res.json()
  const ok = res.ok && json.text ? 'OK ' : 'FALLA'
  console.log(`${ok} | ${id} · ${fmt} | HTTP ${res.status} ${ms}ms | "${json.text ?? ''}" | err="${json.error ?? ''}"`)
  if (json.raw) json.raw.forEach((r, i) => console.log(`     raw[${i}]="${r}"`))
  await new Promise((r) => setTimeout(r, 1500))
}
console.log('FIN')
