/**
 * Wspólny transport dla wszystkich endpointów TradeEngine: jedna klasa błędu,
 * jedno rozpoznanie wygasłej sesji Access i jedno parsowanie ciała błędu.
 * Klienci poszczególnych endpointów (`portfolio.ts`, `strategies.ts`) dokładają
 * tylko ścieżki, walidację kształtu i mapowanie na typy domenowe.
 */

/**
 * Każda odpowiedź inna niż 2xx oraz każda o nieoczekiwanym kształcie.
 * Widok pokazuje dla nich ekran błędu — danych demo nie podstawiamy nigdy,
 * bo użytkownik podejmuje na tych danych decyzje.
 */
export class ApiError extends Error {
  readonly status: number
  /** `error` z ciała błędu, np. `invalid_range`. `null`, gdy ciała nie było. */
  readonly code: string | null

  constructor(message: string, status: number, code: string | null = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

/**
 * Sesja Cloudflare Access wygasła. Kod jest osobny, bo to jedyny błąd, który
 * użytkownik naprawia sam — przeładowaniem strony, które uruchomi logowanie.
 */
export const SESSION_EXPIRED = 'session_expired'

// --- zawężanie typów ---------------------------------------------------------
// Odpowiedź z sieci to `unknown`, nie typ ze schematu. Bez sprawdzenia kształtu
// literówka w kontrakcie albo strona błędu z proxy wywaliłaby się dopiero
// w trakcie renderu — czyli białym ekranem, bo nie ma error boundary.
// Sprawdzony kształt zamienia to na zwykły stan błędu z „Spróbuj ponownie”.

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

export function isNullable<T>(
  value: unknown,
  guard: (candidate: unknown) => candidate is T,
): value is T | null {
  return value === null || guard(value)
}

export function isOneOf<T extends string>(value: unknown, allowed: readonly T[]): value is T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
}

// --- transport ---------------------------------------------------------------

async function errorFrom(response: Response): Promise<ApiError> {
  // Ciało błędu to `{ error, message }`, ale 5xx potrafi przyjść jako HTML.
  const body: unknown = await response.json().catch(() => null)
  const code = isRecord(body) && typeof body.error === 'string' ? body.error : null
  const message = isRecord(body) && typeof body.message === 'string' ? body.message : null

  return new ApiError(
    message ?? `${response.status} ${response.statusText}`.trim(),
    response.status,
    code,
  )
}

/**
 * Odpowiedź, która nie jest JSON-em, to na produkcji przede wszystkim strona
 * logowania Cloudflare Access: wygasła sesja daje przekierowanie, `fetch`
 * idzie za nim i wraca HTML ze statusem `200`. Bez tego opakowania leciałby
 * goły `SyntaxError`, którego polityka ponawiania nie rozpoznaje jako błędu
 * backendu — i ponawiałaby go bez sensu.
 */
export async function readJson(response: Response, endpoint: string): Promise<unknown> {
  try {
    return (await response.json()) as unknown
  } catch {
    throw new ApiError(`Odpowiedź ${endpoint} nie jest JSON-em.`, response.status)
  }
}

export type Method = 'GET' | 'PUT' | 'DELETE'

/** Ścieżka zawsze relatywna — w dev przejmuje ją proxy Vite na `VITE_API_TARGET`. */
export async function request(
  method: Method,
  path: string,
  params: Record<string, string> = {},
  signal?: AbortSignal,
): Promise<Response> {
  const query = new URLSearchParams(params).toString()
  const response = await fetch(query ? `${path}?${query}` : path, {
    method,
    headers: { Accept: 'application/json' },
    signal,
    // API nie odpowiada `3xx` na żadnej ścieżce — to gwarancja kontraktu,
    // sprawdzona po stronie backendu także dla końcowego ukośnika. Każde
    // przekierowanie pod `/api/*` jest więc przechwyceniem na brzegu, w
    // praktyce stroną logowania Access po wygaśnięciu sesji. Nie idziemy za
    // nim: `opaqueredirect` to sygnał jednoznaczny, a strona logowania
    // wymagałaby rozpoznawania HTML-a po content-typie. Dla klienta API
    // ślepe podążanie za przekierowaniem jest zresztą samo w sobie złe —
    // odpowiedź przyszłaby wtedy z adresu, którego nikt nie sprawdził.
    // Dotyczy to tak samo PUT i DELETE: przekierowana mutacja nie doszłaby
    // do backendu, a bez tej flagi wyglądałaby na udaną.
    redirect: 'manual',
  })

  if (response.type === 'opaqueredirect' || response.status === 0) {
    throw new ApiError(
      'Sesja wygasła. Odśwież stronę, aby zalogować się ponownie.',
      0,
      SESSION_EXPIRED,
    )
  }

  if (!response.ok) throw await errorFrom(response)
  return response
}
