import * as THREE from 'three'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '../../i18n'
import { PreferencesManager } from '../../store/preferences-manager'
import { PerformanceMonitor } from './performance-monitor'

describe('PerformanceMonitor', () => {
  let container: HTMLElement
  let renderer: THREE.WebGLRenderer
  let monitor: PerformanceMonitor

  beforeEach(() => {
    localStorage.clear()
    PreferencesManager.load()
    container = document.createElement('div')
    document.body.appendChild(container)
    renderer = new THREE.WebGLRenderer()
    monitor = new PerformanceMonitor(renderer, container)
  })

  afterEach(() => {
    monitor.dispose()
    if (container.parentElement) {
      container.parentElement.removeChild(container)
    }
  })

  it('creates active telemetry DOM element inside container by default', () => {
    const dom = container.querySelector('.perf-monitor-hud') as HTMLElement
    expect(dom).not.toBeNull()
    expect(dom.style.display).toBe('flex')
    expect(monitor.getVisible()).toBe(true)
  })

  it('toggles visibility and updates display style', () => {
    const isHidden = monitor.toggle()
    expect(isHidden).toBe(false)
    expect(monitor.getVisible()).toBe(false)

    const dom = container.querySelector('.perf-monitor-hud') as HTMLElement
    expect(dom.style.display).toBe('none')

    const isVisible = monitor.toggle()
    expect(isVisible).toBe(true)
    expect(dom.style.display).toBe('flex')
  })

  it('persists telemetry visibility state to localStorage under solar-system-3d', () => {
    monitor.setVisible(false)
    const stored = JSON.parse(localStorage.getItem('solar-system-3d')!)
    expect(stored.telemetry).toBe(false)

    monitor.setVisible(true)
    const updated = JSON.parse(localStorage.getItem('solar-system-3d')!)
    expect(updated.telemetry).toBe(true)
  })

  it('updates metrics on animation frames without error', () => {
    monitor.setVisible(true)

    // Simulate a sequence of frames
    monitor.update(1000)
    monitor.update(1016.6)
    monitor.update(1300) // Trigger 250ms DOM flush

    const fpsEl = container.querySelector('#perfFps') as HTMLElement
    expect(fpsEl).not.toBeNull()
    expect(fpsEl.textContent).toBeDefined()
    expect(fpsEl.style.color).toBeTruthy()

    const msEl = container.querySelector('#perfMs') as HTMLElement
    expect(msEl.style.color).toBeTruthy()

    const callsEl = container.querySelector('#perfCalls') as HTMLElement
    expect(callsEl.textContent).toBe('12')
    expect(callsEl.style.color).toBeTruthy()

    const trisEl = container.querySelector('#perfTris') as HTMLElement
    expect(trisEl.style.color).toBeTruthy()

    const texEl = container.querySelector('#perfTex') as HTMLElement
    expect(texEl.style.color).toBeTruthy()
  })

  it('removes DOM element upon disposal', () => {
    monitor.dispose()
    const dom = container.querySelector('.perf-monitor-hud')
    expect(dom).toBeNull()
  })

  it('displays a localized telemetry explanation tooltip when hovering or clicking the FPS HUD across all 6 languages', async () => {
    await Promise.all(['en', 'bs', 'de', 'id', 'pl', 'sr'].map((code) => i18n.preloadLocale(code)))
    i18n.setLanguage('en')

    const dom = container.querySelector('.perf-monitor-hud') as HTMLElement
    expect(dom.querySelector('.perf-info-badge')).toBeNull()

    dom.dispatchEvent(new MouseEvent('mouseenter'))
    const tooltip = container.querySelector('.perf-telemetry-tooltip') as HTMLElement
    expect(tooltip).not.toBeNull()
    expect(tooltip.classList.contains('visible')).toBe(true)
    expect(tooltip.style.pointerEvents).toBe('none')
    expect(tooltip.querySelectorAll('.telemetry-detail-item').length).toBe(6)
    expect(tooltip.textContent).toContain('Frames Per Second')
    expect(tooltip.textContent).toContain('Frame Time')
    expect(tooltip.textContent).toContain('Draw Calls')
    expect(tooltip.textContent).toContain('3D Triangles')
    expect(tooltip.textContent).toContain('3D Textures')
    expect(tooltip.textContent).toContain('Memory Usage')

    // Updates dynamically when switching languages
    i18n.setLanguage('de')
    expect(tooltip.textContent).toContain('Bilder pro Sekunde')
    expect(tooltip.textContent).toContain('Bildzeit')
    expect(tooltip.textContent).toContain('Zeichenbefehle')
    expect(tooltip.textContent).toContain('3D-Texturen')
    expect(tooltip.textContent).toContain('Arbeitsspeicher')

    i18n.setLanguage('bs')
    expect(tooltip.textContent).toContain('Sličica u sekundi')
    expect(tooltip.textContent).toContain('3D teksture')
    expect(tooltip.textContent).toContain('Radna memorija')

    i18n.setLanguage('sr')
    expect(tooltip.textContent).toContain('Сличица у секунди')
    expect(tooltip.textContent).toContain('3D текстуре')
    expect(tooltip.textContent).toContain('Радна меморија')

    i18n.setLanguage('id')
    expect(tooltip.textContent).toContain('Frame per Detik')
    expect(tooltip.textContent).toContain('Tekstur 3D')
    expect(tooltip.textContent).toContain('Penggunaan Memori')

    i18n.setLanguage('pl')
    expect(tooltip.textContent).toContain('Klatki na sekundę')
    expect(tooltip.textContent).toContain('Tekstury 3D')
    expect(tooltip.textContent).toContain('Pamięć podręczna')

    dom.dispatchEvent(new MouseEvent('mouseleave'))
    expect(tooltip.classList.contains('visible')).toBe(false)

    i18n.setLanguage('en')
  })

  it('skips DOM metric updates while on a mobile viewport', () => {
    const originalMatchMedia = window.matchMedia
    window.matchMedia = vi.fn((query: string) => ({
      matches: query === '(max-width: 768px)',
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })) as unknown as typeof window.matchMedia

    try {
      monitor.dispose()
      const mobileContainer = document.createElement('div')
      document.body.appendChild(mobileContainer)
      const mobileMonitor = new PerformanceMonitor(renderer, mobileContainer)
      const callsEl = mobileContainer.querySelector('#perfCalls') as HTMLElement

      // Initial value remains '0' because mobile viewport skips renderMetrics()
      expect(callsEl.textContent).toBe('0')
      mobileMonitor.update(1000)
      mobileMonitor.update(1016.6)
      mobileMonitor.update(1300)
      expect(callsEl.textContent).toBe('0')

      mobileMonitor.dispose()
      mobileContainer.remove()
    } finally {
      window.matchMedia = originalMatchMedia
    }
  })

  it('toggles tooltip via click, focus/blur, and outside document click with top/bottom positioning', () => {
    const dom = container.querySelector('.perf-monitor-hud') as HTMLElement
    vi.spyOn(dom, 'getBoundingClientRect').mockReturnValue({
      left: 24,
      top: 700,
      bottom: 750,
      right: 220,
      width: 196,
      height: 50,
      x: 24,
      y: 700,
      toJSON: () => ({}),
    })

    dom.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(monitor.isTooltipVisible()).toBe(true)
    expect(monitor.tooltipElement?.style.top).toBe('auto')

    // Second click hides tooltip
    dom.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(monitor.isTooltipVisible()).toBe(false)

    // Focus shows, outside click dismisses, blur hides
    dom.dispatchEvent(new FocusEvent('focus'))
    expect(monitor.isTooltipVisible()).toBe(true)
    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(monitor.isTooltipVisible()).toBe(false)

    dom.dispatchEvent(new FocusEvent('focus'))
    dom.dispatchEvent(new FocusEvent('blur'))
    expect(monitor.isTooltipVisible()).toBe(false)
  })

  it('ignores multi-second tab-pause gaps and applies warn/critical colors including memory', () => {
    const originalMemory = performance.memory
    Object.defineProperty(performance, 'memory', {
      configurable: true,
      value: { usedJSHeapSize: 700 * 1024 * 1024 },
    })

    try {
      // Simulate stable 60fps followed by a 10-second background tab pause
      monitor.update(1000)
      monitor.update(1016.6)
      monitor.update(11016.6)

      const msEl = container.querySelector('#perfMs') as HTMLElement
      expect(Number(msEl.textContent)).toBeLessThan(100)

      // Drive renderer counters into warning and critical ranges
      renderer.info.render.calls = 700
      renderer.info.render.triangles = 700000
      renderer.info.memory.textures = 200
      monitor.update(11400) // ~383ms delta (low FPS) + >250ms DOM flush

      const callsEl = container.querySelector('#perfCalls') as HTMLElement
      const trisEl = container.querySelector('#perfTris') as HTMLElement
      const texEl = container.querySelector('#perfTex') as HTMLElement
      const memEl = container.querySelector('#perfMem') as HTMLElement
      expect(callsEl.textContent).toBe('700')
      expect(trisEl.textContent).toBe('700.0k')
      expect(texEl.textContent).toBe('200')
      expect(memEl.textContent).toBe('700MB')
      expect(callsEl.style.color).toBe('rgb(248, 113, 113)')
      expect(memEl.style.color).toBe('rgb(248, 113, 113)')

      // Warning tier coverage
      renderer.info.render.calls = 450
      renderer.info.render.triangles = 450000
      renderer.info.memory.textures = 110
      Object.defineProperty(performance, 'memory', {
        configurable: true,
        value: { usedJSHeapSize: 450 * 1024 * 1024 },
      })
      for (let t = 11430; t <= 12000; t += 28) {
        monitor.update(t)
      }
      expect(callsEl.style.color).toBe('rgb(250, 204, 21)')
      expect(texEl.style.color).toBe('rgb(251, 146, 60)')
    } finally {
      Object.defineProperty(performance, 'memory', {
        configurable: true,
        value: originalMemory,
      })
    }
  })
})
