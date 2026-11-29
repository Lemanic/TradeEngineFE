import { useCallback, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { ApiError } from '@/api/http'
import { fetchStrategies, muteAlerts, unmuteAlerts } from '@/api/strategies'
import { currentDemoMode, type DemoMode, type QueryResult } from '@/lib/data-source'

import { emptyStrategiesFixture, strategiesFixture } from './fixtures'
import { findMute, muteKey, pairChanges, withMute, withoutMute } from './mutes'
import type { AlertMute, MuteTarget, Strategies } from './types'

/**
 * Jedyne miejsce, z którego widok strategii bierze dane i przez które je zmienia.
 * Kształt wyniku i wybór źródła danych opisuje `@/lib/data-source`.
 */

function strategiesKey(demo: DemoMode | null) {
  return ['strategies', demo ?? 'api'] as const
}

const MUTE_MUTATION_KEY = ['strategies', 'mute'] as const

/**
 * W trybie demo dane idą przez ten sam `useQuery` co z API, a nie obok niego,
 * bo przełączniki zmieniają cache — i mają działać tak samo na obu źródłach.
 */
function demoStrategies(mode: DemoMode): Promise<Strategies> {
  if (mode === 'loading') return new Promise<Strategies>(() => {})
  if (mode === 'error') {
    // 4xx, żeby polityka ponawiania nie opóźniała podglądu błędu.
    return Promise.reject(new ApiError('Podgląd stanu błędu (?state=error).', 400, 'preview'))
  }
  return Promise.resolve(mode === 'empty' ? emptyStrategiesFixture() : strategiesFixture())
}

export function useStrategies(): QueryResult<Strategies> {
  const demo = currentDemoMode()

  const query = useQuery({
    queryKey: strategiesKey(demo),
    queryFn: ({ signal }) => (demo === null ? fetchStrategies(signal) : demoStrategies(demo)),
    // Dane testowe żyją tylko w cache'u: ponowne pobranie przywróciłoby
    // fixture i skasowało przełączenia zrobione w trybie demo.
    ...(demo !== null && { staleTime: Infinity }),
  })

  const { refetch: refetchQuery } = query
  const refetch = useCallback(() => void refetchQuery(), [refetchQuery])

  return { data: query.data, isPending: query.isPending, isError: query.isError, refetch }
}

type ToggleVariables = { target: MuteTarget; muted: boolean }

/** Nieudane przełączenie: przełącznik jest już cofnięty, zostaje komunikat. */
export type MuteFailure = ToggleVariables & { message: string }

export type MuteToggle = {
  toggle: (target: MuteTarget, muted: boolean) => void
  /** Reguła „wszystkie interwały” na każdej strategii pary, równolegle, komórka po komórce. */
  togglePair: (symbol: string, muted: boolean) => void
  /** Klucze (`muteKey`) reguł, których zmiana jeszcze nie wróciła z backendu. */
  pending: ReadonlySet<string>
  /** Porażki ostatniego kliknięcia — przełączenie pary może zawieść na kilku komórkach. */
  failures: readonly MuteFailure[]
  dismissFailures: () => void
}

function optimisticMute(target: MuteTarget): AlertMute {
  return { ...target, mutedAt: new Date().toISOString(), mutedBy: null }
}

function failureMessage(error: Error): string {
  // `TypeError` z `fetch` to backend, który w ogóle nie odpowiedział.
  return error instanceof ApiError ? error.message : 'Backend TradeEngine nie odpowiedział.'
}

/**
 * Przełącznik zmienia się od razu (aktualizacja optymistyczna), a po
 * odpowiedzi stan jest dociągany z GET. Mutacji nie ponawiamy: powtórzony
 * PUT/DELETE po błędzie sieci mógłby się rozminąć z kolejnym kliknięciem.
 */
export function useMuteToggle(): MuteToggle {
  const queryClient = useQueryClient()
  const demo = currentDemoMode()
  const queryKey = strategiesKey(demo)

  const [pending, setPending] = useState<ReadonlySet<string>>(() => new Set())
  const [failures, setFailures] = useState<readonly MuteFailure[]>([])

  const update = useCallback(
    (change: (data: Strategies) => Strategies) =>
      queryClient.setQueryData<Strategies>(queryKey, (data) => (data ? change(data) : data)),
    [queryClient, queryKey],
  )

  const { mutate } = useMutation({
    mutationKey: MUTE_MUTATION_KEY,
    mutationFn: async ({ target, muted }: ToggleVariables): Promise<AlertMute | null> => {
      if (demo !== null) return muted ? optimisticMute(target) : null
      if (muted) return muteAlerts(target)
      await unmuteAlerts(target)
      return null
    },
    onMutate: async ({ target, muted }) => {
      setPending((keys) => new Set(keys).add(muteKey(target)))
      await queryClient.cancelQueries({ queryKey })

      const current = queryClient.getQueryData<Strategies>(queryKey)
      const previous = current ? findMute(current, target) : null
      update((data) => (muted ? withMute(data, optimisticMute(target)) : withoutMute(data, target)))
      return { previous }
    },
    onSuccess: (mute) => {
      // Serwer jest źródłem `mutedAt` i `mutedBy`, także dla reguły, która już była.
      if (mute) update((data) => withMute(data, mute))
    },
    onError: (error, variables, context) => {
      // Cofamy tylko tę jedną regułę, a nie cały cache sprzed mutacji —
      // inaczej rollback skasowałby równoległe przełączenia innych komórek.
      const previous = context?.previous ?? null
      update((data) => (previous ? withMute(data, previous) : withoutMute(data, variables.target)))
      setFailures((list) => [...list, { ...variables, message: failureMessage(error) }])
    },
    onSettled: (_data, _error, { target }) => {
      setPending((keys) => {
        const next = new Set(keys)
        next.delete(muteKey(target))
        return next
      })
      // Dociągamy stan dopiero po ostatniej trwającej mutacji: wcześniejszy
      // GET nadpisałby optymistyczny stan tych, które jeszcze lecą.
      if (demo === null && queryClient.isMutating({ mutationKey: MUTE_MUTATION_KEY }) === 1) {
        void queryClient.invalidateQueries({ queryKey })
      }
    },
  })

  // Nowe kliknięcie zastępuje komunikaty poprzedniego — porażki z jednego
  // kliknięcia pary zbierają się w liście, bo onMutate ich nie czyści.
  const toggle = useCallback(
    (target: MuteTarget, muted: boolean) => {
      setFailures([])
      mutate({ target, muted })
    },
    [mutate],
  )

  const togglePair = useCallback(
    (symbol: string, muted: boolean) => {
      const data = queryClient.getQueryData<Strategies>(strategiesKey(demo))
      if (!data) return
      setFailures([])
      for (const target of pairChanges(data, symbol, muted)) mutate({ target, muted })
    },
    [queryClient, demo, mutate],
  )

  const dismissFailures = useCallback(() => setFailures([]), [])

  return { toggle, togglePair, pending, failures, dismissFailures }
}
