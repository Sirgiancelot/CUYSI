// Prueba rápida del parser con frases típicas de voz (español peruano)
import { parseTxText } from '../src/lib/parse'
import type { Category } from '../src/lib/finance'

const cats: Category[] = [
  { id: 'c1', name: 'Transporte', kind: 'expense', icon: 'car', color: '#000', parentId: null, createdAt: new Date() },
  { id: 'c1t', name: 'Taxi', kind: 'expense', icon: 'car', color: '#000', parentId: 'c1', createdAt: new Date() },
  { id: 'c2', name: 'Alimentación', kind: 'expense', icon: 'food', color: '#000', parentId: null, createdAt: new Date() },
  { id: 'c3', name: 'Salud', kind: 'expense', icon: 'heart', color: '#000', parentId: null, createdAt: new Date() },
  { id: 'c4', name: 'Sueldo', kind: 'income', icon: 'wallet', color: '#000', parentId: null, createdAt: new Date() },
] as unknown as Category[]

const CASES = [
  'Gasté veinticinco soles en taxi, pagado con BCP',
  'pagué cuarenta y dos soles cincuenta en el mercado, a través de mi cuenta BCP',
  'me gasté quince soles en la farmacia con efectivo',
  'recibí mi sueldo de mil quinientos soles por transferencia al Interbank',
  'me yapearon cincuenta lucas de mi jefe',
  'salieron treinta soles en gasolina mediante Yape',
  'desembolsé doce soles en el mototaxi cash',
  'cancele la papeleta de ochenta soles con tarjeta',
  'me depositaron doscientos soles de la quincena en mi cuenta BCP',
  'entró plata: cien soles que me mandaron por plin',
  'comí un menú de quince soles con yape',
  'hubo un ingreso de trescientos soles por la venta de mi bici, abonado en el BBVA',
  'comprado pan y leche por veinte soles en el mercado, con la tarjeta',
  'pague cien euros en el mercado con mi cuenta be ce pe', // moneda falsa: usuario dijo euros => EUR
  'gasto de 25 soles en taxi pagado con bcp',
]

for (const c of CASES) {
  const p = parseTxText(c, cats)
  console.log(`\n"${c}"`)
  console.log(`  tipo=${p.kind} monto=${p.amount} moneda=${p.currency} pago=${p.paymentMethod} cuenta=${p.accountHint} dias=${p.daysAgo}`)
  console.log(`  concepto="${p.concept}" cat=${p.categoryLabel} matched=${JSON.stringify(p.matched)}`)
}
