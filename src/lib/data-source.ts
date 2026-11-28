/**
 * Wspólne dla hooków danych wszystkich widoków: kształt wyniku i wybór
 * między API a danymi testowymi.
 */

/**
 * Kształt wyniku jest węższy niż `UseQueryResult` celowo: komponenty mają
 * widzieć tylko te cztery pola, żeby dane testowe i odpowiedź z API dawały
 * się podstawić jedno za drugie bez dotykania widoku.
 */
export type QueryResult<T> = {
  data: T | undefined
  isPending: boolean
  isError: boolean
  refetch: () => void
}

/** Podgląd stanów widoku przez URL: `?state=loading|empty|error|incomplete`. */
export type PreviewState = 'loading' | 'empty' | 'error' | 'incomplete'

const PREVIEW_STATES: readonly PreviewState[] = ['loading', 'empty', 'error', 'incomplete']

export function readPreviewState(search: string): PreviewState | null {
  const value = new URLSearchParams(search).get('state')
  return PREVIEW_STATES.find((state) => state === value) ?? null
}

/**
 * Dane testowe mają dokładnie dwa wejścia: `?state=` w URL-u i `VITE_MOCK=1`
 * (`npm run dev:mock`, a także testy widoku). **Nigdy** nie są fallbackiem po
 * błędzie API — ciche podstawienie fikcyjnych danych jest gorsze niż komunikat
 * o awarii, bo użytkownik podejmuje na nich decyzje.
 *
 * `full` to po prostu normalny widok na danych testowych.
 */
export type DemoMode = PreviewState | 'full'

export function currentDemoMode(): DemoMode | null {
  if (typeof window !== 'undefined') {
    const preview = readPreviewState(window.location.search)
    if (preview) return preview
  }
  return import.meta.env.VITE_MOCK === '1' ? 'full' : null
}
