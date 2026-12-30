import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

// GET /api/photo?id=<transactionId> -> carga diferida del comprobante fotográfico.
// La lista de transacciones nunca incluye la foto: solo se descarga al abrirla.
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Falta el id' }, { status: 400 })
  const tx = await db.transaction.findUnique({ where: { id }, select: { photo: true } })
  if (!tx || !tx.photo) return NextResponse.json({ error: 'Sin comprobante' }, { status: 404 })
  return NextResponse.json({ photo: tx.photo })
}

// PUT /api/photo?id=<transactionId> { photo: dataURL | null } -> guardar o quitar comprobante
export async function PUT(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Falta el id' }, { status: 400 })
  const body = await req.json()
  const photo: string | null = body.photo ?? null
  await db.transaction.update({ where: { id }, data: { photo, hasPhoto: !!photo } })
  return NextResponse.json({ ok: true, hasPhoto: !!photo })
}
