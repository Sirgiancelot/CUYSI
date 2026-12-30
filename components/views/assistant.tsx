'use client'

// Asistente financiero con IA: analiza los datos REALES registrados en la app.
import { useRef, useState } from 'react'
import { useApp } from '@/lib/store'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { PageHeader } from '@/components/ui-bits'
import { cn } from '@/lib/utils'
import { Send, Loader2, Sparkles, User as UserIcon, Trash2, Crown } from 'lucide-react'
import { useIsPro } from '@/components/pro'
import { useProUi } from '@/lib/pro'

interface Msg { role: 'user' | 'assistant'; content: string }

const SUGGESTIONS = [
  '¿En qué gasto más este mes?',
  'Dame consejos para ahorrar según mis gastos',
  '¿Cómo van mis presupuestos?',
  '¿Puedo pagar una deuda antes de fin de mes?',
]

export function AssistantView() {
  const { data } = useApp()
  // R136 · Sección PRO: leer la conversación sí, hacer nuevas consultas solo
  // con la suscripción vigente.
  const pro = useIsPro()
  const openPro = useProUi((s) => s.openPro)
  const [messages, setMessages] = useState<Msg[]>([
    { role: 'assistant', content: '¡Hola! Soy tu asistente financiero. Analizo los movimientos, presupuestos, metas y deudas que registras en la app para darte respuestas y consejos concretos. ¿Qué quieres saber?' },
  ])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const scrollRef = useRef<HTMLDivElement | null>(null)

  async function send(text?: string) {
    const content = (text ?? input).trim()
    if (!content || loading) return
    if (!pro) {
      openPro()
      return
    }
    const next: Msg[] = [...messages, { role: 'user', content }]
    setMessages(next)
    setInput('')
    setLoading(true)
    try {
      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: next.filter((m) => m.role === 'user' || m.role === 'assistant').slice(1).slice(-8) }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? 'Error del asistente')
      setMessages((ms) => [...ms, { role: 'assistant', content: json.reply }])
    } catch (err) {
      setMessages((ms) => [...ms, { role: 'assistant', content: err instanceof Error ? err.message : 'No se pudo obtener respuesta.' }])
    } finally {
      setLoading(false)
      setTimeout(() => scrollRef.current?.scrollTo({ top: 999999, behavior: 'smooth' }), 100)
    }
  }

  if (!data) return null
  const hasData = data.transactions.length > 0

  return (
    <div className="space-y-4">
      <PageHeader title="Asistente financiero con IA" subtitle="Respuestas basadas en tus datos reales. Nada sale de la conversación sin anonimizar montos: solo resumen." />

      <Card className="flex flex-col" style={{ height: 'calc(100dvh - 230px)', minHeight: 420 }}>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Sparkles className="h-5 w-5 text-violet-500" /> Chat financiero
          </CardTitle>
        </CardHeader>
        <CardContent className="flex min-h-0 flex-1 flex-col gap-3">
          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto scrollbar-thin rounded-lg bg-muted/40 p-3">
            {messages.map((m, i) => (
              <div key={i} className={cn('flex gap-2', m.role === 'user' && 'justify-end')}>
                {m.role === 'assistant' && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-violet-100 dark:bg-violet-900/60">
                    <Sparkles className="h-4 w-4 text-violet-600 dark:text-violet-300" />
                  </div>
                )}
                <div className={cn('max-w-[80%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed', m.role === 'user' ? 'rounded-br-sm bg-[#1565C0] text-white' : 'rounded-bl-sm bg-card border')}>
                  {m.content}
                </div>
                {m.role === 'user' && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-100 dark:bg-blue-900/60">
                    <UserIcon className="h-4 w-4 text-blue-600 dark:text-blue-300" />
                  </div>
                )}
              </div>
            ))}
            {loading && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Analizando tus datos…
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {!pro && (
              <button onClick={openPro} className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/60 bg-amber-100 px-3 py-1.5 text-xs font-semibold text-amber-700 transition-colors hover:bg-amber-200 dark:border-amber-400/40 dark:bg-amber-400/15 dark:text-amber-300">
                <Crown className="h-3.5 w-3.5" /> Consultar es PRO — ver planes
              </button>
            )}
            {SUGGESTIONS.map((s) => (
              <button key={s} onClick={() => void send(s)} disabled={loading} className="rounded-full border px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50">
                {s}
              </button>
            ))}
          </div>

          {!hasData && (
            <p className="rounded-lg border border-dashed px-3 py-2 text-xs text-muted-foreground">
              Consejo: registra algunos movimientos para que el asistente pueda analizar cifras reales.
            </p>
          )}

          <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); void send() }}>
            <Input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Escribe tu consulta… ej. ¿Dónde puedo recortar gastos?" disabled={loading} />
            <Button type="submit" disabled={loading || !input.trim()} className="bg-[#1565C0] text-white hover:bg-[#0D47A1]" aria-label="Enviar">
              <Send className="h-4 w-4" />
            </Button>
            <Button type="button" variant="ghost" size="icon" aria-label="Limpiar conversación" onClick={() => setMessages(messages.slice(0, 1))}>
              <Trash2 className="h-4 w-4 text-muted-foreground" />
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
