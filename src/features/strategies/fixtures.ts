/**
 * DANE TESTOWE widoku strategii. Odwzorowują dane z backendu w profilu dev,
 * plus jedną regułę na interwale spoza YAML-a, której tam nie ma.
 */
import type { AlertMute, Strategies, Timeframe } from './types'

const MUTED_AT = '2026-11-28T09:15:00Z'

function mute(
  strategy: string,
  symbol: string,
  timeframe: Timeframe | null,
  mutedBy: string | null = null,
): AlertMute {
  return { strategy, symbol, timeframe, mutedAt: MUTED_AT, mutedBy }
}

export function strategiesFixture(): Strategies {
  return {
    symbols: ['BTCUSDT', 'CME_MINI:NQ1!', 'GOLD', 'TAOUSDT', 'USDPLN'],
    strategies: [
      {
        name: 'DOUBLE_DIVERGENCE_STRATEGY',
        enabled: false,
        timeframes: ['M15', 'M30', 'H1', 'H2', 'H4', 'H8', 'H12', 'D1'],
        mutes: [mute('DOUBLE_DIVERGENCE_STRATEGY', 'CME_MINI:NQ1!', 'H4')],
      },
      {
        name: 'FVG_KEYLEVEL_DIVERGENCE_STRATEGY',
        enabled: false,
        timeframes: ['H1', 'H4'],
        // Pre-touch alert niesie interwał dywergencji z listy M5/M15, nie z YAML-a.
        mutes: [mute('FVG_KEYLEVEL_DIVERGENCE_STRATEGY', 'BTCUSDT', 'M5')],
      },
      {
        name: 'GRINDER_SWING_D1_H1',
        enabled: false,
        timeframes: ['H1'],
        mutes: [mute('GRINDER_SWING_D1_H1', 'GOLD', null)],
      },
      {
        name: 'GRINDER_POSITION_W1_H4',
        enabled: false,
        timeframes: ['H4'],
        mutes: [],
      },
      {
        name: 'FVG_LTF_CONFIRMATION',
        enabled: true,
        timeframes: ['M1', 'M3', 'M5', 'M15', 'H1', 'H4'],
        mutes: [
          mute('FVG_LTF_CONFIRMATION', 'TAOUSDT', null, 'owner@example.com'),
          mute('FVG_LTF_CONFIRMATION', 'TAOUSDT', 'H1'),
        ],
      },
    ],
  }
}

/** Żadnych par z ostatnich 30 dni i żadnych reguł — strategie są, wierszy nie ma. */
export function emptyStrategiesFixture(): Strategies {
  const full = strategiesFixture()
  return {
    symbols: [],
    strategies: full.strategies.map((strategy) => ({ ...strategy, mutes: [] })),
  }
}
