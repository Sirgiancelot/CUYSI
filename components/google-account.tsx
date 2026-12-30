'use client'

// ============================================================
// Cuenta de Google: inicio de sesión + respaldo y restauración automática.
//  · Sin sesión: botón «Iniciar sesión con Google».
//    - Si la app tiene NEXT_PUBLIC_GOOGLE_CLIENT_ID configurado, muestra el
//      botón OFICIAL de Google (Google Identity Services) y usa el JWT real.
//    - Si no, abre un cuadro para escribir tu correo de Google (modo directo:
//      el respaldo se guarda en el servidor de la app vinculado a ese correo).
//  · Con sesión: muestra la cuenta, la fecha del último respaldo y tres
//    acciones: Respaldar ahora / Restaurar respaldo / Cerrar sesión.
//  · AL INICIAR SESIÓN: si la cuenta ya tiene respaldo, se restaura solo y la
//    app recarga los datos; si es la primera vez, se crea el respaldo inicial.
//  · Auto-respaldo: cada cambio de datos se respalda solo (tope 60 s, en el
//    servidor). Ver lib/cloud.ts y /api/cloud-backup.
// ============================================================
import { useCallback, useEffect, useRef, useState } from 'react'
import { useApp } from '@/lib/store'
import { toast } from 'sonner'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { CloudUpload, History, LogOut, Loader2, Mail } from 'lucide-react'

interface GoogleSession {
  email: string
  name: string
  picture?: string
}

const LS_KEY = 'mw-google-user'

function loadSession(): GoogleSession | null {
  try {
    const raw = localStorage.getItem(LS_KEY)
    if (!raw) return null
    const s = JSON.parse(raw) as GoogleSession
    return s?.email?.includes('@') ? s : null
  } catch {
    return null
  }
}

function saveSession(s: GoogleSession | null) {
  try {
    if (s) localStorage.setItem(LS_KEY, JSON.stringify(s))
    else localStorage.removeItem(LS_KEY)
  } catch { /* sin storage */ }
}

/** Logo oficial de Google (G multicolor) */
function GoogleG({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.57 5.57 0 0 1-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09A11.99 11.99 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.29A7.2 7.2 0 0 1 4.89 12c0-.8.14-1.57.38-2.29V6.62H1.29a12 12 0 0 0 0 10.76l3.98-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.69 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z" />
    </svg>
  )
}

/** Decodifica el payload de un JWT de Google en el navegador */
function decodeJwtClient(jwt: string): { email?: string; name?: string; picture?: string } | null {
  try {
    const part = jwt.split('.')[1]
    if (!part) return null
    return JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/'))) as { email?: string; name?: string; picture?: string }
  } catch {
    return null
  }
}

interface CloudInfo {
  email?: string
  updatedAt?: string
  sizeBytes?: number
  none?: boolean
}

export function GoogleAccountCard() {
  const { load } = useApp()
  const [session, setSession] = useState<GoogleSession | null>(null)
  const [mounted, setMounted] = useState(false)
  const [busy, setBusy] = useState<'login' | 'backup' | 'restore' | 'logout' | null>(null)
  const [info, setInfo] = useState<CloudInfo | null>(null)
  const [demoOpen, setDemoOpen] = useState(false)
  const [emailInput, setEmailInput] = useState('')
  const [nameInput, setNameInput] = useState('')
  const [restoreOpen, setRestoreOpen] = useState(false)
  const gisButtonRef = useRef<HTMLDivElement | null>(null)
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID

  useEffect(() => {
    setMounted(true)
    const s = loadSession()
    setSession(s)
    void refreshInfo()
     
  }, [])

  const refreshInfo = useCallback(async () => {
    try {
      const res = await fetch('/api/cloud-backup', { cache: 'no-store' })
      setInfo((await res.json()) as CloudInfo)
    } catch {
      setInfo(null)
    }
  }, [])

  // Botón OFICIAL de Google (solo si hay client id configurado)
  useEffect(() => {
    if (!clientId || session) return
    const w = window as unknown as { google?: { accounts?: { id?: { initialize: (o: unknown) => void; renderButton: (el: HTMLElement, o: unknown) => void } } } }
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.onload = () => {
      try {
        w.google?.accounts?.id?.initialize({
          client_id: clientId,
          callback: (res: { credential?: string }) => {
            if (!res.credential) return
            const payload = decodeJwtClient(res.credential)
            if (payload?.email) void doLogin({ email: payload.email, name: payload.name ?? '', picture: payload.picture ?? '', credential: res.credential })
          },
        })
        if (gisButtonRef.current) {
          w.google?.accounts?.id?.renderButton(gisButtonRef.current, { theme: 'outline', size: 'large', text: 'signin_with', shape: 'pill', locale: 'es' })
        }
      } catch { /* si GIS falla, queda el modo directo */ }
    }
    script.onerror = () => { /* sin red a Google: el modo directo sigue disponible */ }
    document.body.appendChild(script)
    return () => { script.remove() }
     
  }, [clientId, session])

  async function doLogin(body: { email: string; name?: string; picture?: string; credential?: string }) {
    setBusy('login')
    try {
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const json = await res.json() as { ok?: boolean; error?: string; user?: GoogleSession; restored?: boolean; backupAt?: string | null }
      if (!res.ok || !json.ok || !json.user) throw new Error(json.error ?? 'No se pudo iniciar sesión')
      saveSession(json.user)
      setSession(json.user)
      setDemoOpen(false)
      setEmailInput(''); setNameInput('')
      // la restauración automática pudo cambiar TODOS los datos: recargar
      await load()
      await refreshInfo()
      if (json.restored) {
        const when = json.backupAt ? new Date(json.backupAt).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' }) : ''
        toast.success(`Datos restaurados de tu cuenta Google${when ? ` (respaldo del ${when})` : ''}`)
      } else {
        toast.success('Sesión iniciada: respaldo inicial creado con tus datos actuales')
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo iniciar sesión')
    } finally {
      setBusy(null)
    }
  }

  async function backupNow() {
    setBusy('backup')
    try {
      const res = await fetch('/api/cloud-backup', { method: 'POST' })
      const json = await res.json() as { ok?: boolean; error?: string; updatedAt?: string; sizeBytes?: number }
      if (!res.ok || !json.ok) throw new Error(json.error ?? 'No se pudo respaldar')
      setInfo({ email: session?.email, updatedAt: json.updatedAt, sizeBytes: json.sizeBytes })
      toast.success('Respaldo guardado en la nube de tu cuenta')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo respaldar')
    } finally {
      setBusy(null)
    }
  }

  async function restoreNow() {
    setBusy('restore')
    try {
      const res = await fetch('/api/cloud-backup?restore=1', { method: 'POST' })
      const json = await res.json() as { ok?: boolean; error?: string; backupAt?: string }
      if (!res.ok || !json.ok) throw new Error(json.error ?? 'No se pudo restaurar')
      await load()
      await refreshInfo()
      setRestoreOpen(false)
      toast.success(`Respaldo restaurado${json.backupAt ? ` (del ${new Date(json.backupAt).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' })})` : ''}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo restaurar')
    } finally {
      setBusy(null)
    }
  }

  async function logout() {
    setBusy('logout')
    try {
      await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'logout' }),
      })
      saveSession(null)
      setSession(null)
      setInfo(null)
      toast.info('Sesión cerrada. Tus datos siguen guardados en este dispositivo.')
    } finally {
      setBusy(null)
    }
  }

  function submitDemoLogin() {
    const email = emailInput.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      toast.error('Escribe un correo de Google válido (ej. tucorreo@gmail.com)')
      return
    }
    void doLogin({ email, name: nameInput.trim() })
  }

  const lastBackup = info?.updatedAt ? new Date(info.updatedAt).toLocaleString('es-PE', { dateStyle: 'medium', timeStyle: 'short' }) : null

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <GoogleG className="h-5 w-5" /> Cuenta de Google · Respaldo en la nube
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 px-4">
        <p className="text-sm text-muted-foreground">
          Guarda un respaldo de TODOS tus datos (movimientos, cuentas, categorías, preferencias y ajustes) vinculado a tu cuenta de Google.
          Al volver a iniciar sesión —en este u otro dispositivo— los datos se restauran automáticamente.
        </p>

        {mounted && !session && (
          <div className="space-y-2">
            {clientId ? (
              <div ref={gisButtonRef} className="min-h-10" />
            ) : (
              <Button
                onClick={() => setDemoOpen(true)}
                disabled={busy !== null}
                className="h-11 w-full gap-3 rounded-full border bg-white text-sm font-medium text-[#3c4043] shadow-sm hover:bg-gray-50 dark:bg-card dark:text-foreground dark:hover:bg-muted sm:w-auto sm:px-5"
                variant="outline"
              >
                {busy === 'login' ? <Loader2 className="h-4.5 w-4.5 animate-spin" /> : <GoogleG className="h-4.5 w-4.5" />}
                Iniciar sesión con Google
              </Button>
            )}
            <p className="text-xs text-muted-foreground">
              Se usará el correo que elijas para guardar y restaurar tu respaldo automáticamente.
            </p>
          </div>
        )}

        {mounted && session && (
          <div className="space-y-3">
            <div className="flex items-center gap-3 rounded-lg border p-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#4285F4] text-base font-bold text-white">
                {(session.name || session.email).charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{session.name || 'Cuenta de Google'}</p>
                <p className="truncate text-xs text-muted-foreground">{session.email}</p>
              </div>
            </div>
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <History className="h-3.5 w-3.5 shrink-0" />
              {lastBackup
                ? <>Último respaldo: <b className="font-semibold text-foreground">{lastBackup}</b>{info?.sizeBytes ? ` · ${(info.sizeBytes / 1024).toFixed(0)} KB` : ''}</>
                : 'Todavía no hay respaldo guardado para esta cuenta.'}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => void backupNow()} disabled={busy !== null} className="gap-2 bg-primary">
                {busy === 'backup' ? <Loader2 className="h-4 w-4 animate-spin" /> : <CloudUpload className="h-4 w-4" />} Respaldar ahora
              </Button>
              <Button onClick={() => setRestoreOpen(true)} disabled={busy !== null || !info?.updatedAt} variant="outline" className="gap-2">
                {busy === 'restore' ? <Loader2 className="h-4 w-4 animate-spin" /> : <History className="h-4 w-4" />} Restaurar respaldo
              </Button>
              <Button onClick={() => void logout()} disabled={busy !== null} variant="ghost" className="gap-2 text-muted-foreground">
                {busy === 'logout' ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />} Cerrar sesión
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              La app respalda sola tus cambios (cada minuto como máximo, cuando hay cambios). «Restaurar» reemplaza los datos actuales por el respaldo guardado.
            </p>
          </div>
        )}
      </CardContent>

      {/* Modo directo: escribir el correo de Google */}
      <Dialog open={demoOpen} onOpenChange={setDemoOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><GoogleG className="h-5 w-5" /> Iniciar sesión con Google</DialogTitle>
            <DialogDescription>
              Escribe tu correo de Google para vincular el respaldo de esta app a tu cuenta. Si ya tenías respaldo guardado con ese correo, se restaura automáticamente.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <label className="mb-1.5 block text-sm">Correo de Google</label>
              <Input type="email" value={emailInput} onChange={(e) => setEmailInput(e.target.value)} placeholder="tucorreo@gmail.com" aria-label="Correo de Google" onKeyDown={(e) => { if (e.key === 'Enter') submitDemoLogin() }} />
            </div>
            <div>
              <label className="mb-1.5 block text-sm">Nombre (opcional)</label>
              <Input value={nameInput} onChange={(e) => setNameInput(e.target.value)} placeholder="Tu nombre" aria-label="Nombre de la cuenta" onKeyDown={(e) => { if (e.key === 'Enter') submitDemoLogin() }} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDemoOpen(false)}>Cancelar</Button>
            <Button onClick={submitDemoLogin} disabled={busy === 'login'} className="gap-2 bg-primary">
              {busy === 'login' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />} Entrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirmación de restauración */}
      <AlertDialog open={restoreOpen} onOpenChange={setRestoreOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Restaurar el respaldo de {session?.email}?</AlertDialogTitle>
            <AlertDialogDescription>
              Se reemplazarán TODOS los datos actuales por los del respaldo guardado en la nube
              {lastBackup ? ` (del ${lastBackup})` : ''}. Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => void restoreNow()} className="bg-destructive text-white hover:bg-destructive/90">
              Sí, restaurar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  )
}
