import type { ReactNode } from 'react'
import { BellOff } from 'lucide-react'

import { toggleVariants } from '@/components/ui/toggle'
import { cn } from 'cn'

import { chipClassName, type ChipState } from '../chip-state'

/** Ikona stanu — tylko dla wyciszonych, także regułą „wszystkie”. */
export function ChipIcon({ state }: { state: ChipState }) {
  return state === 'open' ? null : <BellOff aria-hidden="true" />
}

/** Nieinteraktywny chip do legendy. Wygląda dokładnie jak przełącznik interwału. */
function ChipSample({ state, children }: { state: ChipState; children: ReactNode }) {
  return (
    <span
      className={cn(
        toggleVariants({ variant: 'outline', size: 'sm' }),
        chipClassName(state),
        'pointer-events-none',
      )}
    >
      <ChipIcon state={state} />
      {children}
    </span>
  )
}

export function ChipLegend() {
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted-foreground">
      <span className="flex items-center gap-1.5">
        <ChipSample state="muted">H1</ChipSample> wyciszony interwał
      </span>
      <span className="flex items-center gap-1.5">
        <ChipSample state="open">H1</ChipSample> alerty idą
      </span>
      <span className="flex items-center gap-1.5">
        <ChipSample state="covered">H1</ChipSample> wyciszony regułą „wszystkie interwały”
      </span>
    </p>
  )
}
