/**
 * Klient endpointów strategii i wyciszeń alertów TradeEngine.
 *
 * Symbol i interwał idą w query stringu, nigdy w ścieżce: tickery TradingView
 * mają znaki typu `!` i `:` (`CME_MINI:NQ1!`). Symbol wysyłamy dokładnie
 * w postaci z listy `symbols` — backend porównuje stringi bez normalizacji.
 */
import type { AlertMute, MuteTarget, Strategies, Strategy } from '@/features/strategies/types'
import { TIMEFRAMES } from '@/features/strategies/types'

import { ApiError, isNullable, isOneOf, isRecord, readJson, request } from './http'
import type { components } from './schema'

type ApiStrategies = components['schemas']['Strategies']
type ApiStrategy = components['schemas']['Strategy']
type ApiAlertMute = components['schemas']['AlertMute']

const BASE_PATH = '/api/strategies'

// --- zawężanie typów ---------------------------------------------------------

function isString(value: unknown): value is string {
  return typeof value === 'string'
}

function isApiAlertMute(value: unknown): value is ApiAlertMute {
  return (
    isRecord(value) &&
    typeof value.strategy === 'string' &&
    typeof value.symbol === 'string' &&
    isNullable(value.timeframe, (candidate) => isOneOf(candidate, TIMEFRAMES)) &&
    typeof value.mutedAt === 'string' &&
    isNullable(value.mutedBy, isString)
  )
}

function isApiStrategy(value: unknown): value is ApiStrategy {
  return (
    isRecord(value) &&
    typeof value.name === 'string' &&
    typeof value.enabled === 'boolean' &&
    Array.isArray(value.timeframes) &&
    value.timeframes.every((timeframe) => isOneOf(timeframe, TIMEFRAMES)) &&
    Array.isArray(value.mutes) &&
    value.mutes.every(isApiAlertMute)
  )
}

function isApiStrategies(value: unknown): value is ApiStrategies {
  return (
    isRecord(value) &&
    Array.isArray(value.symbols) &&
    value.symbols.every(isString) &&
    Array.isArray(value.strategies) &&
    value.strategies.every(isApiStrategy)
  )
}

// --- mapowanie na typy domenowe ---------------------------------------------
// Kształty są dziś identyczne, ale sygnatury pilnują dryfu: interwał dodany
// w backendzie (po regeneracji `schema.d.ts`) wywali tu kompilację, zanim
// walidacja zacznie po cichu odrzucać odpowiedzi.

function toMute(mute: ApiAlertMute): AlertMute {
  return {
    strategy: mute.strategy,
    symbol: mute.symbol,
    timeframe: mute.timeframe,
    mutedAt: mute.mutedAt,
    mutedBy: mute.mutedBy,
  }
}

function toStrategy(strategy: ApiStrategy): Strategy {
  return {
    name: strategy.name,
    enabled: strategy.enabled,
    timeframes: strategy.timeframes,
    mutes: strategy.mutes.map(toMute),
  }
}

export function toStrategies(response: ApiStrategies): Strategies {
  return { symbols: response.symbols, strategies: response.strategies.map(toStrategy) }
}

// --- transport ---------------------------------------------------------------

function mutesPath(strategy: string): string {
  return `${BASE_PATH}/${encodeURIComponent(strategy)}/mutes`
}

/** Brak `timeframe` w query stringu to reguła „wszystkie interwały”. */
function muteParams({ symbol, timeframe }: MuteTarget): Record<string, string> {
  return timeframe === null ? { symbol } : { symbol, timeframe }
}

export async function fetchStrategies(signal?: AbortSignal): Promise<Strategies> {
  const response = await request('GET', BASE_PATH, {}, signal)

  const body = await readJson(response, '/strategies')
  if (!isApiStrategies(body)) {
    throw new ApiError('Odpowiedź /strategies ma nieoczekiwany kształt.', response.status)
  }

  return toStrategies(body)
}

/** Idempotentny: powtórzony PUT zwraca istniejącą regułę z pierwotnym `mutedAt`. */
export async function muteAlerts(target: MuteTarget): Promise<AlertMute> {
  const response = await request('PUT', mutesPath(target.strategy), muteParams(target))

  const body = await readJson(response, '/strategies/{name}/mutes')
  if (!isApiAlertMute(body)) {
    throw new ApiError('Odpowiedź PUT /mutes ma nieoczekiwany kształt.', response.status)
  }

  return toMute(body)
}

/** `204` bez ciała — także wtedy, gdy reguły nie było. */
export async function unmuteAlerts(target: MuteTarget): Promise<void> {
  await request('DELETE', mutesPath(target.strategy), muteParams(target))
}
