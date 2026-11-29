import { afterEach, describe, expect, it, vi } from 'vitest'

import { ApiError, SESSION_EXPIRED } from './http'
import { fetchStrategies, muteAlerts, unmuteAlerts } from './strategies'

/** Skopiowane z backendu w profilu dev (`GET /api/strategies`). */
const FIRST_STRATEGY = {
  name: 'FVG_LTF_CONFIRMATION',
  enabled: true,
  timeframes: ['M1', 'M3', 'M5', 'M15', 'H1', 'H4'],
  mutes: [
    {
      strategy: 'FVG_LTF_CONFIRMATION',
      symbol: 'TAOUSDT',
      timeframe: null,
      mutedAt: '2026-11-28T10:11:38Z',
      mutedBy: 'owner@example.com',
    },
    {
      strategy: 'FVG_LTF_CONFIRMATION',
      symbol: 'TAOUSDT',
      timeframe: 'H1',
      mutedAt: '2026-11-28T10:11:38Z',
      mutedBy: null,
    },
  ],
}

const STRATEGIES_BODY = {
  symbols: ['BTCUSDT', 'CME_MINI:NQ1!', 'GOLD', 'TAOUSDT', 'USDPLN'],
  strategies: [FIRST_STRATEGY],
}

function withFirstStrategy(changes: Record<string, unknown>) {
  return { ...STRATEGIES_BODY, strategies: [{ ...FIRST_STRATEGY, ...changes }] }
}

const MUTE_BODY = {
  strategy: 'DOUBLE_DIVERGENCE_STRATEGY',
  symbol: 'CME_MINI:NQ1!',
  timeframe: 'H1',
  mutedAt: '2026-11-28T10:20:00Z',
  mutedBy: null,
}

type Call = { url: string; method: string; redirect: RequestRedirect | undefined }

let calls: Call[] = []

function stubFetch(respond: () => Response) {
  calls = []
  vi.stubGlobal('fetch', (input: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(input), method: init?.method ?? 'GET', redirect: init?.redirect })
    return Promise.resolve(respond())
  })
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function opaqueRedirect(): Response {
  return { type: 'opaqueredirect', status: 0, ok: false } as unknown as Response
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('GET /strategies', () => {
  it('woła ścieżkę relatywną bez query stringu', async () => {
    stubFetch(() => json(STRATEGIES_BODY))

    const data = await fetchStrategies()

    expect(calls).toEqual([{ url: '/api/strategies', method: 'GET', redirect: 'manual' }])
    expect(data.symbols).toContain('CME_MINI:NQ1!')
    expect(data.strategies[0]?.mutes.map((mute) => mute.timeframe)).toEqual([null, 'H1'])
  })

  /**
   * Linia z prod YAML-a (2026-11-29). D2 i D3 doszły w backendzie razem ze świecami
   * z Hyperliquid, a front ich nie znał — jeden nieznany interwał odrzucał całą
   * odpowiedź i zakładka Strategie przestała się wczytywać.
   */
  it('przyjmuje D2 i D3 w timeframes i w regule wyciszenia', async () => {
    const timeframes = ['M15', 'M30', 'H1', 'H2', 'H4', 'H8', 'H12', 'D1', 'D2', 'D3', 'W1']
    const mutes = [{ ...FIRST_STRATEGY.mutes[1], timeframe: 'D3' }]
    stubFetch(() => json(withFirstStrategy({ timeframes, mutes })))

    const data = await fetchStrategies()

    expect(data.strategies[0]?.timeframes).toEqual(timeframes)
    expect(data.strategies[0]?.mutes.map((mute) => mute.timeframe)).toEqual(['D3'])
  })

  it('odrzuca nieznany interwał zamiast przepuścić go do widoku', async () => {
    // Wielkość liter ma znaczenie: backend zna „H1”, nie „h1”.
    stubFetch(() => json(withFirstStrategy({ timeframes: ['M1', 'h1'] })))

    await expect(fetchStrategies()).rejects.toBeInstanceOf(ApiError)
  })

  it('odrzuca regułę bez mutedBy', async () => {
    // `undefined` znika w JSON.stringify — pole po prostu nie przychodzi.
    const mutes = FIRST_STRATEGY.mutes.map((mute) => ({ ...mute, mutedBy: undefined }))
    stubFetch(() => json(withFirstStrategy({ mutes })))

    await expect(fetchStrategies()).rejects.toBeInstanceOf(ApiError)
  })
})

describe('PUT /strategies/{name}/mutes', () => {
  /**
   * Ticker TradingView ma `:` i `!`. W ścieżce rozjechałby routing, więc idzie
   * w query stringu, zakodowany i z zachowaną wielkością liter.
   */
  it('wysyła symbol i interwał w query stringu', async () => {
    stubFetch(() => json(MUTE_BODY))

    await muteAlerts({
      strategy: 'DOUBLE_DIVERGENCE_STRATEGY',
      symbol: 'CME_MINI:NQ1!',
      timeframe: 'H1',
    })

    expect(calls).toEqual([
      {
        url: '/api/strategies/DOUBLE_DIVERGENCE_STRATEGY/mutes?symbol=CME_MINI%3ANQ1%21&timeframe=H1',
        method: 'PUT',
        redirect: 'manual',
      },
    ])
  })

  it('pomija timeframe dla reguły „wszystkie interwały”', async () => {
    stubFetch(() => json({ ...MUTE_BODY, timeframe: null }))

    const mute = await muteAlerts({
      strategy: 'DOUBLE_DIVERGENCE_STRATEGY',
      symbol: 'CME_MINI:NQ1!',
      timeframe: null,
    })

    expect(calls[0]?.url).toBe(
      '/api/strategies/DOUBLE_DIVERGENCE_STRATEGY/mutes?symbol=CME_MINI%3ANQ1%21',
    )
    expect(mute.timeframe).toBeNull()
  })

  it('niesie kod i komunikat 404 unknown_strategy', async () => {
    stubFetch(() =>
      json({ error: 'unknown_strategy', message: 'Nieznana strategia NOPE. Dostępne: …' }, 404),
    )

    const error = await muteAlerts({ strategy: 'NOPE', symbol: 'BTCUSDT', timeframe: null }).catch(
      (reason: unknown) => reason,
    )

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 404, code: 'unknown_strategy' })
  })

  it('rozpoznaje wygasłą sesję Access także przy mutacji', async () => {
    stubFetch(opaqueRedirect)

    await expect(
      muteAlerts({ strategy: 'FVG_LTF_CONFIRMATION', symbol: 'BTCUSDT', timeframe: null }),
    ).rejects.toMatchObject({ code: SESSION_EXPIRED, status: 0 })
  })
})

describe('DELETE /strategies/{name}/mutes', () => {
  // 204 nie ma ciała — próba parsowania JSON-a skończyłaby się błędem.
  it('przyjmuje 204 bez ciała', async () => {
    stubFetch(() => new Response(null, { status: 204 }))

    await expect(
      unmuteAlerts({ strategy: 'FVG_LTF_CONFIRMATION', symbol: 'TAOUSDT', timeframe: 'H1' }),
    ).resolves.toBeUndefined()

    expect(calls).toEqual([
      {
        url: '/api/strategies/FVG_LTF_CONFIRMATION/mutes?symbol=TAOUSDT&timeframe=H1',
        method: 'DELETE',
        redirect: 'manual',
      },
    ])
  })

  it('rozpoznaje wygasłą sesję Access', async () => {
    stubFetch(opaqueRedirect)

    await expect(
      unmuteAlerts({ strategy: 'FVG_LTF_CONFIRMATION', symbol: 'TAOUSDT', timeframe: null }),
    ).rejects.toMatchObject({ code: SESSION_EXPIRED })
  })
})
