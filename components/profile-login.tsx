'use client'

// ============================================================
// Ventana de INICIO DE SESIÓN que se abre al tocar el icono de
// perfil (junto a «Mi Billetera», esquina superior izquierda).
// Opciones: correo electrónico, Google, Facebook o Instagram.
//  · GOOGLE: además de iniciar sesión activa el RESPALDO
//    AUTOMÁTICO EN LA NUBE — todos los datos se guardan solos
//    en la cuenta y se restauran en cualquier dispositivo.
//  · Correo / Facebook / Instagram: crean una sesión LOCAL en
//    este dispositivo (sin respaldo en la nube). El usuario ve
//    la diferencia explicada en la propia ventana.
// ============================================================
import { useCallback, useEffect, useState } from 'react'
import { useApp } from '@/lib/store'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { GoogleAccountCard } from '@/components/google-account'
import { ArrowLeft, Loader2, Mail } from 'lucide-react'

type Provider = 'email' | 'facebook' | 'instagram'

interface LocalSession {
  provider: Provider
  email: string
  name: string
}

const GOOGLE_LS_KEY = 'mw-google-user'
const LOCAL_LS_KEY = 'mw-local-user'

function loadLocal(): LocalSession | null {
  try {
    const raw = localStorage.getItem(LOCAL_LS_KEY)
    if (!raw) return null
    const s = JSON.parse(raw) as LocalSession
    return s?.email ? s : null
  } catch {
    return null
  }
}

function saveLocal(s: LocalSession | null) {
  try {
    if (s) localStorage.setItem(LOCAL_LS_KEY, JSON.stringify(s))
    else localStorage.removeItem(LOCAL_LS_KEY)
  } catch { /* sin storage */ }
}

function hasGoogleSession(): boolean {
  try {
    const raw = localStorage.getItem(GOOGLE_LS_KEY)
    if (!raw) return false
    const s = JSON.parse(raw) as { email?: string }
    return !!s?.email?.includes('@')
  } catch {
    return false
  }
}

/** Logo de Google (G multicolor) */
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

/** Logo de Facebook (f blanco sobre azul) */
function FacebookF({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="12" fill="#1877F2" />
      <path fill="#ffffff" d="M16.7 15.54l.54-3.52h-3.37V9.72c0-.96.47-1.9 1.98-1.9h1.53V4.81s-1.39-.24-2.72-.24c-2.78 0-4.6 1.69-4.6 4.74v2.71H6.94v3.52h3.12V24a12.1 12.1 0 0 0 3.81 0v-8.46h2.83z" />
    </svg>
  )
}

/** Logo de Instagram (cámara) */
function InstagramIg({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <defs>
        <radialGradient id="ig-grad" cx="30%" cy="107%" r="150%">
          <stop offset="0%" stopColor="#fdf497" />
          <stop offset="5%" stopColor="#fdf497" />
          <stop offset="45%" stopColor="#fd5949" />
          <stop offset="60%" stopColor="#d6249f" />
          <stop offset="90%" stopColor="#285AEB" />
        </radialGradient>
      </defs>
      <rect x="1" y="1" width="22" height="22" rx="6.5" fill="url(#ig-grad)" />
      <rect x="5.2" y="5.2" width="13.6" height="13.6" rx="4.4" fill="none" stroke="#ffffff" strokeWidth="1.8" />
      <circle cx="12" cy="12" r="3.4" fill="none" stroke="#ffffff" strokeWidth="1.8" />
      <circle cx="16.6" cy="7.4" r="1.15" fill="#ffffff" />
    </svg>
  )
}

const PROVIDER_LABEL: Record<Provider, string> = {
  email: 'correo electrónico',
  facebook: 'Facebook',
  instagram: 'Instagram',
}

export function ProfileLoginDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const setSetting = useApp((s) => s.setSetting)
  const [mounted, setMounted] = useState(false)
  const [google, setGoogle] = useState(false) // vista de la tarjeta de Google
  const [local, setLocal] = useState<LocalSession | null>(null)
  const [form, setForm] = useState<Provider | null>(null)
  const [emailInput, setEmailInput] = useState('')
  const [passwordInput, setPasswordInput] = useState('')
  const [nameInput, setNameInput] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setMounted(true)
    setLocal(loadLocal())
    setGoogle(hasGoogleSession()) // si ya hay sesión de Google, va directo a su tarjeta
  }, [])

  const loginLocal = useCallback(async (provider: Provider, email: string, name: string) => {
    setBusy(true)
    try {
      const s: LocalSession = { provider, email, name }
      saveLocal(s)
      setLocal(s)
      setForm(null)
      setEmailInput('')
      setPasswordInput('')
      setNameInput('')
      // el nombre del perfil en el menú refleja la sesión iniciada
      const displayName = name || email.split('@')[0]
      await setSetting('profileName', displayName)
      toast.success(`Sesión iniciada como ${displayName}`, {
        description: provider === 'email'
          ? 'Tus datos se guardan en este dispositivo. Para respaldo automático en la nube, usa Google.'
          : `Cuenta de ${PROVIDER_LABEL[provider]} vinculada en este dispositivo. Para respaldo automático en la nube, usa Google.`,
      })
    } finally {
      setBusy(false)
    }
  }, [setSetting])

  function submitEmail() {
    const email = emailInput.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      toast.error('Escribe un correo válido (ej. tucorreo@gmail.com)')
      return
    }
    if (passwordInput.trim().length < 4) {
      toast.error('Escribe una contraseña (mínimo 4 caracteres)')
      return
    }
    void loginLocal('email', email, nameInput.trim())
  }

  function submitLocal() {
    if (!form) return
    const email = emailInput.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      toast.error('Escribe un correo válido (ej. tucorreo@gmail.com)')
      return
    }
    if (passwordInput.trim().length < 4) {
      toast.error('Escribe una contraseña (mínimo 4 caracteres)')
      return
    }
    void loginLocal(form, email, nameInput.trim())
  }

  function logoutLocal() {
    saveLocal(null)
    setLocal(null)
    toast.info('Sesión cerrada. Tus datos siguen guardados en este dispositivo.')
  }

  const backToOptions = (
    <button
      onClick={() => { setGoogle(false); setForm(null) }}
      className="mb-1 flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
    >
      <ArrowLeft className="h-4 w-4" /> Elegir otro modo
    </button>
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* R52: ventana MÁS RECTANGULAR (el lado largo es el vertical) y con
          fondo gaussiano transparente detrás (desenfoque de todo lo que hay
          detrás de la pantalla de logueo). */}
      <DialogContent
        className="max-h-[85vh] overflow-y-auto sm:max-w-[19.5rem]"
        overlayClassName="backdrop-blur-md bg-black/30"
      >
        <DialogHeader>
          <DialogTitle>Iniciar sesión</DialogTitle>
          <DialogDescription>
            Elige cómo quieres entrar. Con una cuenta de <b className="font-semibold text-foreground">Google</b> tendrás
            respaldo en la nube automático: todos tus datos se guardan solos ahí.
          </DialogDescription>
        </DialogHeader>

        {!mounted ? null : google ? (
          <div>
            {backToOptions}
            <GoogleAccountCard />
          </div>
        ) : local ? (
          <div className="space-y-3">
            <div className="flex items-center gap-3 rounded-lg border p-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/15">
                {local.provider === 'email' && <Mail className="h-5 w-5 text-primary" />}
                {local.provider === 'facebook' && <FacebookF className="h-6 w-6" />}
                {local.provider === 'instagram' && <InstagramIg className="h-6 w-6" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{local.name || 'Mi perfil'}</p>
                <p className="truncate text-xs text-muted-foreground">{local.email}</p>
              </div>
              <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[0.625rem] font-semibold uppercase tracking-wide text-muted-foreground">
                {PROVIDER_LABEL[local.provider]}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              Sesión guardada en este dispositivo. Tus datos se quedan aquí; para que se guarden
              también en la nube de forma automática, entra con Google.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" className="gap-2" onClick={() => { setLocal(null); setGoogle(true) }}>
                <GoogleG className="h-4 w-4" /> Pasarme a Google (respaldo en la nube)
              </Button>
              <Button variant="ghost" className="gap-2 text-muted-foreground" onClick={logoutLocal}>
                Cerrar sesión
              </Button>
            </div>
          </div>
        ) : form ? (
          /* Formulario breve para las sesiones LOCALES de Instagram/Facebook */
          <div className="space-y-3">
            <button
              onClick={() => setForm(null)}
              className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <ArrowLeft className="h-4 w-4" /> Volver
            </button>
            <div className="flex items-center gap-2 text-sm font-semibold">
              {form === 'facebook' && <FacebookF className="h-5 w-5" />}
              {form === 'instagram' && <InstagramIg className="h-5 w-5" />}
              Entrar con {PROVIDER_LABEL[form]}
            </div>
            <div>
              <label className="mb-1.5 block text-sm">Correo electrónico</label>
              <Input
                type="email"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="tucorreo@gmail.com"
                aria-label="Correo electrónico"
                onKeyDown={(e) => { if (e.key === 'Enter') submitLocal() }}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm">Contraseña</label>
              <Input
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Tu contraseña"
                aria-label="Contraseña"
                onKeyDown={(e) => { if (e.key === 'Enter') submitLocal() }}
              />
            </div>
            <Button onClick={submitLocal} disabled={busy} className="w-full gap-2 bg-primary">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Entrar
            </Button>
            <p className="text-xs text-muted-foreground">
              Esta sesión es local: tus datos se guardan solo en este dispositivo.
              Para respaldo automático en la nube, usa Google.
            </p>
          </div>
        ) : (
          /* ============================================================
             VISTA INICIAL (se abre AL TOCAR el botón del perfil):
             1.º LAS CASILLAS de correo y contraseña, ya abiertas. Las
                etiquetas «Correo electrónico» y «Contraseña» van ALINEADAS
                A LA IZQUIERDA, empezando donde empieza su recuadro (R52).
             2.º «Continuar con:» (a la derecha) sobre UNA SOLA FILA
                HORIZONTAL de ICONOS: correo, Google, Facebook e Instagram.
             ============================================================ */
          <div className="space-y-3">
            {/* Casillas de la 1.ª opción: continuar con correo electrónico.
                R51: el correo va CENTRADO (columna estrecha al centro) y la
                contraseña DEBAJO. R52: etiquetas a la IZQUIERDA. */}
            <div className="mx-auto w-full max-w-[16.5rem] space-y-2">
              <div>
                <label className="mb-1 block text-left text-xs font-medium text-muted-foreground">Correo electrónico</label>
                <Input
                  type="email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="tucorreo@gmail.com"
                  aria-label="Correo electrónico"
                  className="h-10 text-center text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-left text-xs font-medium text-muted-foreground">Contraseña</label>
                <Input
                  type="password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Tu contraseña"
                  aria-label="Contraseña"
                  className="h-10 text-center text-sm"
                  onKeyDown={(e) => { if (e.key === 'Enter') submitEmail() }}
                />
              </div>
            </div>

            {/* R52: «Continuar con:» al lado DERECHO, encima de la fila de
                iconos; los 4 botones son SOLO ICONOS en una línea horizontal,
                en el orden: correo · Google · Facebook · Instagram. */}
            <div className="mx-auto w-full max-w-[16.5rem]">
              <p className="mb-1.5 text-right text-xs font-medium text-muted-foreground">Continuar con:</p>
              <div className="flex items-center justify-center gap-2.5">
                {/* 1.º Correo electrónico: envía las casillas de arriba */}
                <button
                  onClick={submitEmail}
                  disabled={busy}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-white transition-opacity hover:opacity-90 disabled:opacity-60"
                  title="Continuar con correo electrónico"
                  aria-label="Continuar con correo electrónico"
                >
                  {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Mail className="h-5 w-5" />}
                </button>
                {/* 2.º Google (respaldo en la nube) */}
                <button
                  onClick={() => setGoogle(true)}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border bg-white shadow-sm transition-colors hover:bg-gray-50 dark:bg-card dark:hover:bg-muted"
                  title="Continuar con Google (respaldo en la nube)"
                  aria-label="Continuar con Google"
                >
                  <GoogleG className="h-5 w-5" />
                </button>
                {/* 3.º Facebook */}
                <button
                  onClick={() => setForm('facebook')}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
                  title="Continuar con Facebook"
                  aria-label="Continuar con Facebook"
                >
                  <FacebookF className="h-10 w-10" />
                </button>
                {/* 4.º Instagram */}
                <button
                  onClick={() => setForm('instagram')}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
                  title="Continuar con Instagram"
                  aria-label="Continuar con Instagram"
                >
                  <InstagramIg className="h-10 w-10" />
                </button>
              </div>
            </div>

            <p className="text-center text-xs text-muted-foreground">
              Con <b className="font-semibold text-foreground">Google</b> tus datos se guardan y restauran solos en la nube.
              Las demás opciones crean una sesión local en este dispositivo.
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
