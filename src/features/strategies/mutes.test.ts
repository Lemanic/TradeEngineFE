import { describe, expect, it } from 'vitest'

import { strategiesFixture } from './fixtures'
import {
  cellMutes,
  cellTimeframes,
  findMute,
  pairChanges,
  pairMutes,
  withMute,
  withoutMute,
} from './mutes'
import type { Strategy } from './types'

function strategy(name: string): Strategy {
  const found = strategiesFixture().strategies.find((candidate) => candidate.name === name)
  if (!found) throw new Error(`Brak strategii ${name} w fixtures`)
  return found
}

describe('cellMutes', () => {
  it('rozdziela regułę „wszystkie” od reguł per interwał', () => {
    const cell = cellMutes(strategy('FVG_LTF_CONFIRMATION'), 'TAOUSDT')

    expect(cell.all?.mutedBy).toBe('owner@example.com')
    expect(cell.byTimeframe.map((mute) => mute.timeframe)).toEqual(['H1'])
  })

  it('nie miesza par', () => {
    const cell = cellMutes(strategy('FVG_LTF_CONFIRMATION'), 'BTCUSDT')

    expect(cell).toEqual({ all: null, byTimeframe: [] })
  })
})

describe('cellTimeframes', () => {
  // Pre-touch alert niesie M5, choć YAML ma [H1, H4] — reguła musi być widoczna.
  it('dokłada interwał spoza YAML-a w kolejności od najkrótszego', () => {
    const fvg = strategy('FVG_KEYLEVEL_DIVERGENCE_STRATEGY')

    expect(cellTimeframes(fvg, cellMutes(fvg, 'BTCUSDT'))).toEqual(['M5', 'H1', 'H4'])
    expect(cellTimeframes(fvg, cellMutes(fvg, 'GOLD'))).toEqual(['H1', 'H4'])
  })
})

describe('withMute / withoutMute', () => {
  const target = { strategy: 'FVG_LTF_CONFIRMATION', symbol: 'TAOUSDT', timeframe: 'H1' } as const

  it('podmienia regułę o tym samym adresie zamiast jej dublować', () => {
    const data = strategiesFixture()
    const fromServer = { ...target, mutedAt: '2026-11-28T11:00:00Z', mutedBy: 'a@example.com' }

    const next = withMute(data, fromServer)

    expect(findMute(next, target)).toEqual(fromServer)
    expect(next.strategies.find((s) => s.name === target.strategy)?.mutes).toHaveLength(2)
  })

  // Reguły są niezależne: zdjęcie H1 nie rusza „wszystkich” i odwrotnie.
  it('usuwa dokładnie jedną regułę', () => {
    const data = strategiesFixture()

    const withoutH1 = withoutMute(data, target)
    expect(findMute(withoutH1, target)).toBeNull()
    expect(findMute(withoutH1, { ...target, timeframe: null })).not.toBeNull()

    const withoutAll = withoutMute(data, { ...target, timeframe: null })
    expect(findMute(withoutAll, target)).not.toBeNull()
  })

  it('nie mutuje wejścia', () => {
    const data = strategiesFixture()
    const before = structuredClone(data)

    withoutMute(withMute(data, { ...target, timeframe: 'M1', mutedAt: '', mutedBy: null }), target)

    expect(data).toEqual(before)
  })
})

describe('pairMutes / pairChanges', () => {
  it('liczy strategie z regułą „wszystkie” na parze', () => {
    const data = strategiesFixture()

    expect(pairMutes(data, 'GOLD')).toEqual({ muted: 1, total: 5 })
    expect(pairMutes(data, 'BTCUSDT')).toEqual({ muted: 0, total: 5 })
    // Reguła per interwał (H4) nie liczy się jako wyciszenie całej strategii.
    expect(pairMutes(data, 'CME_MINI:NQ1!')).toEqual({ muted: 0, total: 5 })
  })

  it('wyciszenie zakłada tylko brakujące reguły, także na wyłączonych strategiach', () => {
    const targets = pairChanges(strategiesFixture(), 'GOLD', true)

    expect(targets.map((target) => target.strategy)).toEqual([
      'DOUBLE_DIVERGENCE_STRATEGY',
      'FVG_KEYLEVEL_DIVERGENCE_STRATEGY',
      'GRINDER_POSITION_W1_H4',
      'FVG_LTF_CONFIRMATION',
    ])
    expect(targets.every((target) => target.timeframe === null)).toBe(true)
  })

  it('odciszenie zdejmuje tylko istniejące reguły „wszystkie”', () => {
    expect(pairChanges(strategiesFixture(), 'TAOUSDT', false)).toEqual([
      { strategy: 'FVG_LTF_CONFIRMATION', symbol: 'TAOUSDT', timeframe: null },
    ])
  })
})
