'use client'

// Catálogo de EXACTAMENTE 200 iconos de Lucide (verificados), cada uno con su
// DOMINIO (comida, transporte, salud…). El editor de categorías usa el dominio
// para acomodar los iconos automáticamente según la categoría padre elegida,
// y las claves antiguas se conservan para no romper categorías guardadas.
import {
  Activity, AirVent, AlarmClock, Ambulance, Apple, Armchair, ArrowLeftRight, Atom, Baby, Backpack, BadgeCent, Banana, Banknote, Bath, Bed, BedDouble, Beer, Bike, Bird, Bitcoin, Book, BookOpen, Brain, Briefcase, BriefcaseBusiness, Building2, Bus, BusFront, CableCar, Cake, CakeSlice, Calculator, Calendar, Camera, Car, CarFront, CarTaxiFront, Caravan, Carrot, Cat, ChartLine, ChartPie, ChefHat, CircleDollarSign, CircleEllipsis, Citrus, ClipboardList, Clock, Cloud, CloudRain, Coffee, Coins, Cookie, CookingPot, Cpu, CreditCard, Database, Dessert, Diamond, Dices, Dog, Droplets, Dumbbell, Egg, Eye, FileText, Film, Fish, Flag, Flame, FlameKindling, Flower2, Folder, Footprints, Fuel, Gamepad2, Gem, Gift, Glasses, GraduationCap, Guitar, Hammer, HandCoins, Handshake, HardDrive, Headphones, Heart, HeartHandshake, HeartPulse, Home, Hospital, Hotel, IceCreamBowl, IceCreamCone, IdCard, KeyRound, Keyboard, Lamp, Landmark, Laptop, Leaf, Library, Lightbulb, Lock, Map, MapPin, Medal, Mic, Microscope, Microwave, Milk, Monitor, Mountain, Music, Navigation, NotebookPen, Package, PackageOpen, PaintRoller, Paintbrush, PartyPopper, PawPrint, PenTool, Pencil, Percent, Phone, PiggyBank, Pill, PillBottle, Pizza, Plane, PlaneLanding, PlaneTakeoff, Popcorn, Printer, Rabbit, Radio, Receipt, Refrigerator, Rocket, Route, Router, Sailboat, Salad, Sandwich, SatelliteDish, Scale, ScanBarcode, ScanFace, School, Scissors, Server, Settings, Shield, Ship, Shirt, ShoppingBag, ShoppingBasket, ShoppingCart, Smartphone, Sofa, Soup, Sparkles, Sprout, Stamp, Star, Stethoscope, Store, Sun, Syringe, Tag, Target, Tent, Ticket, TrainFront, TramFront, Trash2, TreePine, Trees, TrendingDown, TrendingUp, Trophy, Truck, Tv, Umbrella, User, Users, Utensils, UtensilsCrossed, Vault, Wallet, WashingMachine, Watch, Wifi, Wine, Wrench, Zap,
  type LucideIcon,
} from 'lucide-react'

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
  comida: 'Comida y bebidas',
  transporte: 'Transporte',
  hogar: 'Hogar',
  salud: 'Salud y bienestar',
  compras: 'Compras y ropa',
  servicios: 'Servicios y cuentas',
  finanzas: 'Finanzas y dinero',
  educacion: 'Educación',
  diversion: 'Entretenimiento',
  viajes: 'Viajes',
  tecnologia: 'Tecnología',
  trabajo: 'Trabajo y negocio',
  mascotas: 'Mascotas',
  naturaleza: 'Naturaleza',
  familia: 'Familia y celebraciones',
  general: 'General',
}

const DEFS: [string, LucideIcon, IconDomain][] = [
  ['activity', Activity, 'salud'],
  ['airvent', AirVent, 'general'],
  ['alarm', AlarmClock, 'general'],
  ['baby', Baby, 'familia'],
  ['banknote', Banknote, 'finanzas'],
  ['bike', Bike, 'transporte'],
  ['bitcoin', Bitcoin, 'finanzas'],
  ['book', Book, 'educacion'],
  ['bookopen', BookOpen, 'educacion'],
  ['briefcase', Briefcase, 'compras'],
  ['building', Building2, 'finanzas'],
  ['bus', Bus, 'transporte'],
  ['cake', Cake, 'comida'],
  ['calculator', Calculator, 'finanzas'],
  ['calendar', Calendar, 'general'],
  ['camera', Camera, 'diversion'],
  ['car', Car, 'transporte'],
  ['dollarsign', CircleDollarSign, 'finanzas'],
  ['more', CircleEllipsis, 'familia'],
  ['clock', Clock, 'general'],
  ['coffee', Coffee, 'comida'],
  ['coins', Coins, 'finanzas'],
  ['creditcard', CreditCard, 'finanzas'],
  ['dumbbell', Dumbbell, 'salud'],
  ['droplets', Droplets, 'servicios'],
  ['egg', Egg, 'comida'],
  ['fish', Fish, 'comida'],
  ['flag', Flag, 'trabajo'],
  ['flower', Flower2, 'naturaleza'],
  ['fuel', Fuel, 'transporte'],
  ['gamepad', Gamepad2, 'diversion'],
  ['gift', Gift, 'familia'],
  ['graduation', GraduationCap, 'educacion'],
  ['hammer', Hammer, 'hogar'],
  ['handcoins', HandCoins, 'finanzas'],
  ['handshake', Handshake, 'finanzas'],
  ['heart', Heart, 'salud'],
  ['health', HeartPulse, 'salud'],
  ['home', Home, 'hogar'],
  ['laptop', Laptop, 'tecnologia'],
  ['leaf', Leaf, 'naturaleza'],
  ['lightbulb', Lightbulb, 'hogar'],
  ['medal', Medal, 'trabajo'],
  ['music', Music, 'diversion'],
  ['package', Package, 'familia'],
  ['paw', PawPrint, 'mascotas'],
  ['phone', Phone, 'servicios'],
  ['piggybank', PiggyBank, 'finanzas'],
  ['pill', Pill, 'salud'],
  ['plane', Plane, 'transporte'],
  ['popcorn', Popcorn, 'comida'],
  ['receipt', Receipt, 'servicios'],
  ['rocket', Rocket, 'viajes'],
  ['scissors', Scissors, 'compras'],
  ['shirt', Shirt, 'compras'],
  ['shoppingbag', ShoppingBag, 'compras'],
  ['shoppingcart', ShoppingCart, 'compras'],
  ['smartphone', Smartphone, 'servicios'],
  ['clipboard', ClipboardList, 'trabajo'],
  ['list', ClipboardList, 'trabajo'],
  ['sofa', Sofa, 'hogar'],
  ['sparkles', Sparkles, 'diversion'],
  ['star', Star, 'general'],
  ['stethoscope', Stethoscope, 'salud'],
  ['sun', Sun, 'naturaleza'],
  ['tag', Tag, 'compras'],
  ['target', Target, 'trabajo'],
  ['train', TrainFront, 'transporte'],
  ['trash', Trash2, 'general'],
  ['tree', TreePine, 'naturaleza'],
  ['trendingup', TrendingUp, 'finanzas'],
  ['trendingdown', TrendingDown, 'finanzas'],
  ['truck', Truck, 'transporte'],
  ['tv', Tv, 'servicios'],
  ['umbrella', Umbrella, 'compras'],
  ['utensils', Utensils, 'comida'],
  ['restaurant', UtensilsCrossed, 'comida'],
  ['wallet', Wallet, 'finanzas'],
  ['washingmachine', WashingMachine, 'hogar'],
  ['wifi', Wifi, 'servicios'],
  ['wrench', Wrench, 'hogar'],
  ['zap', Zap, 'servicios'],
  ['bank', Building2, 'finanzas'],
  ['cash', Banknote, 'finanzas'],
  ['pizza', Pizza, 'comida'],
  ['apple', Apple, 'comida'],
  ['banana', Banana, 'comida'],
  ['carrot', Carrot, 'comida'],
  ['citrus', Citrus, 'comida'],
  ['salad', Salad, 'comida'],
  ['sandwich', Sandwich, 'comida'],
  ['soup', Soup, 'comida'],
  ['cookie', Cookie, 'comida'],
  ['dessert', Dessert, 'comida'],
  ['icecream', IceCreamCone, 'comida'],
  ['icecreambowl', IceCreamBowl, 'comida'],
  ['milk', Milk, 'comida'],
  ['beer', Beer, 'comida'],
  ['wine', Wine, 'comida'],
  ['chefhat', ChefHat, 'comida'],
  ['cookingpot', CookingPot, 'comida'],
  ['carfront', CarFront, 'transporte'],
  ['taxi', CarTaxiFront, 'transporte'],
  ['busfront', BusFront, 'transporte'],
  ['tram', TramFront, 'transporte'],
  ['ship', Ship, 'transporte'],
  ['sailboat', Sailboat, 'transporte'],
  ['cablecar', CableCar, 'transporte'],
  ['road', Route, 'transporte'],
  ['map', Map, 'transporte'],
  ['mappin', MapPin, 'transporte'],
  ['navigation', Navigation, 'transporte'],
  ['caravan', Caravan, 'transporte'],
  ['bed', Bed, 'hogar'],
  ['beddouble', BedDouble, 'hogar'],
  ['bath', Bath, 'hogar'],
  ['lamp', Lamp, 'hogar'],
  ['armchair', Armchair, 'hogar'],
  ['microwave', Microwave, 'hogar'],
  ['refrigerator', Refrigerator, 'hogar'],
  ['paintbrush', Paintbrush, 'hogar'],
  ['paintroller', PaintRoller, 'hogar'],
  ['key', KeyRound, 'hogar'],
  ['pills', PillBottle, 'salud'],
  ['syringe', Syringe, 'salud'],
  ['hospital', Hospital, 'salud'],
  ['ambulance', Ambulance, 'salud'],
  ['microscope', Microscope, 'salud'],
  ['brain', Brain, 'salud'],
  ['eye', Eye, 'salud'],
  ['glasses', Glasses, 'salud'],
  ['basket', ShoppingBasket, 'compras'],
  ['shoe', Footprints, 'compras'],
  ['watch', Watch, 'compras'],
  ['diamond', Diamond, 'compras'],
  ['gem', Gem, 'compras'],
  ['sunglasses', ScanFace, 'compras'],
  ['scan', ScanBarcode, 'compras'],
  ['store', Store, 'compras'],
  ['radio', Radio, 'servicios'],
  ['router', Router, 'servicios'],
  ['satellite', SatelliteDish, 'servicios'],
  ['flame', Flame, 'servicios'],
  ['gas', FlameKindling, 'servicios'],
  ['filetext', FileText, 'servicios'],
  ['stamp', Stamp, 'servicios'],
  ['printer', Printer, 'servicios'],
  ['chartline', ChartLine, 'finanzas'],
  ['chartpie', ChartPie, 'finanzas'],
  ['landmark', Landmark, 'finanzas'],
  ['vault', Vault, 'finanzas'],
  ['badgecent', BadgeCent, 'finanzas'],
  ['exchangerate', ArrowLeftRight, 'finanzas'],
  ['percent', Percent, 'finanzas'],
  ['notebook', NotebookPen, 'educacion'],
  ['pencil', Pencil, 'educacion'],
  ['pen', PenTool, 'educacion'],
  ['backpack', Backpack, 'educacion'],
  ['school', School, 'educacion'],
  ['library', Library, 'educacion'],
  ['atom', Atom, 'educacion'],
  ['guitar', Guitar, 'diversion'],
  ['headphones', Headphones, 'diversion'],
  ['mic', Mic, 'diversion'],
  ['film', Film, 'diversion'],
  ['ticket', Ticket, 'diversion'],
  ['party', PartyPopper, 'diversion'],
  ['dice', Dices, 'diversion'],
  ['planetakeoff', PlaneTakeoff, 'viajes'],
  ['planelanding', PlaneLanding, 'viajes'],
  ['suitcase', PackageOpen, 'viajes'],
  ['mountain', Mountain, 'viajes'],
  ['tent', Tent, 'viajes'],
  ['campfire', Trees, 'viajes'],
  ['hotel', Hotel, 'viajes'],
  ['monitor', Monitor, 'tecnologia'],
  ['keyboard', Keyboard, 'tecnologia'],
  ['harddrive', HardDrive, 'tecnologia'],
  ['database', Database, 'tecnologia'],
  ['server', Server, 'tecnologia'],
  ['cloud', Cloud, 'tecnologia'],
  ['cpu', Cpu, 'tecnologia'],
  ['company', BriefcaseBusiness, 'trabajo'],
  ['idcard', IdCard, 'trabajo'],
  ['folder', Folder, 'trabajo'],
  ['scale', Scale, 'trabajo'],
  ['trophy', Trophy, 'trabajo'],
  ['dog', Dog, 'mascotas'],
  ['cat', Cat, 'mascotas'],
  ['rabbit', Rabbit, 'mascotas'],
  ['bird', Bird, 'mascotas'],
  ['sprout', Sprout, 'naturaleza'],
  ['cloudrain', CloudRain, 'naturaleza'],
  ['users', Users, 'familia'],
  ['user', User, 'familia'],
  ['heartfamily', HeartHandshake, 'familia'],
  ['candle', CakeSlice, 'familia'],
  ['settings', Settings, 'general'],
  ['shield', Shield, 'general'],
  ['lock', Lock, 'general'],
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
  [/(comida|supermercado|mercado|restaurant|aliment|verdul|panader|carnicer|pescader|delivery|caf[eé]|bebida|snack|poller|despensa|frutas|helader|juguer|bodega|minimarket)/i, 'comida'],
  [/(transport|taxi|bus|pasaje|pasajes|combustible|gasolin|vehicul|auto|moto|gasolina|peaje|estacionam|grifo|combi|metropolitano|mototaxi|Uber|Didi|peaje)/i, 'transporte'],
  [/(hogar|casa|vivienda|alquiler|renta|arriendo|mueble|electrodomest|limpieza|reparac|construcc|ferreter|edificio|mantenim|empleada|ni[ñn]era|gas dom[eé]stico)/i, 'hogar'],
  [/(salud|farmacia|medic|doctor|cl[ií]nica|dentista|odontolog|hospital|gym|gimnasio|terapia|psicolog|[oó]ptica|laboratorio|botica)/i, 'salud'],
  [/(compra|ropa|tienda|zapato|calzado|belleza|cosm[eé]tic|perfume|peluquer|shopping|joyer|moda|falabella|ripley)/i, 'compras'],
  [/(servicio|luz|agua|internet|tel[eé]fono|celular|cable|recarga|plan movistar|claro|entel|bitel|impuest|sunat|tr[aá]mite|directv)/i, 'servicios'],
  [/(finanz|banco|ahorro|inversi|cripto|pr[eé]stamo|deuda|tarjeta|comisi|inter[eé]s|fondo|bolsa|seguro|meta|prestamo)/i, 'finanzas'],
  [/(educaci|colegio|universidad|instituto|curso|clase|libro|[uú]tiles|matr[ií]cula|pensi|academia|tutor|escuela)/i, 'educacion'],
  [/(entretenimiento|ocio|cine|streaming|netflix|spotify|disney|hbo|juego|videojuego|m[uú]sica|concierto|discoteca|karaoke|paseo|salida)/i, 'diversion'],
  [/(viaje|vacacion|vuelo|hotel|turismo|tour|aerol[ií]nea|latam|sky|jetsmart|airbnb|hostal|maleta|excursi)/i, 'viajes'],
  [/(tecnolog|computadora|laptop|software|app|aplicaci|electr[oó]nic|accesorio|aud[ií]fono|gadget|notebook)/i, 'tecnologia'],
  [/(trabajo|negocio|sueldo|salario|empleo|freelance|oficina|cliente|factura|proyecto|planilla|bono|venta)/i, 'trabajo'],
  [/(mascota|perro|gato|veterinar|pet|animal|alimento para)/i, 'mascotas'],
  [/(naturaleza|planta|jard[ií]n|flor|parque)/i, 'naturaleza'],
  [/(familia|beb[eé]|pa[ñn]al|ni[nñ]|hijo|regalo|fiesta|cumplea[nñ]|celebraci|matrimonio|boda|navidad|caridad|donaci|guarder)/i, 'familia'],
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
