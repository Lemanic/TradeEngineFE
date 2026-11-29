import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import App from '@/App'
import { renderWithProviders } from '@/test/render'

import { strategiesFixture } from '../fixtures'

function openStrategies(search = '') {
  window.history.pushState({}, '', `/${search}#strategie`)
}

function allSwitch(strategy: string, symbol: string) {
  return screen.getByRole('switch', {
    name: `Wycisz ${strategy} na ${symbol} — wszystkie interwały`,
  })
}

function intervals(strategy: string, symbol: string) {
  return within(screen.getByRole('group', { name: `Interwały ${strategy} na ${symbol}` }))
}

beforeEach(() => {
  window.localStorage.clear()
})

afterEach(() => {
  window.history.pushState({}, '', '/')
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('nawigacja', () => {
  it('przechodzi do strategii przez hash, bez zmiany ścieżki', async () => {
    window.history.pushState({}, '', '/')
    const user = userEvent.setup()
    renderWithProviders(<App />)

    expect(screen.getByRole('link', { name: 'Portfel' })).toHaveAttribute('aria-current', 'page')

    await user.click(screen.getByRole('link', { name: 'Strategie' }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Strategie / alerty' }),
    ).toBeInTheDocument()
    expect(window.location.pathname).toBe('/')
    expect(window.location.hash).toBe('#strategie')
  })
})

describe('macierz na danych testowych', () => {
  it('pokazuje reguły i wyłączone strategie', async () => {
    openStrategies()
    renderWithProviders(<App />)

    expect(await screen.findByRole('table')).toBeInTheDocument()
    expect(allSwitch('FVG_LTF_CONFIRMATION', 'TAOUSDT')).toBeChecked()
    expect(allSwitch('GRINDER_SWING_D1_H1', 'GOLD')).toBeChecked()
    expect(allSwitch('FVG_LTF_CONFIRMATION', 'BTCUSDT')).not.toBeChecked()
    // Cztery z pięciu strategii są wyłączone w YAML-u — przełączniki i tak działają.
    expect(screen.getAllByText('wyłączona')).toHaveLength(4)
    expect(allSwitch('GRINDER_SWING_D1_H1', 'GOLD')).toBeEnabled()
  })

  it('pokazuje ticker ze znakami specjalnymi bez zmian', async () => {
    openStrategies()
    renderWithProviders(<App />)

    expect(
      await screen.findByRole('button', { name: 'CME_MINI:NQ1!: pokaż interwały' }),
    ).toBeInTheDocument()
  })

  it('przełącznik wycisza wszystkie interwały', async () => {
    openStrategies()
    const user = userEvent.setup()
    renderWithProviders(<App />)
    await screen.findByRole('table')

    await user.click(allSwitch('FVG_LTF_CONFIRMATION', 'BTCUSDT'))

    expect(allSwitch('FVG_LTF_CONFIRMATION', 'BTCUSDT')).toBeChecked()
  })

  /**
   * Reguła „wszystkie” obejmuje każdy interwał, ale reguła H1 jest od niej
   * niezależna: zostaje aktywna i da się ją zdjąć osobno. Interwały bez
   * własnej reguły są zablokowane jako objęte — nie udają stanu „off”.
   */
  it('pod regułą „wszystkie” blokuje interwały bez własnej reguły', async () => {
    openStrategies()
    const user = userEvent.setup()
    renderWithProviders(<App />)
    await user.click(await screen.findByRole('button', { name: 'TAOUSDT: pokaż interwały' }))

    const group = intervals('FVG_LTF_CONFIRMATION', 'TAOUSDT')
    expect(screen.getAllByText('Objęte regułą „wszystkie interwały”.').length).toBeGreaterThan(0)
    expect(group.getByRole('button', { name: 'H1: wyciszone' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    const m1 = group.getByRole('button', { name: 'M1: objęte regułą „wszystkie interwały”' })
    expect(m1).toHaveAttribute('aria-disabled', 'true')

    // Kliknięcie objętego interwału nic nie zmienia — nie zakłada osobnej reguły.
    await user.click(m1)
    expect(group.queryByRole('button', { name: 'M1: wyciszone' })).not.toBeInTheDocument()

    // Zdjęcie „wszystkich” zostawia H1 i odblokowuje resztę.
    await user.click(allSwitch('FVG_LTF_CONFIRMATION', 'TAOUSDT'))

    expect(group.getByRole('button', { name: 'H1: wyciszone' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(group.getByRole('button', { name: 'M1: alerty idą' })).not.toHaveAttribute(
      'aria-disabled',
    )
  })

  /**
   * Zgłoszenie z produkcji: wciśnięty i niewciśnięty chip różniły się tylko
   * odcieniem tła, w ciemnym motywie nie do odróżnienia. Każdy stan ma teraz
   * własną nazwę dostępną i — poza otwartym — ikonę.
   */
  it('wyciszony, otwarty i objęty interwał mają różne nazwy i ikonę', async () => {
    openStrategies()
    const user = userEvent.setup()
    renderWithProviders(<App />)
    await user.click(await screen.findByRole('button', { name: 'TAOUSDT: pokaż interwały' }))
    await user.click(await screen.findByRole('button', { name: 'CME_MINI:NQ1!: pokaż interwały' }))

    const muted = intervals('DOUBLE_DIVERGENCE_STRATEGY', 'CME_MINI:NQ1!').getByRole('button', {
      name: 'H4: wyciszone',
    })
    const open = intervals('DOUBLE_DIVERGENCE_STRATEGY', 'CME_MINI:NQ1!').getByRole('button', {
      name: 'H1: alerty idą',
    })
    const covered = intervals('FVG_LTF_CONFIRMATION', 'TAOUSDT').getByRole('button', {
      name: 'M1: objęte regułą „wszystkie interwały”',
    })

    expect(muted).toHaveAttribute('aria-pressed', 'true')
    expect(open).toHaveAttribute('aria-pressed', 'false')
    expect(covered).toHaveAttribute('aria-pressed', 'false')

    expect(muted.querySelector('svg')).not.toBeNull()
    expect(covered.querySelector('svg')).not.toBeNull()
    expect(open.querySelector('svg')).toBeNull()

    expect(muted.className).not.toBe(covered.className)
    expect(muted.className).not.toBe(open.className)
    expect(covered.className).not.toBe(open.className)
  })

  it('zwinięta komórka wypisuje wyciszone interwały słowami', async () => {
    openStrategies()
    renderWithProviders(<App />)
    await screen.findByRole('table')

    expect(screen.getByText('wyciszone: H4')).toBeInTheDocument()
    expect(screen.getByText('wyciszone: M5 (spoza YAML-a)')).toBeInTheDocument()
  })

  it('pokazuje regułę na interwale spoza YAML-a i pozwala ją zdjąć', async () => {
    openStrategies()
    const user = userEvent.setup()
    renderWithProviders(<App />)
    await user.click(await screen.findByRole('button', { name: 'BTCUSDT: pokaż interwały' }))

    const group = intervals('FVG_KEYLEVEL_DIVERGENCE_STRATEGY', 'BTCUSDT')
    const m5 = group.getByRole('button', { name: 'M5 (spoza YAML-a): wyciszone' })
    expect(m5).toHaveAttribute('aria-pressed', 'true')

    await user.click(m5)

    expect(group.queryByRole('button', { name: /M5/ })).not.toBeInTheDocument()
  })
})

describe('podglądy stanów przez ?state=', () => {
  it('empty mówi o braku par', async () => {
    openStrategies('?state=empty')
    renderWithProviders(<App />)

    expect(await screen.findByText('Brak par z ostatnich 30 dni')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('error pokazuje błąd i ponowienie, bez danych demo', async () => {
    openStrategies('?state=error')
    renderWithProviders(<App />)

    expect(await screen.findByText('Nie udało się pobrać strategii')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Spróbuj ponownie' })).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })
})

describe('macierz na API', () => {
  type Call = { method: string; url: string }
  let calls: Call[] = []

  function stubApi(onMutation: (call: Call) => Response) {
    calls = []
    vi.stubGlobal('fetch', (input: string | URL | Request, init?: RequestInit) => {
      const call = { method: init?.method ?? 'GET', url: String(input) }
      calls.push(call)
      if (call.method === 'GET') {
        return Promise.resolve(
          new Response(JSON.stringify(strategiesFixture()), {
            headers: { 'Content-Type': 'application/json' },
          }),
        )
      }
      return Promise.resolve(onMutation(call))
    })
  }

  beforeEach(() => {
    vi.stubEnv('VITE_MOCK', '')
  })

  it('wysyła PUT z symbolem w query stringu i dociąga stan z GET', async () => {
    stubApi(
      () =>
        new Response(
          JSON.stringify({
            strategy: 'DOUBLE_DIVERGENCE_STRATEGY',
            symbol: 'CME_MINI:NQ1!',
            timeframe: null,
            mutedAt: '2026-11-28T11:00:00Z',
            mutedBy: 'owner@example.com',
          }),
          { headers: { 'Content-Type': 'application/json' } },
        ),
    )
    openStrategies()
    const user = userEvent.setup()
    renderWithProviders(<App />)
    await screen.findByRole('table')

    await user.click(allSwitch('DOUBLE_DIVERGENCE_STRATEGY', 'CME_MINI:NQ1!'))

    await waitFor(() => expect(calls.filter((call) => call.method === 'GET')).toHaveLength(2))
    expect(calls).toContainEqual({
      method: 'PUT',
      url: '/api/strategies/DOUBLE_DIVERGENCE_STRATEGY/mutes?symbol=CME_MINI%3ANQ1%21',
    })
  })

  it('po błędzie cofa przełącznik i pokazuje komunikat backendu', async () => {
    stubApi(
      () =>
        new Response(
          JSON.stringify({ error: 'unknown_strategy', message: 'Nieznana strategia.' }),
          { status: 404, headers: { 'Content-Type': 'application/json' } },
        ),
    )
    openStrategies()
    const user = userEvent.setup()
    renderWithProviders(<App />)
    await screen.findByRole('table')

    await user.click(allSwitch('FVG_LTF_CONFIRMATION', 'BTCUSDT'))

    expect(
      await screen.findByText(
        'Nie udało się wyciszyć alertów FVG_LTF_CONFIRMATION na BTCUSDT (wszystkie interwały)',
      ),
    ).toBeInTheDocument()
    expect(screen.getByText(/Nieznana strategia\./)).toBeInTheDocument()
    expect(allSwitch('FVG_LTF_CONFIRMATION', 'BTCUSDT')).not.toBeChecked()
  })
})
