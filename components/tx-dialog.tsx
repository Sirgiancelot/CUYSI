'use client'

// Registro rápido multicanal: gasto / ingreso / transferencia.
// - Entrada por voz (R80): DICTADO NATIVO del navegador en vivo (Web Speech
//   API, Google voice typing — entiende el español MUCHO mejor que antes)
//   con respaldo de transcripción en el servidor (/api/asr); parseo de
//   monto, moneda, tipo y concepto
// - Voz R90 · robustez del dictado nativo: ERRORES CLASIFICADOS (antes se
//   tragaban en silencio y el rearranque daba vueltas inútiles cuando el
//   permiso del dictado estaba denegado o el servicio sin red), idioma de
//   respaldo (es-PE -> es-ES) si el navegador no soporta el elegido, espera
//   ADAPTIVA al flush final tras stop() (antes un fijo de 350 ms perdía el
//   resultado en móviles lentos y todo caía al servidor) y avisos claros
//   al usuario cuando el dictado no está disponible y se usa el servidor.
// - Categorización automática por concepto/comercio
// - Multidivisa real: factor de conversión editable, monto convertido en vivo
// - Comprobante fotográfico comprimido en cliente (canvas -> WebP)

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useApp } from '@/lib/store'
import { toast } from 'sonner'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { CategoryIcon, Money } from '@/components/ui-bits'
import { compressImage, dataUrlBytes, fmtBytes } from '@/lib/image'
import { blobToWavDataUrl, blobToAudioDataUrl } from '@/lib/audio'
import { parseTxText, guessCategory, matchRules, normText } from '@/lib/parse'
import { todayStr, addDays, symbolOf, formatMoney, paymentLabel, PAYMENT_METHODS, type Category, type Transaction, type Rate, type Rule } from '@/lib/finance'
import { cn } from '@/lib/utils'
import { Mic, MicOff, Camera, X, Check, ArrowRightLeft, Repeat, Loader2, Trash2, Image as ImageIcon, MapPin, SlidersHorizontal, ChevronDown, Settings as SettingsIcon, ExternalLink, Square, Flame, HelpCircle, Volume2 } from 'lucide-react'
import { PlacePickerDialog, type PlaceValue } from '@/components/place-picker-dialog'

type Kind = 'expense' | 'income' | 'transfer'

// R80 · DICTADO NATIVO (Web Speech API): el reconocedor del navegador —
// Google voice typing en Android/Chrome— entiende el español de Perú MUCHO
// mejor que el servicio ASR del servidor, que deforma las palabras
// («Gastalorenta, why do soles singuenta»). Ahora la voz usa DOS vías:
// 1ª) dictado nativo EN VIVO mientras graba (resultado instantáneo);
// 2ª) servidor /api/asr como respaldo con el MISMO audio grabado. Si el
// navegador no trae el dictado, todo sigue funcionando por el servidor.
// Tipos mínimos propios (Sr*) para no depender de las librerías del DOM.
interface SrAlternative { transcript: string; confidence: number }
interface SrResult {
  readonly length: number
  readonly isFinal: boolean
  item(index: number): SrAlternative
}
interface SrResultList { readonly length: number; item(index: number): SrResult }
interface SrEvent { readonly resultIndex: number; readonly results: SrResultList }
interface SrRecognitionLike {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  onresult: ((e: SrEvent) => void) | null
  onerror: ((e: { error?: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}

// Pistas de cuenta → nombres alternativos con los que suele estar guardada la
// cuenta («cuenta BCP» puede llamarse «Banco de Crédito», «yape» → «Yape (BCP)»).
// Se prueban EN ORDEN: primero la pista literal en todas las cuentas, luego alias.
const ACC_HINT_ALIASES: Record<string, string[]> = {
  bcp: ['bcp', 'credito', 'bc p'],
  interbank: ['interbank', 'inter bank'],
  bbva: ['bbva'],
  scotiabank: ['scotiabank', 'scotia'],
  efectivo: ['efectivo', 'cash', 'billetera'],
  yape: ['yape'],
  plin: ['plin'],
  tarjeta: ['tarjeta'],
  // R154 · «ahorros» y «corriente» son cuentas que la voz nombra por su tipo
  // («ingresó 100 soles a mis ahorros», «pase de ahorros a corriente»)
  ahorros: ['ahorros', 'cuenta de ahorros', 'ahorro'],
  corriente: ['corriente', 'cuenta corriente'],
  caja: ['caja'],
}

// R152 · MONEDA PERSISTENTE (pedido del usuario: «siempre tiene que ser la
// misma moneda, la que yo he elegido, a menos que yo la cambie»): la moneda
// elegida se guarda en localStorage (lectura instantánea al abrir el diálogo)
// Y en Settings → lastCurrency (se sincroniza a la nube con el resto de
// ajustes, mismo camino que R151). Todo registro nuevo NACE con la última
// moneda elegida; jamás vuelve a pedir «escoge tu moneda».
function rememberCurrency(code: string) {
  try { localStorage.setItem('mw-last-currency', code) } catch { /* noop */ }
  void useApp.getState().setSetting('lastCurrency', code)
}
function readLastCurrency(): string | null {
  try {
    const saved = localStorage.getItem('mw-last-currency')
    if (saved && saved.trim() !== '') return saved
  } catch { /* noop */ }
  const fromSettings = useApp.getState().data?.settings.lastCurrency
  return fromSettings && fromSettings.trim() !== '' ? fromSettings : null
}

// Título de sección con línea divisoria: organiza el formulario por bloques
function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <p className="mb-1.5 mt-3 flex items-center gap-2 text-[0.6875rem] font-bold uppercase tracking-wider text-muted-foreground">
      <span className="shrink-0">{children}</span>
      <span className="h-px flex-1 bg-border" aria-hidden />
    </p>
  )
}

export function TxDialog() {
  const { txDialog, closeTx, data, create, update, remove, openPhoto, setView } = useApp()
  const base = data?.settings.baseCurrency || 'PEN'
  const rates = (data?.rates ?? []) as Rate[]
  const accounts = data?.accounts ?? []
  const categories = data?.categories ?? []

  const [kind, setKind] = useState<Kind>('expense')
  const [amount, setAmount] = useState('')
  const [currency, setCurrency] = useState(base)
  const [factor, setFactor] = useState('1')
  const [factorEdited, setFactorEdited] = useState(false)
  const [concept, setConcept] = useState('')
  const [categoryId, setCategoryId] = useState<string | null>(null)
  const [catTouched, setCatTouched] = useState(false)
  const [ruleApplied, setRuleApplied] = useState<string | null>(null)
  const [selectedTags, setSelectedTags] = useState<string[]>([])
  const [paymentMethod, setPaymentMethod] = useState('')
  const [placeVal, setPlaceVal] = useState<PlaceValue | null>(null)
  const [placeOpen, setPlaceOpen] = useState(false)
  const [accountId, setAccountId] = useState('')
  const [toAccountId, setToAccountId] = useState('')
  const [date, setDate] = useState(todayStr())
  const [note, setNote] = useState('')
  const [photo, setPhoto] = useState<string | null>(null)
  const [photoDirty, setPhotoDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [recording, setRecording] = useState(false)
  const [transcribing, setTranscribing] = useState(false)
  const [recSecs, setRecSecs] = useState(0)
  const [voiceText, setVoiceText] = useState('')
  const [voiceInfo, setVoiceInfo] = useState<string[] | null>(null)
  const [voiceMsg, setVoiceMsg] = useState<string | null>(null)
  const [voiceTipsOpen, setVoiceTipsOpen] = useState(false)
  const [showMore, setShowMore] = useState(false)
  const [catOpen, setCatOpen] = useState(true)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [inIframe, setInIframe] = useState(false)
  // R80 · Voz con DOS vías: 1ª DICTADO NATIVO del navegador (Web Speech API,
  // escucha en vivo mientras graba — resultado instantáneo); 2ª el audio
  // grabado se transcribe en el servidor (/api/asr) SOLO como respaldo (si
  // no hay dictado nativo, falló o no trae monto). Grabar, cortar con VAD y
  // volver a tocar el micrófono sigue EXACTAMENTE igual para el usuario.
  const mediaRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const mimeRef = useRef('')
  const recTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const recStopRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const recSecsRef = useRef(0) // duración real de la grabación (para el ASR)
  // Dictado nativo: instancia activa, texto final acumulado, alternativas y
  // auto-rearranque (Chrome corta la escucha tras unos segundos de silencio;
  // mientras la grabación siga activa, se vuelve a escuchar SIN perder lo ya
  // dicho).
  const srRef = useRef<SrRecognitionLike | null>(null)
  const srWantedRef = useRef(false)
  const srFinalRef = useRef('')
  const srAltsRef = useRef<string[]>([])
  const srRestartsRef = useRef(0)
  // R90 · robustez del dictado nativo: instancia en FLUSH (tras stop(), aún
  // puede entregar el último resultado final), idioma de respaldo, señal de
  // error FATAL (no rearrancar: permiso denegado, idioma sin soporte, red
  // insistente) y el último aviso para explicárselo al usuario.
  const srFlushRef = useRef<SrRecognitionLike | null>(null)
  const srLangFallbackRef = useRef(false)
  const srFatalRef = useRef(false)
  const srNetErrRef = useRef(0)
  const srErrRef = useRef('')
  // VAD ligero: vigila el volumen del micrófono para cortar la grabación solo
  const vadCtxRef = useRef<AudioContext | null>(null)
  const vadRafRef = useRef<number | null>(null)
  const vadNoSpeakRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [transcribeSecs, setTranscribeSecs] = useState(0)
  const amountRef = useRef<HTMLInputElement | null>(null)

  const currencies = useMemo(() => [base, ...rates.map((r) => r.code).filter((c) => c !== base)], [base, rates])

  const factorOf = (code: string) => {
    if (code === base) return 1
    const r = rates.find((x) => x.code === code)?.rate
    return r && r > 0 ? 1 / r : 1
  }

  // Al abrir: precargar edición o prefill
  useEffect(() => {
    if (!txDialog.open) return
    const editing = txDialog.editingId ? data?.transactions.find((t) => t.id === txDialog.editingId) ?? null : null
    setFactorEdited(false)
    setPhotoDirty(false)
    setVoiceInfo(null)
    setVoiceText('')
    setVoiceMsg(null)
    setSubPop(null) // R119: la ventana de subcategorías no sobrevive a una nueva apertura
    setShowMore(!!txDialog.editingId)
    discardRecording()
    setRecording(false)
    // Al editar con categoría elegida, la sección nace plegada mostrando la selección
    setCatOpen(!(editing && editing.categoryId))
    if (editing) {
      setKind(editing.kind)
      setAmount(String(editing.amount))
      setCurrency(editing.currency)
      setFactor(editing.currency === base ? '1' : String(editing.factor))
      setConcept(editing.merchant)
      setCategoryId(editing.categoryId)
      setCatTouched(true)
      setSelectedTags(editing.tagIds ? editing.tagIds.split(',') : [])
      setPaymentMethod((editing as Transaction).paymentMethod ?? '')
      setPlaceVal((editing as Transaction).place ? { place: (editing as Transaction).place!, lat: (editing as Transaction).lat ?? null, lng: (editing as Transaction).lng ?? null } : null)
      setAccountId(editing.accountId)
      setToAccountId(editing.toAccountId ?? '')
      setDate(editing.date)
      setNote(editing.note)
      setPhoto(null) // la foto existente no se carga aquí (lazy); ver botón "Ver comprobante"
      amountRef.current?.focus()
      return
    }
    const pre = txDialog.prefill ?? {}
    const preKind = (txDialog.kind ?? 'expense') as Kind
    setKind(preKind)
    setAmount(pre.amount != null ? String(pre.amount) : '')
    // R152 · La moneda de partida es, en orden: la del prefill explícito,
    // luego la ÚLTIMA moneda elegida por el usuario (persistente), y solo si
    // no hay ninguna la base. La persistida cuenta como elegida: NUNCA vuelve
    // a aparecer «Escoge tu moneda».
    const lastCur = readLastCurrency()
    const validLast = lastCur && currencies.includes(lastCur) ? lastCur : null
    const startCur = (pre.currency as string) ?? validLast ?? base
    setCurrency(startCur)
    setConcept((pre.concept as string) ?? '')
    setCategoryId((pre.categoryId as string) ?? null)
    setCatTouched(!!pre.categoryId)
    setSelectedTags(pre.tagIds ? String(pre.tagIds).split(',') : [])
    setPaymentMethod((pre.paymentMethod as string) ?? '')
    setPlaceVal(pre.place ? { place: pre.place as string, lat: (pre.lat as number) ?? null, lng: (pre.lng as number) ?? null } : null)
    const firstAcc = accounts[0]?.id ?? ''
    setAccountId((pre.accountId as string) ?? firstAcc)
    setToAccountId(pre.toAccountId as string ?? (accounts[1]?.id ?? ''))
    setDate((pre.date as string) ?? todayStr())
    setNote((pre.note as string) ?? '')
    setPhoto(null)
    if (pre.currency && pre.currency !== base) setFactor(String(pre.factor ?? factorOf(pre.currency as string)))
    else if (startCur !== base) setFactor(String(factorOf(startCur)))
    else setFactor('1')
    setTimeout(() => amountRef.current?.focus(), 150)
    // Apertura directa por voz: arranca la grabación al abrir el diálogo
    if (pre.autostartVoice === '1') {
      setTimeout(() => void startVoice(), 400)
    }
  }, [txDialog.open, txDialog.editingId, txDialog.prefill])

  // Sugerencia automática de categoría: primero las reglas del usuario, luego la genérica
  useEffect(() => {
    if (!txDialog.open || catTouched || !concept.trim() || kind === 'transfer') return
    const k = kind === 'income' ? 'income' : 'expense'
    const hit = matchRules(concept, note, (data?.rules ?? []) as Rule[], k)
    if (hit) {
      setRuleApplied(hit.keyword)
      if (hit.categoryId !== categoryId) setCategoryId(hit.categoryId)
      return
    }
    setRuleApplied(null)
    const g = guessCategory(concept, categories as Category[], k)
    if (g && g.id !== categoryId) setCategoryId(g.id)
  }, [concept, kind, note])

  const amountNum = parseFloat(amount.replace(',', '.')) || 0
  const factorNum = parseFloat(factor.replace(',', '.')) || (currency === base ? 1 : 0)
  const amountBase = kind === 'transfer' ? amountNum * (currency === base ? 1 : factorNum) : amountNum * (currency === base ? 1 : factorNum)

  // Categorías MÁS USADAS (sección "Frecuentes"): hasta 15 (unas 3 líneas de
  // chips) según los movimientos del tipo actual, excluyendo transferencias
  const mostUsed = useMemo(() => {
    if (kind === 'transfer') return []
    const k = kind === 'income' ? 'income' : 'expense'
    const counts = new Map<string, number>()
    for (const t of data?.transactions ?? []) {
      if (t.kind !== k || !t.categoryId) continue
      counts.set(t.categoryId, (counts.get(t.categoryId) ?? 0) + 1)
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 15)
      .map(([id]) => categories.find((c) => c.id === id))
      .filter((c): c is Category => !!c)
  }, [data?.transactions, categories, kind])
  const toAcc = accounts.find((a) => a.id === toAccountId)
  const toCur = toAcc?.currency ?? base
  const toAmount = useMemo(() => {
    if (kind !== 'transfer') return null
    const rateTo = toCur === base ? 1 : rates.find((r) => r.code === toCur)?.rate
    const b = amountBase
    return rateTo && rateTo > 0 ? b * rateTo : b
  }, [kind, toCur, amountBase, rates])

  const parentCats = categories.filter((c) => !c.parentId && c.kind === (kind === 'income' ? 'income' : 'expense'))
  const selectedCat = categories.find((c) => c.id === categoryId)
  // La categoría elegida puede ser una subcategoría: conservamos la PADRE para
  // resaltarla en la cuadrícula y mantener visibles sus subcategorías.
  const selectedParent = selectedCat?.parentId ? categories.find((c) => c.id === selectedCat.parentId) : selectedCat
  const subCats = selectedParent ? categories.filter((c) => c.parentId === selectedParent.id) : []

  // Categorías ordenadas: las más usadas primero (cuadrícula compacta única)
  const rank = new Map(mostUsed.map((c, i) => [c.id, i] as const))
  const orderedCats = [...parentCats].sort((a, b) => (rank.get(a.id) ?? 99) - (rank.get(b.id) ?? 99) || a.name.localeCompare(b.name))

  // R119 · VENTANA FLOTANTE de subcategorías: al escoger una categoría CON
  // subcategorías (vale para gasto, ingreso y por voz — todos usan este
  // diálogo), ya NO se muestran debajo de la cuadrícula: se abre una ventana
  // CON SOMBRA al lado de la categoría elegida — a la DERECHA si la categoría
  // está en la mitad izquierda, a la IZQUIERDA si está en la mitad derecha.
  type SubPopAnchor = {
    catId: string
    btnLeft: number
    btnTop: number
    btnW: number
    btnH: number
    side: 'right' | 'left'
  }
  const gridWrapRef = useRef<HTMLDivElement | null>(null)
  const subPanelRef = useRef<HTMLDivElement | null>(null)
  const [subPop, setSubPop] = useState<SubPopAnchor | null>(null)
  const subPopRef = useRef<SubPopAnchor | null>(null)
  useEffect(() => { subPopRef.current = subPop }, [subPop])

  // Ancla la ventana a la categoría pulsada midiendo su posición real dentro
  // de la sección: el lado depende de qué mitad de la cuadrícula la contenga.
  function anclarSubs(el: HTMLElement, catId: string) {
    const wrap = gridWrapRef.current
    if (!wrap) return
    const wr = wrap.getBoundingClientRect()
    const br = el.getBoundingClientRect()
    const left = br.left - wr.left
    const top = br.top - wr.top
    const side: 'right' | 'left' = left + br.width / 2 <= wr.width / 2 ? 'right' : 'left'
    setSubPop({ catId, btnLeft: left, btnTop: top, btnW: br.width, btnH: br.height, side })
  }

  // Selección de categoría (chips Frecuentes y cuadrícula): si tiene
  // subcategorías se abre la ventana al lado; si no, queda la selección
  // plegada como antes.
  function elegirCategoria(c: Category, el: HTMLElement) {
    setCategoryId(c.id)
    setCatTouched(true)
    if (categories.some((x) => x.parentId === c.id)) {
      setCatOpen(true)
      anclarSubs(el, c.id)
    } else {
      setCatOpen(false)
      setSubPop(null)
    }
  }

  // Clic FUERA de la ventana (y fuera de las categorías) la cierra; tocar otra
  // categoría no cierra: re-ancla la ventana a esa nueva categoría.
  useEffect(() => {
    if (!subPop) return
    const onDown = (ev: PointerEvent) => {
      const t = ev.target as HTMLElement | null
      if (!t) return
      if (t.closest('[data-sub-panel]')) return
      if (t.closest('[data-cat-btn]')) return
      setSubPop(null)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [subPop])

  // Al REABRIR la sección (botón «Cambiar») con una categoría padre con
  // subcategorías, la ventana nace anclada a ESA categoría en la cuadrícula.
  useEffect(() => {
    if (!catOpen || !selectedParent || subCats.length === 0) return
    if (subPopRef.current?.catId === selectedParent.id) return // ya anclada por el clic
    const wrap = gridWrapRef.current
    if (!wrap) return
    const btn = wrap.querySelector<HTMLElement>(`[data-cat-btn="${CSS.escape(selectedParent.id)}"]`)
    if (btn) anclarSubs(btn, selectedParent.id)
    else setSubPop(null)
  }, [catOpen, selectedParent?.id, subCats.length])

  // Recolocación fina (R119/R121): la ventana se pinta AL LADO de la categoría
  // elegida (misma fila: a la derecha si quedó en la mitad izquierda, a la
  // izquierda si quedó en la mitad derecha). Si por el ancho del diálogo no
  // cabe al lado sin tapar la propia categoría, cae DEBAJO de ella pegada al
  // lado libre; jamás se sale del diálogo y, si invade el borde inferior, se
  // abre HACIA ARRIBA. Todo se decide aquí con medidas reales ANTES de pintar.
  useLayoutEffect(() => {
    if (!subPop) return
    const panel = subPanelRef.current
    const wrap = gridWrapRef.current
    if (!panel || !wrap) return
    const dlg = panel.closest('[data-slot="dialog-content"]')
    const wr = wrap.getBoundingClientRect()
    const w = panel.getBoundingClientRect().width
    const h = panel.getBoundingClientRect().height
    const W = wr.width
    const gap = 6
    let top = subPop.btnTop
    let left: number
    const cabeAlLado = subPop.side === 'right'
      ? subPop.btnLeft + subPop.btnW + gap + w <= W - 4
      : subPop.btnLeft - gap - w >= 4
    if (cabeAlLado) {
      // Ventana DE LA MISMA ALTURA de la categoría, pegada a su borde libre
      top = subPop.btnTop
      left = subPop.side === 'right' ? subPop.btnLeft + subPop.btnW + gap : subPop.btnLeft - gap - w
    } else {
      // No cabe al lado (diálogo angosto, columnas centrales en móvil): cae
      // DEBAJO de la categoría, pegada al lado que tocaba
      top = subPop.btnTop + subPop.btnH + gap
      left = subPop.side === 'right'
        ? Math.min(subPop.btnLeft, W - w - 4)
        : Math.max(subPop.btnLeft + subPop.btnW - w, 4)
    }
    // Nunca invadir el borde inferior del diálogo: probar ARRIBA de la categoría
    if (dlg) {
      const dr = dlg.getBoundingClientRect()
      if (wr.top + top + h > dr.bottom - 8) {
        const arriba = subPop.btnTop - h - gap
        if (arriba >= 0) top = arriba
        else top = Math.max(0, dr.bottom - 8 - wr.top - h)
      }
    }
    if (left < 4) left = 4
    if (left + w > W - 4) left = W - w - 4
    panel.style.top = `${Math.round(Math.max(0, top))}px`
    panel.style.left = `${Math.round(left)}px`
    panel.style.right = 'auto'
  }, [subPop])

  // Resumen de los extras activos, visible en el plegable "Más detalles"
  const extrasSummary = [
    kind !== 'transfer' && paymentMethod ? paymentLabel(paymentMethod) : null,
    kind !== 'transfer' && selectedTags.length > 0 ? `${selectedTags.length} etiqueta${selectedTags.length > 1 ? 's' : ''}` : null,
    date === todayStr() ? 'Hoy' : date,
    kind !== 'transfer' && placeVal?.place ? placeVal.place : null,
    note.trim() ? 'Con nota' : null,
  ].filter(Boolean).join(' · ')

  function applyVoice(text: string) {
    const parsed = parseTxText(text, categories as Category[])
    setVoiceInfo(parsed.matched)
    if (parsed.kind) {
      setKind(parsed.kind)
    } else if (parsed.categoryId) {
      // sin palabra de gasto/ingreso en la frase: el tipo sigue a la categoría detectada
      const cat = categories.find((c) => c.id === parsed.categoryId)
      if (cat) setKind(cat.kind)
    }
    if (parsed.amount != null) setAmount(String(parsed.amount))
    // La moneda SÍ se aplica cuando la frase la dice explícitamente («pagué en
    // soles» fuerza soles aunque el chip quedara en otra moneda); si la frase
    // no nombra moneda, se respeta la elegida por el usuario.
    if (parsed.currency) {
      setCurrency(parsed.currency)
      setFactorEdited(false)
      setFactor(parsed.currency === base ? '1' : String(factorOf(parsed.currency)))
      rememberCurrency(parsed.currency)
    }
    if (parsed.concept) setConcept(parsed.concept)
    if (parsed.daysAgo) setDate(addDays(todayStr(), -parsed.daysAgo))
    if (parsed.paymentMethod) setPaymentMethod(parsed.paymentMethod)
    // R154 · busca la cuenta por pista + alias (ej. «Yape (BCP)» contiene «yape»;
    // «Banco de Crédito» contiene el alias «credito» de la pista «bcp»). En una
    // TRANSFERENCIA la pista es el ORIGEN y parsed.toAccountHint el DESTINO
    // («se transfirió 500 de efectivo a yape» → origen Efectivo, destino Yape).
    const findAccByHint = (hintRaw: string): string | null => {
      const hint = normText(hintRaw)
      const candidates = [hint, ...(ACC_HINT_ALIASES[hint] ?? [])]
      for (const cand of candidates) {
        const acc = accounts.find((a) => {
          const n = normText(a.name)
          return n.includes(cand) || cand.includes(n)
        })
        if (acc) return acc.id
      }
      return null
    }
    if (parsed.accountHint) {
      const id = findAccByHint(parsed.accountHint)
      if (id) setAccountId(id)
    }
    if (parsed.toAccountHint) {
      const id = findAccByHint(parsed.toAccountHint)
      if (id) setToAccountId(id)
    }
    if (parsed.categoryId) {
      // SELECCIÓN REAL de la categoría/subcategoría detectada (no solo el aviso):
      // queda fijada, marcada como elegida y la sección se pliega sola para que
      // el botón «Registrar» esté listo de inmediato.
      setCategoryId(parsed.categoryId)
      setCatTouched(true)
      setCatOpen(false)
    }
  }

  // ---- Entrada por voz (R80): tocar el micrófono graba el audio Y escucha
  // con el dictado nativo a la vez; tocar de nuevo (o el silencio del VAD)
  // termina. Si el dictado nativo entendió la frase, se aplica al instante;
  // si no, el audio (convertido a WAV en el celular) se transcribe en el
  // servidor. Reintenta solo ante fallas y NUNCA pide escribir a mano.
  function setIframeFlag() {
    try { setInIframe(window.self !== window.top) } catch { setInIframe(true) }
  }

  // ---- R80 · DICTADO NATIVO (Web Speech API) — vía rápida de la voz.
  // Escucha EN VIVO mientras el MediaRecorder graba el audio de respaldo:
  // Google voice typing (es-PE) entiende el español MUCHO mejor que el
  // servicio ASR, y la frase llega finalizada al parar, así que se aplica al
  // formulario AL INSTANTE sin esperar al servidor. Si el navegador no lo
  // tiene o falla, todo sigue igual por la vía del servidor.
  function startNativeSpeech() {
    try {
      const w = window as unknown as {
        SpeechRecognition?: new () => SrRecognitionLike
        webkitSpeechRecognition?: new () => SrRecognitionLike
      }
      const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition
      if (!Ctor) return // sin dictado nativo: solo servidor (como antes)
      srFinalRef.current = ''
      srAltsRef.current = []
      srRestartsRef.current = 0
      srWantedRef.current = true
      srFlushRef.current = null
      srLangFallbackRef.current = false
      srFatalRef.current = false
      srNetErrRef.current = 0
      srErrRef.current = ''
      const sr = new Ctor()
      sr.lang = 'es-PE' // español de Perú
      sr.continuous = true // sigue escuchando frases largas sin cortarse
      sr.interimResults = true // muestra lo oído EN VIVO bajo el monto
      sr.maxAlternatives = 3 // alternativas por si la principal se equivoca
      sr.onresult = (e) => {
        let interim = ''
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results.item(i)
          const best = r.item(0)?.transcript ?? ''
          if (r.isFinal) {
            srFinalRef.current = `${srFinalRef.current} ${best}`.trim()
            for (let a = 1; a < Math.min(r.length, 3); a++) {
              const alt = r.item(a)?.transcript?.trim()
              if (alt && !srAltsRef.current.includes(alt)) srAltsRef.current.push(alt)
            }
          } else {
            interim += best
          }
        }
        const live = `${srFinalRef.current} ${interim}`.trim()
        if (live) setVoiceText(live) // retroalimentación EN VIVO
      }
      // R90 · ERRORES CLASIFICADOS (antes: silencio total y rearranque en
      // bucle aunque el dictado estuviera bloqueado). no-speech/aborted son
      // inofensivos; language-not-supported prueba es-ES una vez;
      // not-allowed/service-not-allowed/audio-capture son FATALES (no
      // rearrancar); network se insiste solo 2 veces y deja.
      sr.onerror = (e) => {
        const kind = e?.error ?? ''
        if (kind === 'no-speech' || kind === 'aborted') return // onend rearranca
        if (kind === 'language-not-supported') {
          if (!srLangFallbackRef.current) {
            srLangFallbackRef.current = true
            srErrRef.current = 'lang'
            try { sr.lang = 'es-ES' } catch { /* mantiene el actual */ }
            return // onend rearranca ya con el idioma de respaldo
          }
          srFatalRef.current = true
          return
        }
        if (kind === 'not-allowed' || kind === 'service-not-allowed' || kind === 'audio-capture') {
          srFatalRef.current = true // sin permiso de dictado: reintentar no ayuda
          srErrRef.current = 'blocked'
          return
        }
        if (kind === 'network') {
          srErrRef.current = 'network'
          srNetErrRef.current += 1
          if (srNetErrRef.current >= 3) srFatalRef.current = true // deja de insistir
          return
        }
        // resto de errores: la vía del servidor cubre
      }
      sr.onend = () => {
        // Chrome corta la escucha tras unos segundos de silencio: mientras la
        // grabación siga activa se vuelve a escuchar SIN perder lo ya dicho.
        // R90 · tras un error FATAL no se rearranca: cada intento volvería a
        // fallar en bucle sin avisar.
        if (srWantedRef.current && !srFatalRef.current && srRestartsRef.current < 12) {
          srRestartsRef.current += 1
          try { sr.start() } catch { /* ya activo */ }
        }
      }
      sr.start()
      srRef.current = sr
    } catch { /* sin dictado nativo: solo servidor (como antes) */ }
  }

  /** Para el dictado nativo. stop() deja entregar el ÚLTIMO resultado final
   *  (flush; la instancia queda en srFlushRef para la espera adaptativa);
   *  abort() lo corta sin entregar nada (al cerrar el diálogo). */
  function stopNativeSpeech(hard: boolean) {
    srWantedRef.current = false
    const sr = srRef.current
    srRef.current = null
    if (sr) {
      if (hard) {
        srFlushRef.current = null
        try { sr.abort() } catch { /* ya parado */ }
      } else {
        srFlushRef.current = sr
        try { sr.stop() } catch { srFlushRef.current = null }
      }
    }
  }

  // R90 · ESPERA ADAPTIVA al flush del dictado nativo: tras stop(), Chrome
  // entrega el último resultado final justo al CERRAR la escucha (onend).
  // Antes se esperaba un fijo de 350 ms y en móviles lentos el final llegaba
  // tarde: la vía instantánea se perdía y la frase (ya bien entendida) caía
  // al servidor, que tarda 5–10 s y deforma el español. Ahora se resuelve
  // TEMPRANO cuando llega un resultado o termina la escucha, con tope de 1.2 s.
  // Sin dictado nativo no se espera NADA (antes eran 350 ms al servidor vacío).
  function waitNativeFlush(maxMs: number): Promise<void> {
    const sr = srFlushRef.current
    if (!sr) return Promise.resolve()
    return new Promise<void>((resolve) => {
      let done = false
      const prevResult = sr.onresult
      const prevEnd = sr.onend
      const finish = () => {
        if (done) return
        done = true
        sr.onresult = prevResult
        sr.onend = prevEnd
        resolve()
      }
      sr.onresult = (e) => { prevResult?.(e); finish() } // llegó algo tras stop
      sr.onend = () => { prevEnd?.(); finish() } // escucha cerrada: ya entregó todo
      setTimeout(finish, maxMs)
    })
  }

  /** R90 · Nota corta sobre el dictado nativo cuando NO llegó a oír nada
   *  (permiso denegado, sin red, idioma sin soporte): explica por qué la
   *  transcripción va por el servidor y por qué tarda más. */
  function nativeHint(): string | null {
    if (srFinalRef.current.trim() || srAltsRef.current.length) return null // el dictado sí oyó algo
    switch (srErrRef.current) {
      case 'blocked':
        return 'Además: el dictado del navegador no tiene permiso de micrófono, por eso la transcripción se hace en el servidor.'
      case 'network':
        return 'Además: el dictado del navegador se quedó sin conexión, por eso la transcripción se hace en el servidor.'
      case 'lang':
        return 'Además: el navegador no soporta el idioma del dictado, por eso la transcripción se hace en el servidor.'
      default:
        return null
    }
  }

  const withHint = (msg: string) => {
    const h = nativeHint()
    return h ? `${msg} ${h}` : msg
  }

  async function startVoice() {
    discardRecording()
    setRecording(false)
    setTranscribing(false)
    setVoiceMsg(null)
    setVoiceText('')
    setVoiceInfo(null)
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
        throw Object.assign(new Error('sin MediaRecorder'), { name: 'NotSupportedError' })
      }
      // Procesado del navegador ANTES de grabar: cancelación de eco, supresión
      // de ruido de fondo y control automático de ganancia; mono fijo. Con esto
      // el audio que llega al transcriptor es mucho más limpio y se reconoce
      // mejor el español, incluso en ambientes con ruido.
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      })
      streamRef.current = stream
      const candidates = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4', 'audio/webm', '']
      const mime = candidates.find((m) => !m || MediaRecorder.isTypeSupported(m)) ?? ''
      mimeRef.current = mime
      let mr: MediaRecorder
      try {
        // 128 kbps: más detalle de voz que el tope anterior de 64 kbps
        mr = new MediaRecorder(stream, { mimeType: mime || undefined, audioBitsPerSecond: 128000 })
      } catch {
        mr = new MediaRecorder(stream)
      }
      chunksRef.current = []
      mr.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunksRef.current.push(e.data) }
      mr.onstop = () => { void sendRecording() }
      mr.onerror = () => {
        clearRecordingTimers()
        setRecording(false)
        setTranscribing(false)
        setVoiceMsg('La grabación falló. Toca el micrófono y habla de nuevo.')
      }
      mr.start()
      mediaRef.current = mr
      setRecording(true)
      setRecSecs(0)
      recSecsRef.current = 0
      recTimerRef.current = setInterval(() => {
        recSecsRef.current += 1
        setRecSecs(recSecsRef.current)
      }, 1000)
      recStopRef.current = setTimeout(() => stopRecording(), 30000) // tope de 30 s por grabación
      setupSilenceWatch(stream)
      startNativeSpeech() // R80 · escucha nativa EN VIVO junto a la grabación
      toast.info('Grabando… habla con calma; se transcribe solo cuando termines.')
    } catch (err) {
      const name = (err as { name?: string })?.name ?? ''
      setRecording(false)
      setIframeFlag()
      setVoiceMsg(
        name === 'NotFoundError' || name === 'OverconstrainedError'
          ? 'No se detectó micrófono en este dispositivo.'
          : name === 'NotSupportedError'
            ? 'Este navegador no permite grabar audio.'
            : 'El micrófono está bloqueado para esta app: permite el acceso e inténtalo otra vez.',
      )
    }
  }

  function clearRecordingTimers() {
    if (recTimerRef.current) { clearInterval(recTimerRef.current); recTimerRef.current = null }
    if (recStopRef.current) { clearTimeout(recStopRef.current); recStopRef.current = null }
    teardownVad()
  }

  // ---- VAD ligero (detección de fin de habla): mientras graba, mide el
  // volumen del micrófono; ~2.5 s después de que dejas de hablar corta la
  // grabación y la transcripción arranca AL INSTANTE, sin tocar dos veces ni
  // esperar el tope. Si en 8 s no se detectó ninguna voz, también corta.
  function teardownVad() {
    if (vadRafRef.current) { cancelAnimationFrame(vadRafRef.current); vadRafRef.current = null }
    if (vadNoSpeakRef.current) { clearTimeout(vadNoSpeakRef.current); vadNoSpeakRef.current = null }
    const ctx = vadCtxRef.current
    vadCtxRef.current = null
    if (ctx && ctx.state !== 'closed') void ctx.close().catch(() => { /* igual se libera */ })
  }

  function setupSilenceWatch(stream: MediaStream) {
    try {
      const AC: typeof AudioContext | undefined =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AC) return
      const ctx = new AC()
      void ctx.resume().catch(() => { /* algunos navegadores lo reanudan solos */ })
      vadCtxRef.current = ctx
      const src = ctx.createMediaStreamSource(stream)
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 1024
      src.connect(analyser)
      const buf = new Float32Array(analyser.fftSize)
      let spoke = false
      let silentMs = 0
      let elapsedMs = 0
      let last = performance.now()
      const tick = () => {
        if (!vadCtxRef.current) return // la grabación ya terminó: no seguir
        const now = performance.now()
        const dt = now - last
        last = now
        elapsedMs += dt
        analyser.getFloatTimeDomainData(buf)
        let sum = 0
        for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i]
        const rms = Math.sqrt(sum / buf.length)
        if (rms > 0.02) {
          spoke = true
          silentMs = 0
        } else if (spoke && elapsedMs > 1200) {
          silentMs += dt
          // silencio estable tras haber hablado: cortar y transcribir ya
          if (silentMs >= 2500) { teardownVad(); stopRecording(); return }
        }
        vadRafRef.current = requestAnimationFrame(tick)
      }
      vadRafRef.current = requestAnimationFrame(tick)
      vadNoSpeakRef.current = setTimeout(() => {
        if (!spoke && mediaRef.current) { teardownVad(); stopRecording() }
      }, 8000)
    } catch { /* sin VAD: quedan el botón «Terminar y transcribir» y el tope de 30 s */ }
  }

  async function sendRecording() {
    setRecording(false)
    // R80/R90 · VÍA RÁPIDA — DICTADO NATIVO: espera ADAPTIVA al último
    // resultado final (llega justo después de stop(), al cerrar la escucha)
    // y si la frase trae monto se aplica AL INSTANTE, sin llamar al servidor
    // (de ~5–10 s a menos de 1 s). Se prueban también las ALTERNATIVAS del
    // reconocedor: si la principal no trae monto pero una alternativa sí,
    // gana esa.
    await waitNativeFlush(1200)
    const pickNative = () => {
      const main = srFinalRef.current.trim()
      for (const t of [main, ...srAltsRef.current]) {
        if (t && parseTxText(t, categories as Category[]).amount != null) return t
      }
      return ''
    }
    const fast = pickNative()
    srFlushRef.current = null
    stopNativeSpeech(false)
    if (fast) {
      setTranscribing(false)
      setVoiceMsg(null)
      setVoiceText(fast)
      applyVoice(fast)
      return
    }
    setTranscribing(true)
    const type = mimeRef.current.split(';')[0] || 'audio/webm'
    const blob = new Blob(chunksRef.current, { type })
    chunksRef.current = []
    if (blob.size < 1200) {
      setTranscribing(false)
      setVoiceMsg('No se alcanzó a escuchar nada. Toca el micrófono y habla un poco más fuerte.')
      return
    }
    // El WAV (16 kHz mono) es el formato que el servicio de transcripción lee
    // con mejor calidad; si la conversión falla, se envía el audio original.
    const payload = (await blobToWavDataUrl(blob)) ?? (await blobToAudioDataUrl(blob))
    // 2 intentos: una falla puntual de red no deja al usuario sin voz
    const dur = recSecsRef.current
    let emptyAudio = false
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch('/api/asr', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ audio: payload, durationSec: dur }),
        })
        const json = (await res.json()) as { text?: string; error?: string }
        // Mensajes claros del servidor (p. ej. audio en otro idioma): se muestran
        // de inmediato sin reintentar, porque repetir la llamada no lo arregla.
        if (res.ok && !json.text && json.error) {
          setTranscribing(false)
          // R80 · si el dictado nativo oyó algo (sin monto), es MEJOR que un
          // error seco: se muestra y el usuario completa a mano.
          const lateNative = pickNative()
          if (lateNative) {
            setVoiceMsg(null)
            setVoiceText(lateNative)
            applyVoice(lateNative)
            return
          }
          setVoiceText('')
          setVoiceMsg(withHint(json.error))
          return
        }
        if (res.ok && json.text) {
          setTranscribing(false)
          setVoiceMsg(null)
          // R80 · se queda con la MEJOR frase disponible: la del servidor si
          // trae monto; si no, lo que el dictado nativo llegó a oír.
          const lateNative = pickNative()
          const chosen = parseTxText(json.text, categories as Category[]).amount != null || !lateNative
            ? json.text
            : lateNative
          setVoiceText(chosen)
          applyVoice(chosen)
          // Si habló varios segundos pero se entendió muy poco, lo avisamos
          // (sin borrar lo reconocido: puede completar a mano o repetir)
          const palabras = chosen.trim().split(/\s+/).filter(Boolean).length
          if (dur >= 5 && palabras < 3) {
            setVoiceMsg('Se escuchó muy poco de lo que dijiste. Toca el micrófono y repite con calma.')
          }
          return
        }
        if (res.ok && !json.text) { emptyAudio = true; break } // el servicio no entendió nada: reintentar el mismo audio no ayuda
      } catch { /* reintento abajo */ }
      // 2 intentos con espera corta: la transcripción debe sentirse rápida
      if (attempt < 1) await new Promise((r) => setTimeout(r, 500))
    }
    setTranscribing(false)
    setIframeFlag()
    // R80 · si el servidor no respondió, lo entendido por el dictado nativo
    // (aunque sin monto) es mejor que dejar el formulario vacío.
    const fallbackNative = pickNative()
    setVoiceMsg(
      withHint(
        fallbackNative
          ? 'El servicio de voz no respondió: se usó lo entendido por el dictado del navegador.'
          : emptyAudio
            ? 'No se entendió el audio. Acércate al micrófono, evita el ruido de fondo y habla con calma.'
            : 'No se pudo transcribir ahora mismo. Toca el micrófono y habla de nuevo con calma.',
      ),
    )
    if (fallbackNative) {
      setVoiceText(fallbackNative)
      applyVoice(fallbackNative)
    }
  }

  function stopRecording() {
    clearRecordingTimers()
    stopNativeSpeech(false) // R80 · flush: deja entregar el último resultado final
    const mr = mediaRef.current
    mediaRef.current = null
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    if (mr && mr.state !== 'inactive') {
      setRecording(false)
      setTranscribing(true)
      try { mr.stop() } catch {
        setTranscribing(false)
        setVoiceMsg('No se pudo procesar la grabación. Toca el micrófono y vuelve a intentarlo.')
      }
    } else {
      setRecording(false)
    }
  }

  /** Suelta micrófono y grabación SIN transcribir (al cerrar/guardar el diálogo) */
  function discardRecording() {
    clearRecordingTimers()
    stopNativeSpeech(true) // R80 · corta el dictado nativo sin entregar nada
    const mr = mediaRef.current
    mediaRef.current = null
    if (mr) {
      mr.onstop = null
      mr.ondataavailable = null
      try { mr.stop() } catch { /* ya detenido */ }
    }
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    chunksRef.current = []
    setRecording(false)
    setTranscribing(false)
  }

  /** Suelta el micrófono SIN transcribir (al cerrar o guardar el diálogo) */
  function stopVoice() {
    discardRecording()
    setRecording(false)
  }

  // Libera el micrófono al desmontar el diálogo
  useEffect(() => () => { discardRecording() }, [])

  // Segundero visible mientras transcribe: ver que avanza da confianza
  useEffect(() => {
    if (!transcribing) return
    setTranscribeSecs(0)
    const id = setInterval(() => setTranscribeSecs((s) => s + 1), 1000)
    return () => clearInterval(id)
  }, [transcribing])

  async function onPickPhoto(file: File | undefined) {
    if (!file) return
    try {
      const dataUrl = await compressImage(file)
      setPhoto(dataUrl)
      setPhotoDirty(true)
      toast.success(`Comprobante optimizado a ${fmtBytes(dataUrlBytes(dataUrl))} (WebP)`)
    } catch {
      toast.error('No se pudo procesar la imagen')
    }
  }

  async function handleSave() {
    stopVoice()
    if (amountNum <= 0) { toast.error('Ingresa un monto mayor a cero'); return }
    if (!accountId) { toast.error('Selecciona una cuenta'); return }
    if (kind === 'transfer' && !toAccountId) { toast.error('Selecciona la cuenta destino'); return }
    if (currency !== base && factorNum <= 0) { toast.error('La tasa de cambio debe ser mayor a cero'); return }
    setSaving(true)
    try {
      const payload: Record<string, unknown> = {
        kind,
        amount: amountNum,
        currency,
        factor: currency === base ? 1 : factorNum,
        amountBase: currency === base ? amountNum : amountNum * factorNum,
        accountId,
        toAccountId: kind === 'transfer' ? toAccountId : null,
        toAmount: kind === 'transfer' ? toAmount : null,
        toCurrency: kind === 'transfer' ? toCur : null,
        categoryId: kind === 'transfer' ? null : categoryId,
        tagIds: kind === 'transfer' ? '' : selectedTags.join(','),
        paymentMethod: kind === 'transfer' ? '' : paymentMethod,
        place: kind === 'transfer' ? '' : (placeVal?.place ?? ''),
        lat: kind === 'transfer' ? null : (placeVal?.lat ?? null),
        lng: kind === 'transfer' ? null : (placeVal?.lng ?? null),
        date,
        note,
        merchant: concept,
        source: voiceInfo ? 'voz' : 'manual',
      }
      const editing = txDialog.editingId ? data?.transactions.find((t) => t.id === txDialog.editingId) : null
      if (editing) {
        if (photoDirty) payload.photo = photo // null para quitar
        else delete payload.photo
        payload.id = editing.id
        await update('transactions', payload)
        toast.success('Movimiento actualizado')
      } else {
        if (photo) payload.photo = photo
        await create('transactions', payload)
        toast.success(kind === 'transfer' ? 'Transferencia registrada' : kind === 'income' ? 'Ingreso registrado' : 'Gasto registrado')
      }
      closeTx()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo guardar')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!txDialog.editingId) return
    stopVoice()
    try {
      await remove('transactions', txDialog.editingId)
      toast.success('Movimiento eliminado')
      setConfirmDelete(false)
      closeTx()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo eliminar')
    }
  }

  if (!txDialog.open) return null
  const editing = txDialog.editingId ? data?.transactions.find((t) => t.id === txDialog.editingId) ?? null : null

  return (
    <Dialog open={txDialog.open} onOpenChange={(o) => { if (!o) { stopVoice(); closeTx() } }}>
      <DialogContent
        className="max-h-[94dvh] overflow-y-auto scrollbar-thin sm:max-w-md p-0 gap-0"
        // Mientras graba, la ventana NO se cierra sola: un toque fuera,
        // el aviso de permiso del micrófono o un cambio de foco no interrumpen.
        onPointerDownOutside={(e) => { if (recording) e.preventDefault() }}
        onFocusOutside={(e) => { if (recording) e.preventDefault() }}
        onEscapeKeyDown={(e) => { if (recording) { e.preventDefault(); stopRecording() } }}
      >
        <DialogHeader className="px-5 pt-5 pb-3">
          <DialogTitle>{editing ? 'Editar movimiento' : 'Nuevo movimiento'}</DialogTitle>
          <DialogDescription>Registra en segundos: monto, cuenta y categoría se completan solos cuando puedes.</DialogDescription>
        </DialogHeader>

        <div className="px-5 pb-2">
          {/* Tipo */}
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1">
            {([['expense', 'Gasto'], ['income', 'Ingreso'], ['transfer', 'Transferencia']] as [Kind, string][]).map(([k, label]) => (
              <button
                key={k}
                className={cn('rounded-lg py-2 text-sm font-medium transition-colors', kind === k ? 'bg-card shadow-sm' : 'text-muted-foreground hover:text-foreground')}
                onClick={() => {
                  setKind(k)
                  // al cambiar de tipo, suelta la categoría que no corresponde
                  const cur = categories.find((c) => c.id === categoryId)
                  if (k === 'transfer' || (cur && cur.kind !== (k === 'income' ? 'income' : 'expense'))) {
                    setCategoryId(null); setCatTouched(false); setCatOpen(true)
                  }
                }}
              >
                {k === 'transfer' && <ArrowRightLeft className="mr-1 inline h-4 w-4" />}
                {label}
              </button>
            ))}
          </div>

          {/* Monto + moneda + voz
              R152 · LA MONEDA VIVE EN EL SIGNO, no en una barra (pedido del
              usuario): a la derecha del monto — donde estaba la calculadora —
              va el SIGNO de la moneda elegida (S/ para soles) como botón; al
              pulsarlo se despliega la lista de las demás monedas. El signo
              también desaparece del lado izquierdo del monto: UN solo signo,
              el del botón. La calculadora sale del formulario: ahora vive en
              la barra superior, junto a la campana de notificaciones (ver
              app-shell.tsx). FUERA la barra «Escoge tu moneda»: la moneda ya
              se recuerda (persistente) y no se pide nunca más. */}
          <div className="mt-3 flex items-start gap-2">
            <div className="flex-1">
              <div className="flex items-center gap-1.5 rounded-xl border px-3 py-2 focus-within:ring-2 focus-within:ring-ring">
                <input
                  ref={amountRef}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ''))}
                  inputMode="decimal"
                  placeholder="0.00"
                  aria-label="Monto"
                  className="w-full bg-transparent text-2xl font-bold outline-none tabular"
                />
                {/* R152 · SIGNO DE LA MONEDA como botón (sustituye a la
                    calculadora en la barra del monto): muestra el signo de la
                    moneda elegida (S/, $, €…) y al pulsarlo se despliegan las
                    demás monedas. Al elegir una, SE QUEDA para todos los
                    registros futuros (localStorage + nube). */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      aria-label={`Moneda: ${currency}. Toca para cambiarla`}
                      title={`Moneda: ${currency} — toca para cambiarla`}
                      className="shrink-0 rounded-md px-1 py-1 text-lg font-semibold text-muted-foreground transition-colors hover:text-foreground"
                    >
                      {symbolOf(currency, rates)}
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="max-h-72 overflow-y-auto">
                    {currencies.map((c) => (
                      <DropdownMenuItem
                        key={c}
                        onClick={() => { setCurrency(c); setFactorEdited(false); setFactor(String(factorOf(c))); rememberCurrency(c) }}
                        className={cn(c === currency && 'bg-muted font-semibold text-foreground')}
                      >
                        <span className="w-6 shrink-0 font-semibold">{symbolOf(c, rates)}</span>
                        <span>{c}</span>
                        {c === currency && <span className="ml-auto text-xs text-primary">elegida</span>}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
            {/* R151 · MICRÓFONO + AYUDA «?» apilados a la derecha del monto
                (igual en móvil y en PC): el círculo con el signo de
                interrogación va JUSTO DEBAJO del micrófono y la guía
                («¿Cómo hablar para que te entienda mejor?») sale RECÍEN al
                pulsarlo — ya no como texto siempre visible (pedido del
                usuario). Vale para gasto, ingreso, transferencia y por voz:
                es el mismo diálogo. */}
            <div className="mt-1 flex shrink-0 flex-col items-center gap-1.5">
              <button
                onClick={recording ? stopRecording : transcribing ? undefined : () => void startVoice()}
                aria-label={recording ? 'Terminar grabación y transcribir' : 'Grabar por voz'}
                disabled={transcribing}
                className={cn(
                  'flex h-12 w-12 items-center justify-center rounded-full text-white shadow-md transition-colors disabled:opacity-70',
                  recording ? 'bg-red-500 animate-pulse' : 'bg-[#1565C0] hover:bg-[#0D47A1]',
                )}
              >
                {transcribing ? <Loader2 className="h-5 w-5 animate-spin" /> : recording ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
              </button>
              <button
                type="button"
                onClick={() => setVoiceTipsOpen((v) => !v)}
                aria-label="Cómo hablar para que te entienda mejor"
                aria-expanded={voiceTipsOpen}
                title="Cómo hablar para que te entienda mejor"
                className={cn(
                  'flex h-7 w-7 items-center justify-center rounded-full border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground',
                  voiceTipsOpen && 'border-primary/50 text-primary',
                )}
              >
                <HelpCircle className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Estado de la voz: grabación, transcripción o aviso para volver a hablar */}
          {(recording || transcribing || voiceMsg) && (
            <div className="mt-2 rounded-lg bg-muted p-2.5 text-sm">
              {transcribing ? (
                <div className="flex items-center gap-2">
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" />
                  <p className="text-muted-foreground">
                    Transcribiendo el audio… <span className="tabular-nums">{transcribeSecs}s</span>
                    {transcribeSecs >= 6 && ' (audio largo: casi listo)'}
                  </p>
                </div>
              ) : recording ? (
                <div className="flex items-center gap-2">
                  <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden>
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" />
                    <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-500" />
                  </span>
                  <p className="text-muted-foreground">Grabando… <span className="tabular-nums">{recSecs}s</span> · se corta y transcribe sola al terminar de hablar</p>
                  <Button size="sm" className="ml-auto h-7 shrink-0 gap-1 px-2 text-xs" onClick={stopRecording}>
                    <Square className="h-3 w-3" /> Terminar y transcribir
                  </Button>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-amber-700 dark:text-amber-400">{voiceMsg}</p>
                  <div className="flex flex-wrap gap-1.5">
                    <Button size="sm" className="h-8 gap-1.5" onClick={() => void startVoice()}>
                      <Mic className="h-3.5 w-3.5" /> Intentar de nuevo
                    </Button>
                    {inIframe && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 gap-1.5"
                        onClick={() => { try { window.open(window.location.href, '_blank') } catch { /* bloqueado */ } }}
                      >
                        <ExternalLink className="h-3.5 w-3.5" /> Abrir en una pestaña nueva
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
          {voiceText && !transcribing && (
            <p className="mt-1.5 text-xs italic text-muted-foreground">{recording ? 'Escuchando: ' : 'Escuchado: '}«{voiceText}»</p>
          )}
          {voiceInfo && voiceInfo.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              <Check className="h-3.5 w-3.5 text-green-600" />
              Detectado: {voiceInfo.join(' · ')}
            </div>
          )}

          {/* Guía de voz (R151): SOLO se abre con el botón «?» que está debajo
              del micrófono — sin texto ni título siempre visible */}
          {voiceTipsOpen && (
            <div className="mt-2 space-y-2 rounded-lg border bg-muted/50 p-2.5 text-xs text-muted-foreground">
              <p>
                <span className="font-semibold text-foreground">Fórmula:</span> «Gasté <span className="font-semibold text-foreground">[monto] soles</span> en <span className="font-semibold text-foreground">[qué]</span>, pagado con <span className="font-semibold text-foreground">[cuenta]</span>».
                Di el monto SIEMPRE con la palabra «soles» y nombra la cuenta tal como la tienes guardada (cuenta BCP, yape, plin, efectivo).
              </p>
              <div className="space-y-1">
                <p className="flex items-start gap-1.5"><Volume2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" /> «Gasté veinte soles en taxi, pagado con yape»</p>
                <p className="flex items-start gap-1.5"><Volume2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" /> «Pagué cuarenta y dos soles con cincuenta en el mercado con mi cuenta BCP»</p>
                <p className="flex items-start gap-1.5"><Volume2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" /> «Ingresó cien soles de plata coloidal por Interbank» (R154: también «recibí», «cobré», «me pagaron», «entró plata» de tus negocios)</p>
                <p className="flex items-start gap-1.5"><Volume2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" /> «Se transfirió quinientos de efectivo a yape» (R154: también «he transferido de bcp a interbank», «pasé de ahorros a efectivo», «moví de tal a tal»)</p>
              </div>
              <p>Habla en una sola frase corta y seguida, cerca del micrófono y sin ruido de fondo. Si hay centavos, di «con cincuenta» después del monto.</p>
            </div>
          )}

          {/* Tasa de cambio editable (multidivisa real) */}
          {currency !== base && (
            <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 dark:border-amber-900 dark:bg-amber-950/40">
              <div className="flex items-center justify-between gap-2">
                <label className="text-sm font-medium">Tasa de cambio</label>
                <div className="flex items-center gap-1.5">
                  <span className="text-sm text-muted-foreground">1 {currency} =</span>
                  <Input
                    value={factor}
                    onChange={(e) => { setFactor(e.target.value.replace(/[^\d.,]/g, '')); setFactorEdited(true) }}
                    inputMode="decimal"
                    className="h-8 w-24 text-right tabular"
                    aria-label="Tasa de cambio editable"
                  />
                  <span className="text-sm text-muted-foreground">{base}</span>
                </div>
              </div>
              <div className="mt-1 flex items-center justify-between">
                <p className="text-xs text-muted-foreground">Conversión real: equivale a <Money amount={amountBase} currency={base} className="font-semibold text-foreground" /></p>
                <button className="text-xs font-medium text-primary underline-offset-2 hover:underline" onClick={() => { setFactor(String(factorOf(currency))); setFactorEdited(false) }}>
                  Usar tasa actual
                </button>
              </div>
            </div>
          )}

          {/* R151 · La casilla «Beneficiario o comercio» se QUITÓ (pedido del
              usuario). El concepto solo llega por VOZ (parseTxText) y queda
              guardado en el movimiento. La sugerencia automática de categoría
              sigue avisando aquí cuando corresponde. */}
          {kind !== 'transfer' && !catTouched && categoryId && (
            <p className="mt-2.5 text-xs text-green-700 dark:text-green-400">
              {ruleApplied
                ? <>Regla automática aplicada: {categories.find((c) => c.id === categoryId)?.name} (<span className="font-semibold">«{ruleApplied}»</span>)</>
                : <>Categoría sugerida automáticamente: {categories.find((c) => c.id === categoryId)?.name}</>}
            </p>
          )}

          {/* SECCIÓN Categoría: cuadrícula compacta; al escoger una categoría con
              subcategorías se abre la VENTANA FLOTANTE al lado (R119) y al
              elegir subcategoría se pliega sola (breadcrumb) */}
          {kind !== 'transfer' && (
            <div ref={gridWrapRef} className="relative">
              <SectionTitle>Categoría</SectionTitle>
              {/* Plegada: muestra la selección con opción «Cambiar» */}
              {(!catOpen && categoryId) && (
                <button
                  type="button"
                  onClick={() => setCatOpen(true)}
                  className="mt-1 flex w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors hover:bg-muted"
                  aria-label="Cambiar la categoría seleccionada"
                  title="Toca para cambiar la categoría"
                >
                  <CategoryIcon category={selectedCat ?? selectedParent} size={30} />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">
                    {selectedParent?.name}
                    {selectedCat && selectedCat.parentId ? ` › ${selectedCat.name}` : ''}
                  </span>
                  <span className="shrink-0 text-xs font-semibold text-primary">Cambiar</span>
                </button>
              )}
              {/* Abierta: cuadrícula + subcategorías */}
              {(catOpen || !categoryId) && (
                <>
                  {/* FRECUENTES: las categorías que más usas, listas en unas 3 líneas
                      de chips para elegir con un toque sin buscar en la rejilla */}
                  {mostUsed.length >= 2 && (
                    <div className="mb-2">
                      <p className="mb-1 flex items-center gap-1 text-[0.6875rem] font-bold uppercase tracking-wider text-muted-foreground">
                        <Flame className="h-3 w-3 text-amber-500" /> Frecuentes
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {mostUsed.map((c) => {
                          const on = categoryId === c.id || selectedParent?.id === c.id
                          return (
                            <button
                              key={c.id}
                              onClick={(e) => elegirCategoria(c, e.currentTarget)}
                              data-cat-btn={c.id}
                              aria-pressed={on}
                              className={cn('flex items-center gap-1 rounded-full px-2.5 py-1 text-xs transition-colors', on ? 'bg-primary/15 font-semibold text-foreground ring-1 ring-primary/60' : 'bg-muted text-muted-foreground hover:text-foreground')}
                            >
                              <CategoryIcon category={c} size={16} /> {c.name}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )}
                  <div className="grid grid-cols-5 gap-y-1.5 sm:grid-cols-6">
                    {orderedCats.map((c) => {
                      const on = categoryId === c.id || selectedParent?.id === c.id
                      return (
                        <button
                          key={c.id}
                          onClick={(e) => elegirCategoria(c, e.currentTarget)}
                          data-cat-btn={c.id}
                          className="flex flex-col items-center gap-0.5"
                          aria-label={`Categoría ${c.name}${rank.get(c.id) !== undefined ? ' (más usada)' : ''}`}
                          aria-pressed={on}
                        >
                          <span className={cn('transition-transform', on ? 'scale-105' : 'hover:scale-105')}>
                            <CategoryIcon category={c} size={38} className={cn(on && 'ring-2 ring-foreground ring-offset-1 ring-offset-card dark:ring-offset-card')} />
                          </span>
                          <span className={cn('w-full truncate text-center text-[0.625rem] leading-tight', on ? 'font-semibold text-foreground' : 'text-muted-foreground')}>
                            {c.name}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                  {/* R119 · VENTANA FLOTANTE de subcategorías (reemplaza la fila
                      de abajo): nace al lado de la categoría elegida — derecha
                      si está en la mitad izquierda, izquierda si está en la
                      mitad derecha — con borde y SOMBRA marcada.
                      R122 · fichas GRANDES: cada subcategoría se ve igual que
                      las fichas de la cuadrícula de categorías (icono del
                      mismo porte, 38 px, y el nombre DEBAJO del icono) */}
                  {subPop && selectedParent?.id === subPop.catId && subCats.length > 0 && (
                    <div
                      ref={subPanelRef}
                      data-sub-panel
                      role="menu"
                      aria-label={`Subcategorías de ${selectedParent.name}`}
                      className="absolute z-30 w-max min-w-[12rem] max-w-[13.5rem] sm:max-w-[16rem] rounded-xl border border-border bg-card p-2.5 shadow-[0_18px_45px_-12px_rgba(0,0,0,0.5),0_6px_16px_-6px_rgba(0,0,0,0.32)]"
                      style={{ top: 0, left: 0 }}
                    >
                      <p className="mb-2 px-0.5 text-[0.625rem] font-bold uppercase tracking-wider text-muted-foreground">
                        Subcategorías · {selectedParent.name}
                      </p>
                      <div className="grid grid-cols-3 gap-x-1 gap-y-1.5">
                        <button
                          onClick={() => { setCategoryId(selectedParent!.id); setCatTouched(true); setCatOpen(false); setSubPop(null) }}
                          className="flex flex-col items-center gap-0.5"
                          aria-pressed={categoryId === selectedParent!.id}
                          aria-label={`${selectedParent!.name} (general)`}
                        >
                          <span className={cn('transition-transform', categoryId === selectedParent!.id ? 'scale-105' : 'hover:scale-105')}>
                            <CategoryIcon category={selectedParent!} size={38} className={cn(categoryId === selectedParent!.id && 'ring-2 ring-foreground ring-offset-1 ring-offset-card dark:ring-offset-card')} />
                          </span>
                          <span className={cn('w-full truncate text-center text-[0.625rem] leading-tight', categoryId === selectedParent!.id ? 'font-semibold text-foreground' : 'text-muted-foreground')}>
                            {selectedParent!.name}
                          </span>
                        </button>
                        {subCats.map((c) => {
                          const on = categoryId === c.id
                          return (
                            <button
                              key={c.id}
                              onClick={() => { setCategoryId(c.id); setCatTouched(true); setCatOpen(false); setSubPop(null) }}
                              className="flex flex-col items-center gap-0.5"
                              aria-pressed={on}
                              aria-label={`Subcategoría ${c.name}`}
                            >
                              <span className={cn('transition-transform', on ? 'scale-105' : 'hover:scale-105')}>
                                <CategoryIcon category={c} size={38} className={cn(on && 'ring-2 ring-foreground ring-offset-1 ring-offset-card dark:ring-offset-card')} />
                              </span>
                              <span className={cn('w-full truncate text-center text-[0.625rem] leading-tight', on ? 'font-semibold text-foreground' : 'text-muted-foreground')}>
                                {c.name}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )}
                  <div className="mt-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => { closeTx(); setView('categories'); toast.info('Crea o edita categorías aquí; luego vuelve a registrar tu movimiento') }}
                      className="flex shrink-0 items-center gap-1 rounded-full border border-dashed px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                      aria-label="Crear o editar categorías"
                      title="Crear o editar categorías"
                    >
                      <SettingsIcon className="h-3 w-3" /> Crear / editar categorías
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {/* SECCIÓN Cuenta: chips compactos ENVUELTOS en varias líneas —
              TODAS las cuentas se ven, aunque sean muchas; nada queda escondido
              por la derecha ni se sale de la pantalla */}
          <div>
            <SectionTitle>{kind === 'transfer' ? 'Cuenta de origen' : 'Cuenta'}</SectionTitle>
            <div className="flex flex-wrap gap-1.5">
              {accounts.map((a) => (
                <button
                  key={a.id}
                  onClick={() => setAccountId(a.id)}
                  className={cn('flex shrink-0 items-center gap-1 rounded-full border px-2 py-1 text-xs transition-colors', accountId === a.id ? 'border-primary bg-primary/10 font-semibold' : 'border-border hover:bg-muted')}
                >
                  <CategoryIcon category={{ id: a.id, name: a.name, kind: 'expense', icon: a.icon, color: a.color, parentId: null }} size={16} />
                  {a.name}
                </button>
              ))}
            </div>
            {kind === 'transfer' && (
              <>
                <p className="mb-1.5 mt-2.5 text-xs font-semibold text-muted-foreground">Hacia</p>
                <div className="flex flex-wrap gap-1.5">
                  {accounts.filter((a) => a.id !== accountId).map((a) => (
                    <button
                      key={a.id}
                      onClick={() => setToAccountId(a.id)}
                      className={cn('flex shrink-0 items-center gap-1 rounded-full border px-2 py-1 text-xs transition-colors', toAccountId === a.id ? 'border-primary bg-primary/10 font-semibold' : 'border-border hover:bg-muted')}
                    >
                      <CategoryIcon category={{ id: a.id, name: a.name, kind: 'expense', icon: a.icon, color: a.color, parentId: null }} size={16} />
                      {a.name}
                    </button>
                  ))}
                </div>
                {toAcc && toCur !== currency && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Llegarán aprox. <Money amount={toAmount ?? 0} currency={toCur} className="font-semibold text-foreground" /> {toCur} (tasa actual del sistema)
                  </p>
                )}
              </>
            )}
          </div>

          {/* SECCIÓN plegable: agrupa pago, etiquetas, fecha, foto, lugar y nota para que el formulario quede compacto */}
          <button
            type="button"
            onClick={() => setShowMore((v) => !v)}
            aria-expanded={showMore}
            className="mt-3.5 flex w-full items-center gap-2 rounded-xl border border-dashed px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <SlidersHorizontal className="h-4 w-4 shrink-0" />
            <span className="shrink-0 font-medium">Más detalles</span>
            {extrasSummary && <span className="min-w-0 flex-1 truncate text-left text-xs">{extrasSummary}</span>}
            <ChevronDown className={cn('ml-auto h-4 w-4 shrink-0 transition-transform', showMore && 'rotate-180')} />
          </button>
          {showMore && (
            <div className="mt-2 space-y-3 rounded-xl border p-3">
              {kind !== 'transfer' && (
                <div>
                  <p className="mb-1 text-xs font-semibold text-muted-foreground">Tipo de pago</p>
                  <div className="flex flex-wrap gap-1.5">
                    {PAYMENT_METHODS.map((pm) => (
                      <button
                        key={pm.key}
                        onClick={() => setPaymentMethod(paymentMethod === pm.key ? '' : pm.key)}
                        className={cn('rounded-full border px-2 py-1 text-xs transition-colors', paymentMethod === pm.key ? 'border-primary bg-primary/10 font-semibold' : 'border-border text-foreground/80 hover:bg-muted')}
                        aria-pressed={paymentMethod === pm.key}
                      >
                        {pm.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {kind !== 'transfer' && (data?.tags ?? []).length > 0 && (
                <div>
                  <p className="mb-1 text-xs font-semibold text-muted-foreground">Etiquetas</p>
                  <div className="flex flex-wrap gap-1.5">
                    {data!.tags.map((t) => {
                      const on = selectedTags.includes(t.id)
                      return (
                        <button
                          key={t.id}
                          onClick={() => setSelectedTags((prev) => (on ? prev.filter((x) => x !== t.id) : [...prev, t.id]))}
                          className={cn('flex items-center gap-1.5 rounded-full border px-2 py-1 text-xs transition-colors', on ? 'border-transparent font-semibold text-white' : 'border-border text-foreground/80 hover:bg-muted')}
                          style={on ? { background: t.color } : undefined}
                          aria-pressed={on}
                        >
                          <span className="h-2 w-2 rounded-full" style={{ background: on ? 'rgba(255,255,255,.85)' : t.color }} />
                          {t.name}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-[1fr_auto] items-end gap-2">
                <div>
                  <p className="mb-1 text-xs font-semibold text-muted-foreground">Fecha</p>
                  <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="h-9" />
                </div>
                <div className="flex items-center gap-1.5 pb-0.5">
                  <label className="flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs hover:bg-muted">
                    <Camera className="h-3.5 w-3.5" /> Foto
                    <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => onPickPhoto(e.target.files?.[0])} aria-label="Adjuntar comprobante fotográfico" />
                  </label>
                  {editing?.hasPhoto && !photo && (
                    <button onClick={() => openPhoto(editing.id, editing.merchant || 'Comprobante')} className="flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs hover:bg-muted" title="Ver comprobante actual">
                      <ImageIcon className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
              {photo && (
                <div className="flex items-center gap-2 rounded-lg border p-2">
                  <img src={photo} alt="Comprobante" className="h-12 w-12 rounded-md object-cover" loading="lazy" />
                  <div className="text-xs text-muted-foreground">Optimizado: {fmtBytes(dataUrlBytes(photo))} · WebP</div>
                  <button onClick={() => { setPhoto(null); setPhotoDirty(true) }} className="ml-auto rounded-full p-1.5 hover:bg-muted" aria-label="Quitar comprobante">
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              {kind !== 'transfer' && (
                <div>
                  <p className="mb-1 text-xs font-semibold text-muted-foreground">Lugar</p>
                  {placeVal ? (
                    <div className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm">
                      <MapPin className="h-4 w-4 shrink-0 text-primary" />
                      <span className="min-w-0 flex-1 truncate">{placeVal.place}</span>
                      <button onClick={() => setPlaceOpen(true)} className="shrink-0 text-xs font-medium text-primary hover:underline">Editar</button>
                      <button onClick={() => setPlaceVal(null)} className="rounded-full p-1 hover:bg-muted" aria-label="Quitar lugar">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setPlaceOpen(true)}
                      className="flex w-full items-center gap-2 rounded-lg border border-dashed px-3 py-2 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    >
                      <MapPin className="h-3.5 w-3.5" /> Añadir lugar (búsqueda, GPS o mapa)
                    </button>
                  )}
                </div>
              )}

              <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Nota (opcional)" rows={2} className="min-h-0 resize-none text-sm" />
            </div>
          )}
        </div>

        <DialogFooter className="px-5 pb-5 pt-1">
          {editing && (
            <Button variant="destructive" onClick={() => setConfirmDelete(true)} className="mr-auto gap-1.5">
              <Trash2 className="h-4 w-4" /> Eliminar
            </Button>
          )}
          <Button variant="outline" onClick={() => { stopVoice(); closeTx() }}>Cancelar</Button>
          <Button onClick={handleSave} disabled={saving} className="min-w-28 bg-primary text-primary-foreground hover:bg-primary/90">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Repeat className="hidden" />}
            {saving ? 'Guardando…' : editing ? 'Guardar cambios' : 'Registrar'}
          </Button>
        </DialogFooter>
      </DialogContent>

      <PlacePickerDialog
        open={placeOpen}
        onOpenChange={setPlaceOpen}
        value={placeVal}
        recentPlaces={[...new Set((data?.transactions ?? []).map((t) => t.place).filter((p): p is string => !!p && p.trim() !== ''))].slice(0, 10)}
        onSave={(v) => setPlaceVal(v)}
      />

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar este movimiento?</AlertDialogTitle>
            <AlertDialogDescription>Los balances se recalcularán automáticamente. Esta acción no se puede deshacer.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-white hover:bg-destructive/90">Eliminar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  )
}

// Renderiza el título con formato de monto (uso interno)
export function txTitle(t: Transaction, rates: Rate[]): string {
  return formatMoney(t.amount, t.currency, rates)
}
