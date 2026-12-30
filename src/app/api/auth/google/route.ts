// POST /api/auth/google — inicio de sesión con Google + respaldo/restauración.
//
// Cuerpos aceptados:
//  · { email, name?, picture?, credential? } -> iniciar sesión:
//      1) Registra/actualiza la cuenta de Google.
//      2) Guarda la sesión en Settings (google_user_email) para el auto-respaldo.
//      3) SI existe un respaldo en la nube de ese correo -> lo restaura
//         automáticamente (así al volver a iniciar sesión reaparece todo).
//      4) Si NO existía -> crea el primer respaldo en ese instante.
//  · { action: 'logout' } -> cierra la sesión (los datos del dispositivo se
//    conservan; solo deja de apuntar al respaldo de esa cuenta).
//
// El campo `credential` es el JWT de Google Identity Services (se usa cuando la
// app está configurada con NEXT_PUBLIC_GOOGLE_CLIENT_ID): se decodifica aquí
// para obtener email/nombre/foto verificados por Google en el navegador.
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { restoreBackupPayload, saveCloudBackup } from '@/lib/cloud'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/** Decodifica el payload de un JWT de Google (sin verificación de red). */
function decodeJwt(jwt: string): { email?: string; name?: string; picture?: string } | null {
  try {
    const part = jwt.split('.')[1]
    if (!part) return null
    const json = Buffer.from(part.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')
    return JSON.parse(json) as { email?: string; name?: string; picture?: string }
  } catch {
    return null
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      action?: string
      email?: string
      name?: string
      picture?: string
      credential?: string
    }

    // ---------- Cerrar sesión ----------
    if (body.action === 'logout') {
      for (const key of ['google_user_email', 'cloud_auto_at']) {
        await db.setting.deleteMany({ where: { key } })
      }
      return NextResponse.json({ ok: true })
    }

    // ---------- Iniciar sesión ----------
    let email = (body.email ?? '').trim().toLowerCase()
    let name = (body.name ?? '').trim()
    let picture = (body.picture ?? '').trim()
    if (body.credential) {
      const payload = decodeJwt(body.credential)
      if (payload?.email) {
        email = payload.email.trim().toLowerCase()
        name = name || (payload.name ?? '')
        picture = picture || (payload.picture ?? '')
      }
    }
    if (!EMAIL_RE.test(email)) {
      return NextResponse.json({ error: 'Escribe un correo de Google válido (ej. tucorreo@gmail.com)' }, { status: 400 })
    }

    const user = await db.googleUser.upsert({
      where: { email },
      update: { name, picture, lastLogin: new Date() },
      create: { email, name, picture },
    })

    // sesión activa: habilita el auto-respaldo tras cada cambio de datos
    const session = await db.setting.findUnique({ where: { key: 'google_user_email' } })
    if (session) {
      await db.setting.update({ where: { key: 'google_user_email' }, data: { value: email } })
    } else {
      await db.setting.create({ data: { key: 'google_user_email', value: email } })
    }

    // ¿hay respaldo guardado de esta cuenta? -> restaurar automáticamente
    const backup = await db.cloudBackup.findUnique({ where: { email } })
    let restored = false
    let backupAt: string | null = null
    if (backup) {
      try {
        const payload = JSON.parse(backup.data) as Record<string, unknown>
        await restoreBackupPayload(payload)
        restored = true
        backupAt = backup.updatedAt.toISOString()
      } catch (err) {
        console.error('GOOGLE_AUTO_RESTORE_ERROR', err)
        // restauración fallida: se continúa con los datos actuales
        await saveCloudBackup(email)
      }
    } else {
      // primera vez con esta cuenta: respaldo inicial con los datos actuales
      await saveCloudBackup(email)
    }

    return NextResponse.json({
      ok: true,
      user: { email: user.email, name: user.name, picture: user.picture },
      restored,
      backupAt,
    })
  } catch (err) {
    console.error('AUTH_GOOGLE_ERROR', err)
    return NextResponse.json({ error: 'No se pudo iniciar sesión con Google' }, { status: 500 })
  }
}
