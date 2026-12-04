import { describe, expect, it } from 'vitest'

import { OTHER_SLICE_COLOR, OTHER_SLICE_NAME, resolveSliceColors } from './palette'

const LIVE = ['BTC', 'HYPE', 'USDC']

describe('paleta aktywów', () => {
  /**
   * Niezmiennik, po którym stoi cały rejestr: kolor należy do symbolu aktywa.
   * Filtr, zmiana kursu, nowe aktywo ani awaria integracji nie mogą
   * przemalować pozostałych wycinków — inaczej użytkownik czyta wykres
   * przez pamięć kolorów, która właśnie skłamała.
   */
  it('nie przemalowuje aktywa, gdy dojdzie albo zniknie inne', () => {
    const alone = resolveSliceColors(LIVE)
    const withStaking = resolveSliceColors([...LIVE, 'TAO', 'TRB'])
    const withoutUsdc = resolveSliceColors(['BTC', 'HYPE'])

    for (const name of LIVE) {
      expect(withoutUsdc.get(name) ?? alone.get(name)).toBe(alone.get(name))
      expect(withStaking.get(name)).toBe(alone.get(name))
    }
  })

  /**
   * Sloty głównych aktywów są wynikiem pomiaru, nie gustu: kombinacja 1-2-3
   * przechodzi wszystkie kontrole `validate_palette.js` pod `--pairs all`
   * w obu motywach (najgorsza para: ΔE 9,2 deutan i 24,0 przy pełnym
   * widzeniu w jasnym, 9,4 i 20,9 w ciemnym). Ten test ją przypina, żeby
   * przetasowanie rejestru nie przesunęło realnego aktywa na kombinację,
   * której nikt nie zmierzył.
   */
  it('trzyma główne aktywa na zmierzonej kombinacji slotów', () => {
    const colors = resolveSliceColors(LIVE)

    expect(colors.get('USDC')).toBe('var(--chart-1)')
    expect(colors.get('BTC')).toBe('var(--chart-2)')
    expect(colors.get('HYPE')).toBe('var(--chart-3)')
  })

  it('nie zmienia koloru, gdy zmieni się kolejność w rankingu', () => {
    const ascending = resolveSliceColors(LIVE)
    const descending = resolveSliceColors([...LIVE].reverse())

    expect(Object.fromEntries(descending)).toEqual(Object.fromEntries(ascending))
  })

  it('daje każdemu aktywu inny kolor', () => {
    const colors = resolveSliceColors([...LIVE, 'TAO', 'TRB'])

    expect(new Set(colors.values()).size).toBe(colors.size)
  })

  // Nazwa nieznana z rejestru nadal musi dostać slot, nie szarość „Inne” —
  // szarość znaczy „wszystko pozostałe”, a nie „aktywo, którego nie znamy”.
  it('nieznanemu aktywu daje slot, nie neutralną szarość', () => {
    const colors = resolveSliceColors([...LIVE, 'PENGU'])

    expect(colors.get('PENGU')).toMatch(/^var\(--chart-[1-6]\)$/)
    expect(colors.get('PENGU')).not.toBe(OTHER_SLICE_COLOR)
  })

  it('grupa „Inne” bierze neutralną szarość i nie zużywa slotu', () => {
    const colors = resolveSliceColors([...LIVE, OTHER_SLICE_NAME])

    expect(colors.get(OTHER_SLICE_NAME)).toBe(OTHER_SLICE_COLOR)
    for (const name of LIVE) {
      expect(colors.get(name)).toBe(resolveSliceColors(LIVE).get(name))
    }
  })

  /**
   * Róż (`--chart-5`) nie może trafić do aktywa współistniejącego z BTC (pomarańcz):
   * para róż–pomarańcz ma ΔE 12,9 przy pełnym widzeniu barw, czyli poniżej
   * progu 15 w `validate_palette.js`. Zmierzone, nie oszacowane.
   */
  it('nie sadza zarejestrowanych aktywów na slocie 5 obok BTC', () => {
    const colors = resolveSliceColors([...LIVE, 'TAO', 'TRB'])

    expect([...colors.values()]).not.toContain('var(--chart-5)')
  })
})
