import type { ReactNode } from 'react'
import { BellOff } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { formatDateTime } from '@/features/portfolio/format'
import { cn } from 'cn'

import type { AlertMute } from '../types'

type MuteBadgeProps = {
  mute: AlertMute
  /** Reguła na interwale spoza YAML-a — działa, ale łatwo ją przeoczyć. */
  outsideYaml?: boolean
  children: ReactNode
}

/** Istniejąca reguła. Kto i kiedy ją założył — tylko w tooltipie, informacyjnie. */
export function MuteBadge({ mute, outsideYaml = false, children }: MuteBadgeProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge variant="secondary" className={cn(outsideYaml && 'border-dashed border-border')}>
          <BellOff aria-hidden="true" />
          {children}
        </Badge>
      </TooltipTrigger>
      <TooltipContent>
        <MuteDetails mute={mute} outsideYaml={outsideYaml} />
      </TooltipContent>
    </Tooltip>
  )
}

function MuteDetails({ mute, outsideYaml }: { mute: AlertMute; outsideYaml: boolean }) {
  return (
    <span className="flex flex-col gap-0.5">
      <span>
        Wyciszone {formatDateTime(mute.mutedAt)}
        {mute.mutedBy && ` · ${mute.mutedBy}`}
      </span>
      {outsideYaml && <span>Interwał spoza YAML-a strategii — reguła nadal działa.</span>}
    </span>
  )
}
