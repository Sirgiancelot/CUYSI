// Prueba del parser con frases peruanas típicas de voz
import { parseTxText } from '../src/lib/parse'
import type { Category } from '../src/lib/finance'

const cats: Category[] = [
  { id: 'c1', name: 'Transporte', kind: 'expense', icon: 'car', color: '#000', parentId: null },
  { id: 'c1t', name: 'Taxi', kind: 'expense', icon: 'taxi', color: '#000', parentId: 'c1' },
  { id: 'c2', name: 'Alimentación', kind: 'expense', icon: 'utensils', color: '#000', parentId: null },
  { id: 'c3', name: 'Sueldo', kind: 'income', icon: 'wallet', color: '#000', parentId: null },
]

const FRASES = [
  'agrega un pasaje en ómnibus que me costó un sol 20 a través de yape',
  'gasto de cuarenta y cinco soles en taxi ayer',
  'recibí doscientos soles de mi sueldo',
  'pagué veinte lucas de mercado',
  'compré en la farmacia treinta soles con efectivo',
]

for (const f of FRASES) {
  const r = parseTxText(f, cats)
  console.log('«' + f + '»')
  console.log('  ->', JSON.stringify({ kind: r.kind, amount: r.amount, currency: r.currency, concept: r.concept, method: r.paymentMethod, hint: r.accountHint, cat: r.categoryLabel, matched: r.matched.length }))
}
