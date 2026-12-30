'use client'

// Tarjetas nuevas de Ajustes: recordatorios inteligentes, seguridad
// (PIN + biométrico) y copia de seguridad/sync. Todo desbloqueado.

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useApp } from '@/lib/store'
import { toast } from 'sonner'
import { hashPin, randomSalt, registerBiometric, biometricAvailable, localSnapshots, saveAutoSnapshot, type BackupSnapshot } from '@/lib/notify'
import { lockAppNow, unlockSession } from '@/components/lock-screen'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { BellRing, ShieldCheck, DatabaseBackup, Download, Upload, Loader2, Lock, Fingerprint, RotateCcw, Trash2 } from 'lucide-react'

function downloadJson(obj: unknown, filename: string) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export function RemindersCard() {
  const { data, setSetting } = useApp()
  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false)
  if (!data) return null
  const enabled = data.settings.expenseReminder === '1'
  const hour = data.settings.expenseReminderHour || '20'
  // Preferencias por tipo (como "Notificaciones" en la app de referencia):
  // sin clave guardada se asume activado para no perder avisos.
  const notifOn = (key: string) => (mounted ? data.settings[key] !== '0' : true)
  const toggleNotif = (key: string) => (v: boolean) => void setSetting(key, v ? '1' : '0')

  const ROWS: { key: string; title: string; desc: string }[] = [
    { key: 'notifCuentas', title: 'Cuentas', desc: 'Avisa cuando el saldo o el crédito se salga de tus límites.' },
    { key: 'notifPendientes', title: 'Registros por confirmar', desc: 'Movimientos importados o automáticos pendientes de revisar.' },
    { key: 'notifPresupuestos', title: 'Presupuestos', desc: 'Alerta y control de presupuestos al borde del límite.' },
    { key: 'notifPagos', title: 'Pagos planificados', desc: 'Avisos de pagos e ingresos programados que vencen pronto.' },
    { key: 'notifDeudas', title: 'Deudas', desc: 'Recuerda la fecha de pago de tus deudas y préstamos.' },
    { key: 'notifIngresos', title: 'Ingresos', desc: 'Resumen de los ingresos registrados en el día.' },
    { key: 'notifTasas', title: 'Actualización de tasas', desc: 'Te avisa si las tasas de cambio llevan más de 7 días sin actualizar.' },
  ]

  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><BellRing className="h-5 w-5 text-primary" /> Notificaciones</CardTitle></CardHeader>
      <CardContent className="space-y-1 px-4">
        <p className="pb-1 text-sm text-muted-foreground">Elige qué avisos quieres ver en la campana. Los alertas se generan con tus datos reales.</p>
        <div className="flex items-center justify-between py-2">
          <div>
            <p className="text-sm font-medium">Recordatorio de registro</p>
            <p className="text-xs text-muted-foreground">Si no registraste nada hoy, la campana te avisa a la hora elegida.</p>
          </div>
          <Switch
            checked={mounted ? enabled : false}
            onCheckedChange={(v) => void setSetting('expenseReminder', v ? '1' : '0')}
            aria-label="Activar recordatorio de registro"
          />
        </div>
        {enabled && (
          <div className="flex items-center justify-between py-1">
            <p className="text-sm text-muted-foreground">Hora del recordatorio</p>
            <Select value={hour} onValueChange={(v) => void setSetting('expenseReminderHour', v)}>
              <SelectTrigger className="w-28" aria-label="Hora del recordatorio"><SelectValue /></SelectTrigger>
              <SelectContent>
                {['18', '19', '20', '21', '22'].map((h) => <SelectItem key={h} value={h}>{h}:00</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        )}
        <div className="divide-y border-t">
          {ROWS.map((row) => (
            <div key={row.key} className="flex items-center justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <p className="text-sm font-medium">{row.title}</p>
                <p className="text-xs text-muted-foreground">{row.desc}</p>
              </div>
              <Switch checked={notifOn(row.key)} onCheckedChange={toggleNotif(row.key)} aria-label={`Notificaciones de ${row.title}`} />
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

export function SecurityCard() {
  const { data, setSetting } = useApp()
  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false)
  const [pin, setPin] = useState('')
  const [pin2, setPin2] = useState('')
  const [current, setCurrent] = useState('')
  const [busy, setBusy] = useState(false)
  const [removeOpen, setRemoveOpen] = useState(false)
  if (!data) return null

  const hasPin = data.settings.lockEnabled === '1' && !!data.settings.pinHash
  const bioOk = biometricAvailable()
  const bioOn = data.settings.biometricEnabled === '1'

  async function savePin() {
    if (pin.length < 4 || pin !== pin2) return
    setBusy(true)
    try {
      const salt = data?.settings.pinSalt || randomSalt()
      if (!data?.settings.pinSalt) await setSetting('pinSalt', salt)
      await setSetting('pinHash', await hashPin(pin, salt))
      await setSetting('lockEnabled', '1')
      // la sesión actual sigue desbloqueada: el PIN pide al abrir de nuevo
      unlockSession()
      toast.success('PIN activado: la app se bloqueará la próxima vez que la abras')
      setPin(''); setPin2('')
    } finally { setBusy(false) }
  }

  async function changePin() {
    if (!hasPin || !data) return
    if (current.length < 4) { toast.error('Ingresa el PIN actual'); return }
    const curHash = await hashPin(current, data.settings.pinSalt || '')
    if (curHash !== data.settings.pinHash) { toast.error('El PIN actual no coincide'); return }
    if (pin.length < 4 || pin !== pin2) { toast.error('El nuevo PIN debe coincidir (4-6 dígitos)'); return }
    setBusy(true)
    try {
      await setSetting('pinHash', await hashPin(pin, data.settings.pinSalt || ''))
      toast.success('PIN actualizado')
      setCurrent(''); setPin(''); setPin2('')
    } finally { setBusy(false) }
  }

  async function removePin() {
    if (!data) return
    setBusy(true)
    try {
      const curHash = await hashPin(current, data.settings.pinSalt || '')
      if (current.length < 4 || curHash !== data.settings.pinHash) {
        toast.error('Ingresa el PIN actual para poder quitarlo')
        setBusy(false)
        return
      }
      await setSetting('lockEnabled', '0')
      await setSetting('biometricEnabled', '0')
      toast.success('PIN eliminado: la app ya no se bloquea')
      setRemoveOpen(false); setCurrent('')
    } finally { setBusy(false) }
  }

  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><ShieldCheck className="h-5 w-5 text-primary" /> Seguridad de la app</CardTitle></CardHeader>
      <CardContent className="space-y-4 px-4">
        {!hasPin ? (
          <>
            <p className="text-sm text-muted-foreground">Protege tu aplicación con un PIN local. Tus datos nunca salen del dispositivo.</p>
            <div className="flex flex-wrap items-end gap-2">
              <Input type="password" inputMode="numeric" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} placeholder="PIN (4-6 dígitos)" className="w-44" aria-label="Nuevo PIN" />
              <Input type="password" inputMode="numeric" maxLength={6} value={pin2} onChange={(e) => setPin2(e.target.value.replace(/\D/g, ''))} placeholder="Repite el PIN" className="w-44" aria-label="Repetir PIN" />
              <Button onClick={() => void savePin()} disabled={busy || pin.length < 4 || pin !== pin2} className="gap-2 bg-primary">
                {busy && <Loader2 className="h-4 w-4 animate-spin" />} Activar PIN
              </Button>
            </div>
            {pin.length > 0 && pin.length < 4 && <p className="text-xs text-amber-600">Mínimo 4 dígitos</p>}
            {pin2.length > 0 && pin !== pin2 && <p className="text-xs text-red-500">Los PIN no coinciden</p>}
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" onClick={() => { lockAppNow(); window.dispatchEvent(new Event('mw-lock-now')) }} className="gap-2">
                <Lock className="h-4 w-4" /> Bloquear ahora
              </Button>
              <Button variant="ghost" onClick={() => setRemoveOpen(true)} className="gap-2 text-red-600 hover:text-red-700">
                <Trash2 className="h-4 w-4" /> Quitar PIN
              </Button>
            </div>
            <details className="rounded-lg border p-3">
              <summary className="cursor-pointer text-sm font-medium">Cambiar PIN</summary>
              <div className="mt-3 space-y-2">
                <Input type="password" inputMode="numeric" maxLength={6} value={current} onChange={(e) => setCurrent(e.target.value.replace(/\D/g, ''))} placeholder="PIN actual" className="w-44" aria-label="PIN actual" />
                <div className="flex flex-wrap gap-2">
                  <Input type="password" inputMode="numeric" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} placeholder="PIN nuevo" className="w-44" aria-label="PIN nuevo" />
                  <Input type="password" inputMode="numeric" maxLength={6} value={pin2} onChange={(e) => setPin2(e.target.value.replace(/\D/g, ''))} placeholder="Repite el nuevo" className="w-44" aria-label="Repetir PIN nuevo" />
                  <Button onClick={() => void changePin()} disabled={busy || pin.length < 4 || pin !== pin2}>Guardar</Button>
                </div>
              </div>
            </details>
            <div className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <p className="flex items-center gap-1.5 text-sm font-medium"><Fingerprint className="h-4 w-4" /> Desbloqueo biométrico</p>
                <p className="text-xs text-muted-foreground">
                  {bioOk ? 'Usa la huella o el rostro de este dispositivo en lugar del PIN.' : 'Este dispositivo no expone sensor biométrico al navegador; el PIN sigue activo.'}
                </p>
              </div>
              <Switch
                checked={mounted ? bioOn : false}
                disabled={!bioOk}
                onCheckedChange={async (v) => {
                  if (v) {
                    const ok = await registerBiometric()
                    if (!ok) { toast.error('No se pudo registrar la biometría en este dispositivo'); return }
                    await setSetting('biometricEnabled', '1')
                    toast.success('Biometría activada')
                  } else {
                    await setSetting('biometricEnabled', '0')
                  }
                }}
                aria-label="Activar desbloqueo biométrico"
              />
            </div>
          </>
        )}
        <AlertDialog open={removeOpen} onOpenChange={setRemoveOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Quitar el PIN?</AlertDialogTitle>
              <AlertDialogDescription>La app volverá a abrirse sin bloqueo. También se desactiva la biometría. Confirma con tu PIN actual.</AlertDialogDescription>
            </AlertDialogHeader>
            <Input
              type="password" inputMode="numeric" maxLength={6}
              value={current} onChange={(e) => setCurrent(e.target.value.replace(/\D/g, ''))}
              placeholder="PIN actual" aria-label="PIN actual"
            />
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction
                onClick={(e) => { if (current.length < 4) { e.preventDefault(); toast.error('Ingresa el PIN actual'); return } void removePin() }}
                className="bg-destructive text-white hover:bg-destructive/90"
              >
                Quitar
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </CardContent>
    </Card>
  )
}

export function BackupCard() {
  const { data, setSetting, load } = useApp()
  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false)
  const fileRef = useRef<HTMLInputElement | null>(null)
  const [busy, setBusy] = useState<'download' | 'restore' | 'snapshot' | null>(null)
  const [snaps, setSnaps] = useState<BackupSnapshot[]>([])
  const [restoreOpen, setRestoreOpen] = useState<{ source: string; payload: Record<string, unknown> } | null>(null)
  useEffect(() => { setSnaps(localSnapshots()) }, [])
  if (!data) return null

  const autoOn = data.settings.autoBackup === '1'
  const lastAt = typeof window !== 'undefined' ? Number(localStorage.getItem('mw-backup-last-at') || 0) : 0

  async function fetchBackup(withPhotos: boolean): Promise<Record<string, unknown>> {
    const res = await fetch(`/api/backup${withPhotos ? '' : '?photos=0'}`, { cache: 'no-store' })
    if (!res.ok) throw new Error('No se pudo generar el respaldo')
    return (await res.json()) as Record<string, unknown>
  }
  async function restore(payload: Record<string, unknown>, source: string) {
    setBusy('restore')
    try {
      const res = await fetch('/api/backup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? 'No se pudo restaurar')
      await load()
      toast.success(`Respaldo restaurado desde ${source}`)
      setRestoreOpen(null)
      setSnaps(localSnapshots())
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al restaurar')
    } finally { setBusy(null) }
  }

  function onRestoreFile(file: File | undefined) {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const payload = JSON.parse(String(reader.result)) as Record<string, unknown>
        if (payload.app !== 'mi-wallet') { toast.error('El archivo no es un respaldo de Mi Billetera'); return }
        setRestoreOpen({ source: 'el archivo', payload })
      } catch {
        toast.error('El archivo no es un JSON válido')
      }
    }
    reader.readAsText(file)
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base"><DatabaseBackup className="h-5 w-5 text-primary" /> Copia de seguridad y sincronización</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 px-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium">Respaldo automático</p>
            <p className="text-xs text-muted-foreground">
              Guarda una copia diaria en este dispositivo (mantiene las últimas 3).
              {mounted && lastAt > 0 && <> Última: {new Date(lastAt).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' })}.</>}
            </p>
          </div>
          <Switch checked={mounted ? autoOn : false} onCheckedChange={(v) => void setSetting('autoBackup', v ? '1' : '0')} aria-label="Activar respaldo automático" />
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline" className="gap-2"
            disabled={busy !== null}
            onClick={async () => {
              setBusy('download')
              try {
                const payload = await fetchBackup(true)
                downloadJson(payload, `mi-wallet-respaldo-${new Date().toISOString().slice(0, 10)}.json`)
                toast.success('Respaldo completo descargado (incluye fotos)')
              } catch { toast.error('No se pudo generar el respaldo') } finally { setBusy(null) }
            }}
          >
            {busy === 'download' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Descargar respaldo (.json)
          </Button>
          <Button variant="outline" className="gap-2" onClick={() => fileRef.current?.click()} disabled={busy !== null}>
            {busy === 'restore' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} Restaurar desde archivo
          </Button>
          <Button
            variant="ghost" className="gap-2 text-muted-foreground"
            disabled={busy !== null}
            onClick={async () => {
              setBusy('snapshot')
              try {
                await saveAutoSnapshot(() => fetchBackup(false))
                setSnaps(localSnapshots())
                toast.success('Copia local guardada en este dispositivo')
              } finally { setBusy(null) }
            }}
          >
            {busy === 'snapshot' ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />} Guardar copia local ahora
          </Button>
          <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" onChange={(e) => { onRestoreFile(e.target.files?.[0]); e.currentTarget.value = '' }} aria-label="Archivo de respaldo" />
        </div>

        {snaps.length > 0 && (
          <div className="rounded-lg border p-3">
            <p className="mb-2 text-sm font-medium">Copias locales en este dispositivo</p>
            <ul className="space-y-2">
              {snaps.map((s) => (
                <li key={s.at} className="flex items-center justify-between gap-2 text-sm">
                  <span className="text-muted-foreground">{new Date(s.at).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' })}</span>
                  <Button
                    size="sm" variant="outline"
                    disabled={busy !== null}
                    onClick={() => setRestoreOpen({ source: 'la copia local', payload: s.data })}
                  >
                    Restaurar
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <p className="text-xs text-muted-foreground">
          Restaurar reemplaza los datos actuales por los del respaldo. Descarga un archivo .json antes de restaurar si quieres conservar el estado actual.
        </p>
      </CardContent>

      <AlertDialog open={!!restoreOpen} onOpenChange={(o) => { if (!o) setRestoreOpen(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Restaurar el respaldo de {restoreOpen?.source}?</AlertDialogTitle>
            <AlertDialogDescription>Se reemplazarán TODOS los datos actuales (cuentas, movimientos, metas, deudas y ajustes) por los del respaldo. Esta acción no se puede deshacer.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => restoreOpen && void restore(restoreOpen.payload, restoreOpen.source)}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              Sí, restaurar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  )
}
