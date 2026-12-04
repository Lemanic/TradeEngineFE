import { screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import App from '@/App'
import { renderWithProviders } from '@/test/render'

/**
 * Widok na prawdziwym API, nie na danych testowych.
 *
 * Ciała odpowiedzi są skopiowane z żywej instancji backendu na świeżej bazie
 * i to najtrudniejszy brzeg, jaki ta aplikacja zobaczy: `change` ma wszystkie
 * trzy okna `null`, historia ma **jeden** punkt, a ATH równa się bieżącej
 * wartości. Każda z tych rzeczy osobno potrafi wywalić render, a TypeError
 * w komponencie bez error boundary to biały ekran, nie ekran błędu.
 */
const SUMMARY = {
  takenAt: '2026-10-05T10:00:00Z',
  currency: 'USD',
  total: 1031.69,
  complete: true,
  change: { h24: null, d7: null, d30: null },
  ath: { value: 1031.69, at: '2026-10-05T10:00:00Z' },
  // Świeża baza: nikt jeszcze nie wpisał wpłat.
  invested: null,
  sources: [
    { name: 'Rabby', value: 323.58, pct: 31.3643 },
    { name: 'Trezor', value: 708.11, pct: 68.6357 },
  ],
  positions: [
    {
      source: 'Rabby',
      network: 'ethereum',
      asset: 'NPC',
      amount: Number('6390.281180127170627929'),
      price: 0.0211205,
      value: 134.97,
      pct: 13.082,
      stale: false,
    },
    {
      source: 'Rabby',
      network: 'ethereum',
      asset: 'ETH',
      amount: Number('0.028667606706023812'),
      price: 2715.68,
      value: 77.85,
      pct: 7.5461,
      stale: false,
    },
    {
      source: 'Rabby',
      network: 'hyperliquid',
      asset: 'PENGU',
      amount: 6663.44025831,
      price: 0.009823,
      value: 65.46,
      pct: 1.2426,
      stale: false,
    },
    {
      source: 'Trezor',
      network: 'bitcoin',
      asset: 'BTC',
      amount: 0.00804707,
      price: 86105.04,
      value: 692.89,
      pct: 67.1609,
      stale: false,
    },
  ],
}

const HISTORY = {
  range: '30D',
  interval: '4h',
  currency: 'USD',
  points: [{ t: '2026-10-05T10:00:00Z', value: 1031.69, complete: true }],
}

function respond(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

/**
 * Kwota 1031,69 USD jest w DOM kilka razy (hero, kafelek ATH równy totalowi,
 * środek donuta), a tabela ma telefonowy bliźniak w kartach — zapytania muszą
 * więc trafiać w konkretną sekcję, nie w cały dokument.
 */
function hero() {
  return within(screen.getByRole('region', { name: 'Łączna wartość' }))
}

function table() {
  return within(screen.getByRole('table'))
}

function stubFetch(byUrl: (url: string) => Response) {
  vi.stubGlobal('fetch', (input: string | URL | Request) => Promise.resolve(byUrl(String(input))))
}

beforeEach(() => {
  window.localStorage.clear()
  // Testy widoku chodzą domyślnie na danych testowych (`VITE_MOCK=1`);
  // tutaj chcemy prawdziwą drogę przez `fetch`.
  vi.stubEnv('VITE_MOCK', '')
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('dashboard na odpowiedziach API', () => {
  it('renderuje świeży snapshot bez historii zmian', async () => {
    stubFetch((url) => respond(url.includes('/history') ? HISTORY : SUMMARY))

    renderWithProviders(<App />)

    expect(await screen.findByRole('table')).toBeInTheDocument()

    // Łączna wartość: pl-PL grupuje dopiero od pięciu cyfr.
    expect(hero().getByText(/1031,69\s?USD/)).toBeInTheDocument()

    // Hero i trzy kafelki zmian nie mają czego pokazać — i mówią to wprost,
    // zamiast rysować „+0,00%”, którego backend nie policzył.
    expect(hero().getByText('brak danych')).toBeInTheDocument()
    expect(screen.getAllByText('brak danych').length).toBeGreaterThanOrEqual(4)

    // ATH równe bieżącej wartości daje dokładnie zero spadku.
    expect(screen.getByText(/od ATH/)).toHaveTextContent('+0,00%')

    // Bez wpłat kafelek „Od wpłat” też mówi „brak danych”: hero + 3 zmiany + wpłaty.
    expect(screen.getAllByText('brak danych')).toHaveLength(5)
  })

  it('pokazuje wpłacony kapitał i wynik, gdy backend go zwraca', async () => {
    const withInvested = {
      ...SUMMARY,
      invested: { value: 1200, pnl: { abs: -168.31, pct: -14.0258 } },
    }
    stubFetch((url) => respond(url.includes('/history') ? HISTORY : withInvested))

    renderWithProviders(<App />)
    await screen.findByRole('table')

    const label = screen.getByText('Od wpłat').parentElement
    if (!label) throw new Error('kafelek „Od wpłat” nie ma kontenera')
    expect(label).toHaveTextContent(/wpłacono 1200,00\s?USD/)
    expect(within(label).getByText('spadek')).toBeInTheDocument()
    expect(label).toHaveTextContent(/[-−]168,31\s?USD/)
    // 14.0258 punktu procentowego z API, nie 1402%.
    expect(label).toHaveTextContent(/[-−]14,03\s?%/)
  })

  it('pokazuje udziały jako procenty, nie jako setki procent', async () => {
    stubFetch((url) => respond(url.includes('/history') ? HISTORY : SUMMARY))

    renderWithProviders(<App />)
    await screen.findByRole('table')

    // 67.1609 punktu procentowego z API to 67,2% na ekranie. Bez dzielenia
    // przez 100 byłoby tu „6716,1%”. Wycinek donuta to aktywo, nie źródło.
    const btc = screen.getByRole('button', { name: /^BTC/ })
    expect(btc).toHaveTextContent('67,2%')
    expect(btc).not.toHaveTextContent('6716')
  })

  it('pokazuje cenę poniżej centa i ilość w pełnej precyzji', async () => {
    stubFetch((url) => respond(url.includes('/history') ? HISTORY : SUMMARY))

    renderWithProviders(<App />)
    await screen.findByRole('table')

    // Dwa miejsca po przecinku zrobiłyby z ceny NPC „0,02 USD”.
    expect(table().getByText(/0,0211205\s?USD/)).toBeInTheDocument()
    expect(table().getByText('6390,2812')).toBeInTheDocument()
    expect(table().getByText('0,0286676')).toBeInTheDocument()
  })

  /**
   * Symbole z Hyperliquid są dłuższe niż wszystko, co widok miał wcześniej
   * (`PENGU` to pięć znaków). Skracanie ich nie wchodzi w grę — symbol jest
   * identyfikatorem pozycji, a w pierwszej kolumnie tabeli jedyną jej nazwą.
   */
  it('pokazuje w całości symbol dłuższy niż cztery znaki', async () => {
    stubFetch((url) => respond(url.includes('/history') ? HISTORY : SUMMARY))

    renderWithProviders(<App />)
    await screen.findByRole('table')

    expect(table().getByTitle('PENGU')).toHaveTextContent('PENGU')
    expect(table().getByText('hyperliquid')).toBeInTheDocument()
  })

  // Dane demo włącza tylko jawna flaga. Po błędzie API użytkownik widzi błąd,
  // nigdy wymyślonych liczb — decyduje na nich o pieniądzach.
  it('na błąd API pokazuje błąd, nie dane demo', async () => {
    stubFetch(() => respond({ error: 'invalid_currency', message: 'Nieznana waluta' }, 400))

    renderWithProviders(<App />)

    expect(await screen.findByText('Nie udało się pobrać danych portfela')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Spróbuj ponownie' })).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.queryByText(/47\s?899,88/)).not.toBeInTheDocument()
  })

  // 204 znaczy: backend wstał, ale nie ma ani jednego snapshotu.
  it('na 204 pokazuje ekran pierwszego snapshotu', async () => {
    stubFetch((url) =>
      url.includes('/history')
        ? respond({ ...HISTORY, points: [] })
        : new Response(null, { status: 204 }),
    )

    renderWithProviders(<App />)

    expect(
      await screen.findByText('Pierwszy snapshot pojawi się o pełnej godzinie.'),
    ).toBeInTheDocument()
    expect(screen.getByText('brak snapshotu')).toBeInTheDocument()
  })
})
