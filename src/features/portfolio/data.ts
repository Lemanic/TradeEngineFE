import { useCallback, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'

import { fetchHistory, fetchSummary } from '@/api/portfolio'
import { currentDemoMode, type DemoMode, type QueryResult } from '@/lib/data-source'

import {
  emptyHistoryFixture,
  emptySummaryFixture,
  historyFixture,
  summaryFixture,
} from './fixtures'
import type { Currency, History, Range, Summary } from './types'

/**
 * Jedyne miejsce, z którego widok portfela bierze dane.
 * Kształt wyniku i wybór źródła danych opisuje `@/lib/data-source`.
 */

function demoSummary(mode: DemoMode, currency: Currency): Summary | undefined {
  if (mode === 'loading' || mode === 'error') return undefined
  if (mode === 'empty') return emptySummaryFixture(currency)
  return summaryFixture(currency, { incomplete: mode === 'incomplete' })
}

function demoHistory(mode: DemoMode, range: Range, currency: Currency): History | undefined {
  if (mode === 'loading' || mode === 'error') return undefined
  if (mode === 'empty') return emptyHistoryFixture(range, currency)
  return historyFixture(range, currency, { incomplete: mode === 'incomplete' })
}

export function useSummary(currency: Currency): QueryResult<Summary> {
  const demo = currentDemoMode()

  const query = useQuery({
    queryKey: ['portfolio', 'summary', currency],
    queryFn: ({ signal }) => fetchSummary(currency, signal),
    enabled: demo === null,
  })

  const { refetch: refetchQuery } = query
  const refetch = useCallback(() => void refetchQuery(), [refetchQuery])

  // Generator danych testowych buduje całą serię godzinową, więc nie wołamy
  // go, dopóki tryb demo nie jest włączony.
  const demoData = useMemo(
    () => (demo === null ? undefined : demoSummary(demo, currency)),
    [demo, currency],
  )

  if (demo !== null) {
    return { data: demoData, isPending: demo === 'loading', isError: demo === 'error', refetch }
  }

  return { data: query.data, isPending: query.isPending, isError: query.isError, refetch }
}

export function useHistory(range: Range, currency: Currency): QueryResult<History> {
  const demo = currentDemoMode()

  const query = useQuery({
    queryKey: ['portfolio', 'history', range, currency],
    queryFn: ({ signal }) => fetchHistory(range, currency, signal),
    enabled: demo === null,
  })

  const { refetch: refetchQuery } = query
  const refetch = useCallback(() => void refetchQuery(), [refetchQuery])

  const demoData = useMemo(
    () => (demo === null ? undefined : demoHistory(demo, range, currency)),
    [demo, range, currency],
  )

  if (demo !== null) {
    return { data: demoData, isPending: demo === 'loading', isError: demo === 'error', refetch }
  }

  return { data: query.data, isPending: query.isPending, isError: query.isError, refetch }
}
