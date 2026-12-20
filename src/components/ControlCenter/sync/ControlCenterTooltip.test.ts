import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import * as settingOptions from '../../../data/setting-options-data'
import { ControlCenterTooltipController } from './ControlCenterTooltip'

describe('ControlCenterTooltipController', () => {
  let container: HTMLDivElement

  beforeEach(() => {
    container = document.createElement('div')
    document.body.appendChild(container)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    container.remove()
  })

  it('creates info buttons, escapes tooltip content, handles narrow flip positioning, and cleans up on destroy', () => {
    const controller = new ControlCenterTooltipController(container)
    const btn = controller.createInfoButton('telemetry', 'Telemetry')
    container.appendChild(btn)

    // Unknown optionId is a safe no-op
    controller.show('unknownOptionXYZ', btn)
    expect(controller.isVisible()).toBe(false)

    // Narrow viewport near right/bottom forces fallback above target
    Object.defineProperty(window, 'innerWidth', { value: 320, configurable: true })
    Object.defineProperty(window, 'innerHeight', { value: 400, configurable: true })
    vi.spyOn(btn, 'getBoundingClientRect').mockReturnValue({
      top: 350,
      bottom: 374,
      left: 20,
      right: 44,
      width: 24,
      height: 24,
      x: 20,
      y: 350,
      toJSON: () => ({}),
    })

    // Click opens telemetry tooltip with detail list; second click toggles closed
    btn.click()
    expect(controller.isVisible()).toBe(true)
    expect(controller.tooltipElement?.classList.contains('perf-telemetry-tooltip')).toBe(true)
    btn.click()
    expect(controller.isVisible()).toBe(false)

    // Right-side placement when left overflows but right fits
    Object.defineProperty(window, 'innerWidth', { value: 1200, configurable: true })
    Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true })
    btn.dispatchEvent(new MouseEvent('mouseenter'))
    expect(parseFloat(controller.tooltipElement!.style.left)).toBeGreaterThanOrEqual(44)
    btn.dispatchEvent(new MouseEvent('mouseleave'))
    expect(controller.isVisible()).toBe(false)

    // Focus/blur show and hide; escapes title/summary/kbd HTML
    vi.spyOn(settingOptions, 'getSettingOptionInfo').mockReturnValueOnce({
      id: 'showOrbits',
      icon: '<svg></svg>',
      title: 'Orbits <3D>',
      category: 'Layers',
      kbd: 'O',
      summary: 'A & B',
    })
    controller.show('showOrbits', btn)
    expect(controller.tooltipElement?.querySelector('.ctrl-info-tooltip-title')?.textContent).toBe(
      'Orbits <3D>',
    )
    expect(controller.tooltipElement?.querySelector('.ctrl-info-tooltip-desc')?.textContent).toBe(
      'A & B',
    )

    btn.dispatchEvent(new FocusEvent('blur'))
    expect(controller.isVisible()).toBe(false)

    // Destroy cleans up attached and already-detached tooltip elements
    controller.destroy()
    expect(controller.tooltipElement).toBeNull()
    controller.destroy()
  })
})
