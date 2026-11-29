/**
 * Strategie TradeEngine i reguły wyciszania ich alertów Telegrama.
 * Te same typy opisują odpowiedź `/api/strategies` i dane testowe z `fixtures.ts`.
 */

/** Kolejność od najkrótszego interwału — tak backend sortuje enum i tak go pokazujemy. */
export const TIMEFRAMES = [
  'M1',
  'M3',
  'M5',
  'M15',
  'M30',
  'H1',
  'H2',
  'H4',
  'H8',
  'H12',
  'D1',
  'D2',
  'D3',
  'W1',
] as const

export type Timeframe = (typeof TIMEFRAMES)[number]

/**
 * Jedna reguła wyciszenia. `timeframe: null` to reguła „wszystkie interwały” —
 * osobna od reguł per interwał: zdjęcie jej nie rusza reguły H1 i odwrotnie.
 */
export type AlertMute = {
  strategy: string
  symbol: string
  timeframe: Timeframe | null
  mutedAt: string
  /** E-mail z Cloudflare Access. Tylko do wyświetlenia — nagłówek da się podrobić. */
  mutedBy: string | null
}

export type Strategy = {
  name: string
  /** `false` = strategia i tak nic nie wysyła, ale jej reguły zadziałają po włączeniu. */
  enabled: boolean
  /** Interwały z YAML-a. Reguła może istnieć także na interwale spoza tej listy. */
  timeframes: Timeframe[]
  mutes: AlertMute[]
}

export type Strategies = {
  /** Wiersze macierzy: pary z webhooków z 30 dni plus każda wyciszona, alfabetycznie. */
  symbols: string[]
  /** Kolumny macierzy, w kolejności z YAML-a. */
  strategies: Strategy[]
}

/** Adres jednej reguły — dokładnie to, co idzie w ścieżce i query stringu PUT/DELETE. */
export type MuteTarget = {
  strategy: string
  symbol: string
  timeframe: Timeframe | null
}
