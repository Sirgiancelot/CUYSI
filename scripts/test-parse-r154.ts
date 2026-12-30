// Prueba rápida del parser R154: ingresos de negocios y transferencias.
import { parseTxText } from '../src/lib/parse'

const cases: string[] = [
  // INGRESOS (negocios del usuario + cuentas)
  'Ingresó 100 soles de plata coloidal por Interbank',
  'Ingresó 100 soles de plata coloidal a mis ahorros',
  'ingreso 200 de hornos yapa por yape',
  'Recibí 300 soles de cerámica por yape',
  'entró plata de la venta de cerámica al BCP',
  'me pagaron 150 soles de hornos yapa en efectivo',
  'cobré 500 soles de plata coloidal por transferencia al interbank',
  // TRANSFERENCIAS (sinónimos)
  'Se transfirió 500 de efectivo a yape',
  'se transfirió quinientos soles de efectivo a yape',
  'He transferido 200 de bcp a interbank',
  'he transferido de tal a tal',
  'transferí 100 a yape',
  'Transferencia de 300 de ahorros a efectivo',
  'Pase 300 de ahorros a efectivo',
  'pasé de efectivo a yape 200',
  'moví 300 de interbank a yape',
  'lleve 100 de efectivo a la caja de ahorros',
  'de efectivo a yape 50',
  // INGRESO que NO debe confundirse con transferencia
  'Me transfirieron 200 soles por yape',
  'me hicieron una transferencia de 300 soles al bcp',
  // GASTOS (regresión)
  'Gasté 50 soles en taxi pagado con yape',
  'pagué 42.50 en el mercado con mi cuenta BCP',
  'agrega un pasaje en omnibus que me costó un sol 20 através de yape que es una aplicación del banco BCP',
  'gasto 20 soles en pan',
  // NEGOCIO dicho con palabra de cuenta (protección de concepto)
  'ingresó 100 soles de hornos yape',
]

for (const t of cases) {
  const p = parseTxText(t)
  const kind = (p.kind ?? '—').padEnd(9)
  const amt = p.amount != null ? String(p.amount) : '—'
  const cur = p.currency ?? '—'
  const acc = p.accountHint ?? '—'
  const to = p.toAccountHint ?? '—'
  console.log(`${kind} | ${amt.padEnd(6)} ${cur.padEnd(3)} | acc=${acc.padEnd(9)} to=${to.padEnd(9)} | "${p.concept}"  ← ${t}`)
}
