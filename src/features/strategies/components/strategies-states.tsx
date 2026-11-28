import { RefreshCw, TriangleAlert } from 'lucide-react'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'

export function StrategiesSkeleton() {
  return (
    <Card aria-busy="true" aria-label="Ładowanie strategii">
      <CardHeader>
        <Skeleton className="h-5 w-48" />
      </CardHeader>
      <CardContent className="space-y-3">
        {[0, 1, 2, 3, 4].map((index) => (
          <Skeleton key={index} className="h-10 w-full" />
        ))}
      </CardContent>
    </Card>
  )
}

export function StrategiesError({ onRetry }: { onRetry: () => void }) {
  return (
    <Alert>
      <TriangleAlert aria-hidden="true" className="text-destructive" />
      <AlertTitle className="text-destructive">Nie udało się pobrać strategii</AlertTitle>
      <AlertDescription className="flex flex-col items-start gap-3">
        <span>
          Backend TradeEngine nie odpowiedział. Stan wyciszeń jest nieznany — nie zakładaj, że
          alerty są włączone ani wyciszone.
        </span>
        <Button variant="outline" size="sm" onClick={onRetry}>
          <RefreshCw aria-hidden="true" />
          Spróbuj ponownie
        </Button>
      </AlertDescription>
    </Alert>
  )
}

export function StrategiesEmpty({ title, hint }: { title: string; hint: string }) {
  return (
    <Card>
      <CardContent className="py-12 text-center">
        <p className="font-medium">{title}</p>
        <p className="mt-1 text-sm text-muted-foreground">{hint}</p>
      </CardContent>
    </Card>
  )
}
