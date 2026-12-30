'use client'

// ============================================================
// "Elige un tipo de cuenta" — pantalla de selección estilo la app
// de referencia con las 5 vías de creación (R104, orden pedido por
// el usuario: ENTRADA MANUAL PRIMERO; Inversiones se retiró; PayPal
// es nuevo):
//  · Entrada manual (efectivo y todas las cuentas, PRIMERO)
//  · Sincronización bancaria (con "¿Cómo funciona?")
//  · Sincronización con Google Pay
//  · Sincronización con PayPal (nuevo)
//  · Importación de archivo (CSV, Excel, OFX…)
// ============================================================

import { useState } from 'react'
import { useApp } from '@/lib/store'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { AccountDialog } from '@/components/entity-dialogs'
import { BankConnectDialog, GooglePayConnectDialog, PayPalConnectDialog } from '@/components/bank-connect'
import { ImportWizardDialog } from '@/components/import-wizard'
import type { Account } from '@/lib/finance'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { ChevronRight, FileSpreadsheet, Info, Landmark, Pointer, Smartphone, Globe } from 'lucide-react'

type OptionKey = 'manual' | 'banco' | 'gpay' | 'paypal' | 'import'

// R104 · ORDEN PEDIDO POR EL USUARIO: ENTRADA MANUAL PRIMERO. La opción
// de Inversiones se RETIRÓ ("ya no"); PayPal entra como vía nueva.
const OPTIONS: { key: OptionKey; title: string; desc: string; icon: React.ComponentType<{ className?: string }>; color: string; badge?: string }[] = [
  {
    key: 'manual',
    title: 'Entrada manual',
    desc: 'Actualiza tus cuentas manualmente: efectivo, banco, tarjeta de crédito o billetera.',
    icon: Pointer,
    color: 'bg-slate-600',
  },
  {
    key: 'banco',
    title: 'Sincronización bancaria',
    desc: 'Conecta una cuenta bancaria y sincroniza tus transacciones con Mi Billetera automáticamente.',
    icon: Landmark,
    color: 'bg-emerald-600',
  },
  {
    key: 'gpay',
    title: 'Sincronización con Google Pay',
    desc: 'Realiza un seguimiento automático de tus pagos con Google Pay.',
    icon: Smartphone,
    color: 'bg-[#1A73E8]',
    badge: 'Nuevo',
  },
  {
    key: 'paypal',
    title: 'Sincronización con PayPal',
    desc: 'Realiza un seguimiento automático de tus pagos y compras de PayPal.',
    icon: Globe,
    color: 'bg-[#0070BA]',
    badge: 'Nuevo',
  },
  {
    key: 'import',
    title: 'Importación de archivo',
    desc: 'Agrega cuentas bancarias importando archivos (CSV, Excel, OFX…).',
    icon: FileSpreadsheet,
    color: 'bg-teal-600',
  },
]

export function AccountTypeChooserDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const setView = useApp((s) => s.setView)
  const [howItWorks, setHowItWorks] = useState(false)
  const [gpayOpen, setGpayOpen] = useState(false)
  const [paypalOpen, setPaypalOpen] = useState(false)
  const [bankOpen, setBankOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const [preset, setPreset] = useState<string | null>(null)

  function closeChooser() { onOpenChange(false) }

  function pick(key: OptionKey) {
    closeChooser()
    if (key === 'banco') setBankOpen(true)
    else if (key === 'gpay') setGpayOpen(true)
    else if (key === 'paypal') setPaypalOpen(true)
    else if (key === 'import') setImportOpen(true)
    else { setPreset(null); setAccountOpen(true) }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto scrollbar-thin sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Elige un tipo de cuenta</DialogTitle>
            <DialogDescription>Todas las formas de agregar cuentas están 100% desbloqueadas y gratuitas.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            {OPTIONS.map((opt) => (
              <div key={opt.key} className="rounded-xl border p-0 transition-colors hover:bg-muted/60">
                <button onClick={() => pick(opt.key)} className="flex w-full items-center gap-3 p-3 text-left">
                  <span className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white shadow-sm', opt.color)}>
                    <opt.icon className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="font-semibold leading-tight">{opt.title}</span>
                      {opt.badge && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[0.625rem] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">{opt.badge}</span>
                      )}
                    </span>
                    <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">{opt.desc}</span>
                    {opt.key === 'banco' && (
                      <span
                        role="button"
                        tabIndex={0}
                        onClick={(e) => { e.stopPropagation(); closeChooser(); setHowItWorks(true) }}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); closeChooser(); setHowItWorks(true) } }}
                        className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-emerald-600 hover:underline dark:text-emerald-400"
                      >
                        <Info className="h-3.5 w-3.5" /> ¿Cómo funciona?
                      </span>
                    )}
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                </button>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* ¿Cómo funciona? — sincronización bancaria */}
      <Dialog open={howItWorks} onOpenChange={setHowItWorks}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Landmark className="h-5 w-5 text-emerald-600" /> ¿Cómo funciona la sincronización bancaria?</DialogTitle>
            <DialogDescription>Conecta tu banco y ten tus movimientos al día, sin dejar tus datos en manos de terceros.</DialogDescription>
          </DialogHeader>
          <ol className="space-y-2 text-sm text-muted-foreground">
            <li className="flex gap-2.5"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-[0.6875rem] font-bold text-white">1</span> Elige tu país y tu banco de la lista (BCP, Interbank, BBVA, Santander y más).</li>
            <li className="flex gap-2.5"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-[0.6875rem] font-bold text-white">2</span> Se crea una cuenta enlazada en tu dispositivo, lista para registrar movimientos.</li>
            <li className="flex gap-2.5"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-[0.6875rem] font-bold text-white">3</span> Importa los movimientos reales que tu banco te entrega en CSV, Excel u OFX: quedan sincronizados en la cuenta.</li>
          </ol>
          <p className="text-xs text-muted-foreground">Tus datos nunca salen de tu dispositivo: sin cuentas externas, sin comisiones y sin límite de bancos conectados.</p>
          <div className="flex flex-col gap-2">
            <Button onClick={() => { setHowItWorks(false); setBankOpen(true) }} className="w-full bg-emerald-600 text-white hover:bg-emerald-700">
              Entendido, conectar mi banco
            </Button>
            <Button variant="ghost" onClick={() => { setHowItWorks(false); setImportOpen(true) }} className="text-muted-foreground">
              Prefiero importar un archivo
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <BankConnectDialog open={bankOpen} onOpenChange={setBankOpen} />
      <GooglePayConnectDialog open={gpayOpen} onOpenChange={setGpayOpen} />
      <PayPalConnectDialog open={paypalOpen} onOpenChange={setPaypalOpen} />
      <ImportWizardDialog open={importOpen} onOpenChange={setImportOpen} />
      <AccountDialog
        open={accountOpen}
        onOpenChange={setAccountOpen}
        presetType={preset}
        onCreated={(acc: Account) => { if (acc.type === 'inversiones') setView('investments') }}
      />
    </>
  )
}
