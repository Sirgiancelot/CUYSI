'use client'

// Piezas de la suscripción PRO (R136 + R146 + R148 + R149 + R156): la pequeña
// palabra «PRO» en el menú, el aviso dentro de las secciones bloqueadas y
// la VENTANA DE PAGO.
//
// R156 · CAMBIO DE PASARELA — DLocal REEMPLAZA A CULQI (a pedido del dueño):
//  · Culqi se eliminó POR COMPLETO del proyecto (rutas /api/culqi/*, script
//    de checkout, llaves CULQI_* y toda mención).
//  · El cobro nuevo va SOLO por DLocal: TARJETA (Visa, Mastercard, Amex,
//    Diners), YAPE (tope S/ 2,000 por pago y por día) y PAGOEFECTIVO —
//    siempre por el CHECKOUT OFICIAL de DLocal; aquí nunca se arma un
//    formulario de tarjeta a mano.
//  · PAYPAL sigue APARTE con sus botones oficiales (cobra en USD; el panel
//    recibe el monto convertido a soles).
//  · Nota para clientes de otros países (Argentina, Chile, México,
//    EE. UU.…): pagan igual con tarjeta internacional o PayPal; su banco
//    convierte su moneda a soles. Sin cambiar nada en la app.
//
// R148 · PANTALLA DE PAGO: cada plan es una tarjeta con SU PROPIO COLOR
// (mensual = azul cielo, anual = dorado) y TODOS sus beneficios listados
// en VERTICAL dentro de la tarjeta. Ya no existe la lista común aparte:
// lo que incluye cada plan se lee en su propia tarjeta.
//
// R146 · PANTALLA DE PAGO ÚNICA (renovada a pedido del usuario):
//  · UNA pantalla limpia: nombre de la app, plan elegido, monto bien visible
//    y botón de pago destacado.
//  · Estados cuidados: cargando (indicador girando), éxito (recibo con
//    fecha, plan, monto y número de operación) y error (explicación simple
//    y cómo reintentar).
//  · Seguridad: jamás se arma un formulario de tarjeta a mano — todo pasa
//    por el checkout oficial de la pasarela; el monto lo calcula y valida
//    el servidor (src/lib/precios.ts).
//
// Sin llaves de DLocal configuradas la ventana muestra el aviso claro
// «Pasarela pendiente de llaves»; en MODO EDICIÓN (PRO_RESET_MODE=true) el
// dueño puede activar PRO de prueba sin cobro para evaluar el bloqueo.

import { useCallback, useEffect, useRef, useState } from 'react'
import { useApp } from '@/lib/store'
import { PRO_PLANS, isProActive, proDaysLeft, nuevaVencimiento, useProUi, type ProPlan } from '@/lib/pro'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'
import { CalendarDays, Crown, Check, CircleAlert, Gem, Info, Loader2, Lock, ReceiptText, ShieldCheck, Sparkles, X, type LucideIcon } from 'lucide-react'

/** Beneficios PRO: EXACTAMENTE los mismos en el plan mensual y en el anual
 *  (se muestran EN VERTICAL dentro de la tarjeta de cada plan — R148). */
const BENEFICIOS_PRO = [
  'Crear, editar y eliminar sin límites en las 3 secciones PRO',
  'Presupuestos, metas, deudas y pagos planificados',
  'Listas de compras, garantías y tarjetas de fidelidad',
  'Finanzas compartidas en familia',
  'Asistente financiero con IA sin restricciones',
  'Correos y alertas automáticas de tus bancos',
  'Inicio, cuentas y registros de la app intactos',
]

/* R148 · Identidad de color por plan: cada tarjeta usa su propio color en la
 * barra superior, el borde seleccionado, el icono, el punto radial y los
 * checks de sus beneficios — en claro y en oscuro. */
const TEMAS_PLAN: Record<ProPlan, {
  nombre: string
  icono: LucideIcon
  barra: string
  iconoColor: string
  bordeSel: string
  fondoSel: string
  anilloSel: string
  bordeHover: string
  radioSel: string
  check: string
}> = {
  mensual: {
    nombre: 'Plan mensual',
    icono: CalendarDays,
    barra: 'bg-gradient-to-r from-sky-400 to-sky-500',
    iconoColor: 'text-sky-500',
    bordeSel: 'border-sky-400',
    fondoSel: 'bg-sky-50 dark:bg-sky-400/10',
    anilloSel: 'ring-1 ring-sky-400',
    bordeHover: 'hover:border-sky-300',
    radioSel: 'border-sky-500 bg-sky-500',
    check: 'text-sky-600 dark:text-sky-300',
  },
  anual: {
    nombre: 'Plan anual',
    icono: Gem,
    barra: 'bg-gradient-to-r from-amber-400 to-orange-500',
    iconoColor: 'text-amber-500',
    bordeSel: 'border-amber-400',
    fondoSel: 'bg-amber-50 dark:bg-amber-400/10',
    anilloSel: 'ring-1 ring-amber-400',
    bordeHover: 'hover:border-amber-300',
    radioSel: 'border-amber-500 bg-amber-500',
    check: 'text-amber-600 dark:text-amber-300',
  },
}

/* ------------------------------------------------------------------ */
/* La palabra «PRO» pequeña que acompaña a las secciones deshabilitadas */
/* ------------------------------------------------------------------ */
export function ProBadge({ className }: { className?: string }) {
  const openPro = useProUi((s) => s.openPro)
  return (
    <span
      onClick={(e) => { e.stopPropagation(); openPro() }}
      title="Sección PRO: mira los planes"
      className={cn(
        'inline-flex shrink-0 cursor-pointer items-center rounded-full border border-amber-500/60 bg-amber-100 px-1.5 py-px text-[0.5rem] font-extrabold leading-4 tracking-wider text-amber-700 transition-colors hover:bg-amber-200 dark:border-amber-400/40 dark:bg-amber-400/15 dark:text-amber-300 dark:hover:bg-amber-400/25',
        className,
      )}
    >
      PRO
    </span>
  )
}

/* ------------------------------------------------------------------ */
/* Aviso dentro de una sección de solo lectura (modo gratuito)          */
/* ------------------------------------------------------------------ */
export function ProBanner() {
  const openPro = useProUi((s) => s.openPro)
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-amber-300/80 bg-gradient-to-r from-amber-50 to-orange-50 px-3 py-2.5 text-sm dark:border-amber-400/25 dark:from-amber-500/10 dark:to-orange-500/10">
      <Crown className="h-4.5 w-4.5 shrink-0 text-amber-500" />
      <p className="min-w-0 flex-1 text-[0.8125rem] leading-snug text-foreground/85">
        <span className="font-bold">Sección PRO.</span>{' '}
        <span className="text-muted-foreground">En el modo gratuito puedes entrar a ver y leer, pero no se puede crear ningún dato.</span>
      </p>
      <Button size="sm" onClick={openPro} className="h-8 gap-1.5 bg-amber-500 text-white hover:bg-amber-600">
        <Crown className="h-3.5 w-3.5" /> Ver planes
      </Button>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* PayPal Checkout: carga del SDK y botones oficiales                   */
/* ------------------------------------------------------------------ */
interface PayPalWindow {
  paypal?: {
    Buttons: (opts: Record<string, unknown>) => { render: (el: HTMLElement) => Promise<void> }
  }
}

let paypalScript: Promise<void> | null = null
function cargarPayPalSdk(clientId: string): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve()
  if ((window as unknown as PayPalWindow).paypal) return Promise.resolve()
  if (!paypalScript) {
    paypalScript = new Promise<void>((resolve, reject) => {
      const s = document.createElement('script')
      // Botones oficiales en español (Perú), cobro en USD (PayPal no cobra
      // en soles); el monto exacto lo pone el SERVIDOR al crear la orden.
      s.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(clientId)}&currency=USD&components=buttons&locale=es_PE&disable-funding=credit,venmo,paylater`
      s.async = true
      s.onload = () => resolve()
      s.onerror = () => { paypalScript = null; reject(new Error('No pudimos cargar PayPal (puede ser un corte de conexión). Inténtalo de nuevo en unos minutos.')) }
      document.head.appendChild(s)
    })
  }
  return paypalScript
}

/** Recibo del pago (estado de ÉXITO): fecha, plan, monto y nº operación. */
interface Recibo {
  operacion: string
  metodo: string
  montoSoles: number
  montoUsd?: number
  pagadoEn: string
  plan: ProPlan
}

/** Botones oficiales de PayPal Checkout. createOrder pide la orden al
 *  SERVIDOR (monto calculado ahí); onApprove captura también por servidor.
 *  Los callbacks viven en refs para que cambiar de plan solo re-renderice
 *  los botones y no los monte dos veces. */
function PayPalBotones(props: {
  plan: ProPlan
  clientId: string
  alAprobar: (recibo: Recibo) => void
  alError: (msg: string) => void
  setOcupado: (v: boolean) => void
}) {
  const contRef = useRef<HTMLDivElement>(null)
  const refs = useRef(props)
  refs.current = props
  useEffect(() => {
    const { plan, clientId } = refs.current
    if (!clientId || !contRef.current) return
    let cancelado = false
    void cargarPayPalSdk(clientId)
      .then(() => {
        const PP = (window as unknown as PayPalWindow).paypal
        if (cancelado || !PP || !contRef.current) return
        contRef.current.innerHTML = ''
        void PP.Buttons({
          style: { layout: 'vertical', shape: 'rect', label: 'paypal', height: 42 },
          createOrder: async (): Promise<string> => {
            const r = await fetch('/api/paypal/order', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ plan }),
            })
            const j = (await r.json()) as { ok?: boolean; orderId?: string; error?: string }
            if (!r.ok || !j.ok || !j.orderId) throw new Error(j.error ?? 'No se pudo iniciar el pago con PayPal. Inténtalo de nuevo en unos minutos.')
            return j.orderId
          },
          onApprove: async (data: { orderID?: string }) => {
            refs.current.setOcupado(true)
            try {
              const r = await fetch('/api/paypal/capture', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ orderId: data.orderID, plan }),
              })
              const j = (await r.json()) as { ok?: boolean; captureId?: string; amountUsd?: number; amountPen?: number; paidAt?: string; error?: string }
              if (!r.ok || !j.ok) throw new Error(j.error ?? 'PayPal no completó el pago. No se hizo ningún cobro nuevo: inténtalo de nuevo.')
              refs.current.alAprobar({
                operacion: j.captureId ?? '—',
                metodo: 'PayPal',
                montoSoles: j.amountPen ?? 0,
                montoUsd: j.amountUsd,
                pagadoEn: j.paidAt ?? new Date().toISOString(),
                plan,
              })
            } catch (err) {
              refs.current.alError(err instanceof Error ? err.message : 'PayPal no completó el pago. Inténtalo de nuevo en unos minutos.')
            } finally {
              refs.current.setOcupado(false)
            }
          },
          onCancel: () => toast.info('Pago con PayPal cancelado. No se hizo ningún cobro.'),
          onError: () => refs.current.alError('PayPal reportó un problema. Inténtalo de nuevo en unos minutos.'),
        }).render(contRef.current)
      })
      .catch((err: unknown) => refs.current.alError(err instanceof Error ? err.message : 'No se pudo cargar PayPal. Inténtalo de nuevo.'))
    return () => { cancelado = true }
  }, [props.plan, props.clientId])
  return <div ref={contRef} className="min-h-[49px]" />
}

/* ------------------------------------------------------------------ */
/* Logos de los métodos aceptados (chips de marca, sin imágenes externas) */
/* ------------------------------------------------------------------ */
function LogosMetodos({ conPayPal, usd }: { conPayPal: boolean; usd?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="inline-flex h-7 items-center rounded-md border bg-white px-2 text-[0.7rem] font-black italic tracking-tight text-[#1A1F71] dark:bg-white/95">VISA</span>
      <span className="inline-flex h-7 items-center gap-0.5 rounded-md border bg-white px-2 dark:bg-white/95" title="Mastercard">
        <span className="h-3.5 w-3.5 rounded-full bg-[#EB001B]" />
        <span className="-ml-2 h-3.5 w-3.5 rounded-full bg-[#F79E1B] opacity-90" />
        <span className="ml-1.5 text-[0.65rem] font-bold text-[#1A1F71]">Mastercard</span>
      </span>
      <span className="inline-flex h-7 items-center rounded-md border bg-white px-2 text-[0.7rem] font-black text-white dark:bg-white/95" title="American Express">
        <span className="rounded bg-[#2E77BC] px-1.5 py-0.5 tracking-wide">AMEX</span>
      </span>
      <span className="inline-flex h-7 items-center gap-1.5 rounded-md border bg-white px-2 dark:bg-white/95" title="Diners Club">
        <span className="h-3.5 w-4 rounded-full bg-[#0079BE]" />
        <span className="text-[0.65rem] font-bold text-[#1A1F71]">Diners</span>
      </span>
      <span className="inline-flex h-7 items-center rounded-md bg-[#742384] px-2 text-[0.7rem] font-extrabold text-white" title="Yape">
        yape
      </span>
      {conPayPal ? (
        <span className="inline-flex h-7 items-center rounded-md border bg-white px-2 text-[0.7rem] font-extrabold italic text-[#003087] dark:bg-white/95">
          <span className="text-[#003087]">Pay</span><span className="text-[#009CDE]">Pal</span>
        </span>
      ) : (
        <span className="inline-flex h-7 items-center rounded-md border bg-white px-2 text-[0.7rem] font-extrabold italic dark:bg-white/95">
          <span className="text-[#003087]">Pay</span><span className="text-[#009CDE]">Pal</span>
          <span className="ml-1 rounded bg-muted px-1 py-px text-[0.55rem] font-bold not-italic text-muted-foreground">al configurar</span>
        </span>
      )}
      {/* R156 · PagoEfectivo entra con DLocal (el cliente paga en efectivo
          con el código que emite el checkout oficial de DLocal). */}
      <span className="inline-flex h-7 items-center rounded-md bg-[#FFD100] px-2" title="PagoEfectivo: paga en efectivo o desde tu banco con el código que te da el checkout de DLocal">
        <span className="text-[0.6rem] font-extrabold leading-none text-[#005DAA]">PagoEfectivo</span>
      </span>
      {/* R151 · Billeteras INTERNACIONALES para pagar desde el exterior (pedido
          del usuario: «como colocaste a PayPal, coloca Takenos, Mercado Pago,
          Payoneer y Prex»): el pagador envía desde su app y el dueño registra
          o confirma el movimiento; el monto se convierte a soles solo. */}
      <span className="inline-flex h-7 items-center rounded-md border bg-white px-2 dark:bg-white/95" title="Takenos: envíos desde Argentina y otros países">
        <span className="text-[0.7rem] font-extrabold text-[#00B879]">Takenos</span>
      </span>
      <span className="inline-flex h-7 items-center rounded-md border bg-white px-2 dark:bg-white/95" title="Mercado Pago: envíos desde Argentina, México, Chile y más">
        <span className="text-[0.7rem] font-extrabold text-[#00AEEF]">Mercado Pago</span>
      </span>
      <span className="inline-flex h-7 items-center rounded-md border bg-white px-2 dark:bg-white/95" title="Payoneer: cobros internacionales en dólares">
        <span className="text-[0.7rem] font-extrabold text-[#FF4800]">Payoneer</span>
      </span>
      <span className="inline-flex h-7 items-center rounded-md border bg-white px-2 dark:bg-white/95" title="Prex: envíos desde Uruguay">
        <span className="text-[0.7rem] font-extrabold text-[#F7941D]">Prex</span>
      </span>
      {conPayPal && usd ? (
        <span className="ml-auto text-[0.7rem] text-muted-foreground">PayPal cobra ≈ US$ {usd}</span>
      ) : null}
    </div>
  )
}

/** Correo del usuario para el recibo del pago (perfil, Google o local). */
function userEmail(settings?: Record<string, string>): string {
  try {
    if (settings?.profileEmail?.includes('@')) return settings.profileEmail
    for (const k of ['mw-google-user', 'mw-local-user']) {
      const raw = localStorage.getItem(k)
      if (!raw) continue
      try {
        const obj = JSON.parse(raw) as { email?: string; user?: { email?: string } }
        const e = obj?.email ?? obj?.user?.email
        if (e?.includes('@')) return e
      } catch {
        if (raw.includes('@')) return raw.trim()
      }
    }
  } catch { /* sin storage */ }
  return 'usuario@mibilletera.app'
}

type Estado = 'idle' | 'abriendo' | 'procesando' | 'exito'

/** Hook reactivo: ¿la suscripción PRO está vigente ahora? */
export function useIsPro(): boolean {
  const settings = useApp((s) => s.data?.settings)
  return isProActive(settings)
}

/* ------------------------------------------------------------------ */
/* Ventana de pago / suscripción                                        */
/* ------------------------------------------------------------------ */
export function ProDialog() {
  const open = useProUi((s) => s.open)
  const closePro = useProUi((s) => s.closePro)
  const { data, setSetting } = useApp()
  const pro = isProActive(data?.settings)
  const dias = proDaysLeft(data?.settings)
  // R156 · Estado de las PASARELAS (DLocal + PayPal) — se pregunta al abrir la
  // ventana a /api/pagos/config (una sola llamada para ambas). Se resetea el
  // estado para que un «éxito» de la apertura anterior no quede congelado.
  const [config, setConfig] = useState<{ dlocal: { configured: boolean; publicOnly: boolean; entorno: 'sandbox' | 'production' }; resetEnabled: boolean } | null>(null)
  const [paypalConf, setPaypalConf] = useState<{ configured: boolean; clientId: string; usd: { mensual: string; anual: string } } | null>(null)
  const [estado, setEstado] = useState<Estado>('idle')
  const [planElegido, setPlanElegido] = useState<ProPlan>('mensual')
  const [recibo, setRecibo] = useState<Recibo | null>(null)
  const [errorPago, setErrorPago] = useState<string | null>(null)
  // R146 · Vista de pago FORZADA: tras pagar (o en modo PRO) el botón
  // «Pagar de nuevo» abre la pantalla de pago aunque PRO esté activo,
  // para renovar o ampliar la suscripción.
  const [verPago, setVerPago] = useState(false)
  // R144 · Confirmación en DOS pasos para reiniciar la suscripción en modo
  // pruebas (evita borrar el estado PRO de un toque accidental).
  const [confirmarReset, setConfirmarReset] = useState(false)
  const planRef = useRef<ProPlan>('mensual')
  const dataRef = useRef(data)
  dataRef.current = data

  // Estado de la pasarela: se pregunta al abrir la ventana. Se resetea el
  // estado del checkout para que un «éxito» de la apertura anterior no
  // quede congelado en el diálogo.
  useEffect(() => {
    if (!open) return
    setConfig(null)
    setPaypalConf(null)
    setEstado('idle')
    setRecibo(null)
    setErrorPago(null)
    setConfirmarReset(false)
    setPlanElegido('mensual')
    setVerPago(false)
    fetch('/api/pagos/config', { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => {
        setConfig({
          dlocal: { configured: !!j.dlocal?.configured, publicOnly: !!j.dlocal?.publicOnly, entorno: j.dlocal?.entorno === 'production' ? 'production' : 'sandbox' },
          resetEnabled: !!j.resetEnabled,
        })
        setPaypalConf({ configured: !!j.paypal?.configured, clientId: j.paypal?.clientId ?? '', usd: { mensual: j.paypal?.usd?.mensual ?? '', anual: j.paypal?.usd?.anual ?? '' } })
      })
      .catch(() => {
        setConfig({ dlocal: { configured: false, publicOnly: false, entorno: 'sandbox' }, resetEnabled: false })
        setPaypalConf({ configured: false, clientId: '', usd: { mensual: '', anual: '' } })
      })
  }, [open])

  /** Activa PRO en los ajustes de la app (cliente y servidor quedan de acuerdo).
   *  mantenerAbierta=true deja la ventana abierta para mostrar el RECIBO. */
  const activar = useCallback(async (plan: ProPlan | 'prueba', mantenerAbierta?: boolean) => {
    const vence = nuevaVencimiento(dataRef.current?.settings, plan === 'prueba' ? 'mensual' : plan)
    await setSetting('proPlan', plan)
    await setSetting('proExpiresAt', vence)
    toast.success(plan === 'prueba' ? 'Modo prueba activado por 30 días' : '¡Ya eres PRO! Todos los beneficios desbloqueados')
    if (!mantenerAbierta) closePro()
  }, [setSetting, closePro])

  // R156 · PAGO CON DLOCAL — el botón destacado abre el CHECKOUT OFICIAL de
  // DLocal (tarjeta, Yape y PagoEfectivo). Mientras el servidor no tenga las
  // llaves DLOCAL_* (x_login, x_trans_key, secret), el botón avisa con un
  // mensaje claro: nada se puede cobrar sin ellas.
  const pagar = useCallback(async (plan: ProPlan) => {
    planRef.current = plan
    setErrorPago(null)
    if (!config?.dlocal.configured) {
      const msg = 'La pasarela de pago (DLocal) todavía no tiene sus llaves configuradas en el servidor. El dueño de la app debe agregar DLOCAL_X_LOGIN, DLOCAL_X_TRANS_KEY y DLOCAL_SECRET_KEY. Todavía NO se realizó ningún cobro.'
      setErrorPago(msg)
      toast.error(msg)
      return
    }
    // PASO 2 (cuando el dueño entregue las llaves): se abrirá el checkout
    // oficial de DLocal y la confirmación correrá en el servidor
    // (/api/pagos/dlocal/*), con monto validado ahí y copia al panel central.
    const msg = 'El checkout de DLocal está en instalación final. No se hizo ningún cobro.'
    setErrorPago(msg)
    toast.error(msg)
    setEstado('idle')
  }, [config])

  const ocupado = estado === 'abriendo' || estado === 'procesando'

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v && !ocupado) closePro() }}>
      <DialogContent style={{ zIndex: 60 }} className="max-h-[90dvh] overflow-y-auto scrollbar-thin sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <Crown className="h-5 w-5 text-amber-500" /> Mi Billetera PRO
          </DialogTitle>
          <DialogDescription>Desbloquea todas las secciones y usa la app sin límites.</DialogDescription>
        </DialogHeader>

        {pro && !verPago ? (
          <>
            {/* R146 · RECIBO del pago (estado de ÉXITO): aparece cuando el
                cliente acaba de pagar y la ventana quedó abierta a propósito. */}
            {recibo && (
              <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 dark:border-emerald-400/30 dark:bg-emerald-400/10">
                <p className="flex items-center gap-1.5 font-bold text-emerald-700 dark:text-emerald-300">
                  <ReceiptText className="h-4.5 w-4.5" /> Recibo del pago — todo salió bien
                </p>
                <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                  <dt className="text-muted-foreground">Nº de operación</dt>
                  <dd className="min-w-0 break-all font-mono text-xs">{recibo.operacion}</dd>
                  <dt className="text-muted-foreground">Método</dt>
                  <dd className="font-semibold">{recibo.metodo}</dd>
                  <dt className="text-muted-foreground">Plan</dt>
                  <dd className="font-semibold">{recibo.plan === 'anual' ? 'Anual' : 'Mensual'}</dd>
                  <dt className="text-muted-foreground">Monto</dt>
                  <dd className="font-semibold">S/ {recibo.montoSoles.toFixed(2)}{recibo.montoUsd ? <span className="font-normal text-muted-foreground"> (≈ US$ {recibo.montoUsd.toFixed(2)})</span> : null}</dd>
                  <dt className="text-muted-foreground">Fecha</dt>
                  <dd className="font-semibold">{new Date(recibo.pagadoEn).toLocaleString('es-PE', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</dd>
                </dl>
                <p className="mt-1.5 text-xs text-muted-foreground">Guarda este número de operación: es tu comprobante oficial del pago.</p>
              </div>
            )}

            <div className="rounded-xl border border-amber-300/70 bg-amber-50 p-4 text-center dark:border-amber-400/30 dark:bg-amber-400/10">
              <ShieldCheck className="mx-auto h-8 w-8 text-amber-500" />
              <p className="mt-2 font-bold">Suscripción PRO activa</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Plan {data?.settings.proPlan === 'anual' ? 'anual' : data?.settings.proPlan === 'prueba' ? 'de prueba' : 'mensual'} · vence el{' '}
                {data?.settings.proExpiresAt ? new Date(data.settings.proExpiresAt).toLocaleDateString('es-PE', { day: 'numeric', month: 'long', year: 'numeric' }) : '—'} ({dias} días)
              </p>
              <p className="mt-2 text-xs text-muted-foreground">Pagar de nuevo extiende la vigencia desde la fecha actual: no pierdes días.</p>
              {/* R145 · Solo MODO EDICIÓN: en la app publicada no existe ningún
                  botón para salir al modo gratuito (el cliente no debe poder
                  anular su suscripción). PRO_RESET_MODE=true lo habilita. */}
              {config?.resetEnabled && data?.settings.proPlan === 'prueba' && (
                <Button
                  variant="outline"
                  className="mt-3 w-full"
                  onClick={() => { void setSetting('proPlan', '').then(() => setSetting('proExpiresAt', '').then(() => { toast.success('Volviste al modo gratuito'); closePro() })) }}
                >
                  Salir del modo de prueba (volver a gratuito)
                </Button>
              )}
              {/* R144/R145 · MODO EDICIÓN (PRO_RESET_MODE=true en el servidor):
                  con DLocal en SANDBOX (o sin llaves) el cobro no es dinero
                  real, así que se puede REINICIAR la suscripción para volver a
                  pasar por el pago y ver de nuevo la copia del evento en el
                  panel central. En la app publicada NO se renderiza jamás. */}
              {config?.resetEnabled && (config.dlocal.entorno === 'sandbox' || !config.dlocal.configured) && data?.settings.proPlan !== 'prueba' && data?.settings.proExpiresAt ? (
                <>
                  <Button
                    variant="outline"
                    className={cn('mt-3 w-full text-xs', confirmarReset && 'border-red-400 bg-red-50 text-red-600 hover:bg-red-100 dark:bg-red-950/40 dark:text-red-300')}
                    onClick={() => {
                      if (!confirmarReset) {
                        setConfirmarReset(true)
                        return
                      }
                      void setSetting('proPlan', '').then(() => setSetting('proExpiresAt', '').then(() => {
                        toast.success('Suscripción reiniciada: vuelves al modo gratuito para volver a probar el pago')
                        setConfirmarReset(false)
                        closePro()
                      }))
                    }}
                  >
                    {confirmarReset ? '¿Seguro? Pulsa OTRA VEZ para confirmar el reinicio' : 'Reiniciar suscripción (modo de prueba DLocal) para volver a probar'}
                  </Button>
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    Estás usando DLocal en modo SANDBOX (o sin llaves todavía): el cobro no es dinero real. Al reiniciar vuelves al modo gratuito, los letreros «PRO» del menú regresan y puedes pagar de nuevo para repetir la prueba tantas veces como quieras.
                  </p>
                </>
              ) : null}
            </div>

            {/* Renovar el plan desde el modo PRO: misma pantalla de pago. */}
            {!ocupado && (
              <Button variant="outline" onClick={() => { setEstado('idle'); setRecibo(null); setErrorPago(null); setVerPago(true) }} className="w-full">
                Pagar de nuevo (renovar o ampliar)
              </Button>
            )}
          </>
        ) : (
          <>
            {/* R146 · PANTALLA DE PAGO ÚNICA — limpia y ordenada: selector de
                plan, monto bien visible, métodos y UN botón destacado.
                REGLA GLOBAL DE TARJETAS: ninguna palabra se corta ni se sale
                de su recuadro — el texto envuelve (break-words) y baja de
                tamaño, pero JAMÁS se recorta con truncate. */}

            {/* 1) ELIGE TU PLAN — R148: cada tarjeta con SU color (barra,
                borde, icono, punto radial y checks) y TODOS los beneficios
                en VERTICAL dentro de la tarjeta. En celular las tarjetas se
                apilan una debajo de la otra. */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Elige tu plan PRO">
              {(['mensual', 'anual'] as ProPlan[]).map((plan) => {
                const t = TEMAS_PLAN[plan]
                const elegido = planElegido === plan
                return (
                  <button
                    key={plan}
                    type="button"
                    role="radio"
                    aria-checked={elegido}
                    onClick={() => { setPlanElegido(plan); setErrorPago(null) }}
                    className={cn(
                      'relative flex min-w-0 flex-col overflow-hidden rounded-xl border text-left transition-colors',
                      elegido ? cn(t.bordeSel, t.fondoSel, t.anilloSel) : cn('border-border bg-muted/30', t.bordeHover),
                    )}
                  >
                    <span className={cn('h-1.5 w-full shrink-0', t.barra)} aria-hidden />
                    <span className="flex min-w-0 flex-col p-3.5">
                      <span className="flex w-full min-w-0 items-center justify-between gap-1">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span
                            aria-hidden
                            className={cn(
                              'flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full border-2',
                              elegido ? t.radioSel : 'border-muted-foreground/40',
                            )}
                          >
                            {elegido && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                          </span>
                          <t.icono className={cn('h-4 w-4 shrink-0', t.iconoColor)} aria-hidden />
                          <span className="min-w-0 break-words font-semibold">{t.nombre}</span>
                        </span>
                        {plan === 'anual' && <span className="shrink-0 rounded-full bg-amber-500 px-2 py-0.5 text-[0.55rem] font-bold text-white">MEJOR PRECIO</span>}
                      </span>
                      <span className="mt-1.5 text-2xl font-extrabold tracking-tight">{PRO_PLANS[plan].label}</span>
                      <span className="min-w-0 break-words text-xs text-muted-foreground">al {PRO_PLANS[plan].periodo} · {PRO_PLANS[plan].dias} días PRO</span>
                      <span className="mt-2.5 border-t border-border/60 pt-2 text-[0.65rem] font-bold uppercase tracking-wide text-muted-foreground">
                        Incluye todo esto:
                      </span>
                      <ul className="mt-1.5 space-y-1.5">
                        {BENEFICIOS_PRO.map((b) => (
                          <li key={b} className="flex items-start gap-1.5 text-xs leading-snug text-foreground/85">
                            <Check className={cn('mt-0.5 h-3.5 w-3.5 shrink-0', t.check)} aria-hidden />
                            <span className="min-w-0 break-words">{b}</span>
                          </li>
                        ))}
                      </ul>
                    </span>
                  </button>
                )
              })}
            </div>
            <p className="flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-500" />
              Los dos planes desbloquean TODO sin límites: eliges solo por cuánto tiempo.
            </p>

            {/* 3) TOTAL A PAGAR (bien visible) */}
            <div className="flex flex-wrap items-end justify-between gap-2 rounded-xl border border-amber-300/70 bg-gradient-to-r from-amber-50 to-orange-50 p-3.5 dark:border-amber-400/30 dark:from-amber-500/10 dark:to-orange-500/10">
              <div>
                <p className="text-xs text-muted-foreground">Total a pagar hoy</p>
                <p className="text-3xl font-extrabold tracking-tight">S/ {PRO_PLANS[planElegido].soles.toFixed(2)}</p>
                {paypalConf?.configured ? (
                  <p className="text-xs text-muted-foreground">con PayPal: ≈ US$ {planElegido === 'anual' ? paypalConf.usd.anual : paypalConf.usd.mensual}</p>
                ) : null}
              </div>
              <p className="max-w-[55%] min-w-0 break-words text-right text-[0.7rem] leading-snug text-muted-foreground">
                El monto se calcula y valida en el servidor según el plan: nunca desde esta pantalla.
              </p>
            </div>

            {/* 4) MÉTODOS ACEPTADOS + PAGO SEGURO */}
            <LogosMetodos conPayPal={!!paypalConf?.configured} usd={planElegido === 'anual' ? paypalConf?.usd.anual : paypalConf?.usd.mensual} />
            <p className="text-center text-[0.7rem] leading-snug text-muted-foreground">
              Visa · Mastercard · Amex · Diners · Yape (hasta S/ 2,000 por pago y por día) · PagoEfectivo — todo por el checkout oficial de DLocal. El modo gratuito sigue disponible: ver y leer sin crear datos.
            </p>
            <p className="text-center text-[0.7rem] leading-snug text-muted-foreground">
              ¿Desde Argentina, Chile, México, EE. UU., Uruguay u otro país? Paga igual con tu tarjeta internacional, PayPal, Takenos, Mercado Pago, Payoneer o Prex: tu banco o billetera convierte su moneda a soles automáticamente.
            </p>

            {/* 5) BOTÓN DESTACADO DE PAGO (checkout oficial de DLocal) */}
            <Button
              onClick={() => void pagar(planElegido)}
              disabled={ocupado || !config}
              className="h-12 w-full gap-2 bg-amber-500 text-base hover:bg-amber-600"
            >
              {estado === 'procesando' ? <Loader2 className="h-5 w-5 animate-spin" /> : <Lock className="h-4.5 w-4.5" />}
              {estado === 'abriendo' ? 'Abriendo checkout…' : estado === 'procesando' ? 'Procesando tu pago…' : `Pagar S/ ${PRO_PLANS[planElegido].soles.toFixed(2)} · tarjeta, Yape o PagoEfectivo`}
            </Button>
            {estado === 'procesando' && (
              <p className="flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Estamos confirmando tu pago con el banco. No cierres esta ventana.
              </p>
            )}
            <p className="flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              Checkout oficial de DLocal: los datos de tu tarjeta los recibe DLocal cifrado — esta app jamás los ve.
            </p>

            {/* 6) PAYPAL EN LA MISMA PANTALLA */}
            <div className="flex items-center gap-3" aria-hidden>
              <hr className="flex-1 border-border" />
              <span className="text-xs text-muted-foreground">o paga con</span>
              <hr className="flex-1 border-border" />
            </div>
            {paypalConf?.configured ? (
              <PayPalBotones
                plan={planElegido}
                clientId={paypalConf.clientId}
                setOcupado={(v) => setEstado((e) => (v ? 'procesando' : e === 'procesando' ? 'idle' : e))}
                alAprobar={(r) => { setRecibo(r); setEstado('exito'); setVerPago(false) }}
                alError={(msg) => { setErrorPago(msg); toast.error(msg); setEstado((e) => (e === 'procesando' ? 'idle' : e)) }}
              />
            ) : (
              <div className="rounded-xl border border-dashed border-muted-foreground/40 bg-muted/30 p-3">
                <p className="flex items-center gap-1.5 text-xs font-semibold">
                  <Info className="h-3.5 w-3.5 shrink-0 text-muted-foreground" /> PayPal listo para activarse
                </p>
                <p className="mt-1 min-w-0 break-words text-xs leading-snug text-muted-foreground">
                  Los botones oficiales de PayPal aparecen aquí automáticamente cuando el servidor tenga PAYPAL_CLIENT_ID y PAYPAL_CLIENT_SECRET. PayPal cobra en dólares (≈ US$ {planElegido === 'anual' ? paypalConf?.usd.anual || '4.71' : paypalConf?.usd.mensual || '6.47'}) y el monto se reporta en soles al panel central.
                </p>
              </div>
            )}

            {/* 7) ERROR con reintento (explicación simple, sin textos crudos) */}
            {errorPago && (
              <div className="rounded-xl border border-red-300 bg-red-50 p-3 dark:border-red-400/40 dark:bg-red-950/30">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-red-700 dark:text-red-300">
                  <CircleAlert className="h-4 w-4 shrink-0" /> El pago no se completó
                </p>
                <p className="mt-1 min-w-0 break-words text-xs leading-snug text-red-700/90 dark:text-red-300/90">{errorPago}</p>
                <Button variant="outline" className="mt-2 w-full" onClick={() => { setErrorPago(null); setEstado('idle') }}>
                  Reintentar el pago
                </Button>
              </div>
            )}

            {/* 8) Pie de pago */}
            <p className="flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              Pago seguro · conexión cifrada HTTPS · procesado por DLocal y PayPal
            </p>

            {/* DLocal sin llaves (solo si hay modo edición del dueño):
                aviso de qué falta para activar el cobro real. */}
            {config && config.resetEnabled && !config.dlocal.configured && (
              <div className="rounded-xl border border-dashed border-muted-foreground/40 bg-muted/30 p-3">
                <p className="text-xs font-semibold">Pasarela DLocal sin configurar</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Agrega DLOCAL_X_LOGIN, DLOCAL_X_TRANS_KEY y DLOCAL_SECRET_KEY en db/pagos-keys.env (o .env) del servidor para aceptar pagos reales con tarjeta, Yape y PagoEfectivo. Mientras tanto puedes probar PRO sin cobro:
                </p>
                <Button variant="outline" onClick={() => void activar('prueba')} className="mt-2 w-full">
                  Activar modo de prueba (30 días, sin cobro)
                </Button>
              </div>
            )}
          </>
        )}

        <Button variant="ghost" onClick={closePro} className="mx-auto h-8 gap-1.5 text-xs text-muted-foreground">
          <X className="h-3.5 w-3.5" /> Cerrar
        </Button>
      </DialogContent>
    </Dialog>
  )
}
