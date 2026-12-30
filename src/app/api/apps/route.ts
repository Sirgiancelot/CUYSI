import { NextRequest, NextResponse } from 'next/server'
import { randomUUID, randomBytes } from 'crypto'
import { db } from '@/lib/db'
import { maybeAutoCloudBackup } from '@/lib/cloud'

// Aplicaciones conectadas al panel de Mi Billetera (R142).
//
// Cada aplicación externa que el usuario quiere enlazar al panel se registra
// aquí y recibe SU PROPIA LLAVE de API (mbk_…). Con esa llave la app puede:
//   · POST /api/ingest  → empujar ingresos/gastos REALES al panel
//   · GET  /api/ingest  → leer lo que ella misma registró
// Las llaves viven en la tabla Setting bajo la clave «connectedApps» (JSON),
// igual que el resto de ajustes: sobreviven recargas y respaldos.
//
//   GET    /api/apps          → lista de apps (llave ENMASCARADA)
//   POST   /api/apps {name}   → registra una app y devuelve la llave COMPLETA
//                             (se muestra UNA sola vez; después queda oculta)
//   DELETE /api/apps?id=…     → revoca (elimina) una app

const KEY_SETTING = 'connectedApps'

export interface ConnectedApp {
  id: string
  name: string
  key: string
  color: string
  createdAt: string
  lastSeen?: string
  pushes?: number
}

const COLORES = ['#3B82F6', '#EC4899', '#10B981', '#F59E0B', '#8B5CF6', '#14B8A6', '#F97316']

async function readApps(): Promise<ConnectedApp[]> {
  try {
    const row = await db.setting.findUnique({ where: { key: KEY_SETTING } })
    const list = JSON.parse(row?.value ?? '[]') as ConnectedApp[]
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

async function writeApps(list: ConnectedApp[]): Promise<void> {
  const value = JSON.stringify(list)
  const existing = await db.setting.findUnique({ where: { key: KEY_SETTING } })
  if (existing) await db.setting.update({ where: { key: KEY_SETTING }, data: { value } })
  else await db.setting.create({ data: { key: KEY_SETTING, value } })
}

function maskKey(key: string): string {
  return `${key.slice(0, 4)}…${key.slice(-4)}`
}

export async function GET() {
  const apps = await readApps()
  return NextResponse.json({
    items: apps.map((a) => ({
      id: a.id,
      name: a.name,
      color: a.color,
      createdAt: a.createdAt,
      lastSeen: a.lastSeen ?? null,
      pushes: a.pushes ?? 0,
      keyMasked: maskKey(a.key),
    })),
  })
}

export async function POST(req: NextRequest) {
  let body: { name?: string }
  try {
    body = (await req.json()) as typeof body
  } catch {
    return NextResponse.json({ error: 'Cuerpo inválido' }, { status: 400 })
  }
  const name = String(body.name ?? '').trim().slice(0, 40)
  if (!name) return NextResponse.json({ error: 'Ponle un nombre a la aplicación' }, { status: 400 })

  const apps = await readApps()
  if (apps.length >= 20) {
    return NextResponse.json({ error: 'Límite de 20 aplicaciones alcanzado. Revoca alguna primero.' }, { status: 400 })
  }
  if (apps.some((a) => a.name.toLowerCase() === name.toLowerCase())) {
    return NextResponse.json({ error: 'Ya existe una aplicación con ese nombre' }, { status: 400 })
  }

  const app: ConnectedApp = {
    id: randomUUID(),
    name,
    key: `mbk_${randomBytes(24).toString('hex')}`,
    color: COLORES[apps.length % COLORES.length],
    createdAt: new Date().toISOString(),
    pushes: 0,
  }
  apps.push(app)
  await writeApps(apps)
  void maybeAutoCloudBackup()
  // La llave COMPLETA vuelve solo aquí: la próxima consulta ya va enmascarada.
  return NextResponse.json({ item: app })
}

export async function DELETE(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Falta el id' }, { status: 400 })
  const apps = await readApps()
  const filtered = apps.filter((a) => a.id !== id)
  if (filtered.length === apps.length) return NextResponse.json({ error: 'Aplicación no encontrada' }, { status: 404 })
  await writeApps(filtered)
  void maybeAutoCloudBackup()
  return NextResponse.json({ ok: true })
}
