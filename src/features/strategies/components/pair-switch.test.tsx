import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import App from '@/App'
import { renderWithProviders } from '@/test/render'

import { strategiesFixture } from '../fixtures'
import { pairTargets, withMute, withoutMute } from '../mutes'
import type { Strategies, Timeframe } from '../types'
import { TIMEFRAMES } from '../types'

function openStrategies() {
  window.history.pushState({}, '', '/#strategie')
}

function pairSwitch(symbol: string) {
  return screen.getByRole('switch', { name: `Wycisz ${symbol} na wszystkich strategiach` })
}

function allSwitch(strategy: string, symbol: string) {
  return screen.getByRole('switch', {
    name: `Wycisz ${strategy} na ${symbol} — wszystkie interwały`,
  })
}

function row(symbol: string) {
  const header = screen.getByRole('rowheader', { name: new RegExp(`^${symbol}`) })
  const tr = header.closest('tr')
  if (!tr) throw new Error(`Brak wiersza ${symbol}`)
  return within(tr)
}

beforeEach(() => {
  window.localStorage.clear()
})

afterEach(() => {
  window.history.pushState({}, '', '/')
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('stan przełącznika pary', () => {
  it('bez reguł jest wyłączony i bez podpisu', async () => {
    openStrategies()
    renderWithProviders(<App />)
    await screen.findByRole('table')

    expect(pairSwitch('BTCUSDT')).not.toBeChecked()
    expect(row('BTCUSDT').queryByText(/częściowo/)).not.toBeInTheDocument()
  })

  // Reguła per interwał (H4 na NQ) nie jest wyciszeniem strategii na parze.
  it('reguła per interwał nie daje stanu częściowego', async () => {
    openStrategies()
    renderWithProviders(<App />)
    await screen.findByRole('table')

    expect(pairSwitch('CME_MINI:NQ1!')).not.toBeChecked()
    expect(row('CME_MINI:NQ1!').queryByText(/częściowo/)).not.toBeInTheDocument()
  })

  it('część strategii to stan częściowy z liczbą, przełącznik wyłączony', async () => {
    openStrategies()
    renderWithProviders(<App />)
    await screen.findByRole('table')

    expect(pairSwitch('GOLD')).not.toBeChecked()
    expect(pairSwitch('GOLD')).toHaveAccessibleDescription('częściowo (1/5)')
  })

  it('kliknięcie w stanie częściowym wycisza resztę — także wyłączone strategie', async () => {
    openStrategies()
    const user = userEvent.setup()
    renderWithProviders(<App />)
    await screen.findByRole('table')

    await user.click(pairSwitch('GOLD'))

    expect(pairSwitch('GOLD')).toBeChecked()
    expect(row('GOLD').queryByText(/częściowo/)).not.toBeInTheDocument()
    for (const { strategy } of pairTargets(strategiesFixture(), 'GOLD')) {
      expect(allSwitch(strategy, 'GOLD')).toBeChecked()
    }
  })

  it('wyłączenie zdejmuje reguły „wszystkie”, a reguły per interwał zostają', async () => {
    openStrategies()
    const user = userEvent.setup()
    renderWithProviders(<App />)
    await screen.findByRole('table')

    await user.click(pairSwitch('TAOUSDT'))
    expect(pairSwitch('TAOUSDT')).toBeChecked()

    await user.click(pairSwitch('TAOUSDT'))

    expect(pairSwitch('TAOUSDT')).not.toBeChecked()
    expect(allSwitch('FVG_LTF_CONFIRMATION', 'TAOUSDT')).not.toBeChecked()
    // Podpis reguły H1 w zwiniętej komórce FVG_LTF_CONFIRMATION × TAOUSDT.
    expect(row('TAOUSDT').getByText('wyciszone: H1')).toBeInTheDocument()
  })
})

/**
 * Atrapa backendu z prawdziwym stanem: PUT dodaje regułę, DELETE ją zdejmuje,
 * GET oddaje to, co jest. Strategie z `failing` odpowiadają 404 na mutacje.
 */
function stubBackend(initial: Strategies, failing: ReadonlySet<string> = new Set()) {
  let state = initial
  const mutations: string[] = []

  vi.stubGlobal('fetch', (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost')
    const method = init?.method ?? 'GET'

    if (method === 'GET') return Promise.resolve(json(state))

    mutations.push(`${method} ${url.pathname}${url.search}`)
    const strategy = decodeURIComponent(url.pathname.split('/')[3] ?? '')
    const symbol = url.searchParams.get('symbol') ?? ''
    const raw = url.searchParams.get('timeframe')
    const timeframe = TIMEFRAMES.find((candidate): candidate is Timeframe => candidate === raw)
    const target = { strategy, symbol, timeframe: timeframe ?? null }

    if (failing.has(strategy)) {
      return Promise.resolve(
        json({ error: 'unknown_strategy', message: `Nieznana strategia ${strategy}.` }, 404),
      )
    }
    if (method === 'DELETE') {
      state = withoutMute(state, target)
      return Promise.resolve(new Response(null, { status: 204 }))
    }
    const mute = { ...target, mutedAt: '2026-11-28T12:00:00Z', mutedBy: 'owner@example.com' }
    state = withMute(state, mute)
    return Promise.resolve(json(mute))
  })

  return mutations
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('przełącznik pary na API', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_MOCK', '')
  })

  it('ze stanu częściowego wysyła PUT tylko dla brakujących strategii', async () => {
    const mutations = stubBackend(strategiesFixture())
    openStrategies()
    const user = userEvent.setup()
    renderWithProviders(<App />)
    await screen.findByRole('table')

    await user.click(pairSwitch('GOLD'))

    await waitFor(() => expect(mutations).toHaveLength(4))
    await waitFor(() => expect(pairSwitch('GOLD')).toBeEnabled())
    expect(mutations.sort()).toEqual([
      'PUT /api/strategies/DOUBLE_DIVERGENCE_STRATEGY/mutes?symbol=GOLD',
      'PUT /api/strategies/FVG_KEYLEVEL_DIVERGENCE_STRATEGY/mutes?symbol=GOLD',
      'PUT /api/strategies/FVG_LTF_CONFIRMATION/mutes?symbol=GOLD',
      'PUT /api/strategies/GRINDER_POSITION_W1_H4/mutes?symbol=GOLD',
    ])
    expect(pairSwitch('GOLD')).toBeChecked()
  })

  it('wyłączenie wysyła DELETE bez timeframe, reguła H1 zostaje', async () => {
    const full = pairTargets(strategiesFixture(), 'TAOUSDT').reduce(
      (data, target) =>
        withMute(data, { ...target, mutedAt: '2026-11-28T09:00:00Z', mutedBy: null }),
      strategiesFixture(),
    )
    const mutations = stubBackend(full)
    openStrategies()
    const user = userEvent.setup()
    renderWithProviders(<App />)
    await screen.findByRole('table')
    expect(pairSwitch('TAOUSDT')).toBeChecked()

    await user.click(pairSwitch('TAOUSDT'))

    await waitFor(() => expect(mutations).toHaveLength(5))
    await waitFor(() => expect(pairSwitch('TAOUSDT')).toBeEnabled())
    expect(mutations.every((call) => call.startsWith('DELETE '))).toBe(true)
    expect(mutations.some((call) => call.includes('timeframe'))).toBe(false)
    expect(pairSwitch('TAOUSDT')).not.toBeChecked()
    expect(row('TAOUSDT').getByText('wyciszone: H1')).toBeInTheDocument()
  })

  /**
   * Dwie z czterech mutacji padają. Cofamy tylko te dwie komórki — udane
   * zostają wyciszone — a każda porażka ma własną linię z komunikatem backendu.
   */
  it('przy częściowej porażce cofa tylko nieudane komórki', async () => {
    stubBackend(
      strategiesFixture(),
      new Set(['DOUBLE_DIVERGENCE_STRATEGY', 'GRINDER_POSITION_W1_H4']),
    )
    openStrategies()
    const user = userEvent.setup()
    renderWithProviders(<App />)
    await screen.findByRole('table')

    await user.click(pairSwitch('GOLD'))

    expect(await screen.findByText('Nie udało się zmienić 2 wyciszeń')).toBeInTheDocument()
    expect(screen.getByText(/Nieznana strategia DOUBLE_DIVERGENCE_STRATEGY\./)).toBeInTheDocument()
    expect(screen.getByText(/Nieznana strategia GRINDER_POSITION_W1_H4\./)).toBeInTheDocument()

    await waitFor(() => expect(pairSwitch('GOLD')).toBeEnabled())
    expect(allSwitch('DOUBLE_DIVERGENCE_STRATEGY', 'GOLD')).not.toBeChecked()
    expect(allSwitch('GRINDER_POSITION_W1_H4', 'GOLD')).not.toBeChecked()
    expect(allSwitch('FVG_KEYLEVEL_DIVERGENCE_STRATEGY', 'GOLD')).toBeChecked()
    expect(allSwitch('FVG_LTF_CONFIRMATION', 'GOLD')).toBeChecked()
    expect(pairSwitch('GOLD')).not.toBeChecked()
    expect(pairSwitch('GOLD')).toHaveAccessibleDescription('częściowo (3/5)')
  })
})
