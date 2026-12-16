import * as THREE from 'three'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '../../../i18n'
import type { SceneManager } from '../../Scene/SceneManager'
import { UIMeasureHud } from './UIMeasureHud'

describe('UIMeasureHud', () => {
  let uiContainer: HTMLElement

  beforeEach(() => {
    i18n.setLanguage('en')
    uiContainer = document.createElement('div')
    document.body.appendChild(uiContainer)
  })

  afterEach(() => {
    uiContainer.remove()
    i18n.setLanguage('en')
  })

  it('renders hidden, 0-target, 1-target, and 2-target states with HTML escaping and incremental updates', () => {
    const posA = new THREE.Mesh()
    posA.position.set(0, 0, 0)
    const posB = new THREE.Mesh()
    posB.position.set(130, 0, 0)

    const sm = {
      measureMode: false,
      measureTargetA: null as unknown,
      measureTargetB: null as unknown,
      currentMeasureDistance: null as { distanceAU: string; distanceMkm: string } | null,
      clearMeasureTargets: vi.fn(),
      toggleMeasureMode: vi.fn(),
    }
    const onMeasureClosed = vi.fn()

    const hud = new UIMeasureHud({
      sceneManager: sm as unknown as SceneManager,
      uiContainer,
      onMeasureClosed,
    })
    // Calling update before init is a safe no-op
    expect(() => hud.update()).not.toThrow()

    hud.init()
    expect(hud.isVisible()).toBe(false)

    // Measure mode active with 0 targets
    sm.measureMode = true
    hud.update()
    expect(hud.isVisible()).toBe(true)
    const clearBtn = uiContainer.querySelector<HTMLButtonElement>('.clear-btn')!
    expect(clearBtn.style.display).toBe('none')

    // 1 target selected (including HTML characters to verify escaping!)
    sm.measureTargetA = { data: { name: '<Earth>' }, mesh: posA }
    hud.update()
    expect(clearBtn.style.display).toBe('inline-block')
    expect(uiContainer.querySelector('.measure-hud-hint')?.textContent).toContain('<Earth>')
    expect(uiContainer.querySelector('earth')).toBeNull()

    // 2 targets selected using world-position fallback (mesh + orbitGroup)
    sm.measureTargetB = { name: 'Mars', orbitGroup: posB }
    hud.update()
    const valEl = uiContainer.querySelector('.measure-val')
    expect(valEl?.textContent).toContain('1.000')
    expect(uiContainer.querySelector('.measure-mkm')?.textContent).toContain('149.60')

    // Incremental fast path updates text in-place when currentMeasureDistance changes
    sm.currentMeasureDistance = { distanceAU: '1.520', distanceMkm: '227.39' }
    hud.update()
    expect(uiContainer.querySelector('.measure-val')?.textContent).toBe('1.520 AU')
    expect(uiContainer.querySelector('.measure-mkm')?.textContent).toBe('(227.39 Mkm)')

    // Clear and Close buttons
    clearBtn.click()
    expect(sm.clearMeasureTargets).toHaveBeenCalledTimes(1)

    const closeBtn = uiContainer.querySelector<HTMLButtonElement>('.close-btn')!
    closeBtn.click()
    expect(sm.toggleMeasureMode).toHaveBeenCalledWith(false)
    expect(onMeasureClosed).toHaveBeenCalledTimes(1)

    // Dispose removes bar cleanly
    hud.dispose()
    expect(uiContainer.querySelector('#measureHudBar')).toBeNull()
  })

  it('supports getAstronomicalPositionAU precision tiers, comet/spacecraft category hints, and fallback close', () => {
    const sm = {
      measureMode: true,
      measureTargetA: { data: { name: 'Hale-Bopp' }, tailParticles: {} },
      measureTargetB: { data: { name: 'ISS' }, launchTimestamp: 1 },
      currentMeasureDistance: null,
      updateMeasurement: vi.fn(),
      getAstronomicalPositionAU: vi.fn((target: unknown, out: THREE.Vector3) => {
        if (target === sm.measureTargetA) {
          out.set(0, 0, 0)
        } else {
          out.set(0.0005, 0, 0)
        }
      }),
    }
    const onMeasureClosed = vi.fn()
    const hud = new UIMeasureHud({
      sceneManager: sm as unknown as SceneManager,
      uiContainer,
      onMeasureClosed,
    })
    hud.init()

    expect(sm.updateMeasurement).toHaveBeenCalledTimes(1)
    expect(uiContainer.querySelector('.measure-val')?.textContent).toContain('0.000500')

    // Fallback close path when toggleMeasureMode is not defined
    uiContainer.querySelector<HTMLButtonElement>('.close-btn')!.click()
    expect(sm.measureMode).toBe(false)
    expect(onMeasureClosed).toHaveBeenCalledTimes(1)

    hud.dispose()
  })
})
