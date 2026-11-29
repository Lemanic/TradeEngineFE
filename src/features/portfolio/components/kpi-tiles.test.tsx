import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { renderWithProviders } from '@/test/render'

import type { Summary } from '../types'
import { KpiTiles } from './kpi-tiles'

const CHANGE: Summary['change'] = {
  h24: { abs: 349.55, pct: 0.007351 },
  d7: null,
  d30: null,
}

const TOTAL = 47899.88

/**
 * Zapytania są zawężone do kafelka ATH: kafelki 7 d i 30 d bez zmiany
 * renderują to samo „brak danych”.
 */
function athTile(): HTMLElement {
  const label = screen.getByText('Maksimum (ATH)')
  const tile = label.parentElement
  if (!tile) throw new Error('kafelek ATH nie ma kontenera')
  return tile
}

describe('kafelek ATH', () => {
  it('pokazuje szczyt i spadek od niego', () => {
    renderWithProviders(
      <KpiTiles
        change={CHANGE}
        ath={{ value: 52213.54, at: '2026-05-07T05:00:00Z' }}
        total={TOTAL}
        currency="USD"
      />,
    )

    const tile = within(athTile())

    expect(tile.getByText(/52\s?213,54/)).toBeInTheDocument()
    expect(tile.getByText(/od ATH/)).toHaveTextContent('-8,26%')
  })

  /**
   * Na świeżej bazie backend zwraca `ath: null`. Przed poprawką kafelek
   * sięgał po `ath.value` i wywracał cały widok TypeError-em, przez co
   * użytkownik widział „nie udało się pobrać danych” przy poprawnych danych.
   */
  it('bez szczytu mówi „brak danych”, nie wywraca widoku', () => {
    renderWithProviders(<KpiTiles change={CHANGE} ath={null} total={TOTAL} currency="USD" />)

    const tile = within(athTile())

    expect(tile.getByText('brak danych')).toBeInTheDocument()
    expect(tile.queryByText(/od ATH/)).not.toBeInTheDocument()
  })
})
