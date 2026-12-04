import { describe, expect, it } from 'vitest'

import {
  type AssetSlice,
  DEFAULT_POSITION_SORT,
  groupByAsset,
  groupSlices,
  MAX_DONUT_SLICES,
  nextSort,
  sortPositions,
} from './aggregate'
import { OTHER_SLICE_NAME } from './palette'
import type { Position } from './types'

function source(name: string, value: number, pct: number): AssetSlice {
  return { name, value, pct }
}

function position(asset: string, source: string, value: number, amount: number, pct = 0): Position {
  return {
    source,
    network: 'ethereum',
    asset,
    amount,
    price: amount === 0 ? 0 : value / amount,
    value,
    pct,
    stale: false,
  }
}

describe('groupByAsset', () => {
  it('sumuje to samo aktywo z różnych źródeł w jeden wycinek', () => {
    const slices = groupByAsset([
      position('BTC', 'Trezor', 1916.86, 0.0378, 0.25),
      position('BTC', 'Hyperliquid', 300, 0.006, 0.04),
      position('TAO', 'TAO staking', 3061.06, 18.59, 0.4),
      position('TAO', 'Coinbase', 120, 0.73, 0.015),
    ])

    const btc = slices.find((slice) => slice.name === 'BTC')
    const tao = slices.find((slice) => slice.name === 'TAO')

    expect(slices).toHaveLength(2)
    expect(btc?.value).toBeCloseTo(2216.86, 10)
    expect(btc?.pct).toBeCloseTo(0.29, 10)
    expect(tao?.value).toBeCloseTo(3181.06, 10)
  })

  it('sumuje to samo aktywo z jednego źródła w kilku sieciach', () => {
    const slices = groupByAsset([
      position('ETH', 'Rabby', 9001.35, 2.41),
      position('ETH', 'Rabby', 7796.81, 2.0875),
    ])

    expect(slices).toHaveLength(1)
    expect(slices[0]?.value).toBeCloseTo(16798.16, 10)
  })

  // USD to kapitał na perpach Hyperliquid — użytkownik liczy go razem
  // z leżącymi USDC jako jeden wycinek dolarów.
  it('wlicza USD z perpsów do wycinka USDC', () => {
    const slices = groupByAsset([
      position('USDC', 'Hyperliquid', 1486.85, 1487.165, 0.19),
      position('USD', 'Hyperliquid', 500, 500, 0.065),
      position('USDC', 'Coinbase', 49.93, 49.94, 0.006),
    ])

    expect(slices).toHaveLength(1)
    expect(slices[0]?.name).toBe('USDC')
    expect(slices[0]?.value).toBeCloseTo(2036.78, 10)
    expect(slices[0]?.pct).toBeCloseTo(0.261, 10)
  })

  it('nie skleja z USDC niczego poza USD', () => {
    const slices = groupByAsset([
      position('USDC', 'Rabby', 100, 100),
      position('USDT', 'Rabby', 50, 50),
    ])

    expect(slices.map((slice) => slice.name).sort()).toEqual(['USDC', 'USDT'])
  })

  it('zachowuje całą wartość portfela', () => {
    const positions = [
      position('BTC', 'Trezor', 100, 1),
      position('BTC', 'Hyperliquid', 50, 1),
      position('ETH', 'Rabby', 25, 1),
    ]

    expect(groupByAsset(positions).reduce((sum, slice) => sum + slice.value, 0)).toBe(175)
  })
})

describe('groupSlices', () => {
  it('sortuje malejąco i nie scala, gdy wycinków jest najwyżej sześć', () => {
    const grouped = groupSlices([
      source('TRB', 2400, 0.05),
      source('ETH', 20198, 0.42),
      source('BTC', 15300, 0.32),
    ])

    expect(grouped.map((item) => item.name)).toEqual(['ETH', 'BTC', 'TRB'])
    expect(grouped).toHaveLength(3)
  })

  it('scala najmniejsze wycinki w „Inne”, gdy jest ich więcej niż sześć', () => {
    const many = [
      source('A', 100, 0.4),
      source('B', 80, 0.2),
      source('C', 60, 0.15),
      source('D', 40, 0.1),
      source('E', 20, 0.08),
      source('F', 10, 0.05),
      source('G', 5, 0.02),
    ]

    const grouped = groupSlices(many)

    expect(grouped).toHaveLength(MAX_DONUT_SLICES)
    expect(grouped.at(-1)?.name).toBe(OTHER_SLICE_NAME)
    // „Inne” zbiera F i G.
    expect(grouped.at(-1)?.value).toBe(15)
    expect(grouped.at(-1)?.pct).toBeCloseTo(0.07, 10)
  })

  it('zachowuje całą wartość portfela po scaleniu', () => {
    const many = Array.from({ length: 9 }, (_, index) => source(`S${index}`, 10 * (index + 1), 0.1))
    const total = many.reduce((sum, item) => sum + item.value, 0)

    expect(groupSlices(many).reduce((sum, item) => sum + item.value, 0)).toBe(total)
  })
})

describe('sortPositions', () => {
  const positions = [
    position('ETH', 'Rabby', 9001.35, 2.41),
    position('BCH', 'Trezor', 11000.05, 21.5),
    position('TAO', 'TAO staking', 10000.8, 27.78),
  ]

  it('domyślnie sortuje malejąco po wartości', () => {
    expect(sortPositions(positions, DEFAULT_POSITION_SORT).map((item) => item.asset)).toEqual([
      'BCH',
      'TAO',
      'ETH',
    ])
  })

  it('sortuje rosnąco po wartości', () => {
    expect(
      sortPositions(positions, { key: 'value', direction: 'asc' }).map((item) => item.asset),
    ).toEqual(['ETH', 'TAO', 'BCH'])
  })

  it('sortuje po nazwie aktywa i po ilości', () => {
    expect(
      sortPositions(positions, { key: 'asset', direction: 'asc' }).map((item) => item.asset),
    ).toEqual(['BCH', 'ETH', 'TAO'])
    expect(
      sortPositions(positions, { key: 'amount', direction: 'desc' }).map((item) => item.asset),
    ).toEqual(['TAO', 'BCH', 'ETH'])
  })

  it('nie modyfikuje tablicy wejściowej', () => {
    const input = [...positions]
    sortPositions(input, { key: 'asset', direction: 'asc' })
    expect(input.map((item) => item.asset)).toEqual(['ETH', 'BCH', 'TAO'])
  })
})

describe('nextSort', () => {
  it('nowa kolumna liczbowa startuje malejąco, tekstowa rosnąco', () => {
    expect(nextSort({ key: 'value', direction: 'desc' }, 'amount')).toEqual({
      key: 'amount',
      direction: 'desc',
    })
    expect(nextSort({ key: 'value', direction: 'desc' }, 'asset')).toEqual({
      key: 'asset',
      direction: 'asc',
    })
  })

  it('ta sama kolumna odwraca kierunek', () => {
    expect(nextSort({ key: 'value', direction: 'desc' }, 'value')).toEqual({
      key: 'value',
      direction: 'asc',
    })
  })
})
