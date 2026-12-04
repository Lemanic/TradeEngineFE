import { screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'

import { PRIVACY_STORAGE_KEY } from '@/lib/privacy'
import { renderWithProviders } from '@/test/render'

import type { Invested, Summary } from '../types'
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
        invested={null}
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
    renderWithProviders(
      <KpiTiles change={CHANGE} ath={null} invested={null} total={TOTAL} currency="USD" />,
    )

    const tile = within(athTile())

    expect(tile.getByText('brak danych')).toBeInTheDocument()
    expect(tile.queryByText(/od ATH/)).not.toBeInTheDocument()
  })
})

const GAIN: Invested = { value: 40000, pnl: { abs: 7899.88, pct: 0.197497 } }
const LOSS: Invested = { value: 50000, pnl: { abs: -2100.12, pct: -0.0420024 } }

function renderWithInvested(invested: Invested | null) {
  renderWithProviders(
    <KpiTiles change={CHANGE} ath={null} invested={invested} total={TOTAL} currency="USD" />,
  )
}

function investedTile(): HTMLElement {
  const tile = screen.getByText('Od wpłat').parentElement
  if (!tile) throw new Error('kafelek „Od wpłat” nie ma kontenera')
  return tile
}

describe('kafelek „Od wpłat”', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('pokazuje zysk ze strzałką i znakiem oraz wpłaconą kwotę', () => {
    renderWithInvested(GAIN)

    const tile = investedTile()
    expect(within(tile).getByText('wzrost')).toBeInTheDocument()
    expect(tile).toHaveTextContent(/\+7899,88\s?USD/)
    expect(tile).toHaveTextContent(/\+19,75\s?%/)
    expect(tile).toHaveTextContent(/wpłacono 40 000,00\s?USD/)
  })

  it('przy stracie ma minus i „spadek” — nie tylko kolor', () => {
    renderWithInvested(LOSS)

    const tile = investedTile()
    expect(within(tile).getByText('spadek')).toBeInTheDocument()
    expect(tile).toHaveTextContent(/[-−]2100,12\s?USD/)
    expect(tile).toHaveTextContent(/[-−]4,20\s?%/)
  })

  // Kafelek zostaje na siatce, żeby układ nie przeskakiwał zależnie od danych.
  it('bez wpłat zostaje na siatce z „brak danych”', () => {
    renderWithInvested(null)

    const tile = within(investedTile())
    expect(tile.getByText('brak danych')).toBeInTheDocument()
    expect(tile.queryByText(/wpłacono/)).not.toBeInTheDocument()
  })

  it('w trybie prywatnym maskuje kwoty, ale zostawia procent', () => {
    window.localStorage.setItem(PRIVACY_STORAGE_KEY, '1')
    renderWithInvested(GAIN)

    const tile = investedTile()
    expect(tile).not.toHaveTextContent(/40 000|7899/)
    expect(within(tile).getAllByText('•••••')).toHaveLength(2)
    expect(tile).toHaveTextContent(/\+19,75\s?%/)
  })
})
