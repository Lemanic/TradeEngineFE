/**
 * Czyste operacje na regułach wyciszeń: odczyt stanu komórki macierzy
 * i lokalne zmiany cache'u (optymistyczna aktualizacja i jej cofnięcie).
 */
import type { AlertMute, MuteTarget, Strategies, Strategy, Timeframe } from './types'
import { TIMEFRAMES } from './types'

/** Klucz reguły — do porównań i do śledzenia trwających mutacji. */
export function muteKey({ strategy, symbol, timeframe }: MuteTarget): string {
  return JSON.stringify([strategy, symbol, timeframe])
}

function sameTarget(mute: AlertMute, target: MuteTarget): boolean {
  return (
    mute.strategy === target.strategy &&
    mute.symbol === target.symbol &&
    mute.timeframe === target.timeframe
  )
}

/** Stan komórki [para × strategia]. */
export type CellMutes = {
  /** Reguła „wszystkie interwały”, jeśli istnieje. */
  all: AlertMute | null
  /** Reguły per interwał, w kolejności od najkrótszego interwału. */
  byTimeframe: AlertMute[]
}

export function cellMutes(strategy: Strategy, symbol: string): CellMutes {
  let all: AlertMute | null = null
  const byTimeframe: AlertMute[] = []

  for (const mute of strategy.mutes) {
    if (mute.symbol !== symbol) continue
    if (mute.timeframe === null) all = mute
    else byTimeframe.push(mute)
  }

  byTimeframe.sort((a, b) => timeframeOrder(a.timeframe) - timeframeOrder(b.timeframe))
  return { all, byTimeframe }
}

function timeframeOrder(timeframe: Timeframe | null): number {
  return timeframe === null ? -1 : TIMEFRAMES.indexOf(timeframe)
}

/**
 * Interwały do pokazania w rozwinięciu komórki: wszystkie z YAML-a plus te
 * spoza niego, na których istnieje reguła. Reguła spoza YAML-a nie jest
 * martwa — pre-touch alerty niosą interwał z zahardkodowanej listy.
 */
export function cellTimeframes(strategy: Strategy, cell: CellMutes): Timeframe[] {
  const shown = new Set<Timeframe>(strategy.timeframes)
  for (const mute of cell.byTimeframe) {
    if (mute.timeframe !== null) shown.add(mute.timeframe)
  }
  return TIMEFRAMES.filter((timeframe) => shown.has(timeframe))
}

function mapStrategy(
  data: Strategies,
  name: string,
  update: (mutes: AlertMute[]) => AlertMute[],
): Strategies {
  return {
    ...data,
    strategies: data.strategies.map((strategy) =>
      strategy.name === name ? { ...strategy, mutes: update(strategy.mutes) } : strategy,
    ),
  }
}

/** Dodaje regułę albo podmienia istniejącą o tym samym adresie (np. na wersję z serwera). */
export function withMute(data: Strategies, mute: AlertMute): Strategies {
  return mapStrategy(data, mute.strategy, (mutes) => [
    ...mutes.filter((existing) => !sameTarget(existing, mute)),
    mute,
  ])
}

export function withoutMute(data: Strategies, target: MuteTarget): Strategies {
  return mapStrategy(data, target.strategy, (mutes) =>
    mutes.filter((existing) => !sameTarget(existing, target)),
  )
}

export function findMute(data: Strategies, target: MuteTarget): AlertMute | null {
  const strategy = data.strategies.find((candidate) => candidate.name === target.strategy)
  return strategy?.mutes.find((mute) => sameTarget(mute, target)) ?? null
}

/** Ile strategii ma regułę „wszystkie interwały” na danej parze. */
export type PairMutes = { muted: number; total: number }

export function pairMutes(data: Strategies, symbol: string): PairMutes {
  const muted = data.strategies.filter((strategy) => cellMutes(strategy, symbol).all !== null)
  return { muted: muted.length, total: data.strategies.length }
}

/** Reguły „wszystkie interwały” wszystkich strategii na parze — także wyłączonych w YAML-u. */
export function pairTargets(data: Strategies, symbol: string): MuteTarget[] {
  return data.strategies.map((strategy) => ({ strategy: strategy.name, symbol, timeframe: null }))
}

/**
 * Reguły do zmiany przy przełączeniu całej pary: wyciszenie zakłada tylko
 * brakujące, odciszenie zdejmuje tylko istniejące. Reguł per interwał to nie
 * dotyczy — są niezależne i zostają, jak przy pojedynczej komórce.
 */
export function pairChanges(data: Strategies, symbol: string, muted: boolean): MuteTarget[] {
  return pairTargets(data, symbol).filter((target) => (findMute(data, target) !== null) !== muted)
}
