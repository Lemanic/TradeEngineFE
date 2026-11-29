import { useId } from 'react'
import { BellOff } from 'lucide-react'

import { Switch } from '@/components/ui/switch'
import { Toggle } from '@/components/ui/toggle'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

import { chipClassName, type ChipState } from '../chip-state'
import { describeMute } from '../format'
import { cellTimeframes, muteKey, type CellMutes } from '../mutes'
import type { AlertMute, MuteTarget, Strategy, Timeframe } from '../types'
import { MuteBadge } from './mute-badge'
import { ChipIcon } from './timeframe-chip'

type MuteCellProps = {
  strategy: Strategy
  symbol: string
  cell: CellMutes
  /** Rozwinięty wiersz pokazuje przełączniki per interwał. */
  expanded: boolean
  pending: ReadonlySet<string>
  onToggle: (target: MuteTarget, muted: boolean) => void
}

const OUTSIDE_YAML = 'spoza YAML-a'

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
      </div>

      {expanded ? (
        <TimeframeToggles
          strategy={strategy}
          symbol={symbol}
          cell={cell}
          pending={pending}
          onToggle={onToggle}
        />
      ) : (
        <MutedSummary strategy={strategy} mutes={cell.byTimeframe} />
      )}
    </div>
  )
}

function isOutsideYaml(strategy: Strategy, timeframe: Timeframe | null): boolean {
  return timeframe !== null && !strategy.timeframes.includes(timeframe)
}

/**
 * Zwinięta komórka mówi wprost, które interwały są wyciszone — bez rozwijania
 * pary i bez porównywania odcieni. Nic nie wyciszone = nic nie widać.
 */
function MutedSummary({ strategy, mutes }: { strategy: Strategy; mutes: AlertMute[] }) {
  if (mutes.length === 0) return null

  const names = mutes.map((mute) =>
    isOutsideYaml(strategy, mute.timeframe)
      ? `${mute.timeframe} (${OUTSIDE_YAML})`
      : mute.timeframe,
  )

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <p className="flex items-start gap-1 text-xs font-medium whitespace-normal text-silenced">
          <BellOff aria-hidden="true" className="mt-px size-3.5 shrink-0" />
          <span>wyciszone: {names.join(', ')}</span>
        </p>
      </TooltipTrigger>
      <TooltipContent>
        <ul className="space-y-0.5">
          {mutes.map((mute) => (
            <li key={mute.timeframe}>
              {mute.timeframe}: {describeMute(mute)}
            </li>
          ))}
        </ul>
      </TooltipContent>
    </Tooltip>
  )
}

const STATE_LABEL: Record<ChipState, string> = {
  muted: 'wyciszone',
  open: 'alerty idą',
  covered: 'objęte regułą „wszystkie interwały”',
}

function chipTooltip(timeframe: Timeframe, state: ChipState, own: AlertMute | undefined): string {
  if (state === 'muted' && own) return `${timeframe}: ${describeMute(own)}`
  if (state === 'covered') {
    return `${timeframe}: wyciszone regułą „wszystkie interwały” — zdejmij ją, żeby sterować interwałem osobno`
  }
  return `${timeframe}: alerty idą — kliknij, żeby wyciszyć`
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
          const own = cell.byTimeframe.find((mute) => mute.timeframe === timeframe)
          const outsideYaml = isOutsideYaml(strategy, timeframe)
          const state: ChipState = own ? 'muted' : cell.all ? 'covered' : 'open'
          const suffix = outsideYaml ? ` (${OUTSIDE_YAML})` : ''

          // Objęty chip jest `aria-disabled`, a nie `disabled`: zostaje w
          // kolejności tabulacji i dostaje tooltip z wyjaśnieniem, dlaczego
          // nie da się go kliknąć. Tooltip siedzi na opakowaniu, bo
          // `TooltipTrigger asChild` nadpisałby `data-state` przełącznika.
          return (
            <Tooltip key={timeframe}>
              <TooltipTrigger asChild>
                <span className="inline-flex">
                  <Toggle
                    size="sm"
                    variant="outline"
                    pressed={state === 'muted'}
                    disabled={pending.has(muteKey(target))}
                    aria-disabled={state === 'covered' || undefined}
                    onPressedChange={(pressed) => {
                      if (state !== 'covered') onToggle(target, pressed)
                    }}
                    aria-label={`${timeframe}${suffix}: ${STATE_LABEL[state]}`}
                    className={chipClassName(state)}
                  >
                    <ChipIcon state={state} />
                    {timeframe}
                    {outsideYaml && <span className="opacity-80">· {OUTSIDE_YAML}</span>}
                  </Toggle>
                </span>
              </TooltipTrigger>
              <TooltipContent>{chipTooltip(timeframe, state, own)}</TooltipContent>
            </Tooltip>
          )
        })}
      </div>
    </div>
  )
}
