'use client'

// Tipos de cambio: tasas editables manualmente + actualización en línea real.
import { useEffect, useState } from 'react'
import { useApp } from '@/lib/store'
import { toast } from 'sonner'
import { convert, formatMoney, todayStr } from '@/lib/finance'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { PageHeader, Money } from '@/components/ui-bits'
import { RefreshCw, Loader2 } from 'lucide-react'

export function RatesView() {
  const { data, update, remove, create, setSetting } = useApp()
  const base = data?.settings.baseCurrency || 'PEN'
  const rates = data?.rates ?? []
  const [refreshing, setRefreshing] = useState(false)
  const [newCode, setNewCode] = useState('')
  const [convAmount, setConvAmount] = useState('100')
  const [convTo, setConvTo] = useState('USD')

  // recarga silenciosa de tasas editadas
  useEffect(() => { void 0 }, [])

  async function refreshOnline() {
    setRefreshing(true)
    try {
      const res = await fetch('/api/fetch-rates', { cache: 'no-store' })
      const json = await res.json()
      if (!res.ok || !json.ok) throw new Error(json.error ?? 'Error de servicio')
      // recargar datos
      await useApp.getState().load()
      toast.success(`Tasas actualizadas (${json.updated} monedas · servicio público)`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo actualizar en línea. Edita manualmente.')
    } finally {
      setRefreshing(false)
    }
  }

  async function addCurrency() {
    const code = newCode.trim().toUpperCase()
    if (!code || code.length !== 3) { toast.error('Escribe un código de 3 letras (ej. JPY)'); return }
    if (code === base) { toast.error('Esa ya es tu moneda base'); return }
    if (rates.some((r) => r.code === code)) { toast.error('Esa moneda ya existe'); return }
    try {
      await create('rates', { code, rate: 1, symbol: code + ' ' })
      toast.success(`${code} agregada. Ajusta su tasa a continuación.`)
      setNewCode('')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo agregar')
    }
  }

  async function changeBase(code: string) {
    if (code === base) return
    // Rebasear: recalcular tasas al nuevo base usando las tasas actuales vía base anterior
    try {
      const newRows = rates.map((r) => {
        const factorToOldBase = convert(1, r.code, base, rates, base) // 1 unidad de r.code en base anterior
        // nueva tasa = unidades de r.code por 1 nuevo base = 1 / factorToOldBase... vía: 1 nuevoBase = X unidades r.code
        const rateNew = convert(1, code, r.code, rates, base)
        return { ...r, rate: rateNew > 0 ? rateNew : r.rate }
      })
      // actualizar en paralelo
      for (const row of newRows) {
        await update('rates', { code: row.code, rate: row.rate, symbol: row.symbol })
      }
      await setSetting('baseCurrency', code)
      await useApp.getState().load()
      toast.success(`Moneda base cambiada a ${code}. Todo se recalculó.`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo cambiar la moneda base')
    }
  }

  if (!data) return null

  const convNum = parseFloat(convAmount.replace(',', '.')) || 0

  return (
    <div className="space-y-4">
      <PageHeader
        title="Tipos de cambio"
        subtitle="Multidivisa real: tasas editables o actualización en línea. Todo se convierte con matemática real."
        actions={
          <Button onClick={() => void refreshOnline()} disabled={refreshing} className="gap-1.5 bg-[#1565C0] text-white hover:bg-[#0D47A1]">
            {refreshing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} Actualizar en línea
          </Button>
        }
      />

      {/* Moneda base + conversión de ejemplo */}
      <Card className="py-4">
        <CardContent className="grid gap-4 px-4 grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),1fr))] lg:grid-cols-[repeat(auto-fit,minmax(min(100%,26rem),1fr))]">
          <div>
            <p className="mb-1.5 text-sm font-medium">Moneda base del hogar</p>
            <Select value={base} onValueChange={(v) => void changeBase(v)}>
              <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="PEN">PEN · Sol peruano</SelectItem>
                {rates.map((r) => <SelectItem key={r.code} value={r.code}>{r.code}</SelectItem>)}
              </SelectContent>
            </Select>
            <p className="mt-1.5 text-xs text-muted-foreground">Todos los totales (saldo, patrimonio, presupuestos) se muestran en esta moneda.</p>
          </div>
          <div>
            <p className="mb-1.5 text-sm font-medium">Probador de conversión</p>
            <div className="flex items-center gap-2">
              <Input value={convAmount} onChange={(e) => setConvAmount(e.target.value.replace(/[^\d.,]/g, ''))} inputMode="decimal" className="w-24 tabular" />
              <span className="text-sm font-semibold">{base}</span>
              <span className="text-muted-foreground">=</span>
              <Money amount={convert(convNum, base, convTo, rates, base)} currency={convTo} className="font-bold text-primary" />
              <Select value={convTo} onValueChange={setConvTo}>
                <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {rates.map((r) => <SelectItem key={r.code} value={r.code}>{r.code}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Tabla de tasas editables */}
      <Card className="py-3">
        <CardContent className="px-4">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th className="pb-2">Moneda</th>
                <th className="pb-2">Símbolo</th>
                <th className="pb-2">1 {base} =</th>
                <th className="pb-2">1 unidad =</th>
                <th className="pb-2">Actualizada</th>
                <th className="pb-2" />
              </tr>
            </thead>
            <tbody className="divide-y">
              {rates.map((r) => (
                <tr key={r.code} className="items-center">
                  <td className="py-2 font-semibold">{r.code}</td>
                  <td className="py-2">
                    <Input
                      defaultValue={r.symbol}
                      onBlur={async (e) => {
                        const v = e.target.value.trim()
                        if (v && v !== r.symbol) {
                          await update('rates', { code: r.code, rate: r.rate, symbol: v })
                          toast.success(`Símbolo de ${r.code} actualizado`)
                        }
                      }}
                      className="h-8 w-24"
                      aria-label={`Símbolo de ${r.code}`}
                    />
                  </td>
                  <td className="py-2">
                    <Input
                      defaultValue={String(r.rate)}
                      key={r.code + r.rate + r.updatedAt}
                      onBlur={async (e) => {
                        const v = parseFloat(e.target.value.replace(',', '.'))
                        if (!isNaN(v) && v > 0 && v !== r.rate) {
                          await update('rates', { code: r.code, rate: v, symbol: r.symbol })
                          toast.success(`Tasa de ${r.code} actualizada`)
                        } else {
                          e.target.value = String(r.rate)
                        }
                      }}
                      inputMode="decimal"
                      className="h-8 w-28 tabular"
                      aria-label={`Tasa de ${r.code}`}
                    />
                  </td>
                  <td className="py-2 text-muted-foreground tabular">{(() => { const u = r.rate > 0 ? 1 / r.rate : 0; return u === 0 ? '—' : u < 0.05 ? u.toFixed(4) + ' ' + base : formatMoney(u, base, rates) })()}</td>
                  <td className="py-2 text-xs text-muted-foreground">{r.updatedAt ? new Date(r.updatedAt).toLocaleDateString('es-PE') : '—'}</td>
                  <td className="py-2 text-right">
                    <button
                      onClick={() => void remove('rates', r.code).then(() => toast.success(`${r.code} eliminada`)).catch(() => toast.error('No se pudo eliminar'))}
                      className="text-xs font-medium text-muted-foreground underline-offset-2 hover:text-destructive hover:underline"
                    >
                      Quitar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-3 flex items-center gap-2">
            <Input value={newCode} onChange={(e) => setNewCode(e.target.value.toUpperCase())} placeholder="Código (ej. JPY)" className="w-40" maxLength={3} />
            <Button variant="outline" onClick={() => void addCurrency()}>Añadir moneda</Button>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Puedes editar cualquier tasa manualmente (útil si tu casa de cambio tiene otra cotización). La tasa indica cuántas unidades de la moneda equivalen a 1 {base}. Hoy es {todayStr()}.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
