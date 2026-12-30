'use client'

// Cuentas ilimitadas: efectivo, bancos, tarjetas y billeteras, TODAS JUNTAS
// en una sola lista (sin separar por tipo) con un filtro pequeño y discreto,
// y la tarjeta COMPACTA de Google Pay al final (R105).
// R104 · Sin el bloque "Agregar más cuentas" (todo va en Conectar banco,
// que ahora reúne el TIPO y TODOS los datos de edición en UNA ventana);
// Nueva cuenta crea una cuenta de EFECTIVO; TODA cuenta de banco o seguro
// muestra el icono de sincronización (dos flechas en círculo): estático
// cuando aún no está conectada, VERDE y GIRANDO cuando ya lo está.
// R105 · el icono NO es para poner el saldo manualmente: TOCARLO lleva a la
// SINCRONIZACIÓN POR CORREO y sus avisos (Correos y alertas) — ahí se
// sincroniza con los avisos que manda cada banco.
// R153 · «CORREOS Y ALERTAS» INTEGRADO EN ESTA SECCIÓN (pedido del usuario:
// «es la única forma de conectar con los bancos, intégralo ahí mismo»):
//  - bloque de conexión por correo DENTRO de la ventana Conectar banco;
//  - en el menú lateral la sección pasó al grupo del dinero, junto a Cuentas.
// R154 · el botón SUELTO «Correos y alertas» de la cabecera se BORRA (pedido
// del usuario: «ese botón ya no sirve, dentro de conectar el banco sí está
// bien que esté»): el único acceso a los correos y alertas es DENTRO de la
// ventana Conectar banco (y el icono de sincronización de cada cuenta).
import { useEffect, useMemo, useState } from 'react'
import { useApp } from '@/lib/store'
import { toast } from 'sonner'
import { computeDerived, formatMoney, isCreditAccount, creditDebt, creditAvailable, ACCOUNT_TYPE_LABEL, type Rate, type Account } from '@/lib/finance'
import { isEmailBankAccount, mailboxConfigured, mailboxLive, MAILBOX_EVENT, IMAP_STORAGE_KEY } from '@/lib/bank-emails'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { EmptyState, PageHeader, Money } from '@/components/ui-bits'
import { CategoryIcon } from '@/components/ui-bits'
import { AccCheck, AccIcon } from '@/components/account-cards'
import { AccountDialog } from '@/components/entity-dialogs'
import { AccountTypeChooserDialog } from '@/components/account-type-chooser'
import { BankConnectDialog, WalletCards, syncLabel } from '@/components/bank-connect'
import { ArrowRightLeft, BadgeCheck, ListFilter, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'

// Grupos de cuentas por tipo (los tipos legacy "banco" y "digital" se mapean
// a su grupo equivalente para que los datos antiguos sigan visibles).
const ACCOUNT_GROUPS: { key: string; label: string; types: string[] }[] = [
  { key: 'efectivo', label: 'Efectivo', types: ['efectivo'] },
  { key: 'corriente', label: 'Cuenta corriente', types: ['corriente', 'banco'] },
  { key: 'tarjeta', label: 'Tarjeta de crédito', types: ['tarjeta'] },
  { key: 'ahorros', label: 'Cuenta de ahorros', types: ['ahorros'] },
  { key: 'inversiones', label: 'Inversiones', types: ['inversiones', 'bonos'] },
  { key: 'otros', label: 'Otros', types: ['general', 'seguros', 'prestamos', 'hipoteca', 'sobregiro', 'digital', 'otro'] },
]

export function AccountsView() {
  const { data, openTx, setView, setRecordsFilters, remove } = useApp()
  const rates = (data?.rates ?? []) as Rate[]
  const base = data?.settings.baseCurrency || 'PEN'
  const derived = useMemo(() => (data ? computeDerived(data) : null), [data])
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<Account | null>(null)
  const [deleting, setDeleting] = useState<Account | null>(null)
  const [transferOpen, setTransferOpen] = useState(false)
  const [bankOpen, setBankOpen] = useState(false)
  const [chooserOpen, setChooserOpen] = useState(false)
  const [presetType, setPresetType] = useState<string | null>(null)
  // Filtro pequeño por tipo de cuenta: «all» muestra todas juntas
  const [typeFilter, setTypeFilter] = useState('all')
  // R98 · ¿Buzón configurado? (correo + contraseña de aplicación guardadas en
  // este dispositivo): con eso las cuentas de bancos reconocidos por correo
  // ganan el CHECK al costado derecho del nombre. Se lee al montar porque
  // localStorage solo existe en el cliente.
  // R107 · mailLive: ¿el buzón está CONECTADO Y EN VIVO? — una
  // sincronización exitosa ya hecha Y (automático ACTIVADO o una
  // sincronización en marcha ahora). Es lo único que enciende el giro del
  // circulito: ni poner el correo y la contraseña, ni un lastSync viejo
  // con el automático apagado, lo encienden. Se actualiza AL INSTANTE con
  // MAILBOX_EVENT (lo disparan Correos y alertas y el interruptor).
  const [mailOn, setMailOn] = useState(false)
  const [mailLive, setMailLive] = useState(false)
  useEffect(() => {
    const upd = () => {
      setMailOn(mailboxConfigured())
      setMailLive(mailboxLive())
    }
    upd()
    window.addEventListener(MAILBOX_EVENT, upd)
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === IMAP_STORAGE_KEY) upd()
    }
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener(MAILBOX_EVENT, upd)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  async function onDelete() {
    if (!deleting) return
    try {
      await remove('accounts', deleting.id)
      toast.success('Cuenta eliminada junto con sus movimientos')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo eliminar')
    }
  }

  if (!data || !derived) return null

  // Una sola lista de cuentas (sin separar por tipo); el filtro pequeño
  // permite buscar solo p. ej. las tarjetas de crédito.
  const visibleAccounts = typeFilter === 'all'
    ? data.accounts
    : data.accounts.filter((a) => ACCOUNT_GROUPS.find((g) => g.key === typeFilter)?.types.includes(a.type) ?? false)

  const totalByCurrency = new Map<string, number>()
  data.accounts.forEach((a) => {
    totalByCurrency.set(a.currency, (totalByCurrency.get(a.currency) ?? 0) + derived.accountBalances[a.id])
  })

  return (
    <div className="space-y-4">
      <PageHeader
        title="Cuentas"
        subtitle={`${data.accounts.length} cuenta${data.accounts.length === 1 ? '' : 's'} · sin límite de cantidad`}
        actions={
          <>
            <Button variant="outline" onClick={() => setTransferOpen(true)} className="gap-1.5">
              <ArrowRightLeft className="h-4 w-4" /> Transferir
            </Button>
            <Button variant="outline" onClick={() => setBankOpen(true)} className="gap-1.5">
              <BadgeCheck className="h-4 w-4" /> Conectar banco
            </Button>
            {/* R154 · el botón suelto «Correos y alertas» se eliminó: vive
                DENTRO de la ventana «Conectar banco» (única vía de conexión
                con los bancos) y en el icono de sincronización de cada cuenta. */}
            {/* R104 · Nueva cuenta lleva DIRECTO a crear una cuenta de
                EFECTIVO (pedido del usuario: el efectivo no es un banco,
                así que no vive en la ventana de conectar banco) */}
            <Button onClick={() => { setEditing(null); setPresetType('efectivo'); setDialogOpen(true) }} className="gap-1.5 bg-primary">
              <Plus className="h-4 w-4" /> Nueva cuenta
            </Button>
          </>
        }
      />

      {/* Resumen por moneda: LISTA VERTICAL y compacta (pedido del usuario) */}
      <Card className="py-3">
        <CardContent className="px-4 text-sm">
          <p className="text-xs font-medium text-muted-foreground">Saldos por moneda</p>
          <div className="mt-1.5 space-y-0.5">
            {[...totalByCurrency.entries()].map(([cur, v]) => (
              <div key={cur} className="flex items-baseline justify-between gap-3">
                <span className="shrink-0 text-xs font-semibold tracking-wide text-muted-foreground">{cur}</span>
                <span className="truncate text-right font-semibold tabular">{formatMoney(v, cur, rates)}</span>
              </div>
            ))}
            <div className="mt-1 flex items-baseline justify-between gap-3 border-t pt-1.5">
              <span className="shrink-0 text-xs font-medium text-muted-foreground">Total en {base}</span>
              <span className="truncate text-right"><Money amount={derived.totalBalanceBase} currency={base} className="font-bold text-foreground" /></span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* (La tarjeta de Google Pay se movió al FINAL de la página, abajo de todo) */}

      {data.accounts.length === 0 ? (
        <EmptyState
          title="Aún no tienes cuentas"
          hint="Elige cómo agregarlas: entrada manual, banco conectado, Google Pay, PayPal o archivo bancario."
          action={<Button onClick={() => setChooserOpen(true)} className="gap-1.5 bg-primary"><Plus className="h-4 w-4" /> Crear mi primera cuenta</Button>}
        />
      ) : (
        <div className="space-y-5">
          {/* Filtro pequeño y discreto por tipo (móvil y PC): «Todas»,
              Efectivo, Cuenta corriente, Tarjetas de crédito, etc. */}
          <div className="flex items-center justify-end">
            <Select value={typeFilter} onValueChange={setTypeFilter}>
              <SelectTrigger className="h-8 w-fit min-w-44 gap-1.5 px-3 text-xs" aria-label="Filtrar las cuentas por tipo">
                <ListFilter className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas las cuentas</SelectItem>
                {ACCOUNT_GROUPS.map((g) => (
                  <SelectItem key={g.key} value={g.key}>{g.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {visibleAccounts.length === 0 && (
            <p className="rounded-lg border border-dashed px-4 py-3 text-sm text-muted-foreground">No hay cuentas de este tipo.</p>
          )}

          {/* R101 · LISTA de cuentas (pedido del usuario): ya NO en forma de
              tarjeta — una cuenta DEBAJO de la OTRA, cada fila conservando
              SU color, con TODOS los datos en UNA SOLA LÍNEA (icono + nombre
              + check de correo a la izquierda; tipo · moneda al costado; en
              PC también «Conectado · última sync»; monto a la derecha) y los
              iconos de EDITAR y ELIMINAR en la ESQUINA DERECHA (sincronizar
              aparece solo en cuentas conectadas, antes de editar). Igual en
              vista PC que en móvil. Si la línea no alcanza (nombres muy
              largos), primero se comprime la descripción y recién después
              el nombre; el monto y las acciones JAMÁS se mueven de su
              esquina. */}
          <div className="space-y-2">
            {visibleAccounts.map((a) => {
              const bal = derived.accountBalances[a.id]
              const credit = a.type === 'tarjeta' && isCreditAccount(a)
              const debt = creditDebt(bal)
              const avail = creditAvailable(a, bal)
              const mainAmount = credit ? (a.balanceDisplay === 'disponible' ? avail : (bal > 0 ? bal : debt)) : bal
              const mailEligible = isEmailBankAccount(a)
              const mailConnected = mailOn && mailEligible
              // R107 · SEMÁFORO REAL del circulito de flechas (pedido del
              // usuario: «ningún banco ahorita está conectado… cuando esté
              // conectado recién da vueltas… si está en modo manual el
              // correo y no se sincroniza de forma manual y no está
              // activada la sincronización automática, no debe dar
              // vueltas»): solo GIRA con el buzón CONECTADO Y EN VIVO —
              // sincronización exitosa ya hecha Y automático activado o
              // una sincronización en marcha. a.connected (la marca de
              // cuenta enlazada) y un lastSync viejo ya NO lo encienden:
              // conectar una cuenta sin correo NO es estar conectado.
              const syncEligible = mailEligible || a.connected
              const syncLive = mailLive && mailEligible
              const openRecords = () => { setRecordsFilters({ accountId: a.id, kind: 'all', month: 'all', categoryId: 'all', query: '' }); setView('records') }
              return (
                <div
                  key={a.id}
                  className="flex items-center gap-2 rounded-lg p-2 pr-1.5 text-left text-white shadow-soft max-lg:rounded-xl max-lg:px-3 max-lg:pr-2"
                  style={{ background: a.color }}
                  aria-label={`Cuenta ${a.name}`}
                >
                  {/* IZQUIERDA: icono + nombre (y check de banco conectado
                      por correo) — tocar abre los movimientos de la cuenta */}
                  <button className="flex min-w-0 items-center gap-2 text-left" onClick={openRecords} title="Ver movimientos">
                    <AccIcon icon={a.icon} />
                    <span className="min-w-0 truncate text-sm font-semibold leading-tight">
                      {a.name}
                    </span>
                    {mailConnected && <AccCheck name={a.name} />}
                  </button>
                  {/* Tipo · moneda en la MISMA línea (en PC, además, el
                      estado de conexión bancaria con su última sync) */}
                  <span className="min-w-0 shrink-[9999] truncate text-[0.625rem] leading-tight text-white/85 sm:text-xs">
                    {ACCOUNT_TYPE_LABEL[a.type] ?? a.type} · {a.currency}
                    {a.connected && (
                      <span className="max-lg:hidden"> · Conectado{a.lastSync ? ` · ${syncLabel(a.lastSync)}` : ''}</span>
                    )}
                  </span>
                  {/* ESQUINA DERECHA: monto y acciones — R105 · el icono de
                      sincronización está en TODOS los bancos y seguros y NO
                      es para poner el saldo manualmente: al tocarlo se va a
                      la SINCRONIZACIÓN POR CORREO y sus avisos (Correos y
                      alertas, Familia y ayuda). Quietos si falta sincronizar
                      o no se han puesto los datos; VERDE y girando cuando ya
                      está sincronizada/conectada al correo */}
                  <span className="ml-auto flex shrink-0 items-center">
                    <button className="flex items-center rounded px-1 py-0.5 hover:bg-white/15" onClick={openRecords} title="Ver movimientos">
                      <Money amount={mainAmount} currency={a.currency} className="text-sm font-bold tabular sm:text-base" />
                    </button>
                    {syncEligible && (
                      <button className="rounded p-1.5 hover:bg-white/20" onClick={() => setView('email')} aria-label={`Sincronización por correo de ${a.name}`} title="Sincronización con tu correo y avisos">
                        <RefreshCw
                          className={cn(
                            'h-3.5 w-3.5',
                            syncLive
                              ? 'animate-[spin_3s_linear_infinite] text-green-300 drop-shadow-[0_1px_1px_rgba(0,0,0,0.45)]'
                              : 'text-white/90',
                          )}
                        />
                      </button>
                    )}
                    <button className="rounded p-1.5 hover:bg-white/20" onClick={() => { setEditing(a); setDialogOpen(true) }} aria-label={`Editar ${a.name}`} title="Editar">
                      <Pencil className="h-3.5 w-3.5 text-white/90" />
                    </button>
                    <button className="rounded p-1.5 hover:bg-white/20" onClick={() => setDeleting(a)} aria-label={`Eliminar ${a.name}`} title="Eliminar">
                      <Trash2 className="h-3.5 w-3.5 text-white/90" />
                    </button>
                  </span>
                </div>
              )
            })}
          </div>
          {/* R104 · El bloque "Agregar más cuentas" se ELIMINÓ (pedido del
              usuario): los tipos de cuenta viven ahora TODOS en la ventana
              de Conectar banco. Quedan solo las conexiones al final. */}

          {/* Conexiones POR CORREO (R106 · orden pedido por el usuario):
              PayPal ENCIMA de Google Pay y Prex DEBAJO — las tres compactas,
              AL FINAL, en la parte inferior de la página. La conexión NO es
              a la cuenta de ninguna: es SOLO a los avisos por correo. */}
          <WalletCards />
        </div>
      )}

      <AccountDialog open={dialogOpen} onOpenChange={setDialogOpen} editing={editing} presetType={presetType} />

      <AccountTypeChooserDialog open={chooserOpen} onOpenChange={setChooserOpen} />

      <BankConnectDialog open={bankOpen} onOpenChange={setBankOpen} />

      <Dialog open={transferOpen} onOpenChange={setTransferOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Transferir entre cuentas</DialogTitle>
            <DialogDescription>Elige una cuenta de origen para preparar la transferencia; completarás monto y destino en el formulario.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            {data.accounts.map((a) => (
              <button key={a.id} onClick={() => { setTransferOpen(false); openTx({ kind: 'transfer', prefill: { accountId: a.id, toAccountId: data.accounts.find((x) => x.id !== a.id)?.id } }) }} className={cn('flex items-center gap-3 rounded-lg border p-3 text-left hover:bg-muted')}>
                <CategoryIcon category={{ id: a.id, name: a.name, kind: 'expense', icon: a.icon, color: a.color, parentId: null }} size={32} />
                <div>
                  <p className="font-medium">{a.name}</p>
                  <p className="text-xs text-muted-foreground"><Money amount={derived.accountBalances[a.id]} currency={a.currency} /></p>
                </div>
                <ArrowRightLeft className="ml-auto h-4 w-4 text-muted-foreground" />
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleting} onOpenChange={(o) => { if (!o) setDeleting(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar la cuenta “{deleting?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              También se eliminarán sus movimientos asociados y los balances se recalcularán. Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={onDelete} className="bg-destructive text-white hover:bg-destructive/90">Eliminar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
