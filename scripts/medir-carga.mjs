// Mide el peso de la carga inicial de la app: HTML + chunks JS/CSS que
// pide el navegador al abrir '/'. Simula un navegador moderno pidiendo
// el documento y luego los recursos que referencia (solo primer nivel).
const BASE = 'http://127.0.0.1:3000'

async function size(url) {
  const res = await fetch(url, { headers: { 'Accept-Encoding': 'gzip' } })
  const buf = Buffer.from(await res.arrayBuffer())
  return { url, kb: buf.length / 1024, tipo: res.headers.get('content-type') || '' }
}

const html = await (await fetch(BASE + '/')).text()
const urls = new Set()
for (const m of html.matchAll(/(?:src|href)="(\/[^"]+?\.(?:js|css)[^"]*)"/g)) {
  urls.add(m[1].split('?')[0])
}
const rs = await Promise.all([...urls].filter((u) => u.startsWith('/') && u.length > 1).map((u) => size(BASE + u)))
rs.sort((a, b) => b.kb - a.kb)
let js = 0, css = 0
for (const r of rs) {
  if (r.url.endsWith('.css')) css += r.kb; else js += r.kb
}
console.log('HTML kb:', (html.length / 1024).toFixed(1))
console.log('Recursos primer nivel:', rs.length, '| JS kb:', js.toFixed(0), '| CSS kb:', css.toFixed(0), '| TOTAL kb:', (js + css).toFixed(0))
for (const r of rs.slice(0, 12)) console.log(' ', r.kb.toFixed(0) + ' KB', r.url)
