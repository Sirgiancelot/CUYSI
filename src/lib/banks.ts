// Catálogo de países y bancos para "Encuentra tu banco".
// Listas reales de las entidades más comunes por país; incluye la opción
// "Otro banco" para que ninguna entidad quede fuera.

export interface BankEntry {
  id: string
  name: string
}

export interface CountryEntry {
  code: string // código ISO
  name: string
  flag: string // bandera (emoji estándar Unicode)
  currency: string // moneda sugerida para las cuentas de este país
  banks: BankEntry[]
}

export const COUNTRIES: CountryEntry[] = [
  {
    code: 'PE',
    name: 'Perú',
    flag: '🇵🇪',
    currency: 'PEN',
    banks: [
      { id: 'pe-bcp', name: 'BCP' },
      { id: 'pe-interbank', name: 'Interbank' },
      { id: 'pe-bbva', name: 'BBVA Perú' },
      { id: 'pe-scotiabank', name: 'Scotiabank Perú' },
      { id: 'pe-banbif', name: 'BanBif' },
      { id: 'pe-pichincha', name: 'Pichincha Perú' },
      { id: 'pe-caja-arequipa', name: 'Caja Arequipa' },
      { id: 'pe-caja-huancayo', name: 'Caja Huancayo' },
      { id: 'pe-caja-trujillo', name: 'Caja Trujillo' },
      { id: 'pe-caja-piura', name: 'Caja Piura' },
      { id: 'pe-caja-cusco', name: 'Caja Cusco' },
      { id: 'pe-caja-sullana', name: 'Caja Sullana' },
      { id: 'pe-mibanco', name: 'Mibanco' },
      { id: 'pe-compartamos', name: 'Compartamos Financiera' },
      { id: 'pe-alfin', name: 'Alfin Banco' },
      { id: 'pe-banbif2', name: 'Caja Ica' },
    ],
  },
  {
    code: 'AD',
    name: 'Andorra',
    flag: '🇦🇩',
    currency: 'EUR',
    banks: [
      { id: 'ad-andbank', name: 'Andbank' },
      { id: 'ad-credit', name: "Crèdit Andorrà" },
      { id: 'ad-morabanc', name: 'MoraBanc' },
      { id: 'ad-sabadell', name: "BancSabadell d'Andorra" },
      { id: 'ad-bpa', name: 'BPA · Banc Privat d\'Andorra' },
    ],
  },
  {
    code: 'BO',
    name: 'Bolivia',
    flag: '🇧🇴',
    currency: 'BOB',
    banks: [
      { id: 'bo-bnb', name: 'BNB' },
      { id: 'bo-union', name: 'Banco Unión' },
      { id: 'bo-bcp', name: 'BCP Bolivia' },
      { id: 'bo-sol', name: 'Banco Sol' },
      { id: 'bo-fassil', name: 'Banco Fassil' },
    ],
  },
  {
    code: 'EC',
    name: 'Ecuador',
    flag: '🇪🇨',
    currency: 'USD',
    banks: [
      { id: 'ec-pichincha', name: 'Pichincha' },
      { id: 'ec-guayaquil', name: 'Banco Guayaquil' },
      { id: 'ec-produbanco', name: 'Produbanco' },
      { id: 'ec-bolivariano', name: 'Banco Bolivariano' },
      { id: 'ec-mach', name: 'Mach' },
    ],
  },
  {
    code: 'ES',
    name: 'España',
    flag: '🇪🇸',
    currency: 'EUR',
    banks: [
      { id: 'es-santander', name: 'Santander' },
      { id: 'es-bbva', name: 'BBVA' },
      { id: 'es-caixabank', name: 'CaixaBank' },
      { id: 'es-sabadell', name: 'Banco Sabadell' },
      { id: 'es-bankinter', name: 'Bankinter' },
      { id: 'es-ing', name: 'ING' },
      { id: 'es-openbank', name: 'Openbank' },
      { id: 'es-unicaja', name: 'Unicaja' },
    ],
  },
  {
    code: 'MX',
    name: 'México',
    flag: '🇲🇽',
    currency: 'MXN',
    banks: [
      { id: 'mx-bbva', name: 'BBVA México' },
      { id: 'mx-banorte', name: 'Banorte' },
      { id: 'mx-santander', name: 'Santander México' },
      { id: 'mx-hsbc', name: 'HSBC México' },
      { id: 'mx-banregio', name: 'Banregio' },
      { id: 'mx-nu', name: 'Nu México' },
      { id: 'mx-azteca', name: 'Banco Azteca' },
    ],
  },
  {
    code: 'CO',
    name: 'Colombia',
    flag: '🇨🇴',
    currency: 'COP',
    banks: [
      { id: 'co-bancolombia', name: 'Bancolombia' },
      { id: 'co-bogota', name: 'Banco de Bogotá' },
      { id: 'co-davivienda', name: 'Davivienda' },
      { id: 'co-bbva', name: 'BBVA Colombia' },
      { id: 'co-nu', name: 'Nu Colombia' },
      { id: 'co-nequi', name: 'Nequi' },
    ],
  },
  {
    code: 'CL',
    name: 'Chile',
    flag: '🇨🇱',
    currency: 'CLP',
    banks: [
      { id: 'cl-chile', name: 'Banco de Chile' },
      { id: 'cl-estado', name: 'BancoEstado' },
      { id: 'cl-santander', name: 'Santander Chile' },
      { id: 'cl-bci', name: 'BCI' },
      { id: 'cl-itau', name: 'Itaú Chile' },
      { id: 'cl-tenpo', name: 'Tenpo' },
    ],
  },
  {
    code: 'AR',
    name: 'Argentina',
    flag: '🇦🇷',
    currency: 'ARS',
    banks: [
      { id: 'ar-galicia', name: 'Banco Galicia' },
      { id: 'ar-nacion', name: 'Banco Nación' },
      { id: 'ar-santander', name: 'Santander Argentina' },
      { id: 'ar-bbva', name: 'BBVA Argentina' },
      { id: 'ar-brubank', name: 'Brubank' },
      { id: 'ar-uala', name: 'Ualá' },
    ],
  },
  {
    code: 'US',
    name: 'Estados Unidos',
    flag: '🇺🇸',
    currency: 'USD',
    banks: [
      { id: 'us-chase', name: 'Chase' },
      { id: 'us-bofa', name: 'Bank of America' },
      { id: 'us-wells', name: 'Wells Fargo' },
      { id: 'us-citi', name: 'Citibank' },
      { id: 'us-capital', name: 'Capital One' },
    ],
  },
]

// Monedas ofrecidas al conectar una cuenta bancaria
export const CONNECT_CURRENCIES = ['PEN', 'USD', 'EUR', 'MXN', 'COP', 'CLP', 'ARS', 'BOB', 'GBP', 'BRL']

// ID especial para la opción "Otro banco" (permite escribir el nombre)
export const OTHER_BANK_ID = 'other'
