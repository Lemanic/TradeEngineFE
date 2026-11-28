import { TriangleAlert, X } from 'lucide-react'

import { ThemeToggle } from '@/components/theme-toggle'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

import { useMuteToggle, useStrategies, type MuteFailure } from '../data'
import { StrategiesEmpty, StrategiesError, StrategiesSkeleton } from './strategies-states'
import { StrategiesMatrix } from './strategies-matrix'

/**
 * Jedyny komponent widoku strategii, który sięga po dane. Wszystko poniżej
 * dostaje je przez propsy.
 */
export function StrategiesView() {
  const strategies = useStrategies()
  const { toggle, pending, failure, dismissFailure } = useMuteToggle()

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
        {failure && <FailureAlert failure={failure} onDismiss={dismissFailure} />}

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
                Przełącznik w komórce wycisza strategię na parze na wszystkich interwałach. Rozwiń
                parę, żeby wyciszyć pojedyncze interwały.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <StrategiesMatrix data={data} pending={pending} onToggle={toggle} />
            </CardContent>
          </Card>
        )}
      </main>
    </>
  )
}

function FailureAlert({ failure, onDismiss }: { failure: MuteFailure; onDismiss: () => void }) {
  const { target, muted, message } = failure
  const scope = target.timeframe ?? 'wszystkie interwały'
  const action = muted ? 'wyciszyć' : 'przywrócić'

  return (
    <Alert>
      <TriangleAlert aria-hidden="true" className="text-destructive" />
      <AlertTitle className="text-destructive">
        Nie udało się {action} alertów {target.strategy} na {target.symbol} ({scope})
      </AlertTitle>
      <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
        <span>{message} Przełącznik wrócił do poprzedniego stanu.</span>
        <Button variant="ghost" size="sm" onClick={onDismiss}>
          <X aria-hidden="true" />
          Zamknij
        </Button>
      </AlertDescription>
    </Alert>
  )
}
