'use client'

// Shell principal: cabecera NARANJA ORO RUBÍ con degradado, menú lateral con píldora azul
// de selección, toggles de modo oscuro / ocultar cantidades, campana de
// notificaciones, bloqueo con PIN/biométrico y FAB azul (+).
import { useState, useEffect, useSyncExternalStore } from 'react'
import { useTheme } from 'next-themes'
import { useApp, type ViewKey } from '@/lib/store'
import { usePcLayout } from '@/lib/use-pc-layout'
import { Icon } from '@/lib/icons'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { HoverCard, HoverCardTrigger, HoverCardContent } from '@/components/ui/hover-card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Switch } from '@/components/ui/switch'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { Menu, Plus, Eye, EyeOff, User, ChevronDown, ChevronUp, Download, Upload, Settings as SettingsIcon, Tags as TagsIcon, CircleDollarSign, ChartColumn, Sparkles, Users, Target, Banknote, Wallet, PiggyBank, Folder, AlarmClock, TrendingUp, ChartPie, ReceiptText, Landmark, House, Lock, RotateCcw, X, Bookmark, ArrowRightLeft, Mic, Pencil, ClipboardList, IdCard, ShieldCheck, Mail, Crown, Calculator } from 'lucide-react'
import { Money } from '@/components/ui-bits'
import { PhotoViewerDialog } from '@/components/photo-viewer'
import { TxDialog } from '@/components/tx-dialog'
import { TemplateDialog } from '@/components/template-dialog'
import { NotificationBell } from '@/components/notification-bell'
import { TopBarCalculator } from '@/components/calculator'
import { PwaRegister } from '@/components/pwa-register'
import { ProfileLoginDialog } from '@/components/profile-login'
import { WalletGlyph } from '@/components/splash'
import { LockScreen, isLockedNow, lockAppNow } from '@/components/lock-screen'
import { OnboardingWizard } from '@/components/onboarding'
import { saveAutoSnapshot } from '@/lib/notify'
import { applyUiScale, watchUiMode } from '@/lib/scale'
import { ProBadge, ProDialog, ProBanner, useIsPro } from '@/components/pro'
import { PRO_GATED_GROUPS, isGatedView, useProUi } from '@/lib/pro'

interface NavItem {
  key: ViewKey
  label: string
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>
  color: string
}

const MAIN_NAV: NavItem[] = [
  { key: 'dashboard', label: 'Inicio', icon: House, color: '#E5484D' },
  { key: 'accounts', label: 'Cuentas', icon: Landmark, color: '#3B82F6' },
  // R153 · «Correos y alertas» vive en la SECCIÓN DE CUENTAS (pedido del
  // usuario: «es la única forma de conectar con los bancos, intégralo ahí
  // mismo»): justo DEBAJO de Cuentas, no en Familia y ayuda.
  { key: 'email', label: 'Correos y alertas', icon: Mail, color: '#742384' },
  { key: 'records', label: 'Registros', icon: ReceiptText, color: '#2563EB' },
  { key: 'categories', label: 'Categorías', icon: TagsIcon, color: '#F97316' },
  { key: 'stats', label: 'Estadísticas', icon: ChartPie, color: '#14B8A6' },
  { key: 'investments', label: 'Inversiones', icon: TrendingUp, color: '#10B981' },
  { key: 'planned', label: 'Pagos planificados', icon: AlarmClock, color: '#F59E0B' },
  { key: 'budgets', label: 'Presupuestos', icon: Wallet, color: '#EF4444' },
  { key: 'debts', label: 'Deudas', icon: Banknote, color: '#DC2626' },
  { key: 'goals', label: 'Metas', icon: Target, color: '#14B8A6' },
  { key: 'lists', label: 'Listas de compras', icon: ClipboardList, color: '#22C55E' },
  { key: 'warranties', label: 'Garantías', icon: ShieldCheck, color: '#0D9488' },
  { key: 'loyalty', label: 'Tarjetas de fidelidad', icon: IdCard, color: '#1565C0' },
  { key: 'shared', label: 'Finanzas compartidas', icon: Users, color: '#3B82F6' },
  { key: 'assistant', label: 'Asistente con IA', icon: Sparkles, color: '#8B5CF6' },
]

/** R64 · El nombre de la sección ya NO se muestra en la cabecera móvil:
 *  estando en Inicio se ve la palabra «Inicio» y en cualquier otra sección
 *  solo la casita (logo de inicio), que al tocarla vuelve a Inicio. */

const OTHER_NAV: NavItem[] = [
  { key: 'rates', label: 'Tipos de cambio', icon: CircleDollarSign, color: '#3B82F6' },
  { key: 'settings', label: 'Configuración', icon: SettingsIcon, color: '#64748B' },
]

/** R62 · Grupos temáticos del menú (móvil y, desde R67, también PC): las
 *  secciones relacionadas van una dentro de la otra según su rubro. En PC el
 *  panel fijo conserva SU estructura (cabecera de perfil, saldo, toggles,
 *  pie); solo el listado de secciones de su interior queda plegado igual
 *  que en el móvil (pedido del usuario). */
const NAV_GROUPS: { label: string; icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>; keys: ViewKey[] }[] = [
  // R153 · «Correos y alertas» pasó al grupo del DINERO (con Cuentas, de
  // donde se conecta a los bancos por correo); «Familia y ayuda» queda con
  // lo compartido y el asistente.
  { label: 'Dinero del día', icon: Wallet, keys: ['accounts', 'email', 'records', 'categories'] },
  { label: 'Ahorro y deudas', icon: PiggyBank, keys: ['budgets', 'goals', 'debts', 'planned'] },
  { label: 'Inversión y estadísticas', icon: TrendingUp, keys: ['stats', 'investments'] },
  { label: 'Organización', icon: Folder, keys: ['lists', 'warranties', 'loyalty'] },
  { label: 'Familia y ayuda', icon: Users, keys: ['shared', 'assistant'] },
]

/** R52: los 4 botones de la BARRA INFERIOR (el botón “+” va en el centro). */
const BOTTOM_NAV: NavItem[] = [
  { key: 'accounts', label: 'Cuentas', icon: Landmark, color: '#3B82F6' },
  { key: 'budgets', label: 'Presupuestos', icon: Wallet, color: '#EF4444' },
  { key: 'stats', label: 'Saldos', icon: CircleDollarSign, color: '#14B8A6' },
  { key: 'records', label: 'Registros', icon: ReceiptText, color: '#2563EB' },
]

/** R70 · «compact» achica el botón SOLO en el panel fijo de PC (letra un
 *  poco menor, menos aire) para acompañar el panel más delgado pedido por
 *  el usuario. En el cajón del móvil NO cambia nada. */
function NavButton({ item, active, onClick, compact = false }: { item: { key: ViewKey; label: string; icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>; color: string }; active: boolean; onClick: () => void; compact?: boolean }) {
  // R136 · Las secciones deshabilitadas del modo gratuito llevan una pequeña
  // palabra «PRO» al costado (ver y leer sí; crear, no).
  const pro = useIsPro()
  const gated = !pro && isGatedView(item.key)
  return (
    <button
      onClick={onClick}
      className={cn(
        'flex w-full items-center gap-3 rounded-full px-4 py-2.5 text-left text-[0.9375rem] transition-colors',
        compact && 'gap-2 px-2.5 py-2 text-xs',
        active ? 'bg-[#CFE4F7] font-semibold text-slate-900 dark:bg-sky-900/60 dark:text-sky-50' : 'text-foreground/85 hover:bg-muted'
      )}
    >
      <item.icon className={cn('h-5 w-5 shrink-0', compact && 'h-4 w-4')} style={{ color: item.color }} />
      <span className="min-w-0 flex-1 truncate">{item.label}</span>
      {gated && <ProBadge />}
    </button>
  )
}

/** R67 · Ventanita de los grupos PLEGADOS (solo PC): al pasar el cursor por
 *  un grupo cerrado sale, a su derecha, una fila HORIZONTAL con los iconos
 *  de las secciones que hay dentro (cada uno con su color y su nombre
 *  pequeñito debajo), para guiarse sin abrir ni hacer clic.
 *  R68 · Los iconos ahora son CLICKEABLES (pedido del usuario): pulsar uno
 *  entra DIRECTO a esa sección. Se usa HoverCard en vez de Tooltip para que
 *  la ventanita siga abierta mientras el cursor viaja hasta ella y el clic
 *  llegue; al pulsar, la ventanita se cierra sola. */
interface FlyoutItem extends NavItem {
  /** Acción especial (p. ej. «Bienvenida» abre el recorrido en vez de navegar) */
  onClick?: () => void
}

function GroupFlyout({ items, onPick }: { items: FlyoutItem[]; onPick: (it: FlyoutItem) => void }) {
  return (
    <HoverCardContent
      side="right"
      align="start"
      sideOffset={14}
      className="w-auto rounded-xl border border-border bg-card px-2.5 py-2 shadow-lg dark:bg-card"
    >
      <div className="flex items-start gap-2">
        {items.map((it, i) => (
          <button
            key={`${it.key}-${i}`}
            onClick={() => onPick(it)}
            title={it.label}
            aria-label={`Abrir ${it.label}`}
            className="group/fl-item flex cursor-pointer flex-col items-center gap-1 rounded-lg px-1 py-0.5 outline-none hover:bg-muted/70 focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span
              className="flex h-8 w-8 items-center justify-center rounded-full transition-transform group-hover/fl-item:scale-110"
              style={{ background: `${it.color}1A` }}
            >
              <it.icon className="h-4 w-4" style={{ color: it.color }} />
            </span>
            <span className="max-w-[4.5rem] truncate text-center text-[0.5625rem] leading-none text-muted-foreground transition-colors group-hover/fl-item:text-foreground">{it.label}</span>
          </button>
        ))}
      </div>
    </HoverCardContent>
  )
}

/** R67 · Grupo plegable del menú (misma estructura en móvil y PC). El
 *  «showFlyout» solo se activa en PC: allí sí existe el cursor. */
function NavGroupBlock({ group, items, open, onOpenChange, activeKey, showFlyout, onSelect, compact = false }: {
  group: { label: string; icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }> }
  items: NavItem[]
  open: boolean
  onOpenChange: (v: boolean) => void
  activeKey: ViewKey
  showFlyout: boolean
  onSelect: (v: ViewKey) => void
  compact?: boolean
}) {
  // R68 · Estado de la ventanita de iconos (solo PC). Controlado para poder
  // cerrarla EN EL MISMO CLIC con que se entra a una sección.
  const [flyOpen, setFlyOpen] = useState(false)
  // R141 · Si la ventana PRO está abierta, la ventanita de iconos NO puede
  // abrirse ni quedarse abierta encima de ella.
  const proAbierto = useProUi((s) => s.open)
  // R136 · Los grupos con secciones bloqueadas en modo gratuito muestran la
  // palabra «PRO» junto a su nombre (Ahorro y deudas, Organización, Familia
  // y ayuda).
  const pro = useIsPro()
  const gated = !pro && PRO_GATED_GROUPS.includes(group.label)
  return (
    <Collapsible open={open} onOpenChange={onOpenChange}>
      <HoverCard
        open={showFlyout && !open && !proAbierto ? flyOpen : false}
        onOpenChange={setFlyOpen}
        openDelay={120}
        closeDelay={220}
      >
        <HoverCardTrigger asChild>
          <CollapsibleTrigger className={cn(
            'flex w-full items-center gap-3 rounded-full px-4 py-2.5 text-left text-[0.9375rem] text-foreground/85 hover:bg-muted',
            compact && 'gap-2 px-2.5 py-2 text-xs',
          )}>
            <group.icon className={cn('h-5 w-5 shrink-0 text-slate-500', compact && 'h-4 w-4')} />
            <span className="min-w-0 flex-1 truncate">{group.label}</span>
            {gated && <ProBadge />}
            {open ? <ChevronUp className={cn('h-4 w-4 shrink-0 text-muted-foreground', compact && 'h-3 w-3')} /> : <ChevronDown className={cn('h-4 w-4 shrink-0 text-muted-foreground', compact && 'h-3 w-3')} />}
          </CollapsibleTrigger>
        </HoverCardTrigger>
        {showFlyout && !open && !proAbierto && (
          <GroupFlyout
            items={items}
            onPick={(it) => {
              setFlyOpen(false)
              if (it.onClick) it.onClick()
              else onSelect(it.key)
            }}
          />
        )}
      </HoverCard>
      <CollapsibleContent className={cn('ml-5 space-y-0.5 border-l border-border/60 pb-1 pl-2 pt-1', compact && 'ml-3.5 pl-1.5')}>
        {items.map((item) => (
          <NavButton key={item.key} item={item} active={activeKey === item.key} onClick={() => onSelect(item.key)} compact={compact} />
        ))}
      </CollapsibleContent>
    </Collapsible>
  )
}

/** Botón de la barra inferior: icono + nombre pequeño, siempre visible. */
function BottomNavItem({ item, active, onClick }: { item: NavItem; active: boolean; onClick: () => void }) {
  // R136 · «Presupuestos» (barra inferior) también marca PRO en modo gratuito.
  const pro = useIsPro()
  const gated = !pro && isGatedView(item.key)
  return (
    <button
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 pb-2 pt-2 text-[0.625rem] font-semibold leading-none transition-colors',
        active ? 'text-[#1565C0] dark:text-sky-300' : 'text-foreground/70 hover:text-foreground'
      )}
    >
      <span className={cn('flex h-7 w-7 items-center justify-center rounded-full transition-colors', active && 'bg-[#CFE4F7] dark:bg-sky-900/60')}>
        <item.icon className="h-4.5 w-4.5" style={{ color: item.color }} />
      </span>
      <span className="flex max-w-full items-center gap-1 truncate">
        <span className="truncate">{item.label}</span>
        {gated && <ProBadge className="scale-90" />}
      </span>
    </button>
  )
}

function SidebarContent({ onNavigate, variant = 'desktop' }: { onNavigate?: () => void; variant?: 'desktop' | 'mobile' }) {
  const { view, setView, data, setSetting, setTourOpen } = useApp()
  const openPro = useProUi((s) => s.openPro)
  const { theme, setTheme } = useTheme()
  // true solo tras la hidratación, sin setState en efectos
  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false)
  const [othersOpen, setOthersOpen] = useState(false)
  // R68 · Estado de la ventanita de iconos del grupo «Otros» (solo PC)
  const [othersFlyOpen, setOthersFlyOpen] = useState(false)
  const [googleOpen, setGoogleOpen] = useState(false)
  // R62 (móvil): cada grupo temático abre/cierra; por defecto queda abierto
  // el grupo de la sección en la que estás.
  const [groupsOpen, setGroupsOpen] = useState<boolean[]>(() => NAV_GROUPS.map((g) => g.keys.includes(view)))
  const hidden = data?.settings.hideAmounts === '1'
  // Si el dispositivo guardó el nombre antiguo «Mi Wallet», se muestra ya como «Mi Billetera»
  const storedName = data?.settings.profileName === 'Mi Wallet' ? 'Mi Billetera' : data?.settings.profileName
  const profileName = [storedName || 'Mi Billetera', data?.settings.profileLast || ''].filter(Boolean).join(' ')
  const base = data?.settings.baseCurrency || 'PEN'
  const derived = useDerivedSafe()
  // R151 · ¿Suscripción PRO vigente? Si lo está, el acceso «Suscripción PRO»
  // del menú NO se muestra (todo lo que dice PRO desaparece para quien ya
  // pagó; pedido del usuario).
  const pro = useIsPro()
  // R70 · En el panel FIJO de PC todo va un punto más compacto (letra y aire
  // ligeramente menores) para lograr el panel más delgado que pidió el
  // usuario. El cajón del móvil conserva su tamaño de siempre.
  const compact = variant === 'desktop'

  const go = (v: ViewKey) => {
    setView(v)
    onNavigate?.()
  }

  // R51: si ya hay una sesión iniciada (Google o local), el botón del perfil
  // lleva DIRECTO a los datos del perfil (Configuración -> Perfil de usuario).
  // Si no hay sesión, abre la ventana de inicio de sesión como siempre.
  const openProfile = () => {
    let logged = false
    try {
      const g = localStorage.getItem('mw-google-user')
      const l = localStorage.getItem('mw-local-user')
      logged = !!((g && g.includes('@')) || (l && l.includes('@')))
    } catch { /* sin storage */ }
    if (logged) go('settings')
    else setGoogleOpen(true)
  }

  return (
    <div className="flex h-full flex-col bg-card">
      {/* Cabecera de perfil con degradado naranja oro rubí */}
      <div className={cn('gradient-brand px-5 pb-5 pt-6', compact && 'px-3.5 pb-3.5 pt-4')}>
        {/* Dos zonas: el ICONO DEL PERFIL abre la conexión con Google, y pulsar
            «Mi Billetera» lleva a la sección de Inicio (pedido del usuario).
            R67 · El icono del perfil ya NO muestra texto al pasar el cursor
            (pedido del usuario): solo abre los datos del perfil si hay sesión,
            o la ventana de inicio de sesión si no la hay. */}
        <div className="flex w-full items-center gap-3">
          <button
            className={cn('flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/25 text-white transition-colors hover:bg-white/35', compact && 'h-9 w-9')}
            onClick={openProfile}
            aria-label="Perfil"
          >
            {/* R73 · Si hay foto de perfil guardada se muestra aquí (recortada
                en círculo); si no, el icono de usuario de siempre. */}
            {data?.settings.profileImage ? (
              <img src={data.settings.profileImage} alt="" className="h-full w-full rounded-full object-cover" />
            ) : (
              <User className={cn('h-6 w-6', compact && 'h-4.5 w-4.5')} />
            )}
          </button>
          <button className="min-w-0 flex-1 text-left" onClick={() => go('dashboard')} aria-label="Ir a la sección de inicio" title="Ir a Inicio">
            <p className={cn('truncate text-lg font-bold text-white', compact && 'text-[0.9375rem]')}>{profileName}</p>
            <p className={cn('flex items-center gap-1.5 text-sm text-white/85', compact && 'gap-1 text-xs')}>
              <WalletGlyph className={cn('h-4.5 w-4.5 shrink-0', compact && 'h-3.5 w-3.5')} />
              Mi Billetera
            </p>
          </button>
        </div>
        {/* Saldo total protagonista arriba a la izquierda; moneda base pequeñita al costado, sin recuadro */}
        <div className={cn('mt-3', compact && 'mt-2')}>
          <p className={cn('text-xs text-white/75', compact && 'text-[0.6875rem]')}>Saldo total</p>
          <div className="flex items-baseline gap-1.5">
            <Money amount={derived?.totalBalanceBase ?? 0} currency={base} hide={hidden} className={cn('text-[1.875rem] font-bold leading-tight tracking-tight text-white', compact && 'text-2xl')} />
            <span className={cn('text-[0.6875rem] font-semibold tracking-wide text-white/70', compact && 'text-[0.625rem]')}>{base}</span>
          </div>
        </div>
      </div>

      {/* Navegación principal. R67 · MÓVIL y PC comparten la MISMA estructura:
          Inicio + grupos temáticos plegables + Otros. En PC el grupo de la
          sección activa queda abierto y los demás plegados; al pasar el
          cursor por un grupo plegado sale la ventanita con los iconos que
          hay dentro, en una línea horizontal (GroupFlyout). */}
      <nav className={cn('flex-1 overflow-y-auto scrollbar-thin px-3 py-3', compact && 'py-2.5')} aria-label="Navegación principal">
        <div className="space-y-0.5">
          <NavButton item={MAIN_NAV[0]} active={view === 'dashboard'} onClick={() => go('dashboard')} compact={compact} />
        </div>
        <div className="mt-2 space-y-1">
          {NAV_GROUPS.map((g, gi) => (
            <NavGroupBlock
              key={g.label}
              group={g}
              items={MAIN_NAV.filter((i) => g.keys.includes(i.key))}
              open={groupsOpen[gi]}
              onOpenChange={(v) => setGroupsOpen((prev) => prev.map((o, i) => (i === gi ? v : o)))}
              activeKey={view}
              showFlyout={variant === 'desktop'}
              onSelect={go}
              compact={compact}
            />
          ))}
        </div>

        <Collapsible open={othersOpen} onOpenChange={setOthersOpen} className="mt-2">
          <HoverCard
            open={variant === 'desktop' && !othersOpen ? othersFlyOpen : false}
            onOpenChange={setOthersFlyOpen}
            openDelay={120}
            closeDelay={220}
          >
            <HoverCardTrigger asChild>
              <CollapsibleTrigger className={cn(
                'flex w-full items-center gap-3 rounded-full px-4 py-2.5 text-left text-[0.9375rem] text-foreground/85 hover:bg-muted',
                compact && 'gap-2 px-2.5 py-2 text-xs',
              )}>
                <Icon name="more" className={cn('h-5 w-5 text-slate-500', compact && 'h-4 w-4')} />
                <span className="min-w-0 flex-1 truncate">Otros</span>
                {othersOpen ? <ChevronUp className={cn('h-4 w-4 shrink-0 text-muted-foreground', compact && 'h-3 w-3')} /> : <ChevronDown className={cn('h-4 w-4 shrink-0 text-muted-foreground', compact && 'h-3 w-3')} />}
              </CollapsibleTrigger>
            </HoverCardTrigger>
            {variant === 'desktop' && !othersOpen && (
              <GroupFlyout
                items={[
                  ...OTHER_NAV,
                  { key: 'settings', label: 'Importaciones', icon: Download, color: '#14B8A6', onClick: () => go('settings') },
                  { key: 'settings', label: 'Exportaciones', icon: Upload, color: '#F59E0B', onClick: () => go('settings') },
                  { key: 'settings', label: 'Bienvenida', icon: RotateCcw, color: '#8B5CF6', onClick: () => { setTourOpen(true); onNavigate?.() } },
                ]}
                onPick={(it) => {
                  setOthersFlyOpen(false)
                  if (it.onClick) it.onClick()
                  else go(it.key)
                }}
              />
            )}
          </HoverCard>
          <CollapsibleContent className={cn('space-y-0.5 pt-1 pl-2', compact && 'pl-1.5')}>
            {OTHER_NAV.map((item) => (
              <NavButton key={item.key} item={item} active={view === item.key} onClick={() => go(item.key)} compact={compact} />
            ))}
            <NavButton item={{ key: 'settings', label: 'Importaciones', icon: Download, color: '#14B8A6' }} active={false} onClick={() => go('settings')} compact={compact} />
            <NavButton item={{ key: 'settings', label: 'Exportaciones', icon: Upload, color: '#F59E0B' }} active={false} onClick={() => go('settings')} compact={compact} />
            <NavButton item={{ key: 'settings', label: 'Ver bienvenida de nuevo', icon: RotateCcw, color: '#8B5CF6' }} active={false} onClick={() => { setTourOpen(true); onNavigate?.() }} compact={compact} />
            {/* R136 · Estado y planes de la suscripción PRO, siempre a mano.
                R151 · Cuando la suscripción ya está VIGENTE, TODO lo que dice
                «PRO» desaparece (pedido del usuario: ya es PRO, no quiere ver
                nada de PRO). El acceso vuelve solo si la suscripción vence. */}
            {!pro && (
              <button
                onClick={openPro}
                className={cn(
                  'flex w-full items-center gap-3 rounded-full px-4 py-2.5 text-left text-[0.9375rem] text-foreground/85 transition-colors hover:bg-muted',
                  compact && 'gap-2 px-2.5 py-2 text-xs',
                )}
              >
                <Crown className={cn('h-5 w-5 shrink-0 text-amber-500', compact && 'h-4 w-4')} />
                <span className="min-w-0 flex-1 truncate">Suscripción PRO</span>
              </button>
            )}
          </CollapsibleContent>
        </Collapsible>

        {/* Toggles como en la app de referencia */}
        <div className={cn('mt-4 space-y-3 px-4 pb-2', compact && 'mt-3 px-3')}>
          <div className="flex items-center justify-between">
            <span className={cn('text-[0.9375rem] text-foreground/85', compact && 'text-xs')}>Modo oscuro</span>
            <Switch checked={mounted ? theme === 'dark' : false} onCheckedChange={(v) => setTheme(v ? 'dark' : 'light')} aria-label="Alternar modo oscuro" />
          </div>
          <div className="flex items-center justify-between">
            <span className={cn('text-[0.9375rem] text-foreground/85', compact && 'text-xs')}>Ocultar cantidades</span>
            <Switch checked={hidden} onCheckedChange={(v) => void setSetting('hideAmounts', v ? '1' : '0')} aria-label="Alternar ocultar cantidades" />
          </div>
        </div>
      </nav>

      {/* Al tocar el icono del perfil: ventana de inicio de sesión con
          correo, Google (respaldo automático), Facebook o Instagram */}
      <ProfileLoginDialog open={googleOpen} onOpenChange={setGoogleOpen} />
    </div>
  )
}

// helper para no duplicar lógica: derivados ligeros solo para la cabecera
function useDerivedSafe() {
  const data = useApp((s) => s.data)
  if (!data) return null
  const base = data.settings.baseCurrency || 'PEN'
  const balances: Record<string, number> = {}
  data.accounts.forEach((a) => { balances[a.id] = a.initialBalance })
  for (const t of data.transactions) {
    const acc = data.accounts.find((x) => x.id === t.accountId)
    if (acc) {
      const rate = t.currency !== acc.currency ? data.rates.find((r) => r.code === t.currency)?.rate ?? 1 : 1
      const delta = t.currency === acc.currency ? t.amount : (rate ? t.amount / rate : t.amountBase)
      if (t.kind === 'income') balances[acc.id] += delta
      else if (t.kind === 'expense') balances[acc.id] -= delta
      else if (t.kind === 'transfer') balances[acc.id] -= delta
    }
    if (t.kind === 'transfer' && t.toAccountId && t.toAmount != null) {
      const toAcc = data.accounts.find((x) => x.id === t.toAccountId)
      if (toAcc) {
        const cur = t.toCurrency ?? toAcc.currency
        const rate = cur !== toAcc.currency ? data.rates.find((r) => r.code === cur)?.rate ?? 1 : 1
        balances[toAcc.id] += cur === toAcc.currency ? t.toAmount : (rate ? t.toAmount / rate : t.toAmount)
      }
    }
  }
  let total = 0
  for (const a of data.accounts) {
    const b = balances[a.id]
    const rate = a.currency !== base ? data.rates.find((r) => r.code === a.currency)?.rate : null
    total += rate && rate > 0 ? b / rate : b
  }
  return { totalBalanceBase: total }
}

/** R74 · ¿Disposición PC? — el hook vive ahora en src/lib/use-pc-layout.ts
 *  (mismas reglas R66: corte lg = 1024 px en ventana real, ≥ 500 px dentro
 *  del panel de vista previa) para que también lo use el dashboard
 *  (anillos de Presupuestos y Objetivos del doble de tamaño en PC). */

/** R136 · Muestra el aviso PRO arriba del contenido cuando la vista actual
 *  es una de las secciones de solo lectura del modo gratuito. */
function GateBannerIfGated({ view }: { view: ViewKey }) {
  const pro = useIsPro()
  if (pro || !isGatedView(view)) return null
  return <ProBanner />
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { view, setView, openTx, openTpl, tourOpen, setTourOpen } = useApp()
  const data = useApp((s) => s.data)
  const hidden = data?.settings.hideAmounts === '1'
  const base = data?.settings.baseCurrency || 'PEN'
  const headerDerived = useDerivedSafe()
  const [menuOpen, setMenuOpen] = useState(false)
  const [locked, setLocked] = useState(false)
  const [fabOpen, setFabOpen] = useState(false)
  // R152 · Calculadora de la barra superior (junto a la campana): se abre con
  // el icono de calculadora, en móvil y en PC.
  const [calcOpen, setCalcOpen] = useState(false)
  // R66 · Disposición PC/móvil según lo explicado arriba. En ventanas reales
  // el resultado es idéntico al de siempre (corte lg = 1024 px); solo cambia
  // dentro del panel de edición ancho de la vista previa.
  const pcLayout = usePcLayout()

  // Acciones rápidas del FAB (como en la app de referencia)
  function fabAction(fn: () => void) {
    setFabOpen(false)
    fn()
  }

  // Escala y compactación: aplica el ajuste guardado de la VISTA ACTIVA (PC o
  // móvil, cada una con su propio valor) a TODA la app antes del primer render
  // visible, y cambia solo al girar el celular o agrandar la ventana.
  useEffect(() => {
    applyUiScale()
    return watchUiMode()
  }, [])

  // R151 · SINCRONIZACIÓN AUTOMÁTICA: cada 20 s (y al volver a la ventana o
  // recuperar el foco) se relee la data del servidor en SILENCIO. Así todo
  // lo que el usuario haga — registrar un gasto, borrar una cuenta, cambiar
  // ajustes, pagar PRO — aparece al instante en Registros diarios, Mis
  // cuentas y cualquier sección abierta, también en OTRO celular o PC abierta
  // con la misma app, sin recargar nada (pedido del usuario: «todo debe de
  // guardarse y automáticamente sincronizarse en la nube»). Si no hay red, la
  // app sigue con la data que ya tiene.
  const datosListos = !!data
  useEffect(() => {
    if (!datosListos) return
    const refrescar = () => { if (document.visibilityState === 'visible') void useApp.getState().refresh() }
    const id = setInterval(refrescar, 20000)
    window.addEventListener('focus', refrescar)
    document.addEventListener('visibilitychange', refrescar)
    return () => {
      clearInterval(id)
      window.removeEventListener('focus', refrescar)
      document.removeEventListener('visibilitychange', refrescar)
    }
  }, [datosListos])

  // Bloqueo: se evalúa tras cargar datos, al volver a la pestaña o al pedirlo en Ajustes
  useEffect(() => {
    if (!data) return
    const check = () => setLocked(isLockedNow(data.settings.lockEnabled))
    check()
    const onUnlock = () => setLocked(false)
    const onLock = () => setLocked(true)
    const onVis = () => { if (document.visibilityState === 'visible') check() }
    window.addEventListener('mw-unlocked', onUnlock)
    window.addEventListener('mw-lock-now', onLock)
    document.addEventListener('visibilitychange', onVis)
    return () => {
      window.removeEventListener('mw-unlocked', onUnlock)
      window.removeEventListener('mw-lock-now', onLock)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [data])

  // Respaldo automático diario en el dispositivo (sin fotos, liviano)
  useEffect(() => {
    if (!data || data.settings.autoBackup !== '1') return
    const last = Number(localStorage.getItem('mw-backup-last-at') || 0)
    if (Date.now() - last < 86400000) return
    void saveAutoSnapshot(async () => {
      const res = await fetch('/api/backup?photos=0', { cache: 'no-store' })
      if (!res.ok) throw new Error('backup')
      return (await res.json()) as Record<string, unknown>
    })
  }, [data])

  if (locked && data) {
    return (
      <LockScreen
        pinSalt={data.settings.pinSalt || ''}
        pinHash={data.settings.pinHash || ''}
        biometricEnabled={data.settings.biometricEnabled === '1'}
      />
    )
  }

  return (
    <div className="min-h-screen">
      {/* Panel lateral fijo de PC. R66: también dentro del panel ancho de
          la vista previa (disposición PC); en celular sigue oculto. */}
      {/* R71 · El panel de PC se hace AÚN MÁS ANGOSTO (240 px → 216 px) con
          letra y aire un punto menores otra vez; el cajón del móvil sigue
          igual que siempre. */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-30 w-[13.5rem] border-r',
          pcLayout ? 'block' : 'hidden lg:block',
        )}
        aria-label="Menú lateral"
      >
        <SidebarContent />
      </aside>

      {/* Cabecera móvil con degradado naranja. Orden pedido por el usuario:
            1.º Botón de las TRES RAYITAS (menú).
            2.º Nombre de la sección donde estás (Inicio, Cuentas, Registros…).
            3.º MONTO DEL SALDO CENTRADO en el header (R50): el monto y la
                moneda base «PEN» al costadito, el conjunto centrado en la
                línea. La campana y el ojo quedan a la derecha.
            R64 · En el header: estando en Inicio se lee la PALABRA «Inicio»;
            en CUALQUIER otra sección se ve solo la casita (logo de inicio),
            que al tocarla regresa a Inicio. El nombre de la sección ya no
            cambia en el header.
            R66 · El header móvil NO existe en la disposición PC (ventana real
            de PC ni panel ancho de la vista previa). */}
      {!pcLayout && (
      <header className="gradient-brand sticky top-0 z-30 flex items-center gap-1.5 px-2.5 py-3 lg:hidden">
        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" className="shrink-0 text-white hover:bg-white/15 hover:text-white" aria-label="Abrir menú">
              <Menu className="h-6 w-6" />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-[18.75rem] p-0">
            <SheetHeader className="sr-only">
              <SheetTitle>Menú</SheetTitle>
            </SheetHeader>
            <SidebarContent onNavigate={() => setMenuOpen(false)} variant="mobile" />
          </SheetContent>
        </Sheet>
        {view === 'dashboard' ? (
          <span
            className="min-w-0 max-w-[6rem] truncate text-[0.9375rem] font-bold leading-tight text-white sm:max-w-[9rem]"
            aria-label="Sección actual: Inicio"
            title="Inicio"
          >
            Inicio
          </span>
        ) : (
          <button
            onClick={() => setView('dashboard')}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15"
            aria-label="Ir a Inicio"
            title="Ir a Inicio"
          >
            <House className="h-5.5 w-5.5" />
          </button>
        )}
        {/* Monto + moneda: bloque CENTRADO en el ancho del header */}
        <div className="pointer-events-none absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-baseline gap-1.5">
          <Money amount={headerDerived?.totalBalanceBase ?? 0} currency={base} hide={hidden} className="max-w-[8rem] truncate text-lg font-bold leading-tight text-white sm:text-xl" />
          <span className="shrink-0 text-[0.625rem] font-semibold tracking-wide text-white/70">{base}</span>
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-0.5">
          {/* R152 · CALCULADORA en el header móvil: SOLO el icono (sin círculo,
              sin borde, sin fondo — pedido del usuario), a la IZQUIERDA de la
              campana de notificaciones. */}
          <button
            type="button"
            onClick={() => setCalcOpen(true)}
            className="flex h-9 w-9 items-center justify-center text-white"
            aria-label="Abrir la calculadora"
            title="Calculadora"
          >
            <Calculator className="h-5 w-5" />
          </button>
          <NotificationBell dark />
          <Button
            variant="ghost" size="icon"
            className="text-white hover:bg-white/15 hover:text-white"
            aria-label={hidden ? 'Mostrar cantidades' : 'Ocultar cantidades'}
            onClick={() => void useApp.getState().setSetting('hideAmounts', hidden ? '0' : '1')}
          >
            {hidden ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
          </Button>
        </div>
      </header>
      )}

      {/* Contenido. R66: en la disposición PC el espacio del panel lateral
          existe SIEMPRE (también en el panel de edición ancho); en móvil
          solo desde lg, como siempre. */}
      <main className={cn('lg:pl-[13.5rem]', pcLayout && 'pl-[13.5rem]')}>
        <div className="mx-auto max-w-5xl px-3 pb-28 pt-4 sm:px-6 lg:max-w-none lg:px-5 lg:pb-8 lg:pt-4 2xl:max-w-[112rem]">
          {/* R136 · Aviso de sección de solo lectura en modo gratuito: arriba
              de las secciones PRO se explica que se puede ver y leer, pero
              no crear, con el botón directo a los planes. */}
          <GateBannerIfGated view={view} />
          {/* Barra superior de escritorio. R66: también en el panel de
              edición ancho, porque allí la disposición es PC.
              R72 · En el CENTRO de esta misma línea, a la altura del recuadro
              de moneda base, viven las acciones rápidas EN UNA SOLA FILA
              (gasto → ingreso → transferir → por voz), cada botón con el
              mismo ancho y su degradado de siempre (pedido del usuario:
              en línea, no en cuadrado, y centrado). */}
          <div className={cn('relative mb-4 items-center justify-between lg:mb-2.5', pcLayout ? 'flex' : 'hidden lg:flex')}>
            <div className="flex items-center gap-3">
              <span className="rounded-full bg-primary/10 px-3 py-1 text-sm font-semibold text-primary">{base} · Moneda base</span>
              <ChartColumn className="hidden h-5 w-5 text-muted-foreground/50" aria-hidden />
            </div>
            {/* R98 · Cada botón con SU COLOR (pedido del usuario): gasto ROJO,
                ingreso VERDE y transferencia AZUL; «Por voz» sigue en blanco.
                R105 · fondos 50% MÁS CLAROS («está muy oscuro»): 400→500.
                R111 · iconos/letra más grandes (16→20 px, 10→11 px, 68→76 px).
                R112 · OTRA VEZ MÁS PEQUEÑOS Y COLORES MÁS SUAVES (pedido:
                «achica las fuentes e iconos de las cajas… y atenúa los
                colores de cada una de estas cajas, es muy fuerte el color»):
                vuelve a icono 16 px, letra 10 px y botón de 68 px; los
                degradados bajan un escalón más: 300→400 (red-500 → red-400).
                R113 · DEGRADADO MÁS MARCADO (pedido del usuario:
                «degradación de más oscuro abajo y más claro arriba en las
                cajas»): 200 ARRIBA → 500 ABAJO (rose-200→red-500,
                emerald-200→green-500, sky-200→blue-500); Por voz deja el
                blanco plano y se degrada blanco → emerald-100; su hover
                pasa a brightness-95.
                R114 · DEGRADADO DE COLOR NORMAL A MEDIO OSCURO (pedido del
                usuario: «el degradado a claro no sea a blanco… de color
                normal arriba a medio oscuro abajo»): arriba el COLOR NORMAL
                de cada caja (400) y abajo MEDIO OSCURO (600):
                rose-400→red-600, emerald-400→green-600, sky-400→blue-600;
                Por voz pasa a VIOLETA (violet-400→violet-600, texto blanco)
                porque el blanco ya no puede ser su color. */}
            <div className="absolute left-1/2 top-1/2 hidden min-[900px]:flex -translate-x-1/2 -translate-y-1/2 items-center gap-1.5">
              <button
                onClick={() => openTx({ kind: 'expense' })}
                className="flex h-10 w-[4.25rem] flex-col items-center justify-center gap-0.5 rounded-xl bg-gradient-to-b from-rose-400 to-red-600 text-white shadow-md transition-transform hover:scale-[1.05] active:scale-95"
                aria-label="Registrar un gasto"
                title="Registrar un gasto"
              >
                <Banknote className="h-4 w-4" />
                <span className="text-[0.625rem] leading-none">Gasto</span>
              </button>
              <button
                onClick={() => openTx({ kind: 'income' })}
                className="flex h-10 w-[4.25rem] flex-col items-center justify-center gap-0.5 rounded-xl bg-gradient-to-b from-emerald-400 to-green-600 text-white shadow-md transition-transform hover:scale-[1.05] active:scale-95"
                aria-label="Registrar un ingreso"
                title="Registrar un ingreso"
              >
                <TrendingUp className="h-4 w-4" />
                <span className="text-[0.625rem] leading-none">Ingreso</span>
              </button>
              <button
                onClick={() => openTx({ kind: 'transfer' })}
                className="flex h-10 w-[4.25rem] flex-col items-center justify-center gap-0.5 rounded-xl bg-gradient-to-b from-sky-400 to-blue-600 text-white shadow-md transition-transform hover:scale-[1.05] active:scale-95"
                aria-label="Registrar una transferencia"
                title="Registrar una transferencia"
              >
                <ArrowRightLeft className="h-4 w-4" />
                <span className="text-[0.625rem] leading-none">Transferir</span>
              </button>
              <button
                onClick={() => openTx({ kind: 'expense', prefill: { autostartVoice: '1' } })}
                className="flex h-10 w-[4.25rem] flex-col items-center justify-center gap-0.5 rounded-xl bg-gradient-to-b from-violet-400 to-violet-600 text-white shadow-md transition-transform hover:scale-[1.05] active:scale-95"
                aria-label="Registrar por voz"
                title="Registrar por voz"
              >
                <Mic className="h-4 w-4" />
                <span className="text-[0.625rem] leading-none">Por voz</span>
              </button>
            </div>
            <div className="flex items-center gap-2">
              {/* R152 · CALCULADORA en la barra superior de PC: SOLO el icono
                  (sin círculo ni fondo — pedido del usuario), a la IZQUIERDA
                  de la campana de notificaciones. */}
              <button
                type="button"
                onClick={() => setCalcOpen(true)}
                className="flex h-9 w-9 items-center justify-center text-foreground"
                aria-label="Abrir la calculadora"
                title="Calculadora"
              >
                <Calculator className="h-5 w-5" />
              </button>
              <NotificationBell />
              <Button
                variant="outline" size="icon"
                aria-label="Bloquear la app ahora"
                title="Bloquear la app ahora"
                onClick={() => { if (data?.settings.lockEnabled === '1') { lockAppNow(); setLocked(true) } }}
                disabled={data?.settings.lockEnabled !== '1'}
              >
                <Lock className="h-4.5 w-4.5" />
              </Button>
            </div>
          </div>
          {children}
        </div>
      </main>

      {/* R52 · BARRA INFERIOR FIJA (SOLO MÓVIL): no se mueve al hacer scroll.
          Botones de Cuentas, Presupuestos, Saldos y Registros con el botón “+”
          EN EL CENTRO. Fondo translúcido con desenfoque gaussiano y un
          TOQUE NARANJA suave (R79: naranja claro al 60 % — leve, no invasivo).
          R72 · En la VISTA PC ya NO hay botón flotante: el usuario lo retiró;
          allí las acciones rápidas viven en la BARRA SUPERIOR, en línea
          centrada junto al recuadro de moneda base.
          R66: tampoco aparece en el panel de edición en disposición PC. */}
      {fabOpen && <button className="fixed inset-0 z-30 cursor-default" aria-hidden="true" tabIndex={-1} onClick={() => setFabOpen(false)} />}
      {!pcLayout && (
      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-black/5 bg-orange-100/60 backdrop-blur-xl dark:border-white/10 dark:bg-[#1a120b]/55 lg:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        aria-label="Barra inferior"
      >
        <div className="mx-auto flex max-w-xl items-stretch justify-around px-1.5">
          <BottomNavItem item={BOTTOM_NAV[0]} active={view === 'accounts'} onClick={() => setView('accounts')} />
          <BottomNavItem item={BOTTOM_NAV[1]} active={view === 'budgets'} onClick={() => setView('budgets')} />

          {/* Botón “+” EN EL CENTRO de la barra: abre las acciones rápidas.
              R109/R110 · antes las opciones eran una PILA VERTICAL alineada
              a la izquierda con el icono primero y sombra fuerte.
              R112 · AHORA EN HORIZONTAL (pedido del usuario: «al apretar el
              botón + quiero que las 4 opciones se vean de manera horizontal
              ya no vertical»): UNA SOLA FILA de 4 tarjetitas centrada sobre
              el “+”, cada una con su círculo de icono ARRIBA y su etiqueta
              DEBAJO (misma sombra fuerte de R109). Ancho total ≈ 344 px:
              cabe en el móvil (4 × 80 px + 3 huecos de 8 px).
              R113 · MÁS SEPARADAS DEL «+» (pedido del usuario: «separa más
              las 4 opciones del círculo + al apretar el botón +»): la fila
              sube de bottom-[3.75rem] (60 px) a bottom-[5.75rem] (92 px) —
              antes la fila llegaba a SOLAPAR la parte alta del círculo
              (gap −12 px) y ahora queda con ~20 px de aire limpio sobre
              él, libre de la sombra difusa de las tarjetas. */}
          <div className="relative w-16 shrink-0">
            <div
              className={cn(
                'absolute bottom-[5.75rem] left-1/2 z-50 flex -translate-x-1/2 flex-row items-center gap-2 transition-all duration-150',
                fabOpen ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-2 opacity-0'
              )}
              aria-hidden={!fabOpen}
            >
              {[
                { label: 'Crear plantilla', icon: Bookmark, action: () => fabAction(() => openTpl(null)) },
                { label: 'Transferencia', icon: ArrowRightLeft, action: () => fabAction(() => openTx({ kind: 'transfer' })) },
                { label: 'Por voz', icon: Mic, action: () => fabAction(() => openTx({ kind: 'expense', prefill: { autostartVoice: '1' } })) },
                { label: 'Nuevo registro', icon: Pencil, action: () => fabAction(() => openTx({})) },
              ].map((opt) => (
                <button
                  key={opt.label}
                  onClick={opt.action}
                  tabIndex={fabOpen ? 0 : -1}
                  className="flex w-20 flex-col items-center gap-1 rounded-2xl bg-card py-1.5 shadow-xl shadow-black/35 dark:shadow-black/70 ring-1 ring-black/5 transition-all active:scale-95 dark:ring-white/10"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#CFE4F7] dark:bg-sky-900/60">
                    <opt.icon className="h-4 w-4 text-[#1565C0] dark:text-sky-300" />
                  </span>
                  <span className="max-w-full break-words text-center px-0.5 text-[0.625rem] font-medium leading-tight text-foreground/90">{opt.label}</span>
                </button>
              ))}
            </div>
            <button
              onClick={() => setFabOpen((v) => !v)}
              aria-label={fabOpen ? 'Cerrar acciones rápidas' : 'Abrir acciones rápidas'}
              aria-expanded={fabOpen}
              className="relative -top-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#1565C0] text-white shadow-xl shadow-blue-900/30 ring-4 ring-white/70 transition-all hover:bg-[#0D47A1] active:scale-95 dark:ring-black/50"
            >
              <X className={cn('absolute h-6 w-6 transition-transform duration-200', fabOpen ? 'rotate-0 opacity-100' : '-rotate-90 opacity-0')} strokeWidth={2.5} />
              <Plus className={cn('absolute h-7 w-7 transition-transform duration-200', fabOpen ? 'rotate-90 opacity-0' : 'rotate-0 opacity-100')} strokeWidth={2.5} />
            </button>
          </div>

          <BottomNavItem item={BOTTOM_NAV[2]} active={view === 'stats'} onClick={() => setView('stats')} />
          <BottomNavItem item={BOTTOM_NAV[3]} active={view === 'records'} onClick={() => setView('records')} />
        </div>
      </nav>
      )}

      <TxDialog />
      {/* R152 · Calculadora global de la barra superior (móvil y PC). */}
      <TopBarCalculator open={calcOpen} onOpenChange={setCalcOpen} />
      <TemplateDialog />
      <PhotoViewerDialog />
      {/* R136/R156 · Ventana de precios y checkout DLocal de la suscripción PRO. */}
      <ProDialog />
      <OnboardingWizard forceOpen={tourOpen} onClose={() => setTourOpen(false)} />
      <PwaRegister />
    </div>
  )
}
