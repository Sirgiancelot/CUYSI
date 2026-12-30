// Prueba ESPACIADA (25 s entre llamadas) para no golpear la cuota 429:
// solo los casos mp4 (el formato del celular) de ingreso/gasto/transferencia.
import fs from 'node:fs'

const OUT = '/tmp/asr-test'
const CASOS = [
  ['gasto', `${OUT}/gasto.mp4`, 'audio/mp4'],
  ['ingreso', `${OUT}/ingreso.mp4`, 'audio/mp4'],
  ['transfer', `${OUT}/transfer.mp4`, 'audio/mp4'],
]

for (const [id, file, mime] of CASOS) {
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
  console.log(`${ok} | ${id} · mp4 | HTTP ${res.status} ${ms}ms | "${json.text ?? ''}" | err="${json.error ?? ''}"`)
  await new Promise((r) => setTimeout(r, 25000))
}
console.log('FIN')
