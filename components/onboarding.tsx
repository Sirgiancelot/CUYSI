'use client'

// Bienvenida de primera vez (y rejugable desde Ajustes): moneda base,
// cuenta inicial, PIN opcional y cierre con "Finalizar". Cero fricción:
// todo se puede saltar.

import { useMemo, useState } from 'react'
import { useApp } from '@/lib/store'
import { hashPin, randomSalt, biometricAvailable } from '@/lib/notify'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { toast } from 'sonner'
import { PartyPopper, Coins, Landmark, ShieldCheck, Mic, Camera, Sparkles, ArrowRight, Check } from 'lucide-react'
import { cn } from '@/lib/utils'

const CURRENCIES = [
  { code: 'PEN', label: 'Sol peruano (S/)' },
  { code: 'USD', label: 'Dólar ($)' },
  { code: 'EUR', label: 'Euro (€)' },
  { code: 'CLP', label: 'Peso chileno (CLP$)' },
  { code: 'COP', label: 'Peso colombiano (COL$)' },
  { code: 'MXN', label: 'Peso mexicano (MX$)' },
  { code: 'BRL', label: 'Real brasileño (R$)' },
  { code: 'ARS', label: 'Peso argentino (AR$)' },
]

const ACC_TYPES = [
  { key: 'efectivo', label: 'Efectivo', color: '#10B981' },
  { key: 'banco', label: 'Banco', color: '#3B82F6' },
  { key: 'tarjeta', label: 'Tarjeta', color: '#8B5CF6' },
  { key: 'digital', label: 'Billetera digital', color: '#F59E0B' },
]

export function OnboardingWizard({ forceOpen = false, onClose }: { forceOpen?: boolean; onClose?: () => void }) {
  const { data, setSetting, create } = useApp()
  const [step, setStep] = useState(0)
  const [currency, setCurrency] = useState(data?.settings.baseCurrency || 'PEN')
  const [accName, setAccName] = useState('Efectivo')
  const [accType, setAccType] = useState('efectivo')
  const [accBalance, setAccBalance] = useState('0')
  const [pin, setPin] = useState('')
  const [pin2, setPin2] = useState('')
  const [withPin, setWithPin] = useState(false)
  const [saving, setSaving] = useState(false)

  const visible = useMemo(() => {
    if (forceOpen) return true
    if (!data) return false
    // solo primera vez: sin marca y sin movimientos (no molesta a quien ya usa la app)
    return data.settings.onboarded !== '1' && data.transactions.length === 0
  }, [data, forceOpen])

  const showable = visible && (data?.settings.onboarded !== '1' || forceOpen)

  async function finish() {
    setSaving(true)
    try {
      if (data?.settings.baseCurrency !== currency) await setSetting('baseCurrency', currency)
      const name = accName.trim() || 'Efectivo'
      const exists = data?.accounts.some((a) => a.name.toLowerCase() === name.toLowerCase())
      if (!exists && data && data.accounts.length <= 3 && (accType !== 'efectivo' || accBalance !== '0' || name !== 'Efectivo')) {
        await create('accounts', {
          name, type: accType, currency,
          initialBalance: Number(accBalance) || 0,
          icon: accType === 'efectivo' ? 'wallet' : 'bank',
          color: ACC_TYPES.find((t) => t.key === accType)?.color ?? '#10B981',
          order: data.accounts.length,
        })
      }
      if (withPin && pin.length >= 4 && pin === pin2) {
        const salt = randomSalt()
        await setSetting('pinSalt', salt)
        await setSetting('pinHash', await hashPin(pin, salt))
        await setSetting('lockEnabled', '1')
      }
      await setSetting('onboarded', '1')
      toast.success('¡Listo! Ya puedes registrar tu primer movimiento')
      setStep(0)
      setWithPin(false); setPin(''); setPin2('')
      onClose?.()
    } catch {
      toast.error('No se pudo guardar la configuración inicial')
    } finally {
      setSaving(false)
    }
  }

  if (!showable) return null

  const STEPS = ['Bienvenida', 'Moneda', 'Cuenta', 'Seguridad']
  const bioOk = biometricAvailable()

  return (
    <Dialog open onOpenChange={(o) => { if (!o && forceOpen) onClose?.() }}>
      <DialogContent className="sm:max-w-md" showCloseButton={!(forceOpen && step === 0)}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className="gradient-brand-dark flex h-8 w-8 items-center justify-center rounded-lg text-white">
              {step === 0 && <PartyPopper className="h-4.5 w-4.5" />}
              {step === 1 && <Coins className="h-4.5 w-4.5" />}
              {step === 2 && <Landmark className="h-4.5 w-4.5" />}
              {step === 3 && <ShieldCheck className="h-4.5 w-4.5" />}
            </span>
            {step === 0 && 'Bienvenido a Mi Billetera'}
            {step === 1 && 'Elige tu moneda base'}
            {step === 2 && 'Tu primera cuenta'}
            {step === 3 && 'Protege tu aplicación'}
          </DialogTitle>
          <DialogDescription>
            {step === 0 && 'Tu app de finanzas del hogar: 100% gratis, sin anuncios, sin Premium y con todo desbloqueado.'}
            {step === 1 && 'Todas las conversiones entre monedas usan tipos reales que puedes editar cuando quieras.'}
            {step === 2 && 'Crea tu primera cuenta (o salta: siempre puedes agregar más después).'}
            {step === 3 && 'Opcional: un PIN para abrir la app. También puedes activarlo después en Ajustes.'}
          </DialogDescription>
        </DialogHeader>

        {/* progreso */}
        <div className="flex gap-1.5">
          {STEPS.map((s, i) => (
            <div key={s} className={cn('h-1.5 flex-1 rounded-full', i <= step ? 'bg-primary' : 'bg-muted')} />
          ))}
        </div>

        <div className="min-h-[13.125rem] py-1">
          {step === 0 && (
            <ul className="space-y-2.5">
              {[
                { icon: Mic, text: 'Registra por voz: “gasto de 50 soles en supermercado”' },
                { icon: Camera, text: 'Fotos de recibos con compresión automática' },
                { icon: Sparkles, text: 'Asistente con IA que analiza tus gastos reales' },
              ].map(({ icon: I, text }) => (
                <li key={text} className="flex items-center gap-3 rounded-lg border p-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10"><I className="h-4.5 w-4.5 text-primary" /></span>
                  <span className="text-sm">{text}</span>
                </li>
              ))}
              <li className="flex items-center gap-3 rounded-lg border border-green-200 bg-green-50 p-3 dark:border-green-900 dark:bg-green-950/40">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-green-100 dark:bg-green-900"><Check className="h-4.5 w-4.5 text-green-700" /></span>
                <span className="text-sm font-medium text-green-800 dark:text-green-300">Todas las funciones incluidas. Nada que pagar, nunca.</span>
              </li>
            </ul>
          )}

          {step === 1 && (
            <div className="space-y-3">
              <Select value={currency} onValueChange={setCurrency}>
                <SelectTrigger aria-label="Moneda base"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {CURRENCIES.map((c) => <SelectItem key={c.code} value={c.code}>{c.label} · {c.code}</SelectItem>)}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Es la moneda en la que verás los totales. Podrás tener cuentas en cualquier otra moneda y cambiarla en Tipos de cambio.
              </p>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-3">
              <Input value={accName} onChange={(e) => setAccName(e.target.value)} placeholder="Nombre (ej. Efectivo, BCP)" aria-label="Nombre de la cuenta" />
              <div className="grid grid-cols-2 gap-2">
                {ACC_TYPES.map((t) => (
                  <button
                    key={t.key}
                    onClick={() => setAccType(t.key)}
                    className={cn('flex items-center gap-2 rounded-lg border p-2.5 text-sm transition-colors', accType === t.key ? 'border-primary bg-primary/5 font-medium' : 'hover:bg-muted')}
                  >
                    <span className="h-3.5 w-3.5 rounded-full" style={{ background: t.color }} /> {t.label}
                  </button>
                ))}
              </div>
              <Input
                type="number" inputMode="decimal"
                value={accBalance} onChange={(e) => setAccBalance(e.target.value)}
                placeholder={`Saldo actual en ${currency}`}
                aria-label="Saldo inicial"
              />
              <p className="text-xs text-muted-foreground">Puedes dejarlo en 0 y ajustarlo luego. No necesitas datos bancarios para nada.</p>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <p className="text-sm font-medium">Activar PIN de apertura</p>
                  <p className="text-xs text-muted-foreground">4 a 6 dígitos. Se verifica en tu dispositivo.</p>
                </div>
                <Switch checked={withPin} onCheckedChange={setWithPin} aria-label="Activar PIN" />
              </div>
              {withPin && (
                <>
                  <Input type="password" inputMode="numeric" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} placeholder="PIN (4-6 dígitos)" aria-label="PIN" />
                  <Input type="password" inputMode="numeric" maxLength={6} value={pin2} onChange={(e) => setPin2(e.target.value.replace(/\D/g, ''))} placeholder="Repite el PIN" aria-label="Repetir PIN" />
                  {pin.length > 0 && pin.length < 4 && <p className="text-xs text-amber-600">Mínimo 4 dígitos</p>}
                  {pin2.length > 0 && pin !== pin2 && <p className="text-xs text-red-500">Los PIN no coinciden</p>}
                  <p className={cn('text-xs text-muted-foreground', bioOk && 'text-green-700 dark:text-green-400')}>
                    {bioOk ? 'Tu dispositivo soporta huella/rostro: podrás activarla después en Ajustes → Seguridad.' : 'Después podrás desbloquear con huella/rostro si tu equipo lo permite.'}
                  </p>
                </>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2">
          <Button variant="ghost" onClick={() => (step === 0 ? setStep(1) : setStep((s) => s - 1))}>
            {step === 0 ? 'Saltar' : 'Atrás'}
          </Button>
          {step < 3 ? (
            <Button onClick={() => setStep((s) => s + 1)} className="gap-2 bg-primary">
              Continuar <ArrowRight className="h-4 w-4" />
            </Button>
          ) : (
            <Button onClick={() => void finish()} disabled={saving || (withPin && (pin.length < 4 || pin !== pin2))} className="bg-primary">
              Finalizar
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
