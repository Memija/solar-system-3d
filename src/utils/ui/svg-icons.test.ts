import { describe, expect, it } from 'vitest'

import { stripLeadingEmoji, svgIcon, type SvgIconName } from './svg-icons'

describe('svg-icons', () => {
  it('renders inline SVG markup with default and custom class names', () => {
    const defaultSvg = svgIcon('globe')
    expect(defaultSvg).toContain('<svg')
    expect(defaultSvg).toContain('class="obs-svg-icon"')
    expect(defaultSvg).toContain('aria-hidden="true"')
    expect(defaultSvg).toContain('data-icon="globe"')

    const customSvg = svgIcon('rocket', 'custom-icon-cls')
    expect(customSvg).toContain('class="custom-icon-cls"')
    expect(customSvg).toContain('data-icon="rocket"')
  })

  it('falls back safely to planet for unknown or prototype icon names and escapes quotes in className', () => {
    const unknownSvg = svgIcon('nonexistent' as SvgIconName)
    expect(unknownSvg).toContain('data-icon="planet"')

    const protoSvg = svgIcon('constructor' as SvgIconName, 'icon" onclick="x')
    expect(protoSvg).toContain('data-icon="planet"')
    expect(protoSvg).not.toContain('function Object')
    expect(protoSvg).toContain('class="icon&quot; onclick=&quot;x"')
  })

  it('strips leading emoji glyphs and surrounding whitespace while preserving regular text', () => {
    expect(stripLeadingEmoji('🚀 Launch Mission')).toBe('Launch Mission')
    expect(stripLeadingEmoji('  🛰️ Deep Space')).toBe('Deep Space')
    expect(stripLeadingEmoji('Earth')).toBe('Earth')
    expect(stripLeadingEmoji('')).toBe('')
  })
})
