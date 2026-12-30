// Prueba END-TO-END de /api/asr: genera audio con TTS (frase española real),
// lo convierte a los formatos que envían los distintos navegadores (WAV 16k,
// webm/opus = Android, mp4/aac = iOS) y los envía al endpoint local.
// Imprime el resultado de cada uno para diagnosticar por qué falla en móvil.
import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const OUT = '/tmp/asr-test'
fs.mkdirSync(OUT, { recursive: true })

const FRASES = [
  { id: 'ingreso', txt: 'Ingresó cien soles de plata coloidal por Yape' },
  { id: 'gasto', txt: 'Gasté cuarenta y dos soles cincuenta en comida para gato pagado con yape' },
  { id: 'transfer', txt: 'Se transfirió quinientos soles de efectivo a Yape' },
]

function b64(file) {
  return fs.readFileSync(file).toString('base64')
}

async function postAsr(dataUrl, label) {
  const t0 = Date.now()
  try {
    const res = await fetch('http://localhost:3000/api/asr', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ audio: dataUrl, durationSec: 4 }),
    })
    const ms = Date.now() - t0
    const json = await res.json()
    console.log(`\n=== ${label} (HTTP ${res.status}, ${ms}ms) ===`)
    console.log('  text   :', json.text)
    console.log('  error  :', json.error ?? '(ninguno)')
    console.log('  raw[0] :', json.raw?.[0])
    console.log('  cands  :', json.candidates)
  } catch (e) {
    console.log(`\n=== ${label} (EXCEPCION ${Date.now() - t0}ms) ===`)
    console.log('  ', String(e))
  }
}

// 1) TTS de las frases (wav 24 kHz)
for (const f of FRASES) {
  const wav24 = path.join(OUT, `${f.id}.wav`)
  execSync(`z-ai tts --input ${JSON.stringify(f.txt)} --output ${wav24}`, { stdio: 'pipe' })
  // 2) WAV 16 kHz mono (lo que envía el cliente cuando decodeAudioData funciona)
  const wav16 = path.join(OUT, `${f.id}_16k.wav`)
  execSync(`ffmpeg -y -i ${wav24} -ac 1 -ar 16000 -sample_fmt s16 ${wav16}`, { stdio: 'pipe' })
  // 3) webm/opus (Android Chrome, si el cliente NO pudo convertir a WAV)
  const webm = path.join(OUT, `${f.id}.webm`)
  execSync(`ffmpeg -y -i ${wav24} -c:a libopus -b:a 128k ${webm}`, { stdio: 'pipe' })
  // 4) mp4/aac (iOS Safari, si el cliente NO pudo convertir a WAV)
  const mp4 = path.join(OUT, `${f.id}.mp4`)
  execSync(`ffmpeg -y -i ${wav24} -c:a aac -b:a 128k ${mp4}`, { stdio: 'pipe' })
  console.log(`\n### FRASE: ${f.txt}`)
  console.log(`tamaños: wav16=${fs.statSync(wav16).size} webm=${fs.statSync(webm).size} mp4=${fs.statSync(mp4).size}`)
  await postAsr(`data:audio/wav;base64,${b64(wav16)}`, `${f.id} · WAV 16k`)
  await postAsr(`data:audio/webm;base64,${b64(webm)}`, `${f.id} · WEBM/OPUS (fallback móvil)`)
  await postAsr(`data:audio/mp4;base64,${b64(mp4)}`, `${f.id} · MP4/AAC (fallback iOS)`)
}
console.log('\nFIN')
