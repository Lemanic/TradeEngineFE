import { TriangleAlert, X } from 'lucide-react'

import { ThemeToggle } from '@/components/theme-toggle'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

import { useMuteToggle, useStrategies, type MuteFailure } from '../data'
import { muteKey } from '../mutes'
import { StrategiesEmpty, StrategiesError, StrategiesSkeleton } from './strategies-states'
import { StrategiesMatrix } from './strategies-matrix'
import { ChipLegend } from './timeframe-chip'

/**
 * Jedyny komponent widoku strategii, który sięga po dane. Wszystko poniżej
 * dostaje je przez propsy.
 */
export function StrategiesView() {
  const strategies = useStrategies()
  const { toggle, togglePair, pending, failures, dismissFailures } = useMuteToggle()

  const { data } = strategies

  return (
    <>
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6 lg:px-8">
          <div className="min-w-0">
            <h1 className="text-xl font-semibold tracking-tight">Strategie / alerty</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Wyciszenie alertów Telegrama działa od razu, bez restartu bota.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-4 px-4 py-6 sm:py-8 lg:px-8">
        {failures.length > 0 && <FailureAlert failures={failures} onDismiss={dismissFailures} />}

        {strategies.isError ? (
          <StrategiesError onRetry={strategies.refetch} />
        ) : strategies.isPending || !data ? (
          <StrategiesSkeleton />
        ) : data.strategies.length === 0 ? (
          <StrategiesEmpty
            title="Brak strategii w konfiguracji"
            hint="Backend nie ma żadnego wpisu w app.strategies."
          />
        ) : data.symbols.length === 0 ? (
          <StrategiesEmpty
            title="Brak par z ostatnich 30 dni"
            hint="Pary pojawią się po pierwszym webhooku z TradingView."
          />
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>Wyciszenia</CardTitle>
              <CardDescription>
                Przełącznik w komórce wycisza strategię na parze na wszystkich interwałach,
                przełącznik przy parze — wszystkie strategie naraz. Rozwiń parę, żeby wyciszyć
                pojedyncze interwały.
              </CardDescription>
              <ChipLegend />
            </CardHeader>
            <CardContent>
              <StrategiesMatrix
                data={data}
                pending={pending}
                onToggle={toggle}
                onTogglePair={togglePair}
              />
            </CardContent>
          </Card>
        )}
      </main>
    </>
  )
}

function describeFailure({ target, muted }: MuteFailure): string {
  const scope = target.timeframe ?? 'wszystkie interwały'
  const action = muted ? 'wyciszyć' : 'przywrócić'
  return `Nie udało się ${action} alertów ${target.strategy} na ${target.symbol} (${scope})`
}

/**
 * Pojedyncza porażka ma opis w tytule. Przełączenie pary może zawieść na kilku
 * komórkach naraz — wtedy każda dostaje własną linię z komunikatem backendu.
 */
function FailureAlert({
  failures,
  onDismiss,
}: {
  failures: readonly MuteFailure[]
  onDismiss: () => void
}) {
  const [single] = failures
  const isSingle = failures.length === 1 && single !== undefined

  return (
    <Alert>
      <TriangleAlert aria-hidden="true" className="text-destructive" />
      <AlertTitle className="text-destructive">
        {isSingle ? describeFailure(single) : `Nie udało się zmienić ${failures.length} wyciszeń`}
      </AlertTitle>
      <AlertDescription className="flex flex-wrap items-start justify-between gap-2">
        {isSingle ? (
          <span>{single.message} Przełącznik wrócił do poprzedniego stanu.</span>
        ) : (
          <div className="space-y-1">
            <ul className="list-disc space-y-1 pl-4">
              {failures.map((failure) => (
                <li key={muteKey(failure.target)}>
                  {describeFailure(failure)}: {failure.message}
                </li>
              ))}
            </ul>
            <p>Te komórki wróciły do poprzedniego stanu, pozostałe zmiany się udały.</p>
          </div>
        )}
        <Button variant="ghost" size="sm" onClick={onDismiss}>
          <X aria-hidden="true" />
          Zamknij
        </Button>
      </AlertDescription>
    </Alert>
  )
}
