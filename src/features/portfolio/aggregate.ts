import { OTHER_SLICE_NAME } from './palette'
import type { Position } from './types'

/**
 * Donut części-do-całości czyta się tylko przy małej liczbie segmentów,
 * więc ring nigdy nie przekracza 6 wycinków: top 5 + „Inne”.
 */
export const MAX_DONUT_SLICES = 6

/**
 * Jeden wycinek donuta: aktywo zsumowane ze wszystkich miejsc, w których leży.
 * Skąd się wzięło, donut nie mówi — podział na źródła jest w tabeli pozycji.
 */
export type AssetSlice = {
  name: string
  value: number
  /** Frakcja, jak w `Position.pct`. */
  pct: number
}

/**
 * Aktywa, które w donucie liczą się jako inne. `USD` to kapitał konta perpsów
 * na Hyperliquid (equity po niezrealizowanym PnL, wyceniane ceną USDC) —
 * użytkownik chce go widzieć razem z leżącymi USDC jako jeden wycinek dolarów.
 * W tabeli pozycji zostaje osobnym wierszem `USD`.
 */
const SLICE_ALIASES: Record<string, string> = {
  USD: 'USDC',
}

function sliceName(asset: string): string {
  return SLICE_ALIASES[asset] ?? asset
}

/**
 * Sumuje pozycje po symbolu aktywa. Backend nazywa aktywa już po tym, czym
 * naprawdę są (`UBTC` z Hyperliquid przychodzi jako `BTC`, `UETH` jako `ETH`),
 * więc symbol wystarcza za klucz: BTC z Trezora i z Hyperliquid to jeden
 * wycinek, TAO ze stakingu i z Coinbase drugi. `USD` z perpsów wpada do
 * `USDC` (`SLICE_ALIASES`).
 */
export function groupByAsset(positions: readonly Position[]): AssetSlice[] {
  const byAsset = new Map<string, AssetSlice>()

  for (const position of positions) {
    const name = sliceName(position.asset)
    const entry = byAsset.get(name) ?? { name, value: 0, pct: 0 }
    entry.value += position.value
    entry.pct += position.pct
    byAsset.set(name, entry)
  }

  return [...byAsset.values()]
}

/** Sortuje malejąco i przy więcej niż sześciu wycinkach scala ogon w „Inne”. */
export function groupSlices(slices: readonly AssetSlice[]): AssetSlice[] {
  const sorted = [...slices].sort((a, b) => b.value - a.value)

  if (sorted.length <= MAX_DONUT_SLICES) {
    return sorted
  }

  const visible = sorted.slice(0, MAX_DONUT_SLICES - 1)
  const rest = sorted.slice(MAX_DONUT_SLICES - 1)

  const other: AssetSlice = {
    name: OTHER_SLICE_NAME,
    value: rest.reduce((sum, slice) => sum + slice.value, 0),
    pct: rest.reduce((sum, slice) => sum + slice.pct, 0),
  }

  return [...visible, other]
}

export type PositionSortKey = 'asset' | 'source' | 'amount' | 'price' | 'value'

export type SortDirection = 'asc' | 'desc'

export type PositionSort = {
  key: PositionSortKey
  direction: SortDirection
}

export const DEFAULT_POSITION_SORT: PositionSort = { key: 'value', direction: 'desc' }

export function sortPositions(positions: readonly Position[], sort: PositionSort): Position[] {
  const factor = sort.direction === 'asc' ? 1 : -1

  return [...positions].sort((a, b) => {
    switch (sort.key) {
      case 'asset':
        return factor * a.asset.localeCompare(b.asset, 'pl')
      case 'source':
        // Przy tym samym źródle rozstrzyga sieć — inaczej kolejność skakałaby losowo.
        return (
          factor *
          (a.source.localeCompare(b.source, 'pl') || a.network.localeCompare(b.network, 'pl'))
        )
      case 'amount':
        return factor * (a.amount - b.amount)
      case 'price':
        return factor * (a.price - b.price)
      case 'value':
        return factor * (a.value - b.value)
    }
  })
}

/** Kliknięcie w nagłówek: ta sama kolumna odwraca kierunek, nowa startuje malejąco. */
export function nextSort(current: PositionSort, key: PositionSortKey): PositionSort {
  if (current.key !== key) {
    return { key, direction: key === 'asset' || key === 'source' ? 'asc' : 'desc' }
  }
  return { key, direction: current.direction === 'asc' ? 'desc' : 'asc' }
}
