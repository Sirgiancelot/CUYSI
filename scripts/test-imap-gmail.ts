// Diagnóstico R92: ¿llega la conexión TCP/TLS a imap.gmail.com:993 desde el sandbox?
// No envía credenciales: solo espera el saludo "* OK Gimap ready" del servidor.
import tls from 'node:tls'

const host = process.argv[2] || 'imap.gmail.com'
const port = 993

const started = Date.now()
const sock = tls.connect({ host, port, rejectUnauthorized: false }, () => {
  console.log(`TLS_OK ${host}:${port} en ${Date.now() - started}ms (cert CN=${(sock as tls.TLSSocket).getPeerCertificate()?.subject?.CN})`)
})
sock.setTimeout(12000, () => {
  console.log(`TIMEOUT tras ${Date.now() - started}ms: el puerto no responde`)
  sock.destroy()
})
sock.on('error', (e: NodeJS.ErrnoException) => {
  console.log(`ERROR ${e.code ?? ''} ${e.message}`)
  process.exit(0)
})
sock.on('data', (d: Buffer) => {
  console.log(`SALUDO: ${d.toString().slice(0, 120)}`)
  sock.destroy()
  process.exit(0)
})
sock.on('close', () => process.exit(0))
