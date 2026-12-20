import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '../../../i18n'
import {
  buildGalleryHtml,
  buildLinksHtml,
  resolveModalDisplayText,
  syncModalSimDate,
} from './ModalContentBuilder'

describe('ModalContentBuilder', () => {
  beforeEach(() => {
    i18n.setLanguage('en')
  })

  afterEach(() => {
    i18n.setLanguage('en')
  })

  it('builds single-image, multi-image, and empty galleries with escaped attributes', () => {
    expect(buildGalleryHtml({ name: 'Empty', description: '' })).toBe('')

    const single = buildGalleryHtml(
      { name: 'Mars', description: '', imageUrl: 'images/mars.webp' },
      'Mars "Red"',
    )
    expect(single).toContain('alt="Mars &quot;Red&quot;"')
    expect(single).not.toContain('prev-btn')

    const oneInArray = buildGalleryHtml({
      name: 'Moon',
      description: '',
      images: ['images/moon.webp'],
    })
    expect(oneInArray).toContain('alt="Moon"')
    expect(oneInArray).not.toContain('next-btn')

    const multi = buildGalleryHtml({
      name: 'Saturn',
      description: '',
      images: ['images/a.webp', 'images/b.webp'],
    })
    expect(multi).toContain('Saturn (1/2)')
    expect(multi).toContain('Saturn (2/2)')
    expect(multi).toContain('prev-btn')
    expect(multi).toContain('next-btn')
  })

  it('sorts external links alphabetically, escapes titles, and neutralizes unsafe URLs', () => {
    expect(buildLinksHtml({ name: 'None', description: '' })).toBe('')

    const unsafeScriptUrl = ['javascript', 'alert(1)'].join(':')
    const html = buildLinksHtml({
      name: 'Mars',
      description: '',
      links: [
        { title: 'Wikipedia <Mars>', url: 'https://en.wikipedia.org/wiki/Mars' },
        { title: 'Bad Link', url: unsafeScriptUrl },
      ],
    })

    const badIdx = html.indexOf('Bad Link')
    const wikiIdx = html.indexOf('Wikipedia &lt;Mars&gt;')
    expect(badIdx).toBeGreaterThan(-1)
    expect(wikiIdx).toBeGreaterThan(badIdx)
    expect(html).toContain('href="#"')
    expect(html).not.toContain('alert(1)')
  })

  it('resolves display names and descriptions across all object categories without mutating frozen inputs', () => {
    // Frozen popup object resolves titleKey cleanly without throwing TypeError
    const frozenPopup = Object.freeze({
      name: 'True Scale of the Solar System',
      description: 'Fallback',
    })
    const popupRes = resolveModalDisplayText(frozenPopup)
    expect(popupRes.resolvedTitleKey).toBe('popups.trueScaleTitle')
    expect(popupRes.displayName).toBe(i18n.t('popups.trueScaleTitle'))

    // Explicit titleKey without descKey keeps data.description
    const customRes = resolveModalDisplayText({
      titleKey: 'popups.meteorsTitle',
      name: 'Ignored',
      description: 'Custom body',
    })
    expect(customRes.displayName).toBe(i18n.t('popups.meteorsTitle'))
    expect(customRes.displayDesc).toBe('Custom body')

    // Spacecraft, comet, constellation, star, and planet branches
    expect(
      resolveModalDisplayText({
        name: 'Voyager 1',
        targetBody: 'Interstellar',
        distance: 100,
        period: 1,
        color: 0xffffff,
      }).displayName,
    ).toBeTruthy()
    expect(
      resolveModalDisplayText({
        name: "Halley's Comet",
        semiMajorAxis: 17.8,
        eccentricity: 0.967,
        period: 75.3,
        inclination: 162,
        argumentOfPeriapsis: 111,
        radius: 0.1,
        color: 0xffffff,
      }).displayName,
    ).toBeTruthy()
    expect(
      resolveModalDisplayText({
        name: 'Orion',
        stars: [{ name: 'Alnilam', ra: 5.5, dec: 0 }],
        connections: [],
        color: 0x38bdf8,
      }).displayName,
    ).toBeTruthy()
    expect(resolveModalDisplayText({ name: 'Sirius', ra: 6.75, dec: -16.72 }).displayName).toBe(
      i18n.getStarName('Sirius'),
    )
    expect(resolveModalDisplayText({ name: 'Mars', description: '' }).displayName).toBe('Mars')
  })

  it('patches mission status banner and launch button in place with or without links section', () => {
    const content = document.createElement('div')
    const bindSpy = vi.fn()
    const sc = {
      name: 'Voyager 1',
      targetBody: 'Interstellar',
      distance: 100,
      period: 1,
      color: 0xffffff,
      launchDate: '1977-09-05T12:56:00Z',
    }

    // No-op for non-spacecraft
    syncModalSimDate(
      content,
      { name: 'Earth', description: '' },
      new Date('2026-01-01T00:00:00Z'),
      bindSpy,
    )
    expect(content.children).toHaveLength(0)

    // Pre-launch without links section appends banner and button
    syncModalSimDate(content, sc, new Date('1970-01-01T00:00:00Z'), bindSpy)
    expect(content.querySelector('.mission-status-banner.is-prelaunch')).not.toBeNull()
    expect(content.querySelector('.jump-to-date-btn')).not.toBeNull()
    expect(bindSpy).toHaveBeenCalledTimes(1)

    // Moving to launch day removes both banner and button
    syncModalSimDate(content, sc, new Date('1977-09-05T15:00:00Z'), bindSpy)
    expect(content.querySelector('.mission-status-banner')).toBeNull()
    expect(content.querySelector('.jump-to-date-btn')).toBeNull()

    // With links section present, banner inserts before button and button before links
    const links = document.createElement('div')
    links.className = 'modal-links-section'
    content.appendChild(links)

    syncModalSimDate(content, sc, new Date('1970-01-01T00:00:00Z'), bindSpy)
    const banner = content.querySelector('.mission-status-banner')
    const btn = content.querySelector('.jump-to-date-btn')
    expect(banner?.nextElementSibling).toBe(btn)
    expect(btn?.nextElementSibling).toBe(links)
  })
})
