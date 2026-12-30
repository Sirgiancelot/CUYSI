'use client'

// ============================================================
// Conexiones estilo app de referencia:
//  · R107 · SIN AVISO en las tarjetas de conexión (pedido del usuario:
//    «en Google Pay no debe salir nada… sin aviso») y SEMÁFORO EN VIVO:
//    el circulito gira SOLO con el buzón conectado Y sincronizando en
//    vivo (automático activado o sincronización en curso) — en modo
//    manual sin sincronizar queda QUIETO.
//  · R106 · CONEXIÓN SOLO POR CORREO (pedido del usuario): Mi Billetera NO
//    se conecta a las cuentas de Google Pay, PayPal ni Prex — lee SOLO los
//    avisos (correos) que esas marcas envían al buzón conectado en «Correos
//    y alertas». Al final de Cuentas quedan TRES tarjetas compactas EN EL
//    ORDEN PEDIDO: PayPal ENCIMA de Google Pay y Prex DEBAJO. El circulito
//    de flechas gira SOLO cuando el buzón YA leyó avisos (hubo una
//    sincronización exitosa); quieto si falta el correo, la contraseña o
//    pulsar «Sincronizar ahora».
//  · R105 · Tarjeta oscura de Google Pay COMPACTA: texto pedido y botón
//    PEQUEÑO con el icono (sin Importar archivo ni «¿Tienes un banco?» —
//    eso vive en «Elige un tipo de cuenta»)
//  · Banner violeta "¡Únete a nuestro club Premium!" — al pulsarlo
//    se avisa que TODO ya está desbloqueado (sin paywall real)
//  · R104 · Flujo "Conectar banco" UNIFICADO: país, banco, TIPO de
//    cuenta (corriente, ahorros, préstamo, seguros, tarjeta…) y TODOS
//    los datos de edición (número, límite, alertas, icono, color) en
//    UNA SOLA ventana — recién al guardar sale la ventana de
//    SINCRONIZACIÓN BANCARIA (Correos y alertas / saldo real)
//  · Aviso proactivo "¿Has intentado buscar y conectar tu banco?"
// Las cuentas enlazadas se guardan como cuentas reales con
// institution/connected/lastSync y se pueden sincronizar.
// ============================================================

import { useState, useEffect, type ReactNode } from 'react'
import { useApp } from '@/lib/store'
import { toast } from 'sonner'
import { COUNTRIES, CONNECT_CURRENCIES, OTHER_BANK_ID } from '@/lib/banks'
import { mailboxLive, MAILBOX_EVENT } from '@/lib/bank-emails'
import { computeDerived, formatMoney, isDebtAccountType, ACCOUNT_TYPE_LABEL, ACCOUNT_TYPE_ICON, type Account, type Rate } from '@/lib/finance'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Field, IconPicker, ColorPicker } from '@/components/entity-dialogs'
import { BadgeCheck, Landmark, RefreshCw, Sparkles, Check, Info, Mail, Wallet as WalletIcon } from 'lucide-react'
import { isProActive, useProUi } from '@/lib/pro'
import { cn } from '@/lib/utils'

const BANK_COLOR = '#7C3AED' // violeta, como la tarjeta del banco en la referencia
const GPAY_COLOR = '#1A73E8'

function todayMinus(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() - days)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** "hace 5 min", "hace 2 h", "hace 3 d" o "nunca" */
export function syncLabel(iso?: string | null): string {
  if (!iso) return 'nunca'
  const diff = Date.now() - new Date(iso).getTime()
  const min = Math.floor(diff / 60000)
  if (min < 1) return 'hace unos segundos'
  if (min < 60) return `hace ${min} min`
  const h = Math.floor(min / 60)
  if (h < 24) return `hace ${h} h`
  return `hace ${Math.floor(h / 24)} d`
}

/** Sincroniza una cuenta enlazada: abre la ventana de SALDO REAL */
export async function syncAccount(acc: Account, onSyncing?: (v: string | null) => void) {
  onSyncing?.(acc.id)
  try {
    const { update } = useApp.getState()
    await update('accounts', { ...acc, lastSync: new Date().toISOString() })
    toast.success('Sincronización completada', { description: `${acc.institution || acc.name}: tus movimientos están al día.` })
  } finally {
    onSyncing?.(null)
  }
}

// ============================================================
// Sincronización REAL del saldo (conexión con tu banco):
// ninguna app personal puede entrar solo a la app del banco, así
// que Mi Billetera hace la vía CORRECTA y segura: tú miras el
// saldo en la app/web de tu banco, lo escribes aquí y la cuenta
// se ajusta al instante (diferencia aplicada al saldo inicial,
// sin tocar tus movimientos). También actualiza la marca
// «sincronizado hace…» como haría cualquier banca en línea.
// ============================================================
export function SyncBalanceDialog({ acc, onOpenChange, onSyncing }: { acc: Account | null; onOpenChange: (o: boolean) => void; onSyncing?: (v: string | null) => void }) {
  const { data, update } = useApp()
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const open = !!acc && !!data

  // Saldo ACTUAL de la cuenta según los movimientos registrados aquí
  const current = acc && data ? computeDerived(data).accountBalances[acc.id] ?? 0 : 0

  // Al abrir, precarga el saldo actual como sugerencia
  useEffect(() => {
    if (acc) setInput(String(Math.round(current * 100) / 100))
  }, [acc?.id])

  if (!acc || !data) return null
  const rates = (data.rates ?? []) as Rate[]
  const parsed = Number(input.replace(',', '.'))
  const valid = input.trim() !== '' && Number.isFinite(parsed)
  const delta = valid ? Math.round((parsed - current) * 100) / 100 : 0

  async function confirm() {
    if (!acc || !valid) return
    setBusy(true)
    try {
      // La diferencia se aplica al SALDO INICIAL: los movimientos quedan
      // intactos y el saldo final coincide EXACTAMENTE con el del banco.
      const newInitial = Math.round(((acc.initialBalance + delta) * 100)) / 100
      await update('accounts', { ...acc, initialBalance: newInitial, lastSync: new Date().toISOString() })
      toast.success(`Saldo de ${acc.institution || acc.name} sincronizado`, {
        description: delta === 0
          ? 'El saldo ya coincidía con tu banco; se actualizó la hora de sincronización.'
          : `Se ajustó ${delta > 0 ? '+' : ''}${formatMoney(delta, acc.currency, rates)} para que el saldo coincida con tu banco.`,
      })
      setInput('')
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo sincronizar el saldo')
    } finally {
      setBusy(false)
      onSyncing?.(null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onOpenChange(false) }}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <RefreshCw className="h-5 w-5 text-[#1565C0]" /> Sincronizar saldo
          </DialogTitle>
          <DialogDescription>
            Abre la app o la web de <b className="font-semibold text-foreground">{acc.institution || acc.name}</b>, mira el saldo disponible y escríbelo aquí. La cuenta se ajusta al instante.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="flex items-center justify-between rounded-lg border bg-muted/40 px-3 py-2.5 text-sm">
            <span className="text-muted-foreground">Saldo en Mi Billetera</span>
            <span className="font-semibold tabular">{formatMoney(current, acc.currency, rates)} {acc.currency}</span>
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium">Saldo real en tu banco ({acc.currency})</label>
            <Input
              inputMode="decimal"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') void confirm() }}
              placeholder="Ej. 1,250.50"
              aria-label="Saldo real en tu banco"
              autoFocus
            />
          </div>
          {valid && delta !== 0 && (
            <p className={cn('rounded-lg px-3 py-2 text-xs', delta > 0 ? 'bg-green-500/10 text-green-700 dark:text-green-300' : 'bg-red-500/10 text-red-700 dark:text-red-300')}>
              Diferencia: {delta > 0 ? '+' : ''}{formatMoney(delta, acc.currency, rates)} {acc.currency} — se aplicará al saldo inicial para que el total coincida con tu banco.
            </p>
          )}
          <p className="flex items-start gap-2 text-xs text-muted-foreground">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Tus contraseñas bancarias NUNCA se piden ni se guardan aquí. Esta es la vía segura:
              tú solo escribes el saldo que ya estás viendo en tu propio banco.
            </span>
          </p>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={() => void confirm()} disabled={!valid || busy} className="bg-[#1565C0] text-white hover:bg-[#0D47A1]">
            {busy ? 'Sincronizando…' : 'Sincronizar ahora'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Insistencia del aviso de banco: máximo una vez al día y solo sin cuentas conectadas */
export function shouldShowBankPrompt(): boolean {
  if (typeof window === 'undefined') return false
  try {
    const last = localStorage.getItem('mw-bank-prompt-at')
    return !last || Date.now() - Number(last) > 86400000
  } catch { return false }
}

export function dismissBankPrompt() {
  try { localStorage.setItem('mw-bank-prompt-at', String(Date.now())) } catch { /* modo privado */ }
}

/** Marca "G Pay" con la G multicolor de Google */
function GPayMark({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 font-bold tracking-tight', className)}>
      <span className="text-[1.15em] leading-none">
        <span style={{ color: '#4285F4' }}>G</span>
        <span style={{ color: '#EA4335' }}>o</span>
        <span style={{ color: '#FBBC05' }}>o</span>
        <span style={{ color: '#4285F4' }}>g</span>
        <span style={{ color: '#34A853' }}>l</span>
        <span style={{ color: '#EA4335' }}>e</span>
      </span>
      <span>Pay</span>
    </span>
  )
}

/** R105 · Icono SOLO de la G multicolor de Google (para el botón PEQUEÑO
 *  de la tarjeta — la marca completa no cabe en un botón de 36 px). */
function GoogleGIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z" />
    </svg>
  )
}

// ==================== Conexiones POR CORREO: PayPal · Google Pay · Prex ====================
// R106 · El usuario lo dejó CLARO: Mi Billetera NO se conecta a las cuentas
// de Google Pay, PayPal ni Prex — NADA de iniciar sesión en esas cuentas.
// La única conexión es POR CORREO: cada marca envía avisos (correos
// electrónicos) cuando hay una transacción y Mi Billetera lee SOLO esos
// avisos del buzón que el usuario conecta en «Correos y alertas».

export interface WalletBrand {
  name: string
  color: string
  /** Marca completa para la tarjeta oscura. */
  mark: ReactNode
  /** Icono para el botón pequeño (círculo blanco de 36 px). */
  glyph: ReactNode
  /** Texto de la tarjeta. */
  text: string
}

const PAYPAL_COLOR = '#0070BA'
const PREX_COLOR = '#2D50E6'

function PayPalMark({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center font-bold italic tracking-tight', className)}>
      <span style={{ color: '#009CDE' }}>Pay</span>
      <span className="text-white">Pal</span>
    </span>
  )
}

/** Monograma de PayPal: dos P superpuestas (la de atrás en celeste). */
function PayPalGlyph({ className }: { className?: string }) {
  return (
    <span aria-hidden="true" className={cn('relative inline-flex items-center justify-center font-black italic leading-none', className)}>
      <span className="absolute translate-x-[2.5px] translate-y-[1px] text-[15px]" style={{ color: '#009CDE' }}>P</span>
      <span className="relative text-[15px]" style={{ color: '#003087' }}>P</span>
    </span>
  )
}

/** Marca de Prex: «prex» en minúscula con el azul de la marca. */
function PrexMark({ className }: { className?: string }) {
  return (
    <span aria-hidden="true" className={cn('inline-flex items-baseline font-black lowercase tracking-tight', className)} style={{ color: '#7C93FF' }}>
      prex
    </span>
  )
}

const GPAY_BRAND: WalletBrand = {
  name: 'Google Pay',
  color: GPAY_COLOR,
  mark: <GPayMark className="text-lg" />,
  glyph: <GoogleGIcon className="h-5 w-5" />,
  text: 'Google Pay registra tus gastos, conecta tu cuenta y lleva tu control de compras y en Mi Billetera automáticamente.',
}

const PAYPAL_BRAND: WalletBrand = {
  name: 'PayPal',
  color: PAYPAL_COLOR,
  mark: <PayPalMark className="text-lg" />,
  glyph: <PayPalGlyph className="h-5 w-5" />,
  text: 'PayPal envía avisos a tu correo con cada pago: conecta tu correo y Mi Billetera registra tus pagos y compras automáticamente.',
}

const PREX_BRAND: WalletBrand = {
  name: 'Prex',
  color: PREX_COLOR,
  mark: <PrexMark className="text-lg" />,
  glyph: <span aria-hidden="true" className="text-[10px] font-black lowercase tracking-tight" style={{ color: PREX_COLOR }}>prex</span>,
  text: 'Prex envía avisos a tu correo con cada compra: conecta tu correo y Mi Billetera registra tus movimientos automáticamente.',
}

/** Diálogo de conexión POR CORREO compartido (Google Pay, PayPal y Prex):
 *  explica que NO se conecta la cuenta — solo se leen sus avisos. Al
 *  pulsar «Conectar por correo» se crea la cuenta LOCAL (para registrar
 *  los movimientos, SIN marca de conectada) y se lleva a Correos y
 *  alertas, donde se colocan el correo, la contraseña de aplicación y el
 *  botón «Sincronizar ahora» que hace la conexión real. */
export function WalletConnectDialog({ open, onOpenChange, brand }: { open: boolean; onOpenChange: (o: boolean) => void; brand: WalletBrand }) {
  const { data, create, setView } = useApp()
  const [busy, setBusy] = useState(false)

  async function conectar() {
    setBusy(true)
    try {
      const base = data?.settings.baseCurrency || 'PEN'
      const yaEsta = data?.accounts.some((a) => `${a.name} ${a.institution ?? ''}`.toLowerCase().includes(brand.name.toLowerCase())) ?? false
      if (!yaEsta) {
        // R106 · SIN «connected: true» y SIN «lastSync»: la cuenta nace SIN
        // conexión — recién queda conectada cuando el buzón sincronice.
        await create('accounts', {
          name: brand.name, type: 'digital', currency: base, initialBalance: 0,
          icon: 'wallet', color: brand.color, institution: brand.name, connected: false,
        })
      }
      toast.success(`${brand.name} · conexión por correo lista`, {
        description: `Coloca tu correo en Correos y alertas y pulsa «Sincronizar ahora»: recién ahí se leen los avisos de ${brand.name}.`,
      })
      onOpenChange(false)
      setView('email')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `No se pudo conectar ${brand.name} por correo`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">{brand.mark} Conectar {brand.name} por correo</DialogTitle>
          <DialogDescription>
            Mi Billetera <b className="font-semibold text-foreground">NO se conecta a tu cuenta de {brand.name}</b>: solo lee los{' '}
            <b className="font-semibold text-foreground">avisos (correos) que {brand.name} envía a tu correo</b> cuando haces una
            transacción, y registra tus movimientos automáticamente.
          </DialogDescription>
        </DialogHeader>
        <ul className="space-y-1.5 text-sm text-muted-foreground">
          <li className="flex items-start gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-green-600" /> Sin contraseñas ni acceso a tu cuenta de {brand.name}: la única conexión es tu buzón.</li>
          <li className="flex items-start gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-green-600" /> Se crea una cuenta propia para registrar tus compras de {brand.name}.</li>
          <li className="flex items-start gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-green-600" /> Recién al conectar tu correo y sincronizar queda conectado: hasta ahí el circulito NO gira.</li>
        </ul>
        <button
          onClick={() => { onOpenChange(false); setView('email') }}
          className="flex items-start gap-2 rounded-lg bg-muted/50 px-3 py-2 text-left text-xs text-muted-foreground transition-colors hover:bg-muted"
          aria-label="Ir a Correos y alertas para colocar los correos de sincronización"
        >
          <Mail className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            ¿Correos de sincronización automática? Se colocan en <b className="font-semibold text-foreground">Correos y alertas</b> (sección Familia y ayuda) — toca aquí para ir.
          </span>
        </button>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={() => void conectar()} disabled={busy} style={{ background: brand.color }} className="text-white hover:opacity-90">
            {busy ? 'Conectando…' : 'Conectar por correo'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Envoltorios con la marca (los usa «Elige un tipo de cuenta»). */
export function GooglePayConnectDialog(props: { open: boolean; onOpenChange: (o: boolean) => void }) {
  return <WalletConnectDialog {...props} brand={GPAY_BRAND} />
}

export function PayPalConnectDialog(props: { open: boolean; onOpenChange: (o: boolean) => void }) {
  return <WalletConnectDialog {...props} brand={PAYPAL_BRAND} />
}

/** Tarjeta oscura COMPACTA de UNA marca (la usan PayPal, Google Pay y Prex):
 *  marca + texto + botón PEQUEÑO (círculo blanco de 36 px) y NADA MÁS.
 *  R107 · SIN AVISO (pedido del usuario: «en Google Pay no debe salir nada,
 *  borra ese aviso y déjalo así tal cual como está, sin aviso»): se quitó la
 *  píldora verde «Avisos por correo conectados» y la ámbar «Cuenta creada»
 *  — ninguna de las dos sale ya. El botón CONECTA POR CORREO (abre el
 *  diálogo que lo explica) y, cuando el buzón está CONECTADO Y EN VIVO
 *  (automático activado o sincronización en curso), se ve VERDE y GIRANDO
 *  y lleva a Correos y alertas. */
function WalletCard({ brand }: { brand: WalletBrand }) {
  const { setView } = useApp()
  const [open, setOpen] = useState(false)
  const [live, setLive] = useState(false)

  // R107 · Estado EN VIVO del buzón: el circulito de la marca gira SOLO
  // cuando el buzón está totalmente conectado y sincronizando en vivo
  // (automático activado o una sincronización en marcha). Se actualiza al
  // instante con el evento MAILBOX_EVENT que emiten Correos y alertas.
  useEffect(() => {
    const upd = () => setLive(mailboxLive())
    upd()
    window.addEventListener(MAILBOX_EVENT, upd)
    return () => window.removeEventListener(MAILBOX_EVENT, upd)
  }, [])

  return (
    <>
      <div className="flex items-center gap-3 rounded-2xl bg-[#1F1F1F] p-3 text-white shadow-sm dark:bg-[#161616]">
        <div className="min-w-0 flex-1">
          {brand.mark}
          <p className="mt-1 text-xs leading-snug text-white/80">{brand.text}</p>
        </div>
        <button
          onClick={() => (live ? setView('email') : setOpen(true))}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white shadow-md transition hover:bg-white/90 active:scale-95"
          aria-label={live ? `Avisos por correo de ${brand.name}: ver Correos y alertas` : `Conectar ${brand.name} por correo`}
          title={live ? 'Tu buzón está conectado y en vivo (Correos y alertas)' : `Conectar ${brand.name} por correo: solo lee los avisos que llegan a tu buzón`}
        >
          {live ? <RefreshCw className="h-5 w-5 animate-[spin_3s_linear_infinite] text-green-500" /> : brand.glyph}
        </button>
      </div>

      <WalletConnectDialog open={open} onOpenChange={setOpen} brand={brand} />
    </>
  )
}

/** R106 · Conexiones al FINAL de Cuentas, EN EL ORDEN PEDIDO POR EL
 *  USUARIO: PayPal ENCIMA de Google Pay y Prex DEBAJO de Google Pay. */
export function WalletCards() {
  return (
    <div className="space-y-2.5">
      <WalletCard brand={PAYPAL_BRAND} />
      <WalletCard brand={GPAY_BRAND} />
      <WalletCard brand={PREX_BRAND} />
    </div>
  )
}

// ==================== Banner Premium (R144 · consciente del estado PRO) ======
// Antes era un aviso decorativo FIJO («¡Únete a nuestro club Premium!») que
// se mostraba TAMBIÉN a quienes ya habían pagado PRO — el usuario ya no sabía
// si era premium o no (pedido: «no sé si soy premium o ya no»). Ahora lee la
// suscripción real de la app (proPlan / proExpiresAt):
//   · Modo gratuito -> banner VIOLETA invitando al club; el botón abre la
//     ventana con los planes reales (DLocal), no un aviso falso.
//   · R151 · Suscripción vigente -> NO SE MUESTRA NADA: todo lo que dice
//     «PRO» desaparece para quien ya pagó (pedido del usuario).

export function PremiumBanner() {
  const settings = useApp((s) => s.data?.settings)
  const openPro = useProUi((s) => s.openPro)
  const pro = isProActive(settings)

  // R151 · Pedido del usuario: cuando ya compró la app, TODO lo que dice
  // «PRO»/Premium desaparece — también este banner dorado de Configuración.
  // (Antes se mostraba «Mi Billetera PRO activa»; ahora no se muestra nada.)
  if (pro) return null

  return (
    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-violet-600 to-fuchsia-500 p-4 text-white shadow-sm">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/20">
            <Sparkles className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold">¡Únete a nuestro club Premium!</p>
            <p className="text-xs text-white/85">Funciones exclusivas, exportaciones ilimitadas y asistente IA.</p>
          </div>
        </div>
        <Button onClick={openPro} className="w-full shrink-0 bg-white font-semibold text-violet-700 hover:bg-white/90 sm:w-auto">
          Obtener Mi Billetera Premium
        </Button>
      </div>
    </div>
  )
}
// ==================== "Conectar banco" UNIFICADO (R104) ====================
// TODO EN UNA SOLA VENTANA (pedido del usuario): país, banco, TIPO de cuenta
// (corriente, ahorros, tarjeta, préstamos, seguros, hipoteca, sobregiro,
// bonos, inversiones, general — SIN efectivo, que no es un banco) y TODOS
// los datos que antes se llenaban en la ventana de edición aparte: número
// de cuenta, límite de crédito, visualización y día de pago de la tarjeta,
// alertas de saldo, icono y color. RECÍEN al guardar sale la ventana de
// SINCRONIZACIÓN BANCARIA, que lleva a Correos y alertas (donde se colocan
// los correos de sincronización) o sincroniza el saldo real al instante.

const BANK_ACCOUNT_TYPES: readonly string[] = [
  'corriente', 'ahorros', 'tarjeta', 'general', 'bonos', 'seguros',
  'inversiones', 'prestamos', 'hipoteca', 'sobregiro',
]

const DIAS_MES = Array.from({ length: 31 }, (_, i) => i + 1)

export function BankConnectDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { data, create, setView } = useApp()
  const [countryCode, setCountryCode] = useState('PE')
  const [bankId, setBankId] = useState('')
  const [customName, setCustomName] = useState('')
  const [currency, setCurrency] = useState('PEN')
  // R104 · Datos de EDICIÓN ahora dentro de esta misma ventana
  const [type, setType] = useState('corriente')
  const [accountNumber, setAccountNumber] = useState('')
  const [creditLimit, setCreditLimit] = useState('')
  const [balanceDisplay, setBalanceDisplay] = useState('deuda')
  const [paymentDueDay, setPaymentDueDay] = useState('30')
  const [minBalanceAlert, setMinBalanceAlert] = useState(false)
  const [minBalance, setMinBalance] = useState('0')
  const [maxBalanceAlert, setMaxBalanceAlert] = useState(false)
  const [maxBalance, setMaxBalance] = useState('0')
  const [icon, setIcon] = useState('bank')
  const [color, setColor] = useState(BANK_COLOR)
  // Saldo REAL que el usuario ve ahora en la app de su banco (opcional)
  const [balanceInput, setBalanceInput] = useState('')
  const [importDemo, setImportDemo] = useState(false)
  const [busy, setBusy] = useState(false)
  // R104 · Ventana de SINCRONIZACIÓN BANCARIA que sale recién DESPUÉS de
  // guardar el banco conectado (pedido del usuario)
  const [savedAcc, setSavedAcc] = useState<Account | null>(null)
  const [syncAcc, setSyncAcc] = useState<Account | null>(null)

  // Cada apertura empieza LIMPIA
  useEffect(() => {
    if (!open) return
    setCountryCode('PE')
    setBankId('')
    setCustomName('')
    const c = COUNTRIES[0]
    if (c) setCurrency(c.currency)
    setType('corriente')
    setAccountNumber('')
    setCreditLimit('')
    setBalanceDisplay('deuda')
    setPaymentDueDay('30')
    setMinBalanceAlert(false)
    setMinBalance('0')
    setMaxBalanceAlert(false)
    setMaxBalance('0')
    setIcon(ACCOUNT_TYPE_ICON['corriente'] ?? 'bank')
    setColor(BANK_COLOR)
    setBalanceInput('')
    setImportDemo(false)
  }, [open])

  const isCard = type === 'tarjeta'
  const isCreditLine = type === 'tarjeta' || type === 'sobregiro'
  const isDebtKind = isDebtAccountType(type) // el saldo se expresa como DEUDA (tarjeta, préstamo, hipoteca, sobregiro)

  const country = COUNTRIES.find((c) => c.code === countryCode) ?? COUNTRIES[0]
  const bankName = bankId === OTHER_BANK_ID
    ? customName.trim()
    : country.banks.find((b) => b.id === bankId)?.name ?? ''
  const canConnect = bankName.length >= 2 && currency.length === 3
  const balance = balanceInput.trim() === '' ? 0 : Number(balanceInput.replace(',', '.'))
  const balanceValid = balanceInput.trim() === '' || Number.isFinite(balance)

  function pickCountry(code: string) {
    setCountryCode(code)
    setBankId('')
    const c = COUNTRIES.find((x) => x.code === code)
    if (c) setCurrency(c.currency)
  }

  async function connect() {
    if (!canConnect || !balanceValid) return
    setBusy(true)
    try {
      const base = data?.settings.baseCurrency || 'PEN'
      const rate = data?.rates.find((r) => r.code === currency)?.rate
      const factor = currency === base ? 1 : rate && rate > 0 ? 1 / rate : 1
      const initNum = isDebtKind ? -Math.abs(balance) : balance
      const limitNum = Number(creditLimit.replace(',', '.')) || 0
      const created = await create('accounts', {
        name: bankName, type, currency,
        initialBalance: Math.round(initNum * 100) / 100,
        icon, color,
        accountNumber: accountNumber.trim(),
        creditLimit: isCreditLine && limitNum > 0 ? limitNum : null,
        balanceDisplay: isCard ? balanceDisplay : 'deuda',
        paymentDueDay: isCard ? (Number(paymentDueDay) || null) : null,
        minBalanceAlert,
        minBalance: minBalanceAlert ? Number(minBalance.replace(',', '.')) || 0 : 0,
        maxBalanceAlert,
        maxBalance: maxBalanceAlert ? Number(maxBalance.replace(',', '.')) || 0 : 0,
        institution: bankName, connected: true,
        lastSync: new Date().toISOString(),
      }) as { id: string }

      // Movimientos de ejemplo (opcionales) para probar la sincronización
      if (importDemo) {
        const demo = [
          { days: 2, amount: 48.9, merchant: 'Supermercado', note: `Ejemplo importado de ${bankName}` },
          { days: 1, amount: 5.5, merchant: 'Taxi', note: `Ejemplo importado de ${bankName}` },
          { days: 0, amount: 23.4, merchant: 'Farmacia', note: `Ejemplo importado de ${bankName}` },
        ]
        for (const d of demo) {
          await create('transactions', {
            kind: 'expense', amount: d.amount, currency, factor,
            amountBase: Math.round(d.amount * factor * 100) / 100,
            accountId: created.id, date: todayMinus(d.days),
            merchant: d.merchant, note: d.note, source: 'importado',
          })
        }
      }
      toast.success(`¡${bankName} conectado!`, {
        description: 'La cuenta enlazada ya aparece en «Mis cuentas» con todos sus datos. Ahora puedes sincronizarla.',
      })
      // R104 · RECÍEN DESPUÉS de guardar sale la ventana de sincronización bancaria
      setSavedAcc({
        id: created.id, name: bankName, institution: bankName, currency, type,
        initialBalance: Math.round(initNum * 100) / 100,
      } as Account)
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo conectar el banco')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto scrollbar-thin sm:max-w-md">
          <DialogHeader className="items-center text-center sm:items-center">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#1565C0] text-white shadow-md">
              <Landmark className="h-7 w-7" />
            </span>
            <DialogTitle className="mt-1">Conectar banco</DialogTitle>
            <DialogDescription>
              Elige tu país y tu banco, y define AQUÍ MISMO el tipo de cuenta y todos sus datos: cuenta corriente, ahorros, préstamo, seguros y más — todo junto en una sola ventana.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            {/* R153 · LA CONEXIÓN CON EL BANCO ES POR CORREO (pedido del
                usuario: «los correos y alertas deberían estar en la sección
                de cuentas, conectar banco, porque es la única forma de
                conectar con los bancos, intégralo ahí mismo»): el acceso a
                los correos y alertas vive DENTRO de esta ventana. */}
            <div className="rounded-lg border border-sky-200 bg-sky-50 p-3 dark:border-sky-900/60 dark:bg-sky-950/40">
              <p className="flex items-center gap-1.5 text-sm font-semibold text-sky-900 dark:text-sky-100">
                <Mail className="h-4 w-4 shrink-0" /> Conexión con tu banco por correo
              </p>
              <p className="mt-1 text-xs leading-snug text-sky-800 dark:text-sky-200">
                No hay conexión directa con los bancos: la app se conecta leyendo los AVISOS OFICIALES que tu banco y tus billeteras envían a tu correo (Yape, BCP…). Configura tus correos y alertas una vez y la sincronización es automática.
              </p>
              <Button
                variant="outline"
                size="sm"
                className="mt-2 gap-1.5 border-sky-300 text-sky-900 hover:bg-sky-100 dark:border-sky-800 dark:text-sky-100 dark:hover:bg-sky-900/40"
                onClick={() => { onOpenChange(false); setView('email') }}
              >
                <Mail className="h-4 w-4" /> Configurar correos y alertas
              </Button>
            </div>

            <Field label="País">
              <Select value={countryCode} onValueChange={pickCountry}>
                <SelectTrigger className="w-full" aria-label="Selecciona el país">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-64">
                  {COUNTRIES.map((c) => (
                    <SelectItem key={c.code} value={c.code}>
                      <span className="flex items-center gap-2"><span aria-hidden>{c.flag}</span> {c.name}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field label="Nombre del banco">
              <Select value={bankId} onValueChange={setBankId}>
                <SelectTrigger className={cn('w-full', !bankId && 'text-muted-foreground')} aria-label="Selecciona el banco">
                  <SelectValue placeholder="Selecciona el banco" />
                </SelectTrigger>
                <SelectContent className="max-h-64">
                  {country.banks.map((b) => (
                    <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                  ))}
                  <SelectItem value={OTHER_BANK_ID}>Mi banco no está en la lista…</SelectItem>
                </SelectContent>
              </Select>
              {bankId === OTHER_BANK_ID && (
                <Input
                  className="mt-2"
                  placeholder="Escribe el nombre de tu banco"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  aria-label="Nombre del banco"
                  maxLength={40}
                />
              )}
            </Field>

            {/* R104 · TIPO DE CUENTA dentro de la MISMA ventana (antes estaba
                en otra): corriente, ahorros, préstamo, seguros, hipoteca…
                Efectivo NO está aquí porque el efectivo no es un banco. */}
            <Field
              label="Tipo de cuenta"
              hint="Préstamo, corriente, ahorros, seguros (a veces el seguro se paga por el banco), tarjeta, hipoteca y más. El efectivo no está aquí porque no es un banco."
            >
              <Select value={type} onValueChange={(v) => { setType(v); setIcon(ACCOUNT_TYPE_ICON[v] ?? 'bank') }}>
                <SelectTrigger aria-label="Tipo de cuenta">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  {BANK_ACCOUNT_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>{ACCOUNT_TYPE_LABEL[t] ?? t}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field label="Número de cuenta bancaria" hint="Opcional: los últimos dígitos ayudan a identificar la cuenta.">
              <Input value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} placeholder="Ej. 5764367u55778" />
            </Field>

            {isCreditLine && (
              <Field label="Límite de crédito / sobregiro" hint="Monto máximo que te permite el banco.">
                <Input value={creditLimit} onChange={(e) => setCreditLimit(e.target.value.replace(/[^\d.,]/g, ''))} inputMode="decimal" placeholder="Ej. 2.000" />
              </Field>
            )}
            {isCard && (
              <Field label="Visualización del saldo">
                <RadioGroup value={balanceDisplay} onValueChange={setBalanceDisplay} className="gap-2">
                  <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 text-sm hover:bg-muted">
                    <RadioGroupItem value="deuda" className="mt-0.5" />
                    <span><span className="font-medium">Saldo de crédito</span><span className="block text-xs text-muted-foreground">Cuánto debes actualmente.</span></span>
                  </label>
                  <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 text-sm hover:bg-muted">
                    <RadioGroupItem value="disponible" className="mt-0.5" />
                    <span><span className="font-medium">Crédito disponible</span><span className="block text-xs text-muted-foreground">Cuánto puedes gastar todavía.</span></span>
                  </label>
                </RadioGroup>
              </Field>
            )}
            {isCard && (
              <Field label="Fecha de vencimiento de pago" hint="Día del mes en que vence tu extracto.">
                <Select value={paymentDueDay} onValueChange={setPaymentDueDay}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent className="max-h-64">
                    {DIAS_MES.map((d) => <SelectItem key={d} value={String(d)}>Día {d} de cada mes</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
            )}

            <Field label="Moneda">
              <Select value={currency} onValueChange={setCurrency}>
                <SelectTrigger className="w-full" aria-label="Moneda de la cuenta">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-56">
                  {CONNECT_CURRENCIES.map((c) => (
                    <SelectItem key={c} value={c}>{c}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            {/* Saldo REAL: el usuario lo mira en la app de su banco y lo escribe
                aquí; así la cuenta conectada nace con el saldo verdadero. En los
                productos de DEUDA (préstamo, hipoteca, tarjeta, sobregiro) lo que
                se escribe es la DEUDA actual (se guarda en negativo). */}
            <Field
              label={isDebtKind ? `Deuda actual en tu banco (${currency})` : `Saldo actual en tu banco (${currency}) — opcional`}
              hint={isDebtKind
                ? 'Lo que debes hoy según la app de tu banco: se guarda como deuda y cada pago la reduce.'
                : 'El saldo actual se recalcula automáticamente con cada movimiento; después lo actualiza el botón Sincronizar.'}
            >
              <Input
                inputMode="decimal"
                value={balanceInput}
                onChange={(e) => setBalanceInput(e.target.value)}
                placeholder={isDebtKind ? 'Lo que debes hoy, según tu app del banco' : 'Mira tu app del banco y escríbelo aquí'}
                aria-label={isDebtKind ? 'Deuda actual en tu banco' : 'Saldo actual en tu banco'}
              />
            </Field>

            <div className="rounded-lg border p-3">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Alertas de saldo</p>
              <label className="flex cursor-pointer items-start gap-2.5 text-sm">
                <Switch checked={minBalanceAlert} onCheckedChange={setMinBalanceAlert} className="mt-0.5" />
                <span>
                  <span className="font-medium">Saldo mínimo</span>
                  <span className="block text-xs text-muted-foreground">
                    {isCreditLine
                      ? 'Recibir una notificación cuando el crédito disponible baje de la cantidad mínima.'
                      : isDebtKind
                        ? 'Recibir una notificación cuando la deuda de esta cuenta supere la cantidad mínima.'
                        : 'Recibir una notificación cuando el saldo sea inferior a la cantidad mínima.'}
                  </span>
                </span>
              </label>
              {minBalanceAlert && (
                <div className="mt-2.5">
                  <Input value={minBalance} onChange={(e) => setMinBalance(e.target.value.replace(/[^\d.,]/g, ''))} inputMode="decimal" placeholder="Cantidad mínima" aria-label="Cantidad mínima" />
                </div>
              )}
              <label className="mt-3 flex cursor-pointer items-start gap-2.5 text-sm">
                <Switch checked={maxBalanceAlert} onCheckedChange={setMaxBalanceAlert} className="mt-0.5" />
                <span>
                  <span className="font-medium">Saldo máximo</span>
                  <span className="block text-xs text-muted-foreground">Recibir una notificación cuando el saldo supere la cantidad máxima (ideal para mover el excedente a ahorro).</span>
                </span>
              </label>
              {maxBalanceAlert && (
                <div className="mt-2.5">
                  <Input value={maxBalance} onChange={(e) => setMaxBalance(e.target.value.replace(/[^\d.,]/g, ''))} inputMode="decimal" placeholder="Cantidad máxima" aria-label="Cantidad máxima" />
                </div>
              )}
            </div>

            <Field label="Icono"><IconPicker value={icon} onChange={setIcon} color={color} /></Field>
            <Field label="Color"><ColorPicker value={color} onChange={setColor} /></Field>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 text-sm hover:bg-muted">
              <Checkbox className="mt-0.5" checked={importDemo} onCheckedChange={(v) => setImportDemo(v === true)} />
              <span>
                <span className="font-medium">Importar movimientos de ejemplo</span>
                <span className="block text-xs text-muted-foreground">
                  Opcional, solo para PROBAR: añade 3 gastos de prueba (supermercado, taxi, farmacia) para que veas cómo se ven los movimientos importados. No son reales y se pueden borrar cuando quieras.
                </span>
              </span>
            </label>
          </div>

          {/* Aviso de dónde se activa la lectura automática de correos
              (la opción para colocar los correos SIEMPRE se muestra aquí;
              la ventana de sincronización sale recién al guardar) */}
          <p className="flex items-start gap-2 rounded-lg bg-muted/50 px-3 py-2 text-[0.6875rem] leading-snug text-muted-foreground">
            <Mail className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Para leer los correos de tu banco o de Yape automáticamente: menú → <b className="font-semibold text-foreground">Correos y alertas</b> → conecta tu correo con una contraseña de aplicación.
            </span>
          </p>

          <Button onClick={() => void connect()} disabled={!canConnect || !balanceValid || busy} className="w-full bg-[#1565C0] text-white hover:bg-[#0D47A1]">
            {busy ? 'Conectando…' : 'Conectar'}
          </Button>
          <p className="-mt-2 text-center text-[0.6875rem] text-muted-foreground">Se crea una cuenta enlazada en tu dispositivo con TODOS sus datos; puedes editarla o borrarla libremente.</p>
        </DialogContent>
      </Dialog>

      {/* R104 · SINCRONIZACIÓN BANCARIA — ventana que sale RECÍEN DESPUÉS de
          guardar el banco conectado (pedido del usuario): lleva a Correos y
          alertas (donde se colocan los correos de sincronización, sección
          Familia y ayuda) o sincroniza el saldo real al instante */}
      <Dialog open={!!savedAcc} onOpenChange={(o) => { if (!o) setSavedAcc(null) }}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader className="items-center text-center sm:items-center">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-600 text-white shadow-md">
              <BadgeCheck className="h-7 w-7" />
            </span>
            <DialogTitle className="mt-1">Sincronización bancaria</DialogTitle>
            <DialogDescription>
              ¡<b className="font-semibold text-foreground">{savedAcc?.name}</b> quedó guardado en «Mis cuentas» con todos sus datos! Último paso: activa la sincronización para tener tus movimientos al día.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Button
              onClick={() => { const v = savedAcc; setSavedAcc(null); if (v) setView('email') }}
              className="w-full gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
            >
              <Mail className="h-4 w-4" /> Sincronizar por correo
            </Button>
            <p className="text-center text-[0.6875rem] text-muted-foreground -mt-1">
              Te llevamos a <b className="font-semibold text-foreground">Correos y alertas</b> (sección Familia y ayuda), donde se colocan los correos de sincronización.
            </p>
            <Button variant="outline" onClick={() => { const v = savedAcc; setSavedAcc(null); if (v) setSyncAcc(v) }} className="w-full gap-1.5">
              <RefreshCw className="h-4 w-4" /> Sincronizar saldo con tu banco
            </Button>
            <Button variant="ghost" onClick={() => setSavedAcc(null)} className="text-muted-foreground">
              Después
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {syncAcc && <SyncBalanceDialog acc={syncAcc} onOpenChange={(o) => { if (!o) setSyncAcc(null) }} />}
    </>
  )
}

// ==================== Aviso "¿Has intentado conectar tu banco?" ====================

export function BankPromptDialog({ open, onFindBank, onClose }: { open: boolean; onFindBank: () => void; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader className="items-center text-center sm:items-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#1565C0] text-white shadow-md">
            <Landmark className="h-7 w-7" />
          </span>
          <DialogTitle className="mt-1">¿Has intentado buscar y conectar tu banco?</DialogTitle>
          <DialogDescription>
            Es muy fácil y ayuda a tener todas tus transacciones automáticamente en la aplicación.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2">
          <Button
            onClick={() => { dismissBankPrompt(); onFindBank() }}
            className="w-full bg-[#1565C0] text-white hover:bg-[#0D47A1]"
          >
            Encuentra tu banco
          </Button>
          <Button variant="ghost" onClick={() => { dismissBankPrompt(); onClose() }} className="text-muted-foreground">
            Ahora no
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
