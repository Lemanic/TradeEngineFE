import { useId } from 'react'

import { Switch } from '@/components/ui/switch'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

import { muteKey, pairMutes, pairTargets } from '../mutes'
import type { Strategies } from '../types'

type PairSwitchProps = {
  data: Strategies
  symbol: string
  pending: ReadonlySet<string>
  onTogglePair: (symbol: string, muted: boolean) => void
}

/**
 * Reguła „wszystkie interwały” na każdej strategii pary naraz. Włączony tylko
 * wtedy, gdy mają ją wszystkie strategie — także wyłączone w YAML-u. Stan
 * częściowy (np. po dodaniu strategii) jest podpisany liczbą, a kliknięcie
 * w nim wycisza resztę.
 */
export function PairSwitch({ data, symbol, pending, onTogglePair }: PairSwitchProps) {
  const statusId = useId()
  const { muted, total } = pairMutes(data, symbol)
  const isFull = total > 0 && muted === total
  const isPartial = muted > 0 && !isFull
  const isBusy = pairTargets(data, symbol).some((target) => pending.has(muteKey(target)))
  const label = `Wycisz ${symbol} na wszystkich strategiach`

  return (
    <div className="flex items-center gap-2">
      <Tooltip>
        {/* Opakowanie, bo `TooltipTrigger asChild` nadpisałby `data-state`
            przełącznika, a od niego zależy kolor toru. */}
        <TooltipTrigger asChild>
          <span className="inline-flex">
            <Switch
              checked={isFull}
              disabled={isBusy}
              onCheckedChange={(checked) => onTogglePair(symbol, checked)}
              aria-label={label}
              aria-describedby={isPartial ? statusId : undefined}
            />
          </span>
        </TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
      {isPartial && (
        <span id={statusId} className="text-xs font-normal num text-muted-foreground">
          częściowo ({muted}/{total})
        </span>
      )}
    </div>
  )
}
