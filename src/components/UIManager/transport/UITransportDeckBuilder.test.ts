import { afterEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '../../../i18n'
import { SceneManager } from '../../Scene/SceneManager'
import {
  buildDateLabelInnerHtml,
  buildTransportDeckDom,
  resolveLiveBadgeLabel,
} from './UITransportDeckBuilder'

describe('UITransportDeckBuilder', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    i18n.setLanguage('en')
    document.body.innerHTML = ''
  })

  it('resolves the live badge label with i18n lookup and falls back when untranslated', () => {
    expect(resolveLiveBadgeLabel()).toBe(i18n.t('ui.liveBadge'))

    vi.spyOn(i18n, 't').mockReturnValueOnce('ui.liveBadge')
    expect(resolveLiveBadgeLabel()).toBe('Live 1:1')

    vi.spyOn(i18n, 't').mockReturnValueOnce('')
    expect(resolveLiveBadgeLabel()).toBe('Live 1:1')
  })

  it('builds the date label inner HTML with clock icon and emoji-stripped label text', () => {
    const html = buildDateLabelInnerHtml()
    expect(html).toContain('date-clock-icon')
    expect(html).toContain('<svg')
    expect(html).toContain('date-label-text')

    vi.spyOn(i18n, 't').mockReturnValueOnce('🕒 Mission Date')
    expect(buildDateLabelInnerHtml()).toContain('<span class="date-label-text">Mission Date</span>')
  })

  it('constructs real-time transport deck DOM and wires date picker and speed callbacks', () => {
    const onDateChange = vi.fn()
    const onDatePickerOpen = vi.fn()
    const onSnapToLive = vi.fn()
    const onSlowDown = vi.fn()
    const onTogglePause = vi.fn()
    const onSpeedUp = vi.fn()

    const els = buildTransportDeckDom({
      initialDate: new Date('2026-06-15T12:00:00Z'),
      initialScale: SceneManager.SPEED_PRESETS.realTime,
      initialSpeedLabel: '1s/s',
      onDateChange,
      onDatePickerOpen,
      onSnapToLive,
      onSlowDown,
      onTogglePause,
      onSpeedUp,
    })
    document.body.appendChild(els.panel)

    expect(els.panel.className).toContain('obs-mission-clock')
    expect(els.timeBadge.textContent).toContain('UTC')
    expect(els.transportDeck.getAttribute('role')).toBe('group')
    expect(els.speedBadge.classList.contains('paused')).toBe(false)
    expect(els.speedBadge.textContent).toContain('▶')
    expect(els.speedBadge.textContent).toContain('1s/s')
    expect(els.liveIndicator.style.display).toBe('inline-flex')
    expect(els.liveTextEl.textContent).toBe(resolveLiveBadgeLabel())

    // Clicking date label toggles the attached CustomDatePicker popup
    const toggleSpy = vi.spyOn(els.customDatePicker, 'togglePopup')
    els.dateLabel.click()
    expect(toggleSpy).toHaveBeenCalledTimes(1)
    expect(onDatePickerOpen).toHaveBeenCalledTimes(1)

    // Clicking transport controls fires respective callbacks
    els.slowDownBtn.click()
    els.speedBadge.click()
    els.speedUpBtn.click()
    expect(onSlowDown).toHaveBeenCalledTimes(1)
    expect(onTogglePause).toHaveBeenCalledTimes(1)
    expect(onSpeedUp).toHaveBeenCalledTimes(1)

    els.customDatePicker.dispose()
  })

  it('renders paused and accelerated initial states with accurate badge styling and live indicator visibility', () => {
    const baseCallbacks = {
      initialDate: new Date('2026-06-15T12:00:00Z'),
      onDateChange: vi.fn(),
      onDatePickerOpen: vi.fn(),
      onSnapToLive: vi.fn(),
      onSlowDown: vi.fn(),
      onTogglePause: vi.fn(),
      onSpeedUp: vi.fn(),
    }

    const pausedEls = buildTransportDeckDom({
      ...baseCallbacks,
      initialScale: 0,
      initialSpeedLabel: 'Paused',
    })
    expect(pausedEls.speedBadge.classList.contains('paused')).toBe(true)
    expect(pausedEls.speedBadge.textContent).toContain('⏸')
    expect(pausedEls.liveIndicator.style.display).toBe('none')
    pausedEls.customDatePicker.dispose()

    const fastEls = buildTransportDeckDom({
      ...baseCallbacks,
      initialScale: SceneManager.SPEED_PRESETS.oneDay,
      initialSpeedLabel: '1d/s',
    })
    expect(fastEls.speedBadge.classList.contains('paused')).toBe(false)
    expect(fastEls.speedBadge.textContent).toContain('▶')
    expect(fastEls.speedBadge.textContent).toContain('1d/s')
    expect(fastEls.liveIndicator.style.display).toBe('none')
    fastEls.customDatePicker.dispose()
  })
})
