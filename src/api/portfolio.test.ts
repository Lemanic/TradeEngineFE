import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError, SESSION_EXPIRED } from './http'
import { fetchHistory, fetchSummary } from './portfolio'

/**
 * Odpowiedź w kształcie kontraktu: `pct` w punktach procentowych.
 * `amount` przez `Number`, bo 18 cyfr nie mieści się w literale `double` —
 * i tak samo zaokrągli je `JSON.parse` na prawdziwej odpowiedzi.
 */
const SUMMARY_BODY = {
  takenAt: '2026-10-04T07:00:00Z',
  currency: 'USD',
  total: 47899.88,
  complete: true,
  change: {
    h24: { abs: 349.55, pct: 0.7351 },
    d7: null,
    d30: { abs: 1195.55, pct: 2.5598 },
  },
  ath: { value: 52213.54, at: '2026-05-07T05:00:00Z' },
  sources: [{ name: 'Rabby', value: 20198.58, pct: 42.1683 }],
  positions: [
    {
      source: 'Rabby',
      network: 'ethereum',
      asset: 'NPC',
      amount: Number('0.028667606706023812'),
      price: 0.0220914,
      value: 9001.35,
      pct: 18.792,
      stale: false,
    },
  ],
}

const HISTORY_BODY = {
  range: '24H',
  interval: '1h',
  currency: 'USD',
  points: [{ t: '2026-10-04T07:00:00Z', value: 47899.88, complete: true }],
}

let requested: string[] = []

function stubFetch(respond: (url: string) => Response) {
  requested = []
  vi.stubGlobal('fetch', (input: string | URL | Request) => {
    const url = String(input)
    requested.push(url)
    return Promise.resolve(respond(url))
  })
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

beforeEach(() => {
  requested = []
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('/summary', () => {
  it('woła ścieżkę relatywną z walutą', async () => {
    stubFetch(() => json(SUMMARY_BODY))

    await fetchSummary('PLN')

    expect(requested).toEqual(['/api/portfolio/summary?currency=PLN'])
  })

  /**
   * Najważniejszy test w tym pliku. Backend liczy w punktach procentowych,
   * a widok formatuje przez `Intl` ze `style: 'percent'`, który mnoży przez
   * 100 sam. Bez tej konwersji 42,1683% pokazałoby się jako „4216,8%”.
   */
  it('zamienia punkty procentowe na frakcje', async () => {
    stubFetch(() => json(SUMMARY_BODY))

    const summary = await fetchSummary('USD')

    expect(summary.sources[0]?.pct).toBeCloseTo(0.421683, 10)
    expect(summary.positions[0]?.pct).toBeCloseTo(0.18792, 10)
    expect(summary.change.h24?.pct).toBeCloseTo(0.007351, 10)
    expect(summary.change.d30?.pct).toBeCloseTo(0.025598, 10)
  })

  it('nie rusza kwot, ilości ani cen', async () => {
    stubFetch(() => json(SUMMARY_BODY))

    const summary = await fetchSummary('USD')

    expect(summary.total).toBe(47899.88)
    expect(summary.change.h24?.abs).toBe(349.55)
    // Cena poniżej centa i ilość w pełnej precyzji przechodzą bez obcięcia.
    expect(summary.positions[0]?.price).toBe(0.0220914)
    expect(summary.positions[0]?.amount).toBe(Number('0.028667606706023812'))
  })

  it('przepuszcza nulle z change i ath', async () => {
    stubFetch(() =>
      json({ ...SUMMARY_BODY, ath: null, change: { h24: null, d7: null, d30: null } }),
    )

    const summary = await fetchSummary('USD')

    expect(summary.ath).toBeNull()
    expect(summary.change).toEqual({ h24: null, d7: null, d30: null })
  })

  // 204 to świeża baza bez ani jednego snapshotu. Bez tego mapowania widok
  // utknąłby na szkieletach ładowania, bo nie dostałby żadnych danych.
  it('zamienia 204 na snapshot bez czasu i bez pozycji', async () => {
    stubFetch(() => new Response(null, { status: 204 }))

    const summary = await fetchSummary('USD')

    expect(summary.takenAt).toBeNull()
    expect(summary.total).toBe(0)
    expect(summary.sources).toEqual([])
    expect(summary.positions).toEqual([])
    expect(summary.ath).toBeNull()
    expect(summary.currency).toBe('USD')
  })

  it('niesie kod i komunikat błędu z ciała 4xx', async () => {
    stubFetch(() => json({ error: 'invalid_currency', message: 'Nieznana waluta: EUR' }, 400))

    const error = await fetchSummary('USD').catch((reason: unknown) => reason)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 400, code: 'invalid_currency' })
    expect((error as ApiError).message).toBe('Nieznana waluta: EUR')
  })

  /**
   * Odpowiedź o złym kształcie musi wywalić się tutaj, a nie w trakcie
   * renderu: bez error boundary TypeError w komponencie daje biały ekran,
   * a błąd z `queryFn` — normalny ekran „Spróbuj ponownie”.
   */
  it('odrzuca odpowiedź o nieoczekiwanym kształcie', async () => {
    stubFetch(() => json({ ...SUMMARY_BODY, sources: [{ name: 'Rabby', value: 1 }] }))

    await expect(fetchSummary('USD')).rejects.toBeInstanceOf(ApiError)
  })

  it('odrzuca też odpowiedź, która wcale nie jest JSON-em portfela', async () => {
    stubFetch(() => json('<!doctype html>'))

    await expect(fetchSummary('USD')).rejects.toBeInstanceOf(ApiError)
  })

  /**
   * Wygasła sesja Cloudflare Access oddaje stronę logowania: `fetch` idzie za
   * przekierowaniem i wraca HTML ze statusem 200. Musi z tego wyjść nasz błąd,
   * a nie `SyntaxError` z parsera — inaczej polityka ponawiania go nie rozpozna.
   */
  it('zamienia odpowiedź HTML na błąd, nie na SyntaxError', async () => {
    stubFetch(
      () =>
        new Response('<!doctype html><title>Sign in</title>', {
          status: 200,
          headers: { 'Content-Type': 'text/html' },
        }),
    )

    const error = await fetchSummary('USD').catch((reason: unknown) => reason)

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).message).toContain('nie jest JSON-em')
  })
})

describe('wygasła sesja Access', () => {
  /**
   * Przy `redirect: 'manual'` przekierowanie wraca jako odpowiedź filtrowana:
   * `type: 'opaqueredirect'`, `status: 0`, ciała nie ma. Nie da się jej
   * zbudować konstruktorem `Response`, więc podstawiamy minimalną atrapę —
   * klient czyta z niej tylko te dwa pola.
   */
  function opaqueRedirect(): Response {
    return { type: 'opaqueredirect', status: 0, ok: false } as unknown as Response
  }

  it('rozpoznaje przekierowanie na stronę logowania po statusie', async () => {
    stubFetch(opaqueRedirect)

    const error = await fetchSummary('USD').catch((reason: unknown) => reason)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ code: SESSION_EXPIRED, status: 0 })
    expect((error as ApiError).message).toContain('Odśwież stronę')
  })

  it('tak samo dla historii', async () => {
    stubFetch(opaqueRedirect)

    await expect(fetchHistory('24H', 'USD')).rejects.toMatchObject({ code: SESSION_EXPIRED })
  })
})

describe('/history', () => {
  it('woła ścieżkę z zakresem i walutą', async () => {
    stubFetch(() => json(HISTORY_BODY))

    const history = await fetchHistory('24H', 'USD')

    expect(requested).toEqual(['/api/portfolio/history?range=24H&currency=USD'])
    expect(history.interval).toBe('1h')
    expect(history.points).toHaveLength(1)
  })

  // Brak danych w zakresie to 200 z pustą tablicą, nigdy 204.
  it('przyjmuje pustą serię', async () => {
    stubFetch(() => json({ ...HISTORY_BODY, points: [] }))

    await expect(fetchHistory('30D', 'USD')).resolves.toMatchObject({ points: [] })
  })

  it('zgłasza nieznany zakres jako błąd z kodem', async () => {
    stubFetch(() => json({ error: 'invalid_range', message: 'Nieznany zakres' }, 400))

    const error = await fetchHistory('24H', 'USD').catch((reason: unknown) => reason)

    expect(error).toMatchObject({ status: 400, code: 'invalid_range' })
  })
})
