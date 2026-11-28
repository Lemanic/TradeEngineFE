import { AppNav } from '@/components/app-nav'
import { PortfolioDashboard } from '@/features/portfolio/components/portfolio-dashboard'
import { StrategiesView } from '@/features/strategies/components/strategies-view'
import { useHashView } from '@/hooks/use-hash-view'

export default function App() {
  const view = useHashView()

  return (
    <div className="min-h-svh bg-background text-foreground">
      <AppNav current={view} />
      {view === 'strategie' ? <StrategiesView /> : <PortfolioDashboard />}
    </div>
  )
}
