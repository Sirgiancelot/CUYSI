// Genera src/lib/icons.tsx con EXACTAMENTE 200 iconos verificados contra
// lucide-react 0.525. Conserva las 83 claves antiguas (compatibilidad con
// categorías/cuentas existentes) y agrega 117 nuevos, cada uno con su
// DOMINIO para el auto-filtrado por categoría padre.
import { readFileSync, writeFileSync } from 'fs'

const ALL = new Set(
  readFileSync('/tmp/lucide-all.txt', 'utf8').split('\n').map((s) => s.trim()).filter(Boolean),
)

type Def = [key: string, file: string, domain: string]

// Claves ANTIGUAS (jamás cambiar el nombre: hay categorías guardadas que las usan)
const OLD: Def[] = [
  ['activity', 'activity', 'salud'], ['airvent', 'air-vent', 'general'], ['alarm', 'alarm-clock', 'general'],
  ['baby', 'baby', 'familia'], ['banknote', 'banknote', 'finanzas'], ['bike', 'bike', 'transporte'],
  ['bitcoin', 'bitcoin', 'finanzas'], ['book', 'book', 'educacion'], ['bookopen', 'book-open', 'educacion'],
  ['briefcase', 'briefcase', 'compras'], ['building', 'building-2', 'finanzas'], ['bus', 'bus', 'transporte'],
  ['cake', 'cake', 'comida'], ['calculator', 'calculator', 'finanzas'], ['calendar', 'calendar', 'general'],
  ['camera', 'camera', 'diversion'], ['car', 'car', 'transporte'], ['dollarsign', 'circle-dollar-sign', 'finanzas'],
  ['more', 'circle-ellipsis', 'familia'], ['clock', 'clock', 'general'], ['coffee', 'coffee', 'comida'],
  ['coins', 'coins', 'finanzas'], ['creditcard', 'credit-card', 'finanzas'], ['dumbbell', 'dumbbell', 'salud'],
  ['droplets', 'droplets', 'servicios'], ['egg', 'egg', 'comida'], ['fish', 'fish', 'comida'],
  ['flag', 'flag', 'trabajo'], ['flower', 'flower-2', 'naturaleza'], ['fuel', 'fuel', 'transporte'],
  ['gamepad', 'gamepad-2', 'diversion'], ['gift', 'gift', 'familia'], ['graduation', 'graduation-cap', 'educacion'],
  ['hammer', 'hammer', 'hogar'], ['handcoins', 'hand-coins', 'finanzas'], ['handshake', 'handshake', 'finanzas'],
  ['heart', 'heart', 'salud'], ['health', 'heart-pulse', 'salud'], ['home', 'home', 'hogar'],
  ['laptop', 'laptop', 'tecnologia'], ['leaf', 'leaf', 'naturaleza'], ['lightbulb', 'lightbulb', 'hogar'],
  ['medal', 'medal', 'trabajo'], ['music', 'music', 'diversion'], ['package', 'package', 'familia'],
  ['paw', 'paw-print', 'mascotas'], ['phone', 'phone', 'servicios'], ['piggybank', 'piggy-bank', 'finanzas'],
  ['pill', 'pill', 'salud'], ['plane', 'plane', 'transporte'], ['popcorn', 'popcorn', 'comida'],
  ['receipt', 'receipt', 'servicios'], ['rocket', 'rocket', 'viajes'], ['scissors', 'scissors', 'compras'],
  ['shirt', 'shirt', 'compras'], ['shoppingbag', 'shopping-bag', 'compras'], ['shoppingcart', 'shopping-cart', 'compras'],
  ['smartphone', 'smartphone', 'servicios'], ['clipboard', 'clipboard-list', 'trabajo'], ['list', 'clipboard-list', 'trabajo'],
  ['sofa', 'sofa', 'hogar'], ['sparkles', 'sparkles', 'diversion'], ['star', 'star', 'general'],
  ['stethoscope', 'stethoscope', 'salud'], ['sun', 'sun', 'naturaleza'], ['tag', 'tag', 'compras'],
  ['target', 'target', 'trabajo'], ['train', 'train-front', 'transporte'], ['trash', 'trash-2', 'general'],
  ['tree', 'tree-pine', 'naturaleza'], ['trendingup', 'trending-up', 'finanzas'], ['trendingdown', 'trending-down', 'finanzas'],
  ['truck', 'truck', 'transporte'], ['tv', 'tv', 'servicios'], ['umbrella', 'umbrella', 'compras'],
  ['utensils', 'utensils', 'comida'], ['restaurant', 'utensils-crossed', 'comida'], ['wallet', 'wallet', 'finanzas'],
  ['washingmachine', 'washing-machine', 'hogar'], ['wifi', 'wifi', 'servicios'], ['wrench', 'wrench', 'hogar'],
  ['zap', 'zap', 'servicios'], ['bank', 'building-2', 'finanzas'], ['cash', 'banknote', 'finanzas'],
]

// 117 iconos NUEVOS, agrupados por dominio
const NEW: Def[] = [
  // comida
  ['pizza', 'pizza', 'comida'], ['apple', 'apple', 'comida'], ['banana', 'banana', 'comida'],
  ['carrot', 'carrot', 'comida'], ['citrus', 'citrus', 'comida'], ['salad', 'salad', 'comida'],
  ['sandwich', 'sandwich', 'comida'], ['soup', 'soup', 'comida'], ['cookie', 'cookie', 'comida'],
  ['dessert', 'dessert', 'comida'], ['icecream', 'ice-cream-cone', 'comida'], ['icecreambowl', 'ice-cream-bowl', 'comida'],
  ['milk', 'milk', 'comida'], ['beer', 'beer', 'comida'], ['wine', 'wine', 'comida'],
  ['chefhat', 'chef-hat', 'comida'], ['cookingpot', 'cooking-pot', 'comida'],
  // transporte
  ['carfront', 'car-front', 'transporte'], ['taxi', 'car-taxi-front', 'transporte'], ['busfront', 'bus-front', 'transporte'],
  ['tram', 'tram-front', 'transporte'], ['ship', 'ship', 'transporte'], ['sailboat', 'sailboat', 'transporte'],
  ['cablecar', 'cable-car', 'transporte'], ['road', 'route', 'transporte'], ['map', 'map', 'transporte'],
  ['mappin', 'map-pin', 'transporte'], ['navigation', 'navigation', 'transporte'], ['caravan', 'caravan', 'transporte'],
  // hogar
  ['bed', 'bed', 'hogar'], ['beddouble', 'bed-double', 'hogar'], ['bath', 'bath', 'hogar'],
  ['lamp', 'lamp', 'hogar'], ['armchair', 'armchair', 'hogar'], ['microwave', 'microwave', 'hogar'],
  ['refrigerator', 'refrigerator', 'hogar'], ['paintbrush', 'paintbrush', 'hogar'], ['paintroller', 'paint-roller', 'hogar'],
  ['key', 'key-round', 'hogar'],
  // salud
  ['pills', 'pill-bottle', 'salud'], ['syringe', 'syringe', 'salud'], ['hospital', 'hospital', 'salud'],
  ['ambulance', 'ambulance', 'salud'], ['microscope', 'microscope', 'salud'], ['brain', 'brain', 'salud'],
  ['eye', 'eye', 'salud'], ['glasses', 'glasses', 'salud'],
  // compras
  ['basket', 'shopping-basket', 'compras'], ['shoe', 'footprints', 'compras'], ['watch', 'watch', 'compras'],
  ['diamond', 'diamond', 'compras'], ['gem', 'gem', 'compras'], ['sunglasses', 'scan-face', 'compras'],
  ['scan', 'scan-barcode', 'compras'], ['store', 'store', 'compras'],
  // servicios
  ['radio', 'radio', 'servicios'], ['router', 'router', 'servicios'], ['satellite', 'satellite-dish', 'servicios'],
  ['flame', 'flame', 'servicios'], ['gas', 'flame-kindling', 'servicios'], ['filetext', 'file-text', 'servicios'],
  ['stamp', 'stamp', 'servicios'], ['printer', 'printer', 'servicios'],
  // finanzas
  ['chartline', 'chart-line', 'finanzas'], ['chartpie', 'chart-pie', 'finanzas'],
  ['landmark', 'landmark', 'finanzas'], ['vault', 'vault', 'finanzas'], ['badgecent', 'badge-cent', 'finanzas'],
  ['exchangerate', 'arrow-left-right', 'finanzas'], ['percent', 'percent', 'finanzas'],
  // educacion
  ['notebook', 'notebook-pen', 'educacion'], ['pencil', 'pencil', 'educacion'], ['pen', 'pen-tool', 'educacion'],
  ['backpack', 'backpack', 'educacion'], ['school', 'school', 'educacion'], ['library', 'library', 'educacion'],
  ['atom', 'atom', 'educacion'],
  // diversion
  ['guitar', 'guitar', 'diversion'], ['headphones', 'headphones', 'diversion'], ['mic', 'mic', 'diversion'],
  ['film', 'film', 'diversion'], ['ticket', 'ticket', 'diversion'], ['party', 'party-popper', 'diversion'],
  ['dice', 'dices', 'diversion'],
  // viajes
  ['planetakeoff', 'plane-takeoff', 'viajes'], ['planelanding', 'plane-landing', 'viajes'], ['suitcase', 'package-open', 'viajes'],
  ['mountain', 'mountain', 'viajes'], ['tent', 'tent', 'viajes'], ['campfire', 'trees', 'viajes'], ['hotel', 'hotel', 'viajes'],
  // tecnologia
  ['monitor', 'monitor', 'tecnologia'], ['keyboard', 'keyboard', 'tecnologia'], ['harddrive', 'hard-drive', 'tecnologia'],
  ['database', 'database', 'tecnologia'], ['server', 'server', 'tecnologia'], ['cloud', 'cloud', 'tecnologia'], ['cpu', 'cpu', 'tecnologia'],
  // trabajo
  ['company', 'briefcase-business', 'trabajo'], ['idcard', 'id-card', 'trabajo'], ['folder', 'folder', 'trabajo'],
  ['scale', 'scale', 'trabajo'], ['trophy', 'trophy', 'trabajo'],
  // mascotas / naturaleza
  ['dog', 'dog', 'mascotas'], ['cat', 'cat', 'mascotas'], ['rabbit', 'rabbit', 'mascotas'], ['bird', 'bird', 'mascotas'],
  ['sprout', 'sprout', 'naturaleza'], ['cloudrain', 'cloud-rain', 'naturaleza'],
  // familia
  ['users', 'users', 'familia'], ['user', 'user', 'familia'], ['heartfamily', 'heart-handshake', 'familia'], ['candle', 'cake-slice', 'familia'],
  // general
  ['settings', 'settings', 'general'], ['shield', 'shield', 'general'], ['lock', 'lock', 'general'],
]

const DEFS = [...OLD, ...NEW]

// 1. Claves únicas
const seenKeys = new Set<string>()
for (const [key] of DEFS) {
  if (seenKeys.has(key)) throw new Error(`clave duplicada: ${key}`)
  seenKeys.add(key)
}
// 2. Archivos válidos en lucide-react instalado
const missing = DEFS.filter(([, f]) => !ALL.has(f)).map(([k, f]) => `${k} -> ${f}`)
if (missing.length) { console.log('FALTANTES:\n' + missing.join('\n')); process.exit(1) }
// 3. Exactamente 200
if (DEFS.length !== 200) throw new Error(`se esperaban 200, hay ${DEFS.length}`)

// Generar icons.tsx
const pascal = (f: string) => f.split('-').map((s) => s[0].toUpperCase() + s.slice(1)).join('')
const comps = [...new Set(DEFS.map(([, f]) => pascal(f)))].sort()
const importLine = `import {\n  ${comps.join(', ')},\n  type LucideIcon,\n} from 'lucide-react'`

const domains = ['comida', 'transporte', 'hogar', 'salud', 'compras', 'servicios', 'finanzas', 'educacion', 'diversion', 'viajes', 'tecnologia', 'trabajo', 'mascotas', 'naturaleza', 'familia', 'general'] as const
const DOMAIN_LABELS: Record<string, string> = {
  comida: 'Comida y bebidas', transporte: 'Transporte', hogar: 'Hogar', salud: 'Salud y bienestar',
  compras: 'Compras y ropa', servicios: 'Servicios y cuentas', finanzas: 'Finanzas y dinero',
  educacion: 'Educación', diversion: 'Entretenimiento', viajes: 'Viajes', tecnologia: 'Tecnología',
  trabajo: 'Trabajo y negocio', mascotas: 'Mascotas', naturaleza: 'Naturaleza', familia: 'Familia y celebraciones', general: 'General',
}

const defsLines = DEFS.map(([k, f, d]) => `  ['${k}', ${pascal(f)}, '${d}'],`).join('\n')

const HINTS: [string, string][] = [
  ['comida', 'comida|supermercado|mercado|restaurant|aliment|verdul|panader|carnicer|pescader|delivery|caf[eé]|bebida|snack|poller|despensa|frutas|helader|juguer|bodega|minimarket'],
  ['transporte', 'transport|taxi|bus|pasaje|pasajes|combustible|gasolin|vehicul|auto|moto|gasolina|peaje|estacionam|grifo|combi|metropolitano|mototaxi|Uber|Didi|peaje'],
  ['hogar', 'hogar|casa|vivienda|alquiler|renta|arriendo|mueble|electrodomest|limpieza|reparac|construcc|ferreter|edificio|mantenim|empleada|ni[ñn]era|gas dom[eé]stico'],
  ['salud', 'salud|farmacia|medic|doctor|cl[ií]nica|dentista|odontolog|hospital|gym|gimnasio|terapia|psicolog|[oó]ptica|laboratorio|botica'],
  ['compras', 'compra|ropa|tienda|zapato|calzado|belleza|cosm[eé]tic|perfume|peluquer|shopping|joyer|moda|falabella|ripley'],
  ['servicios', 'servicio|luz|agua|internet|tel[eé]fono|celular|cable|recarga|plan movistar|claro|entel|bitel|impuest|sunat|tr[aá]mite|directv'],
  ['finanzas', 'finanz|banco|ahorro|inversi|cripto|pr[eé]stamo|deuda|tarjeta|comisi|inter[eé]s|fondo|bolsa|seguro|meta|prestamo'],
  ['educacion', 'educaci|colegio|universidad|instituto|curso|clase|libro|[uú]tiles|matr[ií]cula|pensi|academia|tutor|escuela'],
  ['diversion', 'entretenimiento|ocio|cine|streaming|netflix|spotify|disney|hbo|juego|videojuego|m[uú]sica|concierto|discoteca|karaoke|paseo|salida'],
  ['viajes', 'viaje|vacacion|vuelo|hotel|turismo|tour|aerol[ií]nea|latam|sky|jetsmart|airbnb|hostal|maleta|excursi'],
  ['tecnologia', 'tecnolog|computadora|laptop|software|app|aplicaci|electr[oó]nic|accesorio|aud[ií]fono|gadget|notebook'],
  ['trabajo', 'trabajo|negocio|sueldo|salario|empleo|freelance|oficina|cliente|factura|proyecto|planilla|bono|venta'],
  ['mascotas', 'mascota|perro|gato|veterinar|pet|animal|alimento para'],
  ['naturaleza', 'naturaleza|planta|jard[ií]n|flor|parque'],
  ['familia', 'familia|beb[eé]|pa[ñn]al|ni[nñ]|hijo|regalo|fiesta|cumplea[nñ]|celebraci|matrimonio|boda|navidad|caridad|donaci|guarder'],
]

const hintsLines = HINTS.map(([d, re]) => `  [/(${re})/i, '${d}'],`).join('\n')

const out = `'use client'

// Catálogo de EXACTAMENTE 200 iconos de Lucide (verificados), cada uno con su
// DOMINIO (comida, transporte, salud…). El editor de categorías usa el dominio
// para acomodar los iconos automáticamente según la categoría padre elegida,
// y las claves antiguas se conservan para no romper categorías guardadas.
${importLine}

export type IconDomain =
  | 'comida' | 'transporte' | 'hogar' | 'salud' | 'compras' | 'servicios'
  | 'finanzas' | 'educacion' | 'diversion' | 'viajes' | 'tecnologia' | 'trabajo'
  | 'mascotas' | 'naturaleza' | 'familia' | 'general'

export const DOMAIN_ORDER: IconDomain[] = [
  'comida', 'transporte', 'hogar', 'salud', 'compras', 'servicios', 'finanzas',
  'educacion', 'diversion', 'viajes', 'tecnologia', 'trabajo', 'mascotas',
  'naturaleza', 'familia', 'general',
]

export const DOMAIN_LABELS: Record<IconDomain, string> = {
${domains.map((d) => `  ${d}: '${DOMAIN_LABELS[d]}',`).join('\n')}
}

const DEFS: [string, LucideIcon, IconDomain][] = [
${defsLines}
]

export const ICONS: Record<string, LucideIcon> = Object.fromEntries(DEFS.map(([k, C]) => [k, C]))

/** Dominio de cada icono (para el auto-filtrado del selector) */
export const ICON_DOMAINS: Record<string, IconDomain> = Object.fromEntries(DEFS.map(([k, , d]) => [k, d]))

export const ICON_NAMES = Object.keys(ICONS)

/** Iconos de un dominio, en el orden del catálogo */
export function iconsInDomain(d: IconDomain): string[] {
  return DEFS.filter(([, , dd]) => dd === d).map(([k]) => k)
}

export function domainOfIcon(name: string): IconDomain | null {
  return ICON_DOMAINS[name] ?? null
}

/** Pistias: nombre de categoría padre -> dominio de iconos sugeridos */
const DOMAIN_HINTS: [RegExp, IconDomain][] = [
${hintsLines}
]

/**
 * Adivina el dominio de iconos que le corresponde a una categoría por su
 * nombre (Transporte -> iconos de transporte, Supermercado -> comida…).
 * Los ingresos sin pista clara caen en finanzas.
 */
export function domainForCategoryName(name: string, kind?: 'expense' | 'income'): IconDomain | null {
  if (!name) return kind === 'income' ? 'finanzas' : null
  for (const [re, d] of DOMAIN_HINTS) if (re.test(name)) return d
  return kind === 'income' ? 'finanzas' : null
}

export function Icon({ name, className, style }: { name: string; className?: string; style?: React.CSSProperties }) {
  const C = ICONS[name] ?? Tag
  return <C className={className} style={style} aria-hidden />
}

export const PALETTE = [
  '#EF4444', '#F97316', '#F59E0B', '#EAB308', '#84CC16', '#22C55E', '#10B981', '#14B8A6',
  '#06B6D4', '#3B82F6', '#0EA5E9', '#8B5CF6', '#A855F7', '#D946EF', '#EC4899', '#F43F5E',
  '#78716C', '#64748B', '#334155', '#059669', '#0F766E', '#B45309',
]
`

// 'Tag' se usa como respaldo del Icon: verificar que exista en el catálogo
if (!DEFS.some(([k]) => k === 'tag')) throw new Error('falta el icono tag (respaldo de Icon)')
writeFileSync('/home/z/my-project/src/lib/icons.tsx', out)
console.log('icons.tsx generado con', DEFS.length, 'iconos ·', comps.length, 'componentes lucide distintos')
