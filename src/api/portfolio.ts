/**
 * Klient endpointów portfela TradeEngine.
 *
 * Ten plik jest granicą: kończą się tu kształty z `schema.d.ts` (generowane
 * z OpenAPI backendu), a zaczynają typy domenowe z `features/portfolio/types.ts`.
 * Tu również siedzi **jedyna w całym froncie** zamiana punktów procentowych
 * na frakcje — komponenty formatują przez `Intl` ze `style: 'percent'`, który
 * mnoży przez 100 sam.
 */
import type {
  Change,
  Currency,
  History,
  HistoryPoint,
  Interval,
  Position,
  Range,
  Source,
  Summary,
} from '@/features/portfolio/types'
import { CURRENCIES, INTERVALS, RANGES } from '@/features/portfolio/types'

import { ApiError, isNullable, isOneOf, isRecord, readJson, request } from './http'
import type { components } from './schema'

type ApiSummary = components['schemas']['PortfolioSummary']
type ApiHistory = components['schemas']['PortfolioHistory']
type ApiChange = components['schemas']['Change']
type ApiAth = components['schemas']['Ath']
type ApiSource = components['schemas']['SourceShare']
type ApiPosition = components['schemas']['Position']
type ApiPoint = components['schemas']['HistoryPoint']

const BASE_PATH = '/api/portfolio'

/** `pct` w odpowiedzi to punkty procentowe: `42.1683` znaczy 42,1683%. */
const PERCENT_POINTS = 100

// --- zawężanie typów ---------------------------------------------------------

function isApiChange(value: unknown): value is ApiChange {
  return isRecord(value) && typeof value.abs === 'number' && typeof value.pct === 'number'
}

function isApiAth(value: unknown): value is ApiAth {
  return isRecord(value) && typeof value.value === 'number' && typeof value.at === 'string'
}

function isApiSource(value: unknown): value is ApiSource {
  return (
    isRecord(value) &&
    typeof value.name === 'string' &&
    typeof value.value === 'number' &&
    typeof value.pct === 'number'
  )
}

function isApiPosition(value: unknown): value is ApiPosition {
  return (
    isRecord(value) &&
    typeof value.source === 'string' &&
    typeof value.network === 'string' &&
    typeof value.asset === 'string' &&
    typeof value.amount === 'number' &&
    typeof value.price === 'number' &&
    typeof value.value === 'number' &&
    typeof value.pct === 'number' &&
    typeof value.stale === 'boolean'
  )
}

function isApiPoint(value: unknown): value is ApiPoint {
  return (
    isRecord(value) &&
    typeof value.t === 'string' &&
    typeof value.value === 'number' &&
    typeof value.complete === 'boolean'
  )
}

function isApiSummary(value: unknown): value is ApiSummary {
  if (!isRecord(value)) return false

  // `change` jest zawsze obiektem; nullowalne są wyłącznie trzy pola w środku.
  const change = value.change
  if (!isRecord(change)) return false

  return (
    typeof value.takenAt === 'string' &&
    isOneOf<Currency>(value.currency, CURRENCIES) &&
    typeof value.total === 'number' &&
    typeof value.complete === 'boolean' &&
    isNullable(change.h24, isApiChange) &&
    isNullable(change.d7, isApiChange) &&
    isNullable(change.d30, isApiChange) &&
    isNullable(value.ath, isApiAth) &&
    Array.isArray(value.sources) &&
    value.sources.every(isApiSource) &&
    Array.isArray(value.positions) &&
    value.positions.every(isApiPosition)
  )
}

function isApiHistory(value: unknown): value is ApiHistory {
  return (
    isRecord(value) &&
    isOneOf<Range>(value.range, RANGES) &&
    isOneOf<Interval>(value.interval, INTERVALS) &&
    isOneOf<Currency>(value.currency, CURRENCIES) &&
    Array.isArray(value.points) &&
    value.points.every(isApiPoint)
  )
}

// --- mapowanie na typy domenowe ---------------------------------------------

function toFraction(pct: number): number {
  return pct / PERCENT_POINTS
}

function toChange(change: ApiChange | null): Change | null {
  if (!change) return null
  return { abs: change.abs, pct: toFraction(change.pct) }
}

function toSource(source: ApiSource): Source {
  return { name: source.name, value: source.value, pct: toFraction(source.pct) }
}

function toPosition(position: ApiPosition): Position {
  return {
    source: position.source,
    network: position.network,
    asset: position.asset,
    amount: position.amount,
    price: position.price,
    value: position.value,
    pct: toFraction(position.pct),
    stale: position.stale,
  }
}

function toPoint(point: ApiPoint): HistoryPoint {
  return { t: point.t, value: point.value, complete: point.complete }
}

export function toSummary(response: ApiSummary): Summary {
  return {
    takenAt: response.takenAt,
    currency: response.currency,
    total: response.total,
    complete: response.complete,
    change: {
      h24: toChange(response.change.h24),
      d7: toChange(response.change.d7),
      d30: toChange(response.change.d30),
    },
    ath: response.ath,
    sources: response.sources.map(toSource),
    positions: response.positions.map(toPosition),
  }
}

export function toHistory(response: ApiHistory): History {
  return {
    range: response.range,
    interval: response.interval,
    currency: response.currency,
    points: response.points.map(toPoint),
  }
}

/**
 * Odpowiednik `204` z `/summary`: w bazie nie ma **ani jednego** snapshotu.
 * To nie to samo co pusty portfel (`200` z `total: 0` i pustymi tablicami) —
 * tam snapshot jest, tylko nic w nim nie ma. Brak pomiaru znaczy też brak
 * jego czasu, stąd `takenAt: null`; nagłówek pokazuje wtedy „brak snapshotu”.
 */
export function noSnapshot(currency: Currency): Summary {
  return {
    takenAt: null,
    currency,
    total: 0,
    complete: true,
    change: { h24: null, d7: null, d30: null },
    ath: null,
    sources: [],
    positions: [],
  }
}

// --- transport ---------------------------------------------------------------

export async function fetchSummary(currency: Currency, signal?: AbortSignal): Promise<Summary> {
  const response = await request('GET', `${BASE_PATH}/summary`, { currency }, signal)

  if (response.status === 204) return noSnapshot(currency)

  const body = await readJson(response, '/summary')
  if (!isApiSummary(body)) {
    throw new ApiError('Odpowiedź /summary ma nieoczekiwany kształt.', response.status)
  }

  return toSummary(body)
}

export async function fetchHistory(
  range: Range,
  currency: Currency,
  signal?: AbortSignal,
): Promise<History> {
  const response = await request('GET', `${BASE_PATH}/history`, { range, currency }, signal)

  const body = await readJson(response, '/history')
  if (!isApiHistory(body)) {
    throw new ApiError('Odpowiedź /history ma nieoczekiwany kształt.', response.status)
  }

  return toHistory(body)
}
