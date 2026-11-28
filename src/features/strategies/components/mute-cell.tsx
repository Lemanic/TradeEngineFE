import { useId } from 'react'

import { Switch } from '@/components/ui/switch'
import { Toggle } from '@/components/ui/toggle'

import { cellTimeframes, muteKey, type CellMutes } from '../mutes'
import type { MuteTarget, Strategy } from '../types'
import { MuteBadge } from './mute-badge'

type MuteCellProps = {
  strategy: Strategy
  symbol: string
  cell: CellMutes
  /** Rozwinięty wiersz pokazuje przełączniki per interwał. */
  expanded: boolean
  pending: ReadonlySet<string>
  onToggle: (target: MuteTarget, muted: boolean) => void
}

/** Komórka [para × strategia]: reguła „wszystkie interwały” i reguły per interwał. */
export function MuteCell({ strategy, symbol, cell, expanded, pending, onToggle }: MuteCellProps) {
  const allTarget: MuteTarget = { strategy: strategy.name, symbol, timeframe: null }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Switch
          checked={cell.all !== null}
          disabled={pending.has(muteKey(allTarget))}
          onCheckedChange={(checked) => onToggle(allTarget, checked)}
          aria-label={`Wycisz ${strategy.name} na ${symbol} — wszystkie interwały`}
        />
        {cell.all && <MuteBadge mute={cell.all}>wszystkie</MuteBadge>}
        {!expanded &&
          cell.byTimeframe.map((mute) => (
            <MuteBadge
              key={mute.timeframe}
              mute={mute}
              outsideYaml={mute.timeframe !== null && !strategy.timeframes.includes(mute.timeframe)}
            >
              {mute.timeframe}
            </MuteBadge>
          ))}
      </div>

      {expanded && (
        <TimeframeToggles
          strategy={strategy}
          symbol={symbol}
          cell={cell}
          pending={pending}
          onToggle={onToggle}
        />
      )}
    </div>
  )
}

type TimeframeTogglesProps = Omit<MuteCellProps, 'expanded'>

/**
 * Przełączniki per interwał. Reguła „wszystkie” obejmuje każdy interwał, więc
 * przy niej interwały bez własnej reguły są zablokowane i opisane jako objęte —
 * nie jako „włączone”. Własne reguły zostają aktywne: są niezależne i po
 * zdjęciu „wszystkich” dalej wyciszają swój interwał.
 */
function TimeframeToggles({ strategy, symbol, cell, pending, onToggle }: TimeframeTogglesProps) {
  const label = `Interwały ${strategy.name} na ${symbol}`
  const coveredNoteId = useId()

  return (
    <div className="flex flex-col gap-1.5">
      {cell.all && (
        <p id={coveredNoteId} className="text-xs whitespace-normal text-muted-foreground">
          Objęte regułą „wszystkie interwały”.
        </p>
      )}
      <div
        role="group"
        aria-label={label}
        aria-describedby={cell.all ? coveredNoteId : undefined}
        className="flex flex-wrap gap-1"
      >
        {cellTimeframes(strategy, cell).map((timeframe) => {
          const target: MuteTarget = { strategy: strategy.name, symbol, timeframe }
          const own = cell.byTimeframe.some((mute) => mute.timeframe === timeframe)
          const outsideYaml = !strategy.timeframes.includes(timeframe)
          const covered = cell.all !== null && !own

          return (
            <Toggle
              key={timeframe}
              size="sm"
              variant="outline"
              pressed={own}
              disabled={covered || pending.has(muteKey(target))}
              onPressedChange={(pressed) => onToggle(target, pressed)}
              aria-label={
                outsideYaml ? `Wycisz ${timeframe} (spoza YAML-a)` : `Wycisz ${timeframe}`
              }
              className={covered ? 'border-dashed' : undefined}
            >
              {timeframe}
              {outsideYaml && <span className="text-muted-foreground">· spoza YAML-a</span>}
            </Toggle>
          )
        })}
      </div>
    </div>
  )
}
