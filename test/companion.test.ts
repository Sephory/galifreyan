import { writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { tokenizeIpa } from '../src/gallifreyan/ipa/tokenize'
import { layoutWord } from '../src/gallifreyan/layout/layoutWord'
import { renderLayers } from '../src/gallifreyan/render/toSvgString'

describe('companion golden render', () => {
  it('renders /kəm.pæn.jən/ stably (golden snapshot)', () => {
    const layout = layoutWord(tokenizeIpa('kəm.pæn.jən'))
    const svg = renderLayers(layout.layers, layout.discs, { idPrefix: 'companion' })
    writeFileSync('/tmp/companion-render.svg', svg)
    expect(layout.units).toHaveLength(3)
    expect(layout.startIndicator).toBe(true)
    expect(svg).toMatchSnapshot()
  })
})
