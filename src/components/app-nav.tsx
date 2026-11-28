import { cn } from 'cn'

import type { AppView } from '@/hooks/use-hash-view'

const LINKS: ReadonlyArray<{ view: AppView; label: string }> = [
  { view: 'portfel', label: 'Portfel' },
  { view: 'strategie', label: 'Strategie' },
]

/**
 * Przełączanie widoków przez hash. Zwykłe linki, nie zakładki ARIA: każdy
 * widok ma własny adres, który da się skopiować i otworzyć w nowej karcie.
 * `?state=` zostaje w adresie, bo link zmienia tylko hash.
 */
export function AppNav({ current }: { current: AppView }) {
  return (
    <nav aria-label="Widoki" className="border-b border-border">
      <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 lg:px-8">
        <span className="text-sm font-semibold tracking-tight">TradeEngine</span>
        <ul className="flex gap-1">
          {LINKS.map(({ view, label }) => (
            <li key={view}>
              <a
                href={`#${view}`}
                aria-current={view === current ? 'page' : undefined}
                className={cn(
                  '-mb-px inline-flex h-10 items-center border-b-2 px-2 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                  view === current
                    ? 'border-foreground font-medium text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                {label}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  )
}
