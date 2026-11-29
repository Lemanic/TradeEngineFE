import { cn } from 'cn'

/**
 * Stan interwału na komórce [para × strategia]:
 * - `muted` — własna reguła na tym interwale,
 * - `open` — alerty idą,
 * - `covered` — bez własnej reguły, ale wycisza go reguła „wszystkie interwały”.
 */
export type ChipState = 'muted' | 'open' | 'covered'

/**
 * Każdy stan różni się więcej niż kolorem: wyciszony ma ikonę i pełne
 * wypełnienie, objęty ikonę i przerywany obrys, otwarty ani jednego, ani
 * drugiego. Sam odcień tła (jak w `Toggle` z shadcn) w ciemnym motywie
 * dawał 1,18:1 względem karty — stanu nie dało się odczytać.
 *
 * `aria-pressed:`, `data-[state=on]:` i `hover:` nadpisują warianty `Toggle`,
 * które inaczej wygrałyby specyficznością selektora atrybutu — bez nich
 * wyciszony chip dostaje szare tło i tekst w kolorze tła.
 */
const STATE_CLASS: Record<ChipState, string> = {
  muted:
    'border-silenced bg-silenced text-silenced-foreground hover:bg-silenced/90 hover:text-silenced-foreground aria-pressed:bg-silenced data-[state=on]:bg-silenced',
  open: 'text-foreground',
  covered:
    'cursor-not-allowed border-dashed border-silenced text-silenced hover:bg-transparent hover:text-silenced',
}

export function chipClassName(state: ChipState): string {
  return cn('gap-1', STATE_CLASS[state])
}
