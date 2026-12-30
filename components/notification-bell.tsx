'use client'

// Centro de notificaciones: campana con badge de no leídas y panel
// emergente. Calcula alertas reales (presupuestos, pagos, metas,
// cuentas en negativo, recordatorios y respaldo).

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { useApp } from '@/lib/store'
import { buildNotifications, markNotifsRead, markNotifDismissed, subscribeNotifRead, subscribeNotifDismissed, type AppNotification } from '@/lib/notify'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Button } from '@/components/ui/button'
import { Bell, AlertTriangle, CalendarClock, Target, Lightbulb, DatabaseBackup, Wallet, CheckCheck, CircleAlert, ShieldAlert, TrendingUp, RefreshCcw, ClipboardCheck, X } from 'lucide-react'
import { cn } from '@/lib/utils'

const KIND_ICON: Record<AppNotification['kind'], React.ComponentType<{ className?: string }>> = {
  budget: Wallet,
  planned: CalendarClock,
  goal: Target,
  reminder: Lightbulb,
  backup: DatabaseBackup,
  account: CircleAlert,
  debt: AlertTriangle,
  warranty: ShieldAlert,
  pending: ClipboardCheck,
  income: TrendingUp,
  rates: RefreshCcw,
}

const TONE_CLASS: Record<AppNotification['tone'], string> = {
  danger: 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300',
  warn: 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
  info: 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
}

export function NotificationBell({ dark = false }: { dark?: boolean }) {
  const data = useApp((s) => s.data)
  const setView = useApp((s) => s.setView)
  const [open, setOpen] = useState(false)
  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false)

  // refresco cada 60 s para que el recordatorio por hora aparezca a tiempo
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 60000)
    return () => clearInterval(t)
  }, [])

  // estado de "leídas" sincronizado con localStorage (sin setState en efectos)
  const readRaw = useSyncExternalStore(subscribeNotifRead, () => {
    try { return localStorage.getItem('mw-notif-read') ?? '[]' } catch { return '[]' }
  }, () => '[]')
  const readSet = useMemo(() => {
    try { return new Set(JSON.parse(readRaw) as string[]) } catch { return new Set<string>() }
  }, [readRaw])

  // estado de "descartadas" (botón ×)
  const dismissedRaw = useSyncExternalStore(subscribeNotifDismissed, () => {
    try { return localStorage.getItem('mw-notif-dismissed') ?? '[]' } catch { return '[]' }
  }, () => '[]')
  const dismissedSet = useMemo(() => {
    try { return new Set(JSON.parse(dismissedRaw) as string[]) } catch { return new Set<string>() }
  }, [dismissedRaw])

  const notifs = useMemo(() => {
    if (!data) return []
    void tick
    return buildNotifications(data).filter((n) => !dismissedSet.has(n.id))
  }, [data, tick, dismissedSet])

  const unread = notifs.filter((n) => !readSet.has(n.id))

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost" size="icon"
          className={cn('relative', dark ? 'text-white hover:bg-white/15 hover:text-white' : 'text-foreground hover:bg-muted')}
          aria-label={`Notificaciones${unread.length ? ` (${unread.length} sin leer)` : ''}`}
        >
          <Bell className="h-5 w-5" />
          {mounted && unread.length > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[0.625rem] font-bold text-white">
              {unread.length > 9 ? '9+' : unread.length}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[21.25rem] p-0 sm:w-[23.75rem]">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <p className="text-sm font-semibold">Notificaciones</p>
          {notifs.length > 0 && (
            <Button
              variant="ghost" size="sm"
              className="h-7 gap-1 text-xs text-muted-foreground"
              onClick={() => markNotifsRead(notifs.map((n) => n.id))}
            >
              <CheckCheck className="h-3.5 w-3.5" /> Marcar leídas
            </Button>
          )}
        </div>
        <div className="max-h-[22.5rem] overflow-y-auto scrollbar-thin">
          {notifs.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-green-100 dark:bg-green-950/60">
                <CheckCheck className="h-6 w-6 text-green-600" />
              </div>
              <p className="text-sm font-medium">Todo en orden</p>
              <p className="text-xs text-muted-foreground">Presupuestos al día, pagos sin vencer y respaldo al día.</p>
            </div>
          ) : (
            <ul className="divide-y">
              {notifs.map((n) => {
                const IconC = KIND_ICON[n.kind]
                const isUnread = !readSet.has(n.id)
                return (
                  <li key={n.id} className={cn('group flex items-start transition-colors', isUnread && 'bg-muted/40')}>
                    <button
                      className="flex min-w-0 flex-1 items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-muted"
                      onClick={() => { markNotifsRead([n.id]); if (n.view) setView(n.view); setOpen(false) }}
                    >
                      <span className={cn('mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full', TONE_CLASS[n.tone])}>
                        <IconC className="h-4.5 w-4.5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium leading-snug">{n.title}</span>
                        <span className="mt-0.5 block text-xs text-muted-foreground leading-snug">{n.body}</span>
                      </span>
                      {isUnread && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-blue-500" />}
                    </button>
                    <button
                      className="m-2 rounded-full p-1.5 text-muted-foreground opacity-70 transition-colors hover:bg-muted hover:text-foreground group-hover:opacity-100"
                      aria-label={`Descartar notificación: ${n.title}`}
                      title="Descartar"
                      onClick={(e) => { e.stopPropagation(); markNotifDismissed(n.id) }}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
