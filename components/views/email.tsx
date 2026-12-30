'use client'

// Correos y alertas (R52 → R97): lee los correos de aviso de Yape, Plin y de
// TODOS los bancos (BCP, Interbank, BBVA, Scotiabank, Pichincha, BanBif,
// MiBanco, cajas municipales…) vía IMAP y convierte cada aviso en un
// movimiento registrado, con la cuenta y la categoría correctas.
// R97 · PRIMERO EL BANCO: sin recuadros de aviso ni textos de relleno
// delante. En «Tu buzón conectado» hay UN botón por banco registrado en la
// app; dentro de cada botón se abren SUS especificaciones (su remitente
// oficial, sus avisos y sus ayudas). Yape y BCP comparten un solo botón
// porque su configuración de correo es la misma.
// Un solo camino: la sincronización del buzón (manual con revisión previa o
// automática sin tocar nada). El flujo de pegar el correo a mano y las
// notificaciones de ejemplo se RETIRARON en R94: nadie copia un correo para
// pegarlo y pulsar analizar (decisión del usuario).

import { useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '@/lib/store'
import { toast } from 'sonner'
import { PageHeader } from '@/components/ui-bits'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { ALERT_BANKS, EMAIL_BANK_SPECS, IMAP_STORAGE_KEY, AUTO_SINCE_KEY, isEmailBankAccount, setMailboxSyncing, emitMailboxChange, type BankAlert, type EmailBankSpec } from '@/lib/bank-emails'
import { yapeEmailHash } from '@/lib/yape-email'
import { guessCategory } from '@/lib/parse'
import { symbolOf, todayStr, formatMoney, ACCOUNT_TYPE_LABEL, type Category, type Rate } from '@/lib/finance'
import { cn } from '@/lib/utils'
import { RefreshCw, Check, Loader2 } from 'lucide-react'
import { useIsPro } from '@/components/pro'
import { useProUi } from '@/lib/pro'

interface Draft {
  kind: 'expense' | 'income'
  amount: number
  currency: string
  date: string
  merchant: string
  categoryId: string | null
  accountId: string
  paymentMethod: string
  note: string
}

const PROCESSED_KEY = 'mw-yape-processed'

interface ImapConfig {
  provider: string
  email: string
  password: string
  lastSync?: string
  auto?: boolean
}

function readProcessed(): string[] {
  try {
    return JSON.parse(localStorage.getItem(PROCESSED_KEY) ?? '[]') as string[]
  } catch {
    return []
  }
}

function saveProcessed(hash: string) {
  const list = readProcessed()
  if (!list.includes(hash)) {
    localStorage.setItem(PROCESSED_KEY, JSON.stringify([...list.slice(-200), hash]))
  }
}

/** Color del banco detectado (para las etiquetas de cada aviso) */
function bankColor(bank: string): string {
  return ALERT_BANKS.find((b) => b.name === bank)?.color ?? '#64748B'
}

/** Vista «Correos y alertas» */
export function EmailView() {
  const { data, create } = useApp()
  // R136 · Estado PRO: el buzón, la sincronización y el registro automático
  // solo se configuran y ejecutan con la suscripción vigente.
  const pro = useIsPro()
  const openPro = useProUi((s) => s.openPro)
  const proRef = useRef(pro)
  proRef.current = pro
  const base = data?.settings.baseCurrency || 'PEN'
  const rates = (data?.rates ?? []) as Rate[]
  const accounts = data?.accounts ?? []
  const categories = data?.categories ?? []

  // ---------- IMAP ----------
  const [imap, setImap] = useState<ImapConfig>(() => {
    try {
      return JSON.parse(localStorage.getItem(IMAP_STORAGE_KEY) ?? '{"provider":"gmail","email":"","password":""}') as ImapConfig
    } catch {
      return { provider: 'gmail', email: '', password: '' }
    }
  })
  const [syncing, setSyncing] = useState(false)
  const [candidates, setCandidates] = useState<{ id: string; parsed: BankAlert; subject: string }[] | null>(null)
  const [selected, setSelected] = useState<Record<string, boolean>>({})
  // Refs del registro automático: el temporizador SIEMPRE llama a la versión
  // más reciente de runSync y comparte el candado «ocupado» entre el botón
  // manual y el chequeo periódico para que nunca corran dos a la vez.
  const busyRef = useRef(false)
  const runSyncRef = useRef<(auto: boolean, quiet?: boolean) => Promise<void>>(async () => {})
  const imapRef = useRef(imap)
  imapRef.current = imap
  const lastAutoErr = useRef('')

  const defaultAccount = useMemo(() => {
    const yape = accounts.find((a) => a.name.toLowerCase().includes('yape'))
    return (yape ?? accounts[0])?.id ?? ''
  }, [accounts])

  // R107 · Botones de banco/seguro/billetera: salen TODOS — el catálogo
  // COMPLETO de entidades que envían avisos por correo (pedido del
  // usuario: «deben salir todos los bancos, también seguros y Google Pay,
  // PayPal o Prex que son como bancos digitales»). Ya no se filtra por
  // las cuentas registradas ni por remitente confirmado: TODOS los
  // bancos, TODAS las aseguradoras y las tres billeteras digitales.
  // La LECTURA sigue limitada a los remitentes confirmados (R100): los
  // demás muestran sus dominios oficiales a título informativo.
  const emailBanks = useMemo<EmailBankSpec[]>(() => EMAIL_BANK_SPECS, [])
  // R102 · Cuentas del usuario que reciben avisos por correo: TODA cuenta
  // de banco o seguro (los 11 tipos del pedido del usuario: general,
  // corriente, banco, tarjeta, ahorros, bonos, seguros, inversiones,
  // préstamos, hipoteca y sobregiro) o de banco/billetera reconocida por
  // su nombre (p. ej. Yape). Salen como opciones debajo de «Tus bancos»,
  // sea cual sea el nombre que les puso el usuario.
  const emailAccounts = useMemo(() => accounts.filter((a) => isEmailBankAccount(a)), [accounts])
  const [bankSel, setBankSel] = useState<string | null>(null)
  const selSpec = emailBanks.find((b) => b.id === bankSel) ?? null

  /** Cuenta destino del aviso: la del MISMO banco si existe (BCP → cuenta BCP,
   *  Yape → cuenta Yape…); si no, la cuenta por defecto. */
  function accountFor(p: BankAlert): string {
    if (p.bank) {
      const byBank = accounts.find((a) => a.name.toLowerCase().includes(p.bank.toLowerCase()))
      if (byBank) return byBank.id
    }
    return defaultAccount
  }

  function buildDraft(p: BankAlert): Draft {
    const kind = p.kind ?? 'expense'
    const merchant = p.counterparty
      || (p.rate != null && p.rate > 0
        ? `Cambio de divisa (TC ${p.rate})`
        : kind === 'income'
          ? (p.bank ? `Ingreso de ${p.bank}` : 'Ingreso recibido')
          : (p.bank ? `Gasto en ${p.bank}` : 'Gasto'))
    const cat = guessCategory(merchant, categories as Category[], kind)
    const date = p.date ?? todayStr()
    return {
      kind,
      amount: p.amount ?? 0,
      currency: p.currency && p.currency !== 'PEN' ? (p.currency === base ? base : p.currency) : base,
      date,
      merchant,
      categoryId: cat?.id ?? null,
      accountId: accountFor(p),
      paymentMethod: 'movil',
      note:
        `Registrado desde ${p.channel} de ${p.bank || 'tu banco'}` +
        (p.time ? ` (${p.time})` : '') +
        (p.amountNote ? ` · ${p.amountNote}` : ''),
    }
  }

  /** Guarda al instante cada cambio de la conexión SOLO en este dispositivo.
   *  R136 · Sección PRO: en modo gratuito NO se puede colocar ningún dato,
   *  así que cualquier intento de configurar el buzón abre los planes. */
  function updateImap(patch: Partial<ImapConfig>) {
    if (!proRef.current) {
      openPro()
      return
    }
    setImap((prev) => {
      const next = { ...prev, ...patch }
      try {
        localStorage.setItem(IMAP_STORAGE_KEY, JSON.stringify(next))
      } catch {
        /* sin almacenamiento: sigue solo en memoria */
      }
      // R107 · Cada cambio (credenciales o interruptor automático) mueve el
      // semáforo: las vistas lo saben al instante por MAILBOX_EVENT.
      emitMailboxChange()
      return next
    })
  }

  /** Sincroniza el buzón. Con auto=true cada aviso NUEVO se registra solo,
   *  sin confirmación (los ya registrados jamás se duplican gracias a la
   *  memoria de avisos procesados). quiet=true silencia los avisos del
   *  chequeo periódico para no saturar la pantalla de toasts. */
  async function runSync(auto: boolean, quiet = false) {
    // R136 · Sección PRO: en modo gratuito el buzón no se conecta ni sincroniza.
    if (!proRef.current) {
      if (!auto) openPro()
      return
    }
    const cfg = imapRef.current
    if (!cfg.email.trim() || !cfg.password.trim()) {
      if (!auto) toast.error('Completa tu correo y la contraseña de aplicación')
      return
    }
    if (busyRef.current) return
    busyRef.current = true
    setSyncing(true)
    // R107 · Semáforo EN VIVO: mientras dura la sincronización (manual o
    // automática) el circulito de las cuentas gira; se detiene al terminar
    // si el automático no está activado.
    setMailboxSyncing(true)
    try {
      // R98 · Corte del modo automático: el MOMENTO en que se activó. Si la
      // marca no existe (p. ej. credenciales recién puestas), se crea AHORA
      // para que jamás se registre un correo anterior a la activación.
      let autoSince: string | null = null
      if (auto) {
        autoSince = localStorage.getItem(AUTO_SINCE_KEY)
        if (!autoSince) {
          autoSince = new Date().toISOString()
          localStorage.setItem(AUTO_SINCE_KEY, autoSince)
        }
      }
      const res = await fetch('/api/email-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // R98 · En modo AUTOMÁTICO se manda «since»: SOLO se registran los
        // avisos que llegan a partir de ese instante — ningún correo anterior
        // al corte (el pasado se revisa solo con la sincronización MANUAL,
        // que sigue buscando en la ventana de 45 días).
        body: JSON.stringify(
          auto
            ? { provider: cfg.provider, email: cfg.email, password: cfg.password, limit: 30, since: autoSince }
            : { provider: cfg.provider, email: cfg.email, password: cfg.password, limit: 30 },
        ),
      })
      const json = (await res.json()) as { ok?: boolean; error?: string; emails?: { messageId: string; subject: string; parsed: BankAlert }[] }
      if (!res.ok || !json.ok) throw new Error(json.error ?? 'No se pudo sincronizar')
      localStorage.setItem(IMAP_STORAGE_KEY, JSON.stringify({ ...cfg, lastSync: todayStr() }))
      // R107 · El buzón ya leyó avisos: avisar a TODAS las vistas para que
      // el circulito se ponga al día al instante.
      emitMailboxChange()
      lastAutoErr.current = ''
      const found = (json.emails ?? []).filter((e) => e.parsed.amount != null)
      const seen = new Set<string>()
      const unique = found.filter((e) => {
        const h = e.messageId || yapeEmailHash(e.parsed)
        if (seen.has(h)) return false
        seen.add(h)
        return true
      })
      if (auto) {
        // Registro automático: SOLO los avisos que nunca se registraron.
        const nuevos = unique.filter((e) => !readProcessed().includes(yapeEmailHash(e.parsed)))
        let ok = 0
        for (const e of nuevos) {
          const d = buildDraft(e.parsed)
          if (!(d.amount > 0) || !d.accountId) continue
          try {
            await create('transactions', {
              kind: d.kind,
              amount: d.amount,
              currency: d.currency,
              factor: 1,
              amountBase: d.amount,
              accountId: d.accountId,
              categoryId: d.categoryId,
              paymentMethod: d.paymentMethod,
              date: d.date,
              merchant: d.merchant,
              note: d.note,
              source: 'correo',
            })
            saveProcessed(yapeEmailHash(e.parsed))
            ok++
          } catch {
            /* continúa con el resto */
          }
        }
        setCandidates(null)
        setSelected({})
        if (ok > 0) toast.success(`Registro automático: ${ok} movimiento${ok === 1 ? '' : 's'} nuevo${ok === 1 ? '' : 's'} desde el buzón`)
        else if (!quiet) toast.info('Buzón revisado: no hay avisos nuevos por registrar')
      } else {
        // Flujo manual clásico: la lista queda marcada para revisar y confirmar.
        setCandidates(unique.map((e) => ({ id: e.messageId || yapeEmailHash(e.parsed), parsed: e.parsed, subject: e.subject })))
        setSelected(Object.fromEntries(unique.map((e) => [e.messageId || yapeEmailHash(e.parsed), !readProcessed().includes(yapeEmailHash(e.parsed))])))
        if (unique.length === 0) toast.info('No se encontraron avisos oficiales de bancos o de Yape en los últimos 45 días')
        else toast.success(`${unique.length} aviso${unique.length === 1 ? '' : 's'} oficial${unique.length === 1 ? '' : 'es'} de banco o Yape encontrado${unique.length === 1 ? '' : 's'}`)
      }
    } catch (err) {
      // R146 · Distinguir QUÉ falló para no culpar al internet del usuario:
      //  · El fetch no llegó (servidor de la app caído o reiniciándose).
      //  · La respuesta no fue JSON (el servidor respondió algo raro).
      //  · La ruta respondió un error claro (se muestra tal cual).
      const raw = err instanceof Error ? err.message : ''
      const falloContacto =
        err instanceof TypeError ||
        /Failed to fetch|NetworkError|fetch failed|Load failed|mutated/i.test(raw)
      const msg = falloContacto
        ? 'No pudimos contactar al servidor de Mi Billetera (puede estar reiniciándose). No es un problema de tu internet: inténtalo de nuevo en unos segundos.'
        : raw && raw !== 'Failed to fetch'
          ? raw
          : 'No se pudo sincronizar el buzón. Inténtalo de nuevo en unos segundos.'
      if (!quiet || msg !== lastAutoErr.current) toast.error(msg)
      lastAutoErr.current = msg
    } finally {
      busyRef.current = false
      setSyncing(false)
      setMailboxSyncing(false)
    }
  }

  function syncImap() {
    void runSync(false)
  }

  // Chequeo periódico del registro automático: con el interruptor activo y
  // credenciales guardadas, el buzón se revisa cada 10 minutos mientras la
  // app esté abierta (solo con la pestaña visible: ni batería ni red de más).
  useEffect(() => {
    if (!proRef.current || !imap.auto || !imap.email.trim() || !imap.password.trim()) return
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') void runSyncRef.current(true, true)
    }, 10 * 60 * 1000)
    return () => clearInterval(id)
  }, [imap.auto, imap.email, imap.password])
  runSyncRef.current = runSync

  // R98 · Si el registro automático quedó activado de una sesión anterior
  // sin su marca de corte, el corte pasa a ser AHORA: jamás se registran
  // correos anteriores al momento en que el usuario activó el modo.
  useEffect(() => {
    if (imap.auto && !localStorage.getItem(AUTO_SINCE_KEY)) {
      localStorage.setItem(AUTO_SINCE_KEY, new Date().toISOString())
    }
  }, [])

  async function registerSelected() {
    if (!proRef.current) {
      openPro()
      return
    }
    if (!candidates) return
    const picked = candidates.filter((c) => selected[c.id])
    if (picked.length === 0) {
      toast.error('Marca al menos un aviso de la lista')
      return
    }
    let ok = 0
    for (const c of picked) {
      const d = buildDraft(c.parsed)
      if (!(d.amount > 0) || !d.accountId) continue
      try {
        await create('transactions', {
          kind: d.kind,
          amount: d.amount,
          currency: d.currency,
          factor: 1,
          amountBase: d.amount,
          accountId: d.accountId,
          categoryId: d.categoryId,
          paymentMethod: d.paymentMethod,
          date: d.date,
          merchant: d.merchant,
          note: d.note,
          source: 'correo',
        })
        saveProcessed(yapeEmailHash(c.parsed))
        ok++
      } catch {
        /* continúa con el resto */
      }
    }
    if (ok > 0) {
      toast.success(`${ok} movimiento${ok === 1 ? '' : 's'} registrado${ok === 1 ? '' : 's'} desde el buzón`)
      setCandidates(null)
      setSelected({})
    }
  }

  const done = data?.transactions.filter((t) => t.source === 'correo').length ?? 0

  return (
    <div>
      <PageHeader
        title="Correos y alertas"
        subtitle="Conecta tu buzón una vez y los avisos oficiales de tus bancos y de Yape se convierten en movimientos registrados, sin copiar ni pegar nada."
        actions={
          <span className="rounded-full bg-primary/10 px-3 py-1 text-sm font-semibold text-primary">
            {done} registrado{done === 1 ? '' : 's'} desde avisos
          </span>
        }
      />

      {/* Sincronización del buzón: el único camino, directo y automático */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <RefreshCw className="h-5 w-5 text-[#742384]" /> Tu banco conectado
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 px-4">
          <p className="text-sm text-muted-foreground">
            Escoge tu banco y ahí mismo se abren sus especificaciones: su remitente oficial, los avisos que se reconocen y sus ayudas.
            La conexión del buzón (correo y contraseña de aplicación) es una sola para todos y las credenciales se guardan
            <span className="font-semibold text-foreground"> solo en este dispositivo</span>.
          </p>
          {/* R107 · Un botón por CADA entidad que envía avisos: todos los
              bancos, todas las aseguradoras y las billeteras digitales
              (Google Pay, PayPal y Prex), pedido del usuario */}
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Bancos, seguros y billeteras</p>
            <div className="flex flex-wrap gap-2">
              {emailBanks.map((b) => {
                const on = b.id === bankSel
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setBankSel(on ? null : b.id)}
                    aria-expanded={on}
                    className={cn(
                      'inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors',
                      on ? 'border-transparent text-white shadow-sm' : 'bg-background hover:bg-muted',
                    )}
                    style={on ? { background: b.color } : undefined}
                  >
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: on ? '#ffffff' : b.color }} aria-hidden />
                    {b.label}
                  </button>
                )
              })}
            </div>
          </div>
          {/* R102 · Cuentas que reciben avisos por correo (pedido del
              usuario): toda cuenta de banco o seguro aparece AQUÍ como
              opción de sincronización automáticamente, con el nombre que
              sea — no hace falta que el nombre contenga al banco. */}
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Cuentas que reciben avisos por correo</p>
            {emailAccounts.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {emailAccounts.map((a) => (
                  <span
                    key={a.id}
                    className="inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-medium"
                    style={{ borderColor: a.color + '66', background: a.color + '14' }}
                    title="Esta cuenta recibe los avisos del buzón conectado y puede registrar sus movimientos sola"
                  >
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: a.color }} aria-hidden />
                    {a.name}
                    <span className="text-xs font-normal text-muted-foreground">· {ACCOUNT_TYPE_LABEL[a.type] ?? a.type}</span>
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Aún no tienes cuentas de banco o seguro: crea una cuenta corriente, de ahorros, tarjeta, inversiones y más (los productos que envían correos), y aparecerá aquí sola.
              </p>
            )}
          </div>
          {selSpec && (
            <div className="space-y-2 rounded-lg border bg-muted/40 p-3" role="region" aria-label={`Especificaciones de ${selSpec.label}`}>
              <p className="text-sm font-semibold" style={{ color: selSpec.color }}>{selSpec.label} · especificaciones</p>
              <p className="text-xs text-muted-foreground">
                <b className="font-semibold text-foreground">Avisos enviados desde:</b> {selSpec.senders}
              </p>
              {selSpec.confirmed ? (
                <p className="rounded-md border border-amber-300/60 bg-amber-50 px-2.5 py-2 text-xs text-amber-900 dark:border-amber-500/40 dark:bg-amber-950/40 dark:text-amber-200">
                  <b className="font-semibold">SOLO se leen esos remitentes</b>: cualquier otro correo es propaganda y se descarta
                  siempre — por ejemplo <span className="font-mono text-[0.6875rem]">bcp.comunica@email.bcp.com.pe</span> (publicidad
                  del BCP) jamás se registra como aviso.
                </p>
              ) : (
                // R107 · Con TODOS los bancos en pantalla queda claro cuáles se leen de verdad:
                // los no confirmados son referencia hasta que el usuario confirme sus remitentes.
                <p className="rounded-md border bg-background px-2.5 py-2 text-xs text-muted-foreground">
                  <b className="font-semibold text-foreground">Aún no se lee</b>: sus dominios oficiales se muestran como referencia.
                  La lectura queda limitada a los remitentes CONFIRMADOS (BCP y Yape) hasta confirmar los de {selSpec.label} — nada de propaganda entra jamás.
                </p>
              )}
              <div className="text-xs text-muted-foreground">
                <b className="font-semibold text-foreground">Avisos que se reconocen:</b>
                <ul className="mt-1 list-disc space-y-1 pl-4">
                  {selSpec.alerts.map((a) => <li key={a}>{a}</li>)}
                </ul>
              </div>
            </div>
          )}
          {/* Guía con ENLACES DIRECTOS: los mismos pasos que ya conectaron al creador de la app */}
          <div className="rounded-lg border bg-muted/40 p-3">
            <p className="text-sm font-semibold text-foreground">Conecta tu Gmail en 4 pasos (toca los enlaces)</p>
            <ol className="mt-1.5 list-decimal space-y-1.5 pl-5 text-xs text-muted-foreground">
              <li>
                Abre la <a className="font-medium text-[#742384] underline underline-offset-2" href="https://myaccount.google.com/security" target="_blank" rel="noopener noreferrer">seguridad de tu cuenta de Google: myaccount.google.com/security</a>.
              </li>
              <li>
                Si aún no la tienes, activa la <a className="font-medium text-[#742384] underline underline-offset-2" href="https://myaccount.google.com/signinoptions/twosv" target="_blank" rel="noopener noreferrer">verificación en 2 pasos</a> con tu celular: Google la exige para poder crear contraseñas de aplicación.
              </li>
              <li>
                Crea la clave en <a className="font-medium text-[#742384] underline underline-offset-2" href="https://myaccount.google.com/apppasswords" target="_blank" rel="noopener noreferrer">myaccount.google.com/apppasswords</a>: ponle nombre «Mi Billetera» y copia la clave de 16 caracteres (xxxx xxxx xxxx xxxx).
              </li>
              <li>
                Pega esa clave de 16 abajo en «Contraseña de aplicación» y pulsa «Sincronizar ahora». Listo: queda guardada solo en este dispositivo.
              </li>
            </ol>
            <p className="mt-2 text-xs text-muted-foreground">
              ¿La clave vence o cambia sola? <b className="font-semibold text-foreground">No</b>: vale hasta que TÚ la borres en esa página de Google (o desactives la verificación en 2 pasos). No hay que renovarla nunca. Con Outlook/Hotmail: <a className="font-medium text-[#742384] underline underline-offset-2" href="https://account.microsoft.com/security" target="_blank" rel="noopener noreferrer">account.microsoft.com/security</a> · con Yahoo: <a className="font-medium text-[#742384] underline underline-offset-2" href="https://login.yahoo.com/account/security" target="_blank" rel="noopener noreferrer">login.yahoo.com/account/security</a>.
            </p>
          </div>
          <div className="grid gap-2.5 grid-cols-1 sm:grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] lg:grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))]">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Proveedor</label>
              <Select value={imap.provider} onValueChange={(v) => updateImap({ provider: v })}>
                <SelectTrigger aria-label="Proveedor de correo"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="gmail">Gmail</SelectItem>
                  <SelectItem value="outlook">Outlook / Hotmail</SelectItem>
                  <SelectItem value="yahoo">Yahoo</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Correo</label>
              <Input value={imap.email} onChange={(e) => updateImap({ email: e.target.value })} type="email" placeholder="tucorreo@gmail.com" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Contraseña de aplicación</label>
              <Input value={imap.password} onChange={(e) => updateImap({ password: e.target.value })} type="password" placeholder="•••• •••• •••• ••••" />
            </div>
          </div>
          {/* Registro automático de cada operación por correo */}
          <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
            <div className="min-w-0">
              <p className="text-sm font-medium">Registro automático de cada operación</p>
              <p className="text-xs text-muted-foreground">
                Activado, SOLO se registran los avisos que lleguen desde ese momento: ningún correo anterior al corte (para el pasado usa «Sincronizar ahora»). Mientras la app esté abierta el buzón se revisa cada 10 minutos y los ya registrados jamás se duplican.
              </p>
            </div>
            <Switch
              checked={!!imap.auto}
              onCheckedChange={(v) => {
                // R136 · Activar el registro automático es escribir datos: solo PRO.
                if (v && !proRef.current) {
                  openPro()
                  return
                }
                // R98 · Al ACTIVAR el modo automático queda fijado el corte:
                // desde ese instante se registran los avisos que lleguen.
                if (v) localStorage.setItem(AUTO_SINCE_KEY, new Date().toISOString())
                updateImap({ auto: v })
                if (v) setTimeout(() => void runSyncRef.current(true), 80)
              }}
              aria-label="Activar registro automático de cada operación"
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={syncImap} disabled={syncing} className="gap-1.5 bg-[#742384] text-white hover:bg-[#5e1c69]">
              {syncing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              {syncing ? 'Revisando buzón…' : 'Sincronizar ahora'}
            </Button>
            {imap.lastSync && <span className="text-xs text-muted-foreground">Última sincronización: {imap.lastSync}</span>}
          </div>

          {candidates && candidates.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium">Avisos encontrados ({candidates.length})</p>
                <Button size="sm" onClick={registerSelected} className="gap-1 bg-primary text-primary-foreground hover:bg-primary/90">
                  <Check className="h-3.5 w-3.5" /> Registrar marcados
                </Button>
              </div>
              <div className="max-h-64 space-y-1.5 overflow-y-auto scrollbar-thin pr-1">
                {candidates.map((c) => {
                  const p = c.parsed
                  const on = !!selected[c.id]
                  return (
                    <label key={c.id} className={cn('flex cursor-pointer items-center gap-3 rounded-lg border p-2.5 transition-colors', on ? 'border-primary/60 bg-primary/5' : 'hover:bg-muted')}>
                      <Switch checked={on} onCheckedChange={(v) => setSelected({ ...selected, [c.id]: v })} aria-label={`Incluir aviso ${c.subject}`} />
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: bankColor(p.bank || '') }} aria-hidden />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{p.counterparty || c.subject}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {p.bank ? `${p.bank} · ` : ''}{p.kind === 'income' ? 'Ingreso' : 'Gasto'} · {p.date ?? 'sin fecha'} · {c.subject}
                        </p>
                      </div>
                      <span className={cn('shrink-0 text-sm font-semibold tabular', p.kind === 'income' ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400')}>
                        {p.kind === 'income' ? '+' : '−'}{formatMoney(p.amount ?? 0, p.currency || base, rates)}
                      </span>
                      <span className="hidden shrink-0 text-xs text-muted-foreground sm:block">{symbolOf(p.currency || base, rates)}</span>
                    </label>
                  )
                })}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
