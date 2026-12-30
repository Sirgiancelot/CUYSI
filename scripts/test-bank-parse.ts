// R96: prueba del lector de correos bancarios con el caso REAL del usuario
// (correo BCP del 17/11: transferencia de dólares a soles con tipo de cambio)
// y los casos que NO deben romperse (Yape, BCP compra, Interbank, US$ puro).
import { parseBankAlert, bankFromSender, isConfirmedSender } from '../src/lib/bank-emails'
import { parseAmountStr } from '../src/lib/parse'

let fails = 0
function check(name: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  if (!ok) {
    fails++
    console.log(`FALLO ${name}: obtuvo ${JSON.stringify(got)} · esperaba ${JSON.stringify(want)}`)
  } else {
    console.log(`ok    ${name}`)
  }
}

// ---------- 1. parseAmountStr: el punto y la coma según el contexto ----------
check('TC «3.4420» → 3.442 (nunca 34,420)', parseAmountStr('3.4420'), 3.442)
check('TC con coma «3,4420» → 3.442', parseAmountStr('3,4420'), 3.442)
check('decimal «6.50» → 6.5', parseAmountStr('6.50'), 6.5)
check('decimal «1.89» → 1.89', parseAmountStr('1.89'), 1.89)
check('miles «1.450» → 1450', parseAmountStr('1.450'), 1450)
check('miles «1,850.40» → 1850.4', parseAmountStr('1,850.40'), 1850.4)
check('miles «2,500.00» → 2500', parseAmountStr('2,500.00'), 2500)

// ---------- 2. EL CORREO REAL del 17 de noviembre (BCP, dólares → soles) ----------
const correo17 = [
  'BCP Te confirmamos tu operación',
  'Hola RENZO,',
  'Te confirmamos la Transferencia de dólares a soles que realizaste',
  'el 17/11/2026 a las 11:32',
  'Monto transferido: US$ 1.89',
  'Tipo de cambio: S/ 3.4420',
  'Total cobrado al tipo de cambio: S/ 6.50',
  'Cuenta cargada: Ahorro Soles ***1234',
  'Saldo disponible: S/ 1,850.40',
].join('\n')
const p17 = parseBankAlert(correo17, 'correo', 'notificaciones@notificacionesbcp.com.pe')
check('17nov banco por remitente', p17.bank, 'BCP')
check('17nov MONTO = total cobrado 6.50 (antes 34,420)', p17.amount, 6.5)
check('17nov moneda PEN', p17.currency, 'PEN')
check('17nov TC guardado como referencia 3.442', p17.rate, 3.442)
check('17nov tipo gasto', p17.kind, 'expense')
check('17nov fecha', p17.date, '2026-11-17')
check(
  '17nov nota con transparencia',
  [p17.amountNote?.includes('US$ 1.89'), p17.amountNote?.includes('3.442'), p17.amountNote?.includes('S/ 6.50')].every(Boolean),
  true,
)

// Variante del mismo correo SIN prefijo S/ en el total
const correo17b = correo17.replace('Total cobrado al tipo de cambio: S/ 6.50', 'Total cobrado al tipo de cambio: 6.50')
const p17b = parseBankAlert(correo17b, 'correo', 'notificaciones@notificacionesbcp.com.pe')
check('17nov-b sin prefijo: monto 6.50', p17b.amount, 6.5)
check('17nov-b moneda PEN', p17b.currency, 'PEN')

// Variante con el TC SIN prefijo ( Tipo de cambio: 3.4420 )
const correo17c = correo17.replace('Tipo de cambio: S/ 3.4420', 'Tipo de cambio: 3.4420')
const p17c = parseBankAlert(correo17c, 'correo', 'notificaciones@notificacionesbcp.com.pe')
check('17nov-c TC sin prefijo: monto 6.50', p17c.amount, 6.5)
check('17nov-c TC referencia', p17c.rate, 3.442)

// ---------- 3. Yape intacto ----------
const yapeOut = parseBankAlert(
  '¡Yapeaste! Enviaste S/ 42.50 a JUAN PEREZ QUISPE el 17/11/2026 a las 12:23. Saldo disponible: S/ 1,340.20',
  'correo',
  'notificaciones@yape.pe',
)
check('yape gasto monto 42.50', yapeOut.amount, 42.5)
check('yape gasto contraparte', yapeOut.counterparty, 'JUAN PEREZ QUISPE')
check('yape gasto tipo', yapeOut.kind, 'expense')
check('yape banco', yapeOut.bank, 'Yape')

const yapeIn = parseBankAlert(
  '¡Te yapearon! Recibiste un yapeo de S/ 150.00 de CARLOS RAMOS TORRES el 17/11/2026 a las 09:41',
  'correo',
  'notificaciones@yape.pe',
)
check('yape ingreso monto 150', yapeIn.amount, 150)
check('yape ingreso tipo', yapeIn.kind, 'income')

// ---------- 4. BCP compra con tarjeta ----------
const bcpBuy = parseBankAlert(
  'BCP: Compra con tarjeta ••4291 por S/ 89.90 en TOTTUS SAN MIGUEL el 20/11/2026 a las 18:40. Saldo disponible: S/ 1,760.50',
  'correo',
  'no-responder@bcp.com.pe',
)
check('bcp compra monto 89.90', bcpBuy.amount, 89.9)
check('bcp compra banco por dominio bcp.com.pe', bcpBuy.bank, 'BCP')
check('bcp compra tipo gasto', bcpBuy.kind, 'expense')

// ---------- 5. Interbank abono (banco distinto, reconocido) ----------
const inter = parseBankAlert(
  'Interbank: Abonamos S/ 2,500.00 a tu cuenta Ahorro Sueldo el 20/11/2026 a las 10:00. Saldo disponible: S/ 3,120.75',
  'correo',
  'avisos@interbank.pe',
)
check('inter monto 2500', inter.amount, 2500)
check('inter tipo ingreso', inter.kind, 'income')
check('inter banco por remitente', inter.bank, 'Interbank')

// ---------- 6. Cargo en dólares puro (sin TC) ----------
const usd = parseBankAlert('BCP: Cargo por mantenimiento de cuenta: US$ 5.00 el 20/11/2026', 'correo', 'no-responder@bcp.com.pe')
check('usd monto 5', usd.amount, 5)
check('usd moneda USD', usd.currency, 'USD')

// ---------- 7. Transferencia en soles sin TC (monto transferido) ----------
const transf = parseBankAlert(
  'Transferencia realizada. Monto transferido: S/ 300.00 a MARIA LOPEZ el 20/11/2026 a las 15:10',
  'correo',
  'notificaciones@notificacionesbcp.com.pe',
)
check('transferencia soles monto 300', transf.amount, 300)
check('transferencia moneda PEN', transf.currency, 'PEN')
check('transferencia tipo gasto', transf.kind, 'expense')

// ---------- 8. Banco por remitente ----------
check('remitente notificacionesbcp', bankFromSender('Notificaciones BCP <notificaciones@notificacionesbcp.com.pe>'), 'BCP')
check('remitente yape', bankFromSender('Yape <notificaciones@yape.pe>'), 'Yape')
check('remitente interbank', bankFromSender('algo@interbank.pe'), 'Interbank')
check('remitente bbva', bankFromSender('avisos@bbva.pe'), 'BBVA')
check('remitente caja arequipa', bankFromSender('avisos@cajaarequipa.com.pe'), 'Caja Arequipa')
check('remitente desconocido ignorado', bankFromSender('promo@tiendamia.com'), '')

// ---------- 9. Un correo de publicidad de un banco NO debe registrar montos raros ----------
const promo = parseBankAlert(
  'BCP: ¡Aprovecha! S/ 3.4420 de descuento... Sorteo del 17/11/2026. Tipo de cambio: S/ 3.4420',
  'correo',
  'promo@e.bestbcp.com.pe',
)
check('promo: TC jamás como monto (3.442, no 34,420 ni null si hay monto real)', promo.rate, 3.442)

// ---------- 10. R100 · SOLO LOS DOS REMITENTES CONFIRMADOS ----------
// El usuario dio EXACTAMENTE dos direcciones; todo lo demás (incluida la
// publicidad del propio BCP, bcp.comunica@email.bcp.com.pe) es propaganda.
check('confirmado yape', isConfirmedSender('notificaciones@yape.pe'), true)
check('confirmado bcp', isConfirmedSender('notificaciones@notificacionesbcp.com.pe'), true)
check('confirmado en mayúsculas', isConfirmedSender('NOTIFICACIONES@YAPE.PE'), true)
check('confirmado entre otros', isConfirmedSender('alguien@x.com,notificaciones@yape.pe'), true)
check('SPAM bcp.comunica rechazado', isConfirmedSender('bcp.comunica@email.bcp.com.pe'), false)
check('SPAM dominio bcp.com.pe rechazado', isConfirmedSender('no-responder@bcp.com.pe'), false)
check('SPAM promo bestbcp rechazado', isConfirmedSender('promo@e.bestbcp.com.pe'), false)
check('SPAM yape falsificado rechazado', isConfirmedSender('notificaciones@yape.pe.evil.com'), false)
check('SPAM desconocido rechazado', isConfirmedSender('promo@tiendamia.com'), false)
check('SPAM vacío rechazado', isConfirmedSender(''), false)

if (fails) {
  console.log(`\n${fails} FALLO(S)`)
  process.exit(1)
}
console.log('\nTODO OK')
