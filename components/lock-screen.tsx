'use client'

// Pantalla de bloqueo de la app: PIN de 4-6 dígitos + biométrico
// (huella/rostro vía WebAuthn cuando el dispositivo lo soporta).
// Se muestra al abrir la app mientras lockEnabled=1 y no se ha
// desbloqueado en esta sesión.

import { useEffect, useRef, useState } from 'react'
import { hashPin, verifyBiometric, biometricAvailable } from '@/lib/notify'
import { Button } from '@/components/ui/button'
import { Delete, Fingerprint, ShieldCheck, Lock } from 'lucide-react'
import { cn } from '@/lib/utils'

const UNLOCK_KEY = 'mw-unlocked-session'

export function isLockedNow(lockEnabled: string | undefined): boolean {
  if (typeof window === 'undefined') return false
  if (lockEnabled !== '1') return false
  return sessionStorage.getItem(UNLOCK_KEY) !== '1'
}

export function lockAppNow() {
  if (typeof window !== 'undefined') sessionStorage.removeItem(UNLOCK_KEY)
}

export function unlockSession() {
  if (typeof window !== 'undefined') sessionStorage.setItem(UNLOCK_KEY, '1')
}

export function LockScreen({ pinSalt, pinHash, biometricEnabled }: { pinSalt: string; pinHash: string; biometricEnabled: boolean }) {
  const [pin, setPin] = useState('')
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  const [bioFailed, setBioFailed] = useState(false)
  const triedBio = useRef(false)

  const unlock = () => {
    sessionStorage.setItem(UNLOCK_KEY, '1')
    // recarga suave para que el shell relea la sesión
    window.dispatchEvent(new Event('mw-unlocked'))
  }

  const tryPin = async (value: string) => {
    const hash = await hashPin(value, pinSalt)
    if (hash === pinHash) unlock()
    else {
      setError(true)
      setPin('')
      setTimeout(() => setError(false), 700)
    }
  }

  const tryBiometric = async () => {
    setBusy(true)
    const ok = await verifyBiometric()
    setBusy(false)
    if (ok) unlock()
    else setBioFailed(true)
  }

  // intento automático de biometría una vez al montar (vía evento externo)
  useEffect(() => {
    if (!biometricEnabled || !biometricAvailable() || triedBio.current) return
    triedBio.current = true
    const id = setTimeout(() => void tryBiometric(), 250)
    return () => clearTimeout(id)
  }, [])

  function press(d: string) {
    if (pin.length >= 6 || busy) return
    const next = pin + d
    setPin(next)
    void tryPinIfLength(next)
  }

  // el PIN se valida al presionar "OK" o al llegar a 6 dígitos;
  // además un botón OK permite PINs de 4-5 dígitos
  async function tryPinIfLength(value: string) {
    if (value.length === 6) {
      const hash = await hashPin(value, pinSalt)
      if (hash === pinHash) unlock()
      else {
        setError(true)
        setPin('')
        setTimeout(() => setError(false), 700)
      }
    }
  }

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-background/95 backdrop-blur-xl">
      <div className="gradient-brand-dark mb-6 flex h-16 w-16 items-center justify-center rounded-2xl text-white shadow-lg">
        <ShieldCheck className="h-8 w-8" />
      </div>
      <h1 className="text-xl font-bold">Mi Billetera bloqueada</h1>
      <p className="mt-1 text-sm text-muted-foreground">Ingresa tu PIN para continuar</p>

      <div className={cn('mt-6 flex items-center gap-3', error && 'animate-pulse')}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <span
            key={i}
            className={cn(
              'h-3.5 w-3.5 rounded-full border-2 transition-colors',
              pin.length > i ? 'border-primary bg-primary' : 'border-muted-foreground/40',
              error && 'border-red-500 bg-red-500/50',
            )}
          />
        ))}
      </div>
      <p className={cn('mt-2 h-4 text-xs', error ? 'text-red-500' : 'text-muted-foreground')}>
        {error ? 'PIN incorrecto, intenta de nuevo' : bioFailed ? 'Biometría cancelada · usa el PIN' : ''}
      </p>

      <div className="mt-4 grid w-[16.5rem] grid-cols-3 gap-3">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button
            key={d}
            onClick={() => press(d)}
            className="h-14 rounded-xl border bg-card text-xl font-semibold shadow-sm transition-colors hover:bg-muted active:scale-95"
          >
            {d}
          </button>
        ))}
        <button
          onClick={() => void tryBiometric()}
          disabled={!biometricEnabled || !biometricAvailable()}
          className="flex h-14 items-center justify-center rounded-xl border bg-card text-muted-foreground shadow-sm transition-colors hover:bg-muted active:scale-95 disabled:opacity-30"
          aria-label="Desbloquear con biometría"
        >
          <Fingerprint className="h-6 w-6" />
        </button>
        <button
          onClick={() => press('0')}
          className="h-14 rounded-xl border bg-card text-xl font-semibold shadow-sm transition-colors hover:bg-muted active:scale-95"
        >
          0
        </button>
        <button
          onClick={() => setPin((p) => p.slice(0, -1))}
          className="flex h-14 items-center justify-center rounded-xl border bg-card text-muted-foreground shadow-sm transition-colors hover:bg-muted active:scale-95"
          aria-label="Borrar dígito"
        >
          <Delete className="h-6 w-6" />
        </button>
      </div>

      <Button
        className="mt-5 w-[16.5rem] gap-2 bg-primary"
        disabled={pin.length < 4 || busy}
        onClick={async () => {
          setBusy(true)
          await tryPin(pin)
          setBusy(false)
        }}
      >
        <Lock className="h-4 w-4" /> Desbloquear
      </Button>
      <p className="mt-6 max-w-xs text-center text-xs text-muted-foreground">
        Tus datos nunca salen del dispositivo: el PIN se verifica localmente y la biometría usa el sensor del equipo.
      </p>
    </div>
  )
}
