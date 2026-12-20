import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '../../../i18n'
import {
  createLaunchDateButtonHtml,
  createMissionStatusBannerHtml,
  escapeAttr,
  formatImageUrl,
  formatLaunchDateLabel,
  formatPeriodText,
  formatRadius,
  getMissionStatusNotice,
  isSameUtcDate,
  sanitizeLinkUrl,
  shouldShowLaunchDateButton,
} from './ModalFormatters'

describe('ModalFormatters', () => {
  beforeEach(() => {
    i18n.setLanguage('en')
  })

  afterEach(() => {
    vi.restoreAllMocks()
    i18n.setLanguage('en')
  })

  it('escapes HTML attribute characters and sanitizes unsafe link URLs', () => {
    expect(escapeAttr('5 < 6 & "quoted" > 0')).toBe('5 &lt; 6 &amp; &quot;quoted&quot; &gt; 0')

    expect(sanitizeLinkUrl('https://nasa.gov/mission')).toBe('https://nasa.gov/mission')
    expect(sanitizeLinkUrl('http://example.com')).toBe('http://example.com')
    expect(sanitizeLinkUrl('/solar-system-3d/')).toBe('/solar-system-3d/')
    expect(sanitizeLinkUrl('#section')).toBe('#section')

    expect(sanitizeLinkUrl('')).toBe('#')
    expect(sanitizeLinkUrl('   ')).toBe('#')
    const unsafeScriptUrl = ['javascript', 'alert(1)'].join(':')
    expect(sanitizeLinkUrl(unsafeScriptUrl)).toBe('#')
    expect(sanitizeLinkUrl('data:text/html,<script>alert(1)</script>')).toBe('#')
    expect(sanitizeLinkUrl('//evil.example')).toBe('#')
  })

  it('formats relative, root-leading, absolute, data, and empty image URLs', () => {
    expect(formatImageUrl('')).toBe('')
    expect(formatImageUrl('https://cdn.example/img.webp')).toBe('https://cdn.example/img.webp')
    expect(formatImageUrl('http://cdn.example/img.webp')).toBe('http://cdn.example/img.webp')
    expect(formatImageUrl('data:image/png;base64,abc')).toBe('data:image/png;base64,abc')

    expect(formatImageUrl('images/mars.webp')).toMatch(/\/images\/mars\.webp$/)
    expect(formatImageUrl('/images/mars.webp')).toMatch(/\/images\/mars\.webp$/)
  })

  it('compares UTC dates and formats launch date labels safely', () => {
    expect(isSameUtcDate(new Date('2026-07-16T01:00:00Z'), new Date('2026-07-16T23:59:59Z'))).toBe(
      true,
    )
    expect(isSameUtcDate(new Date('2026-07-16T23:59:59Z'), new Date('2026-07-17T00:00:00Z'))).toBe(
      false,
    )
    expect(isSameUtcDate(new Date('invalid'), new Date('2026-07-16T00:00:00Z'))).toBe(false)

    expect(formatLaunchDateLabel('1977-09-05T12:56:00Z')).toBe('1977-09-05')
    expect(formatLaunchDateLabel('not-a-date')).toBe('not-a-date')
  })

  it('determines launch button visibility and mission status notices accurately', () => {
    // Missing or invalid launchDate
    expect(shouldShowLaunchDateButton({ name: 'Earth', description: '' })).toBe(false)
    expect(
      shouldShowLaunchDateButton({
        name: 'Probe',
        targetBody: 'Earth',
        distance: 1,
        period: 1,
        color: 0xffffff,
        launchDate: 'bad-date',
      }),
    ).toBe(false)

    const apollo = {
      name: 'Apollo 11',
      targetBody: 'Moon',
      distance: 1,
      period: 1,
      color: 0xffffff,
      launchDate: '1969-07-16T13:32:00Z',
      endDate: '1969-07-24T16:50:35Z',
    }
    // Without valid simDate, button is shown
    expect(shouldShowLaunchDateButton(apollo, null)).toBe(true)
    expect(shouldShowLaunchDateButton(apollo, new Date('invalid'))).toBe(true)
    // On launch day or within short mission window, button is hidden
    expect(shouldShowLaunchDateButton(apollo, new Date('1969-07-16T20:00:00Z'))).toBe(false)
    expect(shouldShowLaunchDateButton(apollo, new Date('1969-07-22T12:00:00Z'))).toBe(false)
    // Outside short mission window, button is shown
    expect(shouldShowLaunchDateButton(apollo, new Date('1969-08-01T00:00:00Z'))).toBe(true)

    // Mission status notices
    expect(getMissionStatusNotice(apollo, null)).toBeNull()
    expect(getMissionStatusNotice(apollo, new Date('1969-07-18T00:00:00Z'))).toBeNull()

    const prelaunch = getMissionStatusNotice(apollo, new Date('1969-07-01T00:00:00Z'))
    expect(prelaunch?.kind).toBe('prelaunch')
    expect(prelaunch?.text).toContain('1969-07-16')

    const ended = getMissionStatusNotice(apollo, new Date('1969-08-01T00:00:00Z'))
    expect(ended?.kind).toBe('ended')
    expect(ended?.text).toContain('1969-07-24')

    // Fallback text when translation key is unresolved
    vi.spyOn(i18n, 't').mockImplementation((key) => key)
    expect(getMissionStatusNotice(apollo, new Date('1969-07-01T00:00:00Z'))?.text).toContain(
      'Not yet launched',
    )
    expect(getMissionStatusNotice(apollo, new Date('1969-08-01T00:00:00Z'))?.text).toContain(
      'Mission ended on',
    )
  })

  it('creates escaped launch button and mission banner HTML', () => {
    const btnHtml = createLaunchDateButtonHtml('1977-09-05T12:56:00Z')
    expect(btnHtml).toContain('data-date="1977-09-05T12:56:00Z"')
    expect(btnHtml).toContain('1977-09-05')

    const bannerHtml = createMissionStatusBannerHtml({
      kind: 'ended',
      text: 'Ended <soon> & "archived"',
    })
    expect(bannerHtml).toBe(
      '<div class="mission-status-banner is-ended">Ended &lt;soon&gt; &amp; &quot;archived&quot;</div>',
    )
  })

  it('formats orbital periods across years, months+days, days-only, tiny, zero, and negative values', () => {
    expect(formatPeriodText(0)).toBe('0 yr')
    expect(formatPeriodText(11.86)).toBe('11.86 yr')
    expect(formatPeriodText(-2.5)).toBe('2.5 yr')
    // Months + days (~88 days = 2m 27d)
    expect(formatPeriodText(0.2408)).toBe('2m 27d')
    // Days only (< 1 month, e.g., ~10 days)
    expect(formatPeriodText(10 / 365.25)).toBe('10d')
    // Sub-half-day fallback to years
    expect(formatPeriodText(0.0001)).toBe('0 yr')
  })

  it('formats radii across all km and Earth-ratio precision tiers', () => {
    // >= 1000 km & >= 100x Earth (Sun)
    expect(formatRadius(109.2)).toEqual({ value: '695,713 km', subValue: '109.2 × Earth' })
    // === 1x Earth
    expect(formatRadius(1)).toEqual({ value: '6,371 km', subValue: '1.0 × Earth' })
    // >= 0.05x Earth (Mars ~0.532)
    expect(formatRadius(0.532)).toEqual({ value: '3,389 km', subValue: '0.53 × Earth' })
    // 10..999 km & 0.005..0.05x Earth (small moon ~0.01 -> 63.7 km)
    expect(formatRadius(0.01)).toEqual({ value: '63.7 km', subValue: '0.010 × Earth' })
    // 1..10 km & < 0.005x Earth (comet ~0.00086 -> 5.5 km)
    expect(formatRadius(0.00086)).toEqual({ value: '5.5 km', subValue: '< 0.01 × Earth' })
    // < 1 km (~0.0001 -> 0.64 km)
    expect(formatRadius(0.0001)).toEqual({ value: '0.64 km', subValue: '< 0.01 × Earth' })
  })
})
