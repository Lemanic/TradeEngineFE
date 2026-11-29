import { describe, expect, it } from 'vitest'

import { OTHER_SOURCE_COLOR, OTHER_SOURCE_NAME, resolveSourceColors } from './palette'

const LIVE = ['Hyperliquid', 'Rabby', 'Trezor']

describe('paleta źródeł', () => {
  /**
   * Niezmiennik, po którym stoi cały rejestr: kolor należy do nazwy źródła.
   * Filtr, zmiana kursu, nowe źródło ani awaria integracji nie mogą
   * przemalować pozostałych wycinków — inaczej użytkownik czyta wykres
   * przez pamięć kolorów, która właśnie skłamała.
   */
  it('nie przemalowuje źródła, gdy dojdzie albo zniknie inne', () => {
    const alone = resolveSourceColors(LIVE)
    const withStaking = resolveSourceColors([...LIVE, 'TAO staking', 'TRB staking'])
    const withoutRabby = resolveSourceColors(['Hyperliquid', 'Trezor'])

    for (const name of LIVE) {
      expect(withoutRabby.get(name) ?? alone.get(name)).toBe(alone.get(name))
      expect(withStaking.get(name)).toBe(alone.get(name))
    }
  })

  /**
   * Slots żywych źródeł są wynikiem pomiaru, nie gustu: kombinacja 1-2-3
   * przechodzi wszystkie kontrole `validate_palette.js` pod `--pairs all`
   * w obu motywach (najgorsza para: ΔE 9,2 deutan i 24,0 przy pełnym
   * widzeniu w jasnym, 9,4 i 20,9 w ciemnym). Ten test ją przypina, żeby
   * przetasowanie rejestru nie przesunęło realnego źródła na kombinację,
   * której nikt nie zmierzył.
   */
  it('trzyma żywe źródła na zmierzonej kombinacji slotów', () => {
    const colors = resolveSourceColors(LIVE)

    expect(colors.get('Rabby')).toBe('var(--chart-1)')
    expect(colors.get('Trezor')).toBe('var(--chart-2)')
    expect(colors.get('Hyperliquid')).toBe('var(--chart-3)')
  })

  it('nie zmienia koloru, gdy zmieni się kolejność w rankingu', () => {
    const ascending = resolveSourceColors(LIVE)
    const descending = resolveSourceColors([...LIVE].reverse())

    expect(Object.fromEntries(descending)).toEqual(Object.fromEntries(ascending))
  })

  it('daje każdemu źródłu inny kolor', () => {
    const colors = resolveSourceColors([...LIVE, 'TAO staking', 'TRB staking'])

    expect(new Set(colors.values()).size).toBe(colors.size)
  })

  // Nazwa nieznana z rejestru nadal musi dostać slot, nie szarość „Inne” —
  // szarość znaczy „wszystko pozostałe”, a nie „źródło, którego nie znamy”.
  it('nieznanemu źródłu daje slot, nie neutralną szarość', () => {
    const colors = resolveSourceColors([...LIVE, 'Kraken'])

    expect(colors.get('Kraken')).toMatch(/^var\(--chart-[1-6]\)$/)
    expect(colors.get('Kraken')).not.toBe(OTHER_SOURCE_COLOR)
  })

  it('grupa „Inne” bierze neutralną szarość i nie zużywa slotu', () => {
    const colors = resolveSourceColors([...LIVE, OTHER_SOURCE_NAME])

    expect(colors.get(OTHER_SOURCE_NAME)).toBe(OTHER_SOURCE_COLOR)
    for (const name of LIVE) {
      expect(colors.get(name)).toBe(resolveSourceColors(LIVE).get(name))
    }
  })

  /**
   * Róż (`--chart-5`) nie może trafić do źródła współistniejącego z Trezorem:
   * para róż–pomarańcz ma ΔE 12,9 przy pełnym widzeniu barw, czyli poniżej
   * progu 15 w `validate_palette.js`. Zmierzone, nie oszacowane.
   */
  it('nie sadza realnych źródeł na slocie 5 obok Trezora', () => {
    const colors = resolveSourceColors(LIVE)

    expect([...colors.values()]).not.toContain('var(--chart-5)')
  })
})
