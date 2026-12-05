import { describe, expect, it } from 'vitest'

import { stripLeadingEmoji, svgIcon } from './svg-icons'

describe('svg-icons', () => {
  it('renders inline SVG markup with default and custom class names', () => {
    const defaultSvg = svgIcon('globe')
    expect(defaultSvg).toContain('<svg')
    expect(defaultSvg).toContain('class="obs-svg-icon"')
    expect(defaultSvg).toContain('aria-hidden="true"')

    const customSvg = svgIcon('rocket', 'custom-icon-cls')
    expect(customSvg).toContain('class="custom-icon-cls"')
  })

  it('strips leading emoji glyphs while preserving regular text', () => {
    expect(stripLeadingEmoji('🚀 Launch Mission')).toBe('Launch Mission')
    expect(stripLeadingEmoji('Earth')).toBe('Earth')
    expect(stripLeadingEmoji('')).toBe('')
  })
})
