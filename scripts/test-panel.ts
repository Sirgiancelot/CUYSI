// Prueba de la mecánica del envío al PANEL CENTRAL (R143):
//  · lectura de las variables de entorno (con fallback al archivo .env)
//  · enmascarado de tarjeta -> solo 4 dígitos finales
//  · 3 intentos ante un panel caído y ENCOLADO PERSISTENTE del evento
//  · procesarCola() no borra la cola si el panel sigue caído
// No envía nada al panel REAL: se usa una URL muerta (127.0.0.1:9).
// Al final LIMPIA la cola de prueba para dejar la BD como estaba.
//
//   bun run scripts/test-panel.ts

process.env.PANEL_CENTRAL_URL = 'http://127.0.0.1:9/api/events' // URL muerta
process.env.PANEL_API_KEY = 'pc_clave_de_prueba_local'

import { enviarAlPanel, procesarCola, panelConfig, soloDígitosFinales, type EventoPagoPanel } from '../src/lib/panel-central'
import { PrismaClient } from '@prisma/client'

const db = new PrismaClient()

function afir(cond: boolean, etiqueta: string): void {
  console.log(`${cond ? 'PASA' : 'FALLA'} · ${etiqueta}`)
  if (!cond) process.exitCode = 1
}

const evento: EventoPagoPanel = {
  txId: 'chr_test_local_1',
  status: 'PAID',
  userEmail: 'prueba@local',
  userName: 'Prueba Local',
  plan: 'mensual',
  amount: 22,
  currency: 'PEN',
  method: 'Tarjeta Visa',
  cardLast4: '1111',
  paidAt: new Date().toISOString(),
}

async function principal(): Promise<void> {
  console.log('— 1 · Configuración leída (process.env tiene prioridad) —')
  const cfg = panelConfig()
  afir(cfg.url === 'http://127.0.0.1:9/api/events', `PANEL_CENTRAL_URL = ${cfg.url}`)
  afir(cfg.apiKey === 'pc_clave_de_prueba_local', 'PANEL_API_KEY leída correctamente')

  console.log('— 2 · Enmascarado de tarjeta —')
  afir(soloDígitosFinales('****1111') === '1111', '«****1111» -> 1111')
  afir(soloDígitosFinales('411111******1111') === '1111', '«411111******1111» -> 1111')
  afir(soloDígitosFinales('4111111111111111') === '1111', 'número completo -> SOLO 1111 (jamás el PAN)')
  afir(soloDígitosFinales('') === '' && soloDígitosFinales(null) === '', 'vacío -> vacío')
  afir(soloDígitosFinales('abc12') === '', 'menos de 4 dígitos -> vacío')

  console.log('— 3 · Envío a un panel CAÍDO: 3 intentos + cola persistente —')
  const t0 = Date.now()
  const ok = await enviarAlPanel(evento)
  const dur = Date.now() - t0
  afir(ok === false, `envío falla (${dur} ms, 3 intentos con retrasos)`)

  const fila = await db.setting.findUnique({ where: { key: 'panelCentralQueue' } })
  const cola = JSON.parse(fila?.value ?? '[]') as EventoPagoPanel[]
  afir(cola.length === 1 && cola[0].txId === 'chr_test_local_1', `evento ENCOLADO en Setting.panelCentralQueue (${cola.length})`)

  console.log('— 4 · procesarCola con el panel aún caído: el evento NO se pierde —')
  const entregados = await procesarCola()
  afir(entregados === 0, 'cola no entregó nada (panel muerto)')
  const fila2 = await db.setting.findUnique({ where: { key: 'panelCentralQueue' } })
  const cola2 = JSON.parse(fila2?.value ?? '[]') as EventoPagoPanel[]
  afir(cola2.length === 1, `evento SIGUE en cola (${cola2.length}) para reenviarse después`)

  console.log('— 5 · Limpieza de la cola de prueba —')
  await db.setting.deleteMany({ where: { key: 'panelCentralQueue' } })
  const fila3 = await db.setting.findUnique({ where: { key: 'panelCentralQueue' } })
  afir(!fila3, 'cola de prueba eliminada (la BD queda limpia para producción)')

  await db.$disconnect()
}

void principal().catch((e) => { console.error(e); process.exit(1) })
