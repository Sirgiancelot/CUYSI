// /api/cloud-backup — respaldo en la nube de la cuenta de Google activa.
//  GET                -> información del respaldo guardado (o { none: true })
//  POST               -> respaldar AHORA el estado actual de la app
//  POST ?restore=1    -> restaurar el respaldo guardado (borra y repuebla)
// Requiere sesión: se guarda en Settings (google_user_email) al iniciar sesión.
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { currentGoogleEmail, restoreBackupPayload, saveCloudBackup } from '@/lib/cloud'

export async function GET() {
  try {
    const email = await currentGoogleEmail()
    if (!email) return NextResponse.json({ none: true })
    const row = await db.cloudBackup.findUnique({ where: { email } })
    if (!row) return NextResponse.json({ none: true, email })
    return NextResponse.json({ email, updatedAt: row.updatedAt.toISOString(), sizeBytes: row.sizeBytes })
  } catch (err) {
    console.error('CLOUD_BACKUP_GET_ERROR', err)
    return NextResponse.json({ error: 'No se pudo leer el respaldo' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const email = await currentGoogleEmail()
    if (!email) return NextResponse.json({ error: 'Inicia sesión con tu cuenta de Google primero' }, { status: 401 })
    if (req.nextUrl.searchParams.get('restore') === '1') {
      const row = await db.cloudBackup.findUnique({ where: { email } })
      if (!row) return NextResponse.json({ error: 'Todavía no hay respaldo guardado para esta cuenta' }, { status: 404 })
      const payload = JSON.parse(row.data) as Record<string, unknown>
      const { counts } = await restoreBackupPayload(payload)
      return NextResponse.json({ ok: true, restored: true, backupAt: row.updatedAt.toISOString(), counts })
    }
    const { updatedAt, sizeBytes } = await saveCloudBackup(email)
    await db.setting.upsert({
      where: { key: 'cloud_auto_at' },
      update: { value: String(Date.now()) },
      create: { key: 'cloud_auto_at', value: String(Date.now()) },
    })
    return NextResponse.json({ ok: true, updatedAt: updatedAt.toISOString(), sizeBytes })
  } catch (err) {
    console.error('CLOUD_BACKUP_POST_ERROR', err)
    return NextResponse.json({ error: 'No se pudo procesar el respaldo' }, { status: 500 })
  }
}
