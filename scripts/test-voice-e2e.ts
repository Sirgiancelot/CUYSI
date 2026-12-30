// Prueba end-to-end del motor de voz: audio WAV -> /api/asr -> parseTxText
import fs from 'fs'

const CASES = [
  { file: '/tmp/render/voz1.wav', esperado: 'gasto 25 PEN taxi cuenta BCP' },
  { file: '/tmp/render/voz2.wav', esperado: 'ingreso 50 PEN yape' },
]

for (const c of CASES) {
  const b64 = fs.readFileSync(c.file).toString('base64')
  const t0 = Date.now()
  const res = await fetch('http://localhost:3000/api/asr', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ audio: 'data:audio/wav;base64,' + b64 }),
  })
  const json = await res.json() as { text?: string; error?: string; candidates?: number }
  console.log(`\n(${c.file}) esperado: ${c.esperado}`)
  console.log(`  transcripción reconstruida (${Math.round((Date.now() - t0) / 1000)}s, ${json.candidates ?? '?'} candidatas): "${json.text ?? json.error}"`)
  if (json.text) {
    const res2 = await fetch('http://localhost:3000/api/parse-preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: json.text }),
    }).catch(() => null)
    if (res2?.ok) {
      console.log('  parse server:', JSON.stringify(await res2.json()).slice(0, 300))
    } else {
      // el parser vive en el cliente; replicamos con el módulo directo
      const { parseTxText } = await import('/home/z/my-project/src/lib/parse.ts')
      const cats = (await (await fetch('http://localhost:3000/api/categories')).json()).items
      const p = parseTxText(json.text, cats)
      console.log(`  PARSE -> tipo=${p.kind} monto=${p.amount} ${p.currency} pago=${p.paymentMethod} cuenta=${p.accountHint} cat=${p.categoryLabel} concepto="${p.concept}"`)
      console.log('  matched:', JSON.stringify(p.matched))
    }
  }
}
