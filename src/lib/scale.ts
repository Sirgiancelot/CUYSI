// ============================================================
// Escala y compactación global de la app, SEPARADA POR VISTA:
//   - «Vista PC»   → pantallas anchas (computadora, laptop).
//   - «Vista móvil» → pantallas angostas (celular, ventana angosta).
// Cada vista guarda SU PROPIA escala (75 %–150 %) y la app aplica
// automáticamente la que corresponde al ancho actual de la pantalla.
//
// CÓMO SE APLICA (importante: esto ANTES usaba CSS «zoom» sobre <body>,
// que no funciona en Firefox antiguo ni en Safari de iPhone — por eso
// el usuario veía que «no pasaba nada»). Ahora se escala la RAÍZ:
//   html { font-size: 80% … 150% }
// TODO el diseño Tailwind está en rem (text-sm, p-4, h-12, gap-2…),
// así que agrandar la raíz agranda TODA la interfaz — texto, botones,
// tarjetas, menús, diálogos y formularios — igual en TODOS los
// navegadores, sin excepciones. Las medidas relativas al viewport
// (max-h de diálogos, pantallas) NO escalan: ninguna ventana se sale
// de la pantalla aunque la escala sea grande.
// - Un solo ajuste por vista, niveles predefinidos + barra deslizante.
// - Se guarda solo en el dispositivo (localStorage).
// ============================================================

const KEY = 'mw-ui-scale-v2'
const LEGACY_KEY = 'mw-ui-scale' // ajuste antiguo de un solo valor

/** Corte responsive: el menú lateral aparece en «lg» (1024 px); por debajo
 * de eso la app usa su disposición de móvil (barra, FAB, tarjetas apiladas). */
const MOBILE_QUERY = '(max-width: 1023px)'

/** R66 · Dentro de un panel de edición (vista previa encajada) el panel
 * ancho (≥ 500 px) cuenta como «Vista PC» y el angosto, forma de celular,
 * como «Vista móvil». En ventanas reales NO cambia nada (corte de siempre). */
export const PREVIEW_PC_MIN = 500

/** ¿Vive la app dentro de un panel encajado (iframe de la vista previa)? */
export function inEmbeddedPanel(): boolean {
  if (typeof window === 'undefined') return false
  return window.self !== window.top
}

export type UiMode = 'pc' | 'mobile'

export interface UiScaleState {
  pc: number
  mobile: number
}

export const SCALE_MIN = 75
export const SCALE_MAX = 150
export const SCALE_STEP = 5

/** Niveles predefinidos del recuadro de ajustes */
export const SCALE_PRESETS: { value: number; label: string; desc: string }[] = [
  { value: 80, label: 'Muy compacto', desc: 'Cabe más información en pantalla' },
  { value: 90, label: 'Compacto', desc: 'Un poco más denso' },
  { value: 100, label: 'Normal', desc: 'Tamaño por defecto' },
  { value: 115, label: 'Grande', desc: 'Más cómodo de leer' },
  { value: 130, label: 'Muy grande', desc: 'Letra grande y clara' },
]

export function clampScale(v: number): number {
  if (!Number.isFinite(v)) return 100
  return Math.min(SCALE_MAX, Math.max(SCALE_MIN, Math.round(v / SCALE_STEP) * SCALE_STEP))
}

/** Vista activa según el ancho actual de la pantalla (y del panel, si la app
 * vive dentro de la vista previa del modo de edición — R66) */
export function currentUiMode(): UiMode {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'pc'
  if (inEmbeddedPanel()) return window.innerWidth >= PREVIEW_PC_MIN ? 'pc' : 'mobile'
  return window.matchMedia(MOBILE_QUERY).matches ? 'mobile' : 'pc'
}

export const UI_MODE_LABEL: Record<UiMode, string> = {
  pc: 'Vista PC',
  mobile: 'Vista móvil',
}

/** Lee los dos perfiles guardados; migra el ajuste antiguo de un solo valor */
export function readUiState(): UiScaleState {
  const fallback: UiScaleState = { pc: 100, mobile: 100 }
  if (typeof window === 'undefined') return fallback
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const p = JSON.parse(raw) as Partial<UiScaleState>
      return {
        pc: clampScale(Number(p.pc) || 100),
        mobile: clampScale(Number(p.mobile) || 100),
      }
    }
    // migración: el valor único antiguo pasa a las dos vistas
    const legacy = Number(localStorage.getItem(LEGACY_KEY))
    if (legacy >= SCALE_MIN && legacy <= SCALE_MAX) {
      const v = clampScale(legacy)
      return { pc: v, mobile: v }
    }
  } catch { /* modo privado o dato corrupto */ }
  return fallback
}

function persist(state: UiScaleState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
    try { localStorage.removeItem(LEGACY_KEY) } catch { /* nada que limpiar */ }
  } catch { /* modo privado */ }
}

/**
 * Aplica la escala de la vista indicada (o de la vista activa si no se indica)
 * cambiando el tamaño de la RAÍZ (html font-size). Escala en TODOS los
 * navegadores porque todo el diseño está en rem.
 */
export function applyUiScale(mode?: UiMode) {
  if (typeof document === 'undefined') return
  const m = mode ?? currentUiMode()
  const state = readUiState()
  const zoom = clampScale(m === 'mobile' ? state.mobile : state.pc) / 100
  // La raíz manda sobre el rem: 80 % → 12.8 px, 130 % → 20.8 px de base.
  // Al volver a 100 % se limpia el estilo para dejar el valor del navegador.
  document.documentElement.style.fontSize = zoom === 1 ? '' : `${zoom * 100}%`
  // Limpieza del mecanismo antiguo (CSS zoom sobre body), por si quedó de una
  // versión anterior: ya no se usa y mezclado con la escala por rem duplicaría.
  ;(document.body.style as CSSStyleDeclaration & { zoom?: string }).zoom = ''
}

/** Guarda la escala de UNA vista y la aplica si es la vista activa */
export function saveUiScale(mode: UiMode, v: number) {
  const state = readUiState()
  if (mode === 'mobile') state.mobile = clampScale(v)
  else state.pc = clampScale(v)
  persist(state)
  // SIEMPRE re-aplica la vista activa: garantiza respuesta visual inmediata
  // aunque la vista activa sea la otra (no se duplica, es idempotente).
  applyUiScale()
  // R77 · Avisa a los tableros cuyo NÚMERO de columnas depende de la escala
  // (p. ej. las filas balanceadas de Tarjetas visuales) para re-empaquetarse.
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('mw-scale-changed'))
}

/**
 * Sigue los cambios de vista (p. ej. al girar el celular o al cambiar el
 * tamaño de la ventana): re-aplica la escala que toque y avisa por callback.
 * Devuelve la función para dejar de escuchar.
 */
export function watchUiMode(onChange?: (mode: UiMode) => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {}
  const mq = window.matchMedia(MOBILE_QUERY)
  const handler = () => {
    applyUiScale()
    onChange?.(currentUiMode())
  }
  mq.addEventListener?.('change', handler)
  // R66: dentro del panel de edición el corte matchMedia no se entera de los
  // cambios de ancho del panel (800 → 390 no cruza 1023); ahí se escucha
  // «resize» para re-aplicar la escala que corresponda.
  if (inEmbeddedPanel()) window.addEventListener('resize', handler)
  return () => {
    mq.removeEventListener?.('change', handler)
    if (typeof window !== 'undefined') window.removeEventListener('resize', handler)
  }
}
