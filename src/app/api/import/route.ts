import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

// ============================================================
// Importación de archivos bancarios (CSV, Excel, OFX/QFX).
//  POST multipart (campo "file")  -> detecta filas: {date, amount, description}
//  POST JSON (commit)             -> crea las transacciones en la cuenta elegida
// ============================================================

const MAX_ROWS = 3000

type ParsedRow = { date: string; amount: number; description: string }

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

function isoFromDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Convierte celdas crudas a texto (fechas de Excel incluidas). */
function cellToText(v: unknown): string {
  if (v == null) return ''
  if (v instanceof Date) return isoFromDate(v)
  return String(v).trim()
}

// ---------- OFX / QFX (SGML y XML) ----------

function parseOfx(text: string): ParsedRow[] {
  const rows: ParsedRow[] = []
  const blocks = text.split(/<STMTTRN>/i).slice(1)
  for (const b of blocks) {
    const end = b.search(/<\/STMTTRN>/i)
    const body = end >= 0 ? b.slice(0, end) : b
    const tag = (name: string): string => {
      const m = body.match(new RegExp(`<${name}>\\s*([^<\\r\\n]+)`, 'i'))
      return m ? m[1].trim() : ''
    }
    const rawDate = tag('DTPOSTED').replace(/\.\d+.*/, '').replace(/[^0-9]/g, '')
    if (rawDate.length < 8) continue
    const date = `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}`
    const amount = Number(tag('TRNAMT').replace(',', '.'))
    if (!Number.isFinite(amount)) continue
    const description = (tag('NAME') || tag('MEMO') || tag('PAYEE') || 'Movimiento OFX').slice(0, 120)
    rows.push({ date, amount, description })
    if (rows.length >= MAX_ROWS) break
  }
  return rows
}

// ---------- CSV / Excel ----------

/** Decodifica CSV: UTF-8 estricto; si no es válido (típico en exportaciones bancarias), latin1. */
function decodeCsvText(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return new TextDecoder('utf-8').decode(bytes.slice(3))
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

async function parseSheet(buffer: ArrayBuffer, isCsv: boolean): Promise<{ rows: string[][]; format: string }> {
  if (isCsv) {
    // Parser CSV propio: conserva fechas tal cual (sin re-formateos) y detecta separador , ; tab
    const rows = parseCsvGrid(decodeCsvText(buffer)).slice(0, MAX_ROWS)
    return { rows, format: 'CSV' }
  }
  const XLSX = await import('xlsx')
  const wb = XLSX.read(buffer, { cellDates: true, raw: false })
  const ws = wb.Sheets[wb.SheetNames[0]]
  const json = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '', raw: false })
  const rows = json.map((r) => r.map(cellToText)).filter((r) => r.some((c) => c !== ''))
  return { rows: rows.slice(0, MAX_ROWS), format: wb.SheetNames[0] || 'hoja 1' }
}

// ---------- CSV propio (soporta comillas, delimitador , ; tab y saltos en comillas) ----------

function detectDelim(text: string): string {
  const first = text.split(/\r?\n/).find((l) => l.trim() !== '') ?? ''
  let best = ','
  let bestN = -1
  for (const d of [',', ';', '\t', '|']) {
    let n = 0
    for (const c of first) if (c === d) n++
    if (n > bestN) { bestN = n; best = d }
  }
  return best
}

function parseCsvGrid(text: string): string[][] {
  const delim = detectDelim(text)
  const rows: string[][] = []
  let row: string[] = []
  let cur = ''
  let inQ = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (inQ) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cur += '"'; i++ } else inQ = false
      } else cur += ch
    } else if (ch === '"') inQ = true
    else if (ch === delim) { row.push(cur.trim()); cur = '' }
    else if (ch === '\n') { row.push(cur.trim()); rows.push(row); row = []; cur = '' }
    else if (ch !== '\r') cur += ch
  }
  if (cur !== '' || row.length > 0) { row.push(cur.trim()); rows.push(row) }
  return rows.filter((r) => r.some((c) => c !== ''))
}

export async function POST(req: NextRequest) {
  const contentType = req.headers.get('content-type') ?? ''

  // ---------- Fase 2: commit de filas mapeadas ----------
  if (contentType.includes('application/json')) {
    try {
      const body = (await req.json()) as {
        accountId?: string
        newAccount?: { name: string; currency: string }
        rows?: { date: string; amount: number; description?: string }[]
        skipDuplicates?: boolean
      }
      const rows = (body.rows ?? []).slice(0, MAX_ROWS)
      if (rows.length === 0) return NextResponse.json({ error: 'No hay filas para importar' }, { status: 400 })

      let accountId = body.accountId ?? ''
      if (!accountId && body.newAccount?.name) {
        const acc = await db.account.create({
          data: { name: body.newAccount.name.slice(0, 60), type: 'banco', currency: body.newAccount.currency || 'PEN', icon: 'bank', color: '#3B82F6' },
        })
        accountId = acc.id
      }
      const account = await db.account.findUnique({ where: { id: accountId } })
      if (!account) return NextResponse.json({ error: 'Cuenta destino no encontrada' }, { status: 400 })

      // Factor de conversión a la moneda base (Setting baseCurrency; Rate: unidades por 1 BASE)
      const settingsRows = await db.setting.findMany()
      const settings: Record<string, string> = {}
      settingsRows.forEach((s) => { settings[s.key] = s.value })
      const baseCur = settings.baseCurrency || 'PEN'
      const rates = await db.rate.findMany()
      const factorOf = (cur: string): number => {
        if (cur === baseCur) return 1
        const r = rates.find((x) => x.code === cur)
        return r && r.rate > 0 ? 1 / r.rate : 1
      }
      const factor = factorOf(account.currency)

      // Duplicados: misma fecha + mismo monto + misma descripción ya existentes en la cuenta
      let existingKeys = new Set<string>()
      if (body.skipDuplicates) {
        const existing = await db.transaction.findMany({
          where: { accountId: account.id, kind: { in: ['expense', 'income'] } },
          select: { date: true, amount: true, merchant: true },
        })
        existingKeys = new Set(existing.map((t) => `${t.date}|${t.amount.toFixed(2)}|${(t.merchant || '').toLowerCase().slice(0, 60)}`))
      }

      let created = 0
      let skipped = 0
      for (const r of rows) {
        const date = /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? r.date : ''
        const amount = Number(r.amount)
        if (!date || !Number.isFinite(amount) || amount === 0) { skipped++; continue }
        const description = (r.description ?? '').trim().slice(0, 120)
        const kind = amount < 0 ? 'expense' : 'income'
        const abs = Math.round(Math.abs(amount) * 100) / 100
        const key = `${date}|${abs.toFixed(2)}|${description.toLowerCase().slice(0, 60)}`
        if (body.skipDuplicates && existingKeys.has(key)) { skipped++; continue }
        existingKeys.add(key)
        await db.transaction.create({
          data: {
            kind, amount: abs, currency: account.currency, factor,
            amountBase: Math.round(abs * factor * 100) / 100,
            accountId: account.id, date,
            merchant: description, note: 'Importado de archivo', source: 'importado',
          },
        })
        created++
      }
      return NextResponse.json({ created, skipped, accountId: account.id, accountName: account.name })
    } catch (err) {
      console.error('IMPORT_COMMIT_ERROR', err)
      return NextResponse.json({ error: 'No se pudo importar los movimientos' }, { status: 400 })
    }
  }

  // ---------- Fase 1: detectar filas del archivo ----------
  try {
    const form = await req.formData()
    const file = form.get('file')
    if (!(file instanceof File)) return NextResponse.json({ error: 'Adjunta un archivo CSV, Excel o OFX' }, { status: 400 })
    if (file.size > 5 * 1024 * 1024) return NextResponse.json({ error: 'El archivo supera los 5 MB' }, { status: 400 })

    const name = file.name.toLowerCase()
    const buffer = await file.arrayBuffer()

    if (name.endsWith('.ofx') || name.endsWith('.qfx')) {
      const text = new TextDecoder('utf-8', { fatal: false }).decode(buffer)
      const rows = parseOfx(text)
      if (rows.length === 0) return NextResponse.json({ error: 'No se encontraron movimientos (<STMTTRN>) en el archivo OFX' }, { status: 422 })
      return NextResponse.json({ format: 'OFX', rows, headers: [] })
    }

    // CSV, XLSX, XLS: devolvemos la grilla cruda para que el cliente mapee columnas
    const { rows, format } = await parseSheet(buffer, name.endsWith('.csv') || name.endsWith('.txt'))
    if (rows.length === 0) return NextResponse.json({ error: 'El archivo no contiene filas legibles' }, { status: 422 })
    return NextResponse.json({ format, rows, headers: rows[0] ?? [] })
  } catch (err) {
    console.error('IMPORT_PARSE_ERROR', err)
    return NextResponse.json({ error: 'No se pudo leer el archivo. Prueba con CSV, Excel u OFX.' }, { status: 400 })
  }
}
