import type { ReactNode } from 'react'
import { BellOff } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

import { describeMute } from '../format'
import type { AlertMute } from '../types'

/** Istniejąca reguła, w tym samym kolorze co wyciszony chip interwału. */
export function MuteBadge({ mute, children }: { mute: AlertMute; children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge className="bg-silenced text-silenced-foreground">
          <BellOff aria-hidden="true" />
          {children}
        </Badge>
      </TooltipTrigger>
      <TooltipContent>{describeMute(mute)}</TooltipContent>
    </Tooltip>
  )
}
