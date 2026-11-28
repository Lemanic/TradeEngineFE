import { QueryClient } from '@tanstack/react-query'

import { ApiError } from '@/api/http'

const RETRY_LIMIT = 2

// Snapshoty powstają o pełnych godzinach, więc dane starzeją się wolno.
const STALE_TIME_MS = 60_000

/**
 * 4xx nie naprawi się przez powtórzenie tego samego zapytania — zły `range`
 * będzie zły i za drugim razem. Błąd transportu (backend nie stoi) oraz 5xx
 * mogą być chwilowe, więc te ponawiamy.
 */
function shouldRetry(failureCount: number, error: Error): boolean {
  if (error instanceof ApiError && error.status < 500) return false
  return failureCount < RETRY_LIMIT
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: STALE_TIME_MS,
        retry: shouldRetry,
      },
    },
  })
}
