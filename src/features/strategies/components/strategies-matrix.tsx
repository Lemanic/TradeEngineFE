import { Fragment, useState } from 'react'
import { ChevronRight } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from 'cn'

import { cellMutes } from '../mutes'
import type { MuteTarget, Strategies, Strategy } from '../types'
import { MuteCell } from './mute-cell'
import { PairSwitch } from './pair-switch'

type StrategiesMatrixProps = {
  data: Strategies
  pending: ReadonlySet<string>
  onToggle: (target: MuteTarget, muted: boolean) => void
  onTogglePair: (symbol: string, muted: boolean) => void
}

/** Macierz pary × strategie. Pierwsza kolumna przykleja się przy przewijaniu w poziomie. */
export function StrategiesMatrix({ data, pending, onToggle, onTogglePair }: StrategiesMatrixProps) {
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set())

  const toggleRow = (symbol: string) =>
    setExpanded((rows) => {
      const next = new Set(rows)
      if (!next.delete(symbol)) next.add(symbol)
      return next
    })

  return (
    <Table>
      <caption className="sr-only">
        Wyciszenia alertów Telegrama: pary w wierszach, strategie w kolumnach
      </caption>
      <TableHeader>
        <TableRow>
          <TableHead scope="col" className="sticky left-0 z-10 bg-card">
            Para
          </TableHead>
          {data.strategies.map((strategy) => (
            <StrategyHead key={strategy.name} strategy={strategy} />
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {data.symbols.map((symbol) => {
          const isExpanded = expanded.has(symbol)

          return (
            <TableRow key={symbol}>
              <TableHead scope="row" className="sticky left-0 z-10 bg-card align-top">
                <div className="flex flex-col items-start gap-1">
                  <button
                    type="button"
                    onClick={() => toggleRow(symbol)}
                    aria-expanded={isExpanded}
                    aria-label={`${symbol}: ${isExpanded ? 'zwiń' : 'pokaż'} interwały`}
                    className="flex min-h-8 items-center gap-1 rounded-md pr-1 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                  >
                    <ChevronRight
                      aria-hidden="true"
                      className={cn(
                        'size-4 shrink-0 text-muted-foreground transition-transform',
                        isExpanded && 'rotate-90',
                      )}
                    />
                    {symbol}
                  </button>
                  <div className="pl-5">
                    <PairSwitch
                      data={data}
                      symbol={symbol}
                      pending={pending}
                      onTogglePair={onTogglePair}
                    />
                  </div>
                </div>
              </TableHead>
              {data.strategies.map((strategy) => (
                <TableCell
                  key={strategy.name}
                  className={cn('min-w-40 align-top', !strategy.enabled && 'bg-muted/30')}
                >
                  <MuteCell
                    strategy={strategy}
                    symbol={symbol}
                    cell={cellMutes(strategy, symbol)}
                    expanded={isExpanded}
                    pending={pending}
                    onToggle={onToggle}
                  />
                </TableCell>
              ))}
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}

/**
 * Nazwy strategii są długie i bez spacji (`FVG_KEYLEVEL_DIVERGENCE_STRATEGY`),
 * więc łamią się na podkreślnikach (`<wbr>`) zamiast rozpychać tabelę.
 * `<wbr>` nie zmienia tekstu — kopiowanie i czytnik ekranu dostają pełną nazwę.
 */
function StrategyHead({ strategy }: { strategy: Strategy }) {
  return (
    <TableHead
      scope="col"
      className={cn('h-auto py-2 align-top', !strategy.enabled && 'bg-muted/30')}
    >
      <div className="flex flex-col items-start gap-1">
        <span
          className={cn(
            'text-xs font-medium break-words whitespace-normal',
            !strategy.enabled && 'text-muted-foreground',
          )}
        >
          {strategy.name.split('_').map((part, index) => (
            <Fragment key={index}>
              {index > 0 && (
                <>
                  _<wbr />
                </>
              )}
              {part}
            </Fragment>
          ))}
        </span>
        {!strategy.enabled && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Badge variant="outline" className="text-muted-foreground">
                wyłączona
              </Badge>
            </TooltipTrigger>
            <TooltipContent>
              Wyłączona w YAML-u — i tak nic nie wysyła. Wyciszenia zadziałają po jej włączeniu.
            </TooltipContent>
          </Tooltip>
        )}
      </div>
    </TableHead>
  )
}
