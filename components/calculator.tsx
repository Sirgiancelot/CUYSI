'use client'

// Calculadora de montos (como en la app de referencia):
// pantalla con borrar, teclado numérico y operadores ÷ × − +,
// y acciones Limpiar / Cancelar / Insertar. Evalúa expresiones
// simples con precedencia (primero ÷×, luego −+) de forma segura.

import { useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Delete } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Evalúa una expresión aritmética simple: dígitos, punto y + − * /. Devuelve null si es inválida. */
export function evalExpr(expr: string): number | null {
  const clean = expr.replace(/\s+/g, '')
  if (!clean || !/^[\d.+\-*/]+$/.test(clean)) return null
  const tokens = clean.match(/(\d+\.?\d*|\.\d+|[+\-*/])/g)
  if (!tokens) return null
  // primera pasada: * y /
  const pass1: (number | string)[] = []
  for (let i = 0; i < tokens.length; i++) {
    const tk = tokens[i]
    if ((tk === '*' || tk === '/') && pass1.length > 0) {
      const a = pass1.pop()
      const b = Number(tokens[++i])
      if (typeof a !== 'number' || isNaN(b) || (tk === '/' && b === 0)) return null
      pass1.push(tk === '*' ? a * b : a / b)
    } else if (tk === '+' || (tk === '-' && pass1.length > 0 && typeof pass1[pass1.length - 1] === 'number')) {
      pass1.push(tk)
    } else {
      const n = Number(tk)
      if (isNaN(n)) return null
      // signo unario al inicio o tras operador
      if (tk === '-' && (pass1.length === 0 || typeof pass1[pass1.length - 1] === 'string')) {
        pass1.push(-n)
      } else {
        pass1.push(n)
      }
    }
  }
  // segunda pasada: + y −
  let acc = Number(pass1[0])
  if (isNaN(acc)) return null
  for (let i = 1; i < pass1.length; i += 2) {
    const op = pass1[i]
    const b = Number(pass1[i + 1])
    if (typeof op !== 'string' || isNaN(b)) return null
    acc = op === '+' ? acc + b : acc - b
  }
  if (!isFinite(acc)) return null
  return Math.round(acc * 1e6) / 1e6
}

const KEYS: string[][] = [
  ['7', '8', '9', '÷'],
  ['4', '5', '6', '×'],
  ['1', '2', '3', '−'],
  ['0', '.', '=', '+'],
]

function press(current: string, key: string): string {
  if (key === '=') {
    const v = evalExpr(current)
    return v == null ? current : String(v)
  }
  if (key === '÷') return current + '/'
  if (key === '×') return current + '*'
  if (key === '−') return current + '-'
  return current + key
}

function CalcInner({ initial, onInsert, onClose, standalone = false }: {
  initial: string
  onInsert: (value: string) => void
  onClose: () => void
  /** R152 · standalone = abierta desde la BARRA SUPERIOR (junto a la campana):
   *  no hay formulario que reciba el resultado, así que no existe «Insertar». */
  standalone?: boolean
}) {
  const [expr, setExpr] = useState(initial.trim() !== '' ? initial : '')

  const result = evalExpr(expr)
  const display = expr === '' ? '0' : expr
  const canInsert = result != null && result > 0

  const insert = () => {
    if (!canInsert) return
    onInsert(String(result))
    onClose()
  }

  return (
    <DialogContent className="sm:max-w-xs gap-3">
      <DialogHeader className="space-y-1">
        <DialogTitle>Calculadora</DialogTitle>
        <DialogDescription>{standalone ? 'Calcula montos cuando quieras, sin abrir un registro.' : 'Calcula el monto e insértalo en el formulario.'}</DialogDescription>
      </DialogHeader>

      {/* Pantalla */}
      <div className="rounded-xl bg-muted px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <span className="min-w-0 flex-1 truncate text-right text-2xl font-bold tabular" aria-live="polite">
            {display}
          </span>
          <button
            type="button"
            aria-label="Borrar último dígito"
            onClick={() => setExpr((e) => e.slice(0, -1))}
            className="shrink-0 rounded-lg p-2 text-muted-foreground hover:bg-background hover:text-foreground"
          >
            <Delete className="h-5 w-5" />
          </button>
        </div>
        {expr !== '' && (
          <p className={cn('mt-0.5 text-right text-sm font-semibold tabular', canInsert ? 'text-primary' : 'text-muted-foreground')}>
            {result != null ? `= ${result}` : '= —'}
          </p>
        )}
      </div>

      {/* Teclado */}
      <div className="grid grid-cols-4 gap-2">
        {KEYS.flat().map((k) => {
          const isOp = ['÷', '×', '−', '+'].includes(k)
          const isEq = k === '='
          return (
            <button
              key={k}
              type="button"
              aria-label={isOp ? `Operador ${k}` : isEq ? 'Calcular resultado' : `Dígito ${k}`}
              onClick={() => setExpr((e) => press(e, k))}
              className={cn(
                'h-11 rounded-lg text-lg font-semibold transition-colors select-none',
                isOp || isEq ? 'bg-[#CFE4F7] text-[#0D47A1] hover:bg-[#b6d7f2] dark:bg-sky-900/60 dark:text-sky-200 dark:hover:bg-sky-900' : 'bg-muted text-foreground hover:bg-accent',
              )}
            >
              {k}
            </button>
          )
        })}
      </div>

      {/* Acciones: en el formulario (como en la app de referencia) inserta el
          resultado; abierta desde la barra superior solo calcula (Limpiar +
          Listo). */}
      <div className={cn('grid gap-2 pb-1', standalone ? 'grid-cols-2' : 'grid-cols-3')}>
        <Button variant="outline" className="h-10" onClick={() => setExpr('')} aria-label="Limpiar la operación">Limpiar</Button>
        {standalone ? (
          <Button className="h-10 bg-primary text-primary-foreground hover:bg-primary/90" onClick={onClose} aria-label="Cerrar la calculadora">Listo</Button>
        ) : (
          <>
            <Button variant="outline" className="h-10" onClick={onClose}>Cancelar</Button>
            <Button className="h-10 bg-primary text-primary-foreground hover:bg-primary/90" disabled={!canInsert} onClick={insert} aria-label="Insertar el resultado">
              Insertar
            </Button>
          </>
        )}
      </div>
    </DialogContent>
  )
}

export function AmountCalculator({ open, onOpenChange, onInsert, initial = '' }: {
  open: boolean
  onOpenChange: (o: boolean) => void
  onInsert: (value: string) => void
  initial?: string
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && <CalcInner initial={initial} onInsert={onInsert} onClose={() => onOpenChange(false)} />}
    </Dialog>
  )
}

/** R152 · Calculadora DE LA BARRA SUPERIOR (junto a la campana de
 *  notificaciones): la misma calculadora, pero sin «Insertar» — solo calcula. */
export function TopBarCalculator({ open, onOpenChange }: {
  open: boolean
  onOpenChange: (o: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && <CalcInner standalone initial="" onInsert={() => {}} onClose={() => onOpenChange(false)} />}
    </Dialog>
  )
}
