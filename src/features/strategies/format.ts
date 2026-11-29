import { formatDateTime } from '@/features/portfolio/format'

import type { AlertMute } from './types'

/** „wyciszone · 28.11.2026, 10:15 · owner@example.com” — kto i kiedy, tylko informacyjnie. */
export function describeMute(mute: AlertMute): string {
  const by = mute.mutedBy ? ` · ${mute.mutedBy}` : ''
  return `wyciszone · ${formatDateTime(mute.mutedAt)}${by}`
}
