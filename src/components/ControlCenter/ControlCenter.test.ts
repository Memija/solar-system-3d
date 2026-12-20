import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '../../i18n'
import { EventBus } from '../../store'
import { SceneManager } from '../Scene/SceneManager'
import type { UIManager } from '../UIManager'
import { ControlCenter } from './ControlCenter'

interface MockSceneManager {
  timeScale: number
  simDate: Date
  setSimDate: ReturnType<typeof vi.fn>
  onTimeScaleChange: ReturnType<typeof vi.fn>
  showOrbits: boolean
  showMoons: boolean
  showAsteroids: boolean
  showKuiperBelt: boolean
  showDwarfPlanets: boolean
  showComets: boolean
  showSpacecrafts: boolean
  showMeteors: boolean
  showTrails: boolean
  showConstellations: boolean
  showHabitableZone: boolean
  showEclipticGrid: boolean
  realisticLighting: boolean
  showAxes: boolean
  realisticDistances: boolean
  tourMode: boolean
  tourTimer: number
  tourIndex: number
  tourTargets: string[]
  measureMode: boolean
  bloomPass: { enabled: boolean }
  focusedBody?: { data: { name: string } } | null
  surfaceViewBody?: { data: { name: string } } | null
  focusedStar?: unknown
  focusedConstellation?: string | null
  focusOnBody: ReturnType<typeof vi.fn>
  setSurfaceView: ReturnType<typeof vi.fn>
  detachCamera: ReturnType<typeof vi.fn>
  toggleOrbits: ReturnType<typeof vi.fn>
  toggleMoons: ReturnType<typeof vi.fn>
  toggleAsteroids: ReturnType<typeof vi.fn>
  toggleKuiperBelt: ReturnType<typeof vi.fn>
  toggleDwarfPlanets: ReturnType<typeof vi.fn>
  toggleComets: ReturnType<typeof vi.fn>
  toggleSpacecrafts: ReturnType<typeof vi.fn>
  toggleMeteors: ReturnType<typeof vi.fn>
  toggleTrails: ReturnType<typeof vi.fn>
  toggleConstellations: ReturnType<typeof vi.fn>
  toggleHabitableZone: ReturnType<typeof vi.fn>
  toggleEclipticGrid: ReturnType<typeof vi.fn>
  toggleRealisticLighting: ReturnType<typeof vi.fn>
  toggleAxes: ReturnType<typeof vi.fn>
  toggleRealisticDistances: ReturnType<typeof vi.fn>
  toggleMeasureMode: ReturnType<typeof vi.fn>
  captureScreenshot: ReturnType<typeof vi.fn>
  getFormattedTimeSpeed: ReturnType<typeof vi.fn>
}

interface MockAudioManager {
  getAudioEnabled: ReturnType<typeof vi.fn>
  toggle?: ReturnType<typeof vi.fn>
  setEnabled?: ReturnType<typeof vi.fn>
  playTick?: ReturnType<typeof vi.fn>
  playShutter: ReturnType<typeof vi.fn>
}

interface MockUIManager {
  cameraTarget: string
  previousTimeSpeed: number | null
  togglePause: ReturnType<typeof vi.fn>
  syncDropdownSelection: ReturnType<typeof vi.fn>
  toggleShortcutsModal: ReturnType<typeof vi.fn>
  modal: { show: ReturnType<typeof vi.fn>; hide: ReturnType<typeof vi.fn> }
  minimap: { isVisible: boolean; setVisible: ReturnType<typeof vi.fn> }
  performanceMonitor: { getVisible: ReturnType<typeof vi.fn>; setVisible: ReturnType<typeof vi.fn> }
  audioManager: MockAudioManager
  customDatePicker: { setDate: ReturnType<typeof vi.fn> }
  openHeaderSlotsCustomizer: ReturnType<typeof vi.fn>
}

describe('ControlCenter Component', () => {
  let container: HTMLElement
  let mockSceneManager: MockSceneManager
  let mockUIManager: MockUIManager
  let controlCenter: ControlCenter

  beforeEach(() => {
    i18n.setLanguage('en')
    container = document.createElement('div')
    container.id = 'ui-container'
    document.body.appendChild(container)

    mockSceneManager = {
      timeScale: SceneManager.SPEED_PRESETS.realTime,
      simDate: new Date('2026-10-23T12:00:00Z'),
      setSimDate: vi.fn((d: Date) => {
        mockSceneManager.simDate = d
      }),
      onTimeScaleChange: vi.fn(),
      showOrbits: true,
      showMoons: true,
      showAsteroids: true,
      showKuiperBelt: true,
      showDwarfPlanets: true,
      showComets: true,
      showSpacecrafts: true,
      showMeteors: false,
      showTrails: true,
      showConstellations: true,
      showHabitableZone: false,
      showEclipticGrid: false,
      realisticLighting: false,
      showAxes: false,
      realisticDistances: false,
      tourMode: false,
      tourTimer: 0,
      tourIndex: 0,
      tourTargets: ['Mercury', 'Venus', 'Earth'],
      measureMode: false,
      bloomPass: { enabled: true },
      focusOnBody: vi.fn(),
      setSurfaceView: vi.fn(),
      detachCamera: vi.fn(),
      toggleOrbits: vi.fn(),
      toggleMoons: vi.fn(),
      toggleAsteroids: vi.fn(),
      toggleKuiperBelt: vi.fn(),
      toggleDwarfPlanets: vi.fn(),
      toggleComets: vi.fn(),
      toggleSpacecrafts: vi.fn(),
      toggleMeteors: vi.fn(),
      toggleTrails: vi.fn(),
      toggleConstellations: vi.fn((v: boolean) => {
        mockSceneManager.showConstellations = v
      }),
      toggleHabitableZone: vi.fn(),
      toggleEclipticGrid: vi.fn(),
      toggleRealisticLighting: vi.fn(),
      toggleAxes: vi.fn(),
      toggleRealisticDistances: vi.fn(),
      toggleMeasureMode: vi.fn(),
      captureScreenshot: vi.fn(),
      getFormattedTimeSpeed: vi.fn().mockReturnValue('1.0 day/s'),
    }

    mockUIManager = {
      cameraTarget: 'Earth',
      previousTimeSpeed: null,
      togglePause: vi.fn(),
      syncDropdownSelection: vi.fn(),
      toggleShortcutsModal: vi.fn(),
      modal: { show: vi.fn(), hide: vi.fn() },
      minimap: { isVisible: true, setVisible: vi.fn() },
      performanceMonitor: { getVisible: vi.fn().mockReturnValue(false), setVisible: vi.fn() },
      audioManager: {
        getAudioEnabled: vi.fn().mockReturnValue(true),
        toggle: vi.fn().mockReturnValue(false),
        playShutter: vi.fn(),
      },
      customDatePicker: { setDate: vi.fn() },
      openHeaderSlotsCustomizer: vi.fn(),
    }

    controlCenter = new ControlCenter(
      mockUIManager as unknown as UIManager,
      mockSceneManager as unknown as SceneManager,
      container,
    )
  })

  afterEach(() => {
    controlCenter.dispose()
    document.body.innerHTML = ''
    vi.clearAllMocks()
  })

  it('should initialize with correct drawer and backdrop elements attached to container', () => {
    expect(container.querySelector('#unifiedControlCenter')).toBeTruthy()
    expect(container.querySelector('.drawer-backdrop')).toBeTruthy()
    expect(controlCenter.drawerElement.classList.contains('closed')).toBe(true)
    expect(controlCenter.isOpen).toBe(false)
  })

  it('should toggle open and closed states cleanly', () => {
    controlCenter.toggle()
    expect(controlCenter.isOpen).toBe(true)
    expect(controlCenter.drawerElement.classList.contains('closed')).toBe(false)
    expect(controlCenter.backdropElement.classList.contains('open')).toBe(true)

    controlCenter.close()
    expect(controlCenter.isOpen).toBe(false)
    expect(controlCenter.drawerElement.classList.contains('closed')).toBe(true)
    expect(controlCenter.backdropElement.classList.contains('open')).toBe(false)
  })

  it('should switch tabs and update active classes on tab buttons and panels', () => {
    controlCenter.switchTab('time')
    expect(controlCenter.activeTab).toBe('time')

    const timeBtn = controlCenter.drawerElement.querySelector('.drawer-tab[data-tab="time"]')
    const timePanel = controlCenter.drawerElement.querySelector('.drawer-panel[data-panel="time"]')
    expect(timeBtn?.classList.contains('active')).toBe(true)
    expect(timePanel?.classList.contains('active')).toBe(true)
    expect(timeBtn?.getAttribute('aria-selected')).toBe('true')

    controlCenter.switchTab('layers')
    expect(controlCenter.activeTab).toBe('layers')
    const layersBtn = controlCenter.drawerElement.querySelector('.drawer-tab[data-tab="layers"]')
    const layersPanel = controlCenter.drawerElement.querySelector(
      '.drawer-panel[data-panel="layers"]',
    )
    expect(layersBtn?.classList.contains('active')).toBe(true)
    expect(layersPanel?.classList.contains('active')).toBe(true)
    expect(timePanel?.classList.contains('active')).toBe(false)
    expect(timeBtn?.getAttribute('aria-selected')).toBe('false')
  })

  it('should select quick target chips and trigger focus and synchronization', () => {
    const emitSpy = vi.spyOn(EventBus, 'emit')
    const marsChip = controlCenter.drawerElement.querySelector(
      '.target-chip-btn:nth-child(6)',
    ) as HTMLButtonElement
    expect(marsChip).toBeTruthy()

    marsChip.click()
    expect(mockUIManager.syncDropdownSelection).toHaveBeenCalledWith('Mars', 'Planet')
    expect(emitSpy).toHaveBeenCalledWith('select-celestial-body', { name: 'Mars' })
  })

  it('should toggle cosmic layer options including Constellations (C) and call sceneManager methods', () => {
    controlCenter.switchTab('layers')
    const checkboxes = controlCenter.drawerElement.querySelectorAll<HTMLInputElement>(
      '.drawer-panel[data-panel="layers"] input[type="checkbox"]',
    )
    expect(checkboxes.length).toBe(10)

    const orbitsInput = checkboxes[0]
    orbitsInput.checked = false
    orbitsInput.dispatchEvent(new Event('change'))
    expect(mockSceneManager.toggleOrbits).toHaveBeenCalledWith(false)

    // Constellations toggle (3rd switch in Layers panel)
    const constellationsInput = checkboxes[2]
    expect(constellationsInput.checked).toBe(true)
    constellationsInput.checked = false
    constellationsInput.dispatchEvent(new Event('change'))
    expect(mockSceneManager.toggleConstellations).toHaveBeenCalledWith(false)

    mockSceneManager.showConstellations = true
    controlCenter.syncSwitches()
    expect(constellationsInput.checked).toBe(true)
  })

  it('should render valid sibling button DOM structure inside camera modes segmented control', () => {
    controlCenter.switchTab('camera')
    const items = controlCenter.drawerElement.querySelectorAll(
      '.camera-modes-segmented .cam-mode-item',
    )
    expect(items.length).toBe(3)

    items.forEach((item) => {
      const modeBtn = item.querySelector('.cam-mode-btn')
      const infoBtn = item.querySelector('.ctrl-info-btn')
      expect(modeBtn).not.toBeNull()
      expect(infoBtn).not.toBeNull()
      // Ensure info button is a sibling of mode button, never nested inside <button>
      expect(modeBtn?.querySelector('button')).toBeNull()
    })
  })

  it('should close on Escape key press when open', () => {
    controlCenter.open()
    expect(controlCenter.isOpen).toBe(true)

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(controlCenter.isOpen).toBe(false)
    expect(controlCenter.drawerElement.classList.contains('closed')).toBe(true)
  })

  it('should render system instruments, including audio and one-shot actions, without language controls', () => {
    controlCenter.switchTab('system')
    const systemPanel = controlCenter.drawerElement.querySelector(
      '.drawer-panel[data-panel="system"]',
    )
    expect(systemPanel).toBeTruthy()

    // Minimap, telemetry, measuring tool, and audio toggles (fullscreen is hidden when unsupported, as in jsdom)
    const switches = systemPanel?.querySelectorAll('.ctrl-row-toggle')
    expect(switches?.length).toBe(4)
    expect(systemPanel?.querySelector('.ctrl-info-btn[data-option-id="audio"]')).not.toBeNull()
    expect(systemPanel?.querySelector('.ctrl-info-btn[data-option-id="fullscreen"]')).toBeNull()

    // Snapshot and shortcuts remain reachable even if removed from the header bar
    expect(systemPanel?.querySelector('.snap-action-btn')).not.toBeNull()
    expect(systemPanel?.querySelector('.shortcuts-action-btn')).not.toBeNull()

    // Language presets stay in the header language switcher only
    expect(systemPanel?.querySelector('.lang-presets-grid')).toBeNull()
  })

  it('toggles cosmic audio from the system panel and stays in sync with the audio manager', () => {
    let enabled = false
    mockUIManager.audioManager = {
      getAudioEnabled: vi.fn(() => enabled),
      setEnabled: vi.fn((v: boolean) => {
        enabled = v
        return v
      }),
      playTick: vi.fn(),
      playShutter: vi.fn(),
    }
    controlCenter.dispose()
    controlCenter = new ControlCenter(
      mockUIManager as unknown as UIManager,
      mockSceneManager as unknown as SceneManager,
      container,
    )

    const audioRow = controlCenter.drawerElement
      .querySelector('.ctrl-info-btn[data-option-id="audio"]')
      ?.closest('.ctrl-row-toggle')
    const audioInput = audioRow?.querySelector<HTMLInputElement>('input[type="checkbox"]')
    expect(audioInput).toBeTruthy()
    expect(audioInput!.checked).toBe(false)

    // Label has no "(S)" suffix; shortcut shown as badge
    expect(audioRow?.querySelector('[data-i18n-key="ui.audioAmbience"]')?.textContent).toBe(
      'Cosmic Audio Ambience',
    )
    expect(audioRow?.querySelector('.ctrl-kbd-badge')?.textContent).toBe('S')

    audioInput!.checked = true
    audioInput!.dispatchEvent(new Event('change'))
    expect(mockUIManager.audioManager.setEnabled).toHaveBeenCalledWith(true)
    // AudioManager plays its own confirmation ping; no extra tick layered on top
    expect(mockUIManager.audioManager.playTick).not.toHaveBeenCalled()

    // External toggle (S key / header) is reflected on sync
    enabled = false
    controlCenter.syncSwitches()
    expect(audioInput!.checked).toBe(false)

    // Label stays clean after a language change
    i18n.setLanguage('bs')
    expect(audioRow?.querySelector('[data-i18n-key="ui.audioAmbience"]')?.textContent).toBe(
      'Kosmički audio ambijent',
    )
    i18n.setLanguage('en')
  })

  it('triggers snapshot and shortcuts actions from the system panel', () => {
    const snapBtn = controlCenter.drawerElement.querySelector<HTMLButtonElement>('.snap-action-btn')
    snapBtn?.click()
    expect(mockUIManager.audioManager.playShutter).toHaveBeenCalledTimes(1)
    expect(mockSceneManager.captureScreenshot).toHaveBeenCalledWith('Earth')

    controlCenter.open('system')
    const shortcutsBtn =
      controlCenter.drawerElement.querySelector<HTMLButtonElement>('.shortcuts-action-btn')
    shortcutsBtn?.click()
    expect(controlCenter.isOpen).toBe(false)
    expect(mockUIManager.toggleShortcutsModal).toHaveBeenCalledTimes(1)
  })

  it('hides the keyboard shortcuts button on touch-only mobile devices and restores it when returning to desktop', () => {
    const originalMatchMedia = window.matchMedia
    let isMobileEmulation = true
    window.matchMedia = vi.fn((query: string) => ({
      matches:
        isMobileEmulation &&
        (query === '(hover: none) and (pointer: coarse)' || query === '(max-width: 768px)'),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })) as unknown as typeof window.matchMedia

    try {
      controlCenter.dispose()
      controlCenter = new ControlCenter(
        mockUIManager as unknown as UIManager,
        mockSceneManager as unknown as SceneManager,
        container,
      )
      const systemPanel = controlCenter.drawerElement.querySelector(
        '.drawer-panel[data-panel="system"]',
      )
      const shortcutsBtn = systemPanel?.querySelector<HTMLButtonElement>('.shortcuts-action-btn')
      const desktopOnlyRows = Array.from(
        systemPanel?.querySelectorAll<HTMLElement>('.desktop-only-control') ?? [],
      )
      expect(systemPanel?.querySelector('.snap-action-btn')).not.toBeNull()
      expect(shortcutsBtn?.hidden).toBe(true)
      expect(desktopOnlyRows.length).toBe(2)
      expect(desktopOnlyRows.every((row) => row.hidden)).toBe(true)

      // Switching back to desktop/laptop view restores shortcuts button and minimap/telemetry rows on sync without reload
      isMobileEmulation = false
      controlCenter.syncSwitches()
      expect(shortcutsBtn?.hidden).toBe(false)
      expect(desktopOnlyRows.every((row) => !row.hidden)).toBe(true)
    } finally {
      window.matchMedia = originalMatchMedia
    }
  })

  it('renders a fullscreen switch when the Fullscreen API is available', () => {
    const root = document.documentElement as HTMLElement & {
      requestFullscreen?: () => Promise<void>
    }
    const original = root.requestFullscreen
    root.requestFullscreen = vi.fn().mockResolvedValue(undefined)
    try {
      controlCenter.dispose()
      controlCenter = new ControlCenter(
        mockUIManager as unknown as UIManager,
        mockSceneManager as unknown as SceneManager,
        container,
      )
      const fsRow = controlCenter.drawerElement
        .querySelector('.ctrl-info-btn[data-option-id="fullscreen"]')
        ?.closest('.ctrl-row-toggle')
      const fsInput = fsRow?.querySelector<HTMLInputElement>('input[type="checkbox"]')
      expect(fsInput).toBeTruthy()
      fsInput!.checked = true
      fsInput!.dispatchEvent(new Event('change'))
      expect(root.requestFullscreen).toHaveBeenCalled()
    } finally {
      root.requestFullscreen = original
    }
  })

  it('should dynamically update drawer headers, tabs, section titles, and chips when language changes', () => {
    // Initially in English
    i18n.setLanguage('en')
    const mainTitle = controlCenter.drawerElement.querySelector('.drawer-main-title')
    const subTitle = controlCenter.drawerElement.querySelector('.drawer-sub-title')
    const targetTab = controlCenter.drawerElement.querySelector(
      '.drawer-tab[data-tab="target"] .tab-label',
    )
    const timeTab = controlCenter.drawerElement.querySelector(
      '.drawer-tab[data-tab="time"] .tab-label',
    )
    const earthChip = controlCenter.drawerElement.querySelector(
      '.target-chip-btn:nth-child(4) .chip-name',
    )

    expect(mainTitle?.textContent).toBe('Observatory Command')
    expect(subTitle?.textContent).toBe('Unified Celestial Simulation Controls')
    expect(targetTab?.textContent).toBe('Target')
    expect(timeTab?.textContent).toBe('Simulation')
    expect(earthChip?.textContent).toBe('Earth')

    // Change to Bosnian
    i18n.setLanguage('bs')
    expect(mainTitle?.textContent).toBe('Komanda opservatorije')
    expect(subTitle?.textContent).toBe('Objedinjene kontrole simulacije neba')
    expect(targetTab?.textContent).toBe('Cilj')
    expect(timeTab?.textContent).toBe('Simulacija')
    expect(earthChip?.textContent).toBe('Zemlja')

    // Change to Serbian
    i18n.setLanguage('sr')
    expect(mainTitle?.textContent).toBe('Команда опсерваторије')
    expect(subTitle?.textContent).toBe('Обједињене контроле симулације неба')
    expect(targetTab?.textContent).toBe('Циљ')
    expect(timeTab?.textContent).toBe('Симулација')
    expect(earthChip?.textContent).toBe('Земља')
  })

  it('should cleanly remove elements and listeners on dispose', () => {
    controlCenter.dispose()
    expect(container.querySelector('#unifiedControlCenter')).toBeNull()
    expect(container.querySelector('.drawer-backdrop')).toBeNull()
  })

  it('should assign accessible titles and aria-labels to tab buttons and render shortcut badges in system panel', () => {
    const tabs = controlCenter.drawerElement.querySelectorAll<HTMLButtonElement>('.drawer-tab')
    expect(tabs.length).toBe(6)
    tabs.forEach((tab) => {
      expect(tab.getAttribute('title')).toBeTruthy()
      expect(tab.getAttribute('aria-label')).toBeTruthy()
    })

    const kbdBadges = controlCenter.drawerElement.querySelectorAll('.ctrl-kbd-badge')
    const badgeTexts = Array.from(kbdBadges).map((b) => b.textContent)
    expect(badgeTexts).toContain('M')
    expect(badgeTexts).toContain('P')
    expect(badgeTexts).toContain('R')
    expect(badgeTexts).toContain('Z')
    expect(badgeTexts).toContain('G')
    expect(badgeTexts).toContain('B')
    expect(badgeTexts).toContain('L')
    expect(badgeTexts).toContain('X')
    expect(badgeTexts).toContain('A')
    expect(badgeTexts).toContain('V')
    expect(badgeTexts).toContain('D')
    expect(badgeTexts).toContain('T')
    expect(badgeTexts).toContain('O')
    expect(badgeTexts).toContain('N')
    expect(badgeTexts).toContain('E')
    expect(badgeTexts).toContain('U')
    expect(badgeTexts).toContain('W')
    expect(badgeTexts).toContain('Q')
    expect(badgeTexts).toContain('J')
    expect(badgeTexts).toContain('Y')
    expect(badgeTexts).toContain('I')
    expect(badgeTexts).toContain('C')
  })

  it('should not contain unnecessary header quick access section in system controls', () => {
    controlCenter.switchTab('system')
    const customizeBtn = controlCenter.drawerElement.querySelector('#controlCenterHeaderSlotsBtn')
    expect(customizeBtn).toBeNull()
  })

  it('should synchronize camera mode buttons based on sceneManager state', () => {
    controlCenter.switchTab('camera')
    const orbitBtn = controlCenter.drawerElement.querySelector(
      '.cam-mode-btn[data-mode-key="orbit"]',
    )
    const surfaceBtn = controlCenter.drawerElement.querySelector(
      '.cam-mode-btn[data-mode-key="surface"]',
    )
    const detachBtn = controlCenter.drawerElement.querySelector(
      '.cam-mode-btn[data-mode-key="detach"]',
    )

    // Focused on body (Orbit Focus)
    mockSceneManager.focusedBody = { data: { name: 'Earth' } }
    mockSceneManager.surfaceViewBody = null
    controlCenter.syncSwitches()
    expect(orbitBtn?.classList.contains('active')).toBe(true)
    expect(surfaceBtn?.classList.contains('active')).toBe(false)
    expect(detachBtn?.classList.contains('active')).toBe(false)

    // Surface View active
    mockSceneManager.surfaceViewBody = { data: { name: 'Mars' } }
    mockSceneManager.focusedBody = null
    controlCenter.syncSwitches()
    expect(orbitBtn?.classList.contains('active')).toBe(false)
    expect(surfaceBtn?.classList.contains('active')).toBe(true)
    expect(detachBtn?.classList.contains('active')).toBe(false)

    // Free Camera active
    mockSceneManager.surfaceViewBody = null
    mockSceneManager.focusedBody = null
    mockSceneManager.focusedStar = null
    mockSceneManager.focusedConstellation = null
    controlCenter.syncSwitches()
    expect(orbitBtn?.classList.contains('active')).toBe(false)
    expect(surfaceBtn?.classList.contains('active')).toBe(false)
    expect(detachBtn?.classList.contains('active')).toBe(true)
  })

  it('should not render Measure Mode toggle in camera panel', () => {
    controlCenter.switchTab('camera')
    const cameraPanel = controlCenter.drawerElement.querySelector(
      '.drawer-panel[data-panel="camera"]',
    )
    expect(cameraPanel).toBeTruthy()
    expect(cameraPanel?.querySelector('[data-i18n-key="controls.measureMode"]')).toBeNull()
    expect(cameraPanel?.querySelector('[data-i18n-key="controls.measureTool"]')).toBeNull()
  })

  it('should not render Pause Simulation button or paused preset in settings drawer', () => {
    controlCenter.switchTab('time')
    const timePanel = controlCenter.drawerElement.querySelector('.drawer-panel[data-panel="time"]')
    expect(timePanel).toBeTruthy()
    expect(timePanel?.querySelector('.pause-action-btn')).toBeNull()
    expect(
      timePanel?.querySelector('[data-i18n-key="controls.sections.simulationState"]'),
    ).toBeNull()
    expect(timePanel?.querySelector('.preset-btn[data-preset-key="paused"]')).toBeNull()
  })

  it('should render info buttons on setting options across panels', () => {
    const infoBtns =
      controlCenter.drawerElement.querySelectorAll<HTMLButtonElement>('.ctrl-info-btn')
    expect(infoBtns.length).toBeGreaterThanOrEqual(21)

    // Verify specific option info buttons exist
    const optionIds = Array.from(infoBtns).map((btn) => btn.dataset.optionId)
    expect(optionIds).not.toContain('celestialNav')
    expect(optionIds).not.toContain('pauseResume')
    expect(optionIds).not.toContain('timeSpeed')
    expect(optionIds).not.toContain('jumpToDate')
    expect(optionIds).toContain('speedPresets')
    expect(optionIds).toContain('showOrbits')
    expect(optionIds).toContain('showMoons')
    expect(optionIds).toContain('showAsteroids')
    expect(optionIds).toContain('showKuiperBelt')
    expect(optionIds).toContain('showDwarfPlanets')
    expect(optionIds).toContain('showComets')
    expect(optionIds).toContain('showSpacecraft')
    expect(optionIds).toContain('showMeteors')
    expect(optionIds).toContain('showTrails')
    expect(optionIds).toContain('showConstellations')
    expect(optionIds).toContain('orbitFocus')
    expect(optionIds).toContain('surfaceView')
    expect(optionIds).toContain('freeCamera')
    expect(optionIds).toContain('cinematicTour')
    expect(optionIds).toContain('tourSpeed')
    expect(optionIds).toContain('realisticDistances')
    expect(optionIds).toContain('showHabitableZone')
    expect(optionIds).toContain('showEclipticGrid')
    expect(optionIds).toContain('enableBloom')
    expect(optionIds).toContain('realisticLighting')
    expect(optionIds).toContain('showAxes')
    expect(optionIds).toContain('minimap')
    expect(optionIds).toContain('telemetry')
    expect(optionIds).toContain('measureMode')
  })

  it('should display concise tooltip on info button hover (mouseenter) and hide on mouseleave', () => {
    controlCenter.switchTab('layers')
    const orbitsInfoBtn = controlCenter.drawerElement.querySelector(
      '.ctrl-info-btn[data-option-id="showOrbits"]',
    ) as HTMLButtonElement
    expect(orbitsInfoBtn).toBeTruthy()

    // Mouse enter triggers tooltip
    orbitsInfoBtn.dispatchEvent(new MouseEvent('mouseenter'))

    const tooltip = container.querySelector('.ctrl-info-tooltip') as HTMLElement
    expect(tooltip).toBeTruthy()
    expect(tooltip.getAttribute('role')).toBe('tooltip')
    expect(tooltip.classList.contains('visible')).toBe(true)

    const title = tooltip.querySelector('.ctrl-info-tooltip-title')
    expect(title?.textContent).toBe(i18n.t('controls.showOrbits'))

    const desc = tooltip.querySelector('.ctrl-info-tooltip-desc')
    expect(desc?.textContent).toBeTruthy()
    expect(desc?.textContent?.length).toBeLessThan(200)

    // Shortcut badge should be included
    const kbd = tooltip.querySelector('.ctrl-kbd-badge')
    expect(kbd?.textContent).toBe('O')

    // Mouse leave hides tooltip
    orbitsInfoBtn.dispatchEvent(new MouseEvent('mouseleave'))
    expect(tooltip.classList.contains('visible')).toBe(false)
  })

  it('should display tooltip on focus and hide on blur', () => {
    controlCenter.switchTab('layers')
    const moonsInfoBtn = controlCenter.drawerElement.querySelector(
      '.ctrl-info-btn[data-option-id="showMoons"]',
    ) as HTMLButtonElement
    expect(moonsInfoBtn).toBeTruthy()

    moonsInfoBtn.dispatchEvent(new FocusEvent('focus'))
    const tooltip = container.querySelector('.ctrl-info-tooltip') as HTMLElement
    expect(tooltip).toBeTruthy()
    expect(tooltip.classList.contains('visible')).toBe(true)

    moonsInfoBtn.dispatchEvent(new FocusEvent('blur'))
    expect(tooltip.classList.contains('visible')).toBe(false)
  })

  it('should handle Escape key hierarchy: dismiss tooltip first, then close drawer', () => {
    controlCenter.open()
    expect(controlCenter.isOpen).toBe(true)

    controlCenter.openOptionInfoModal('speedPresets')
    const tooltip = container.querySelector('.ctrl-info-tooltip') as HTMLElement
    expect(tooltip).toBeTruthy()
    expect(tooltip.classList.contains('visible')).toBe(true)

    // First Escape dismisses tooltip, keeping drawer open
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(tooltip.classList.contains('visible')).toBe(false)
    expect(controlCenter.isOpen).toBe(true)

    // Second Escape closes the drawer
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(controlCenter.isOpen).toBe(false)
  })

  it('should clean up active tooltip when drawer is closed or disposed', () => {
    controlCenter.openOptionInfoModal('telemetry')
    const tooltip = container.querySelector('.ctrl-info-tooltip') as HTMLElement
    expect(tooltip).toBeTruthy()
    expect(tooltip.classList.contains('visible')).toBe(true)

    controlCenter.close()
    expect(tooltip.classList.contains('visible')).toBe(false)

    controlCenter.openOptionInfoModal('telemetry')
    expect(tooltip.classList.contains('visible')).toBe(true)
    controlCenter.dispose()
    expect(container.querySelector('.ctrl-info-tooltip')).toBeNull()
  })

  it('should dynamically localize option tooltip title and summary across languages', () => {
    controlCenter.switchTab('layers')
    const orbitsInfoBtn = controlCenter.drawerElement.querySelector(
      '.ctrl-info-btn[data-option-id="showOrbits"]',
    ) as HTMLButtonElement
    expect(orbitsInfoBtn).toBeTruthy()

    // 1. In English
    i18n.setLanguage('en')
    orbitsInfoBtn.dispatchEvent(new MouseEvent('mouseenter'))
    let tooltip = container.querySelector('.ctrl-info-tooltip') as HTMLElement
    expect(tooltip.querySelector('.ctrl-info-tooltip-title')?.textContent).toBe('Show Orbits')
    expect(tooltip.querySelector('.ctrl-info-tooltip-desc')?.textContent).toBe(
      'Toggles elliptical Keplerian orbital trajectory paths for all celestial bodies.',
    )
    orbitsInfoBtn.dispatchEvent(new MouseEvent('mouseleave'))

    // 2. In Bosnian
    i18n.setLanguage('bs')
    orbitsInfoBtn.dispatchEvent(new MouseEvent('mouseenter'))
    tooltip = container.querySelector('.ctrl-info-tooltip') as HTMLElement
    expect(tooltip.querySelector('.ctrl-info-tooltip-title')?.textContent).toBe('Prikaži orbite')
    expect(tooltip.querySelector('.ctrl-info-tooltip-desc')?.textContent).toBe(
      'Prikazuje eliptične Keplerove orbitalne putanje za sva nebeska tijela.',
    )
    orbitsInfoBtn.dispatchEvent(new MouseEvent('mouseleave'))

    // 3. In Serbian
    i18n.setLanguage('sr')
    orbitsInfoBtn.dispatchEvent(new MouseEvent('mouseenter'))
    tooltip = container.querySelector('.ctrl-info-tooltip') as HTMLElement
    expect(tooltip.querySelector('.ctrl-info-tooltip-title')?.textContent).toBe('Прикажи орбите')
    expect(tooltip.querySelector('.ctrl-info-tooltip-desc')?.textContent).toBe(
      'Приказује елиптичне Кеплерове орбиталне путање за сва небеска тела.',
    )
    orbitsInfoBtn.dispatchEvent(new MouseEvent('mouseleave'))

    // 4. In German
    i18n.setLanguage('de')
    orbitsInfoBtn.dispatchEvent(new MouseEvent('mouseenter'))
    tooltip = container.querySelector('.ctrl-info-tooltip') as HTMLElement
    expect(tooltip.querySelector('.ctrl-info-tooltip-title')?.textContent).toBe(
      'Umlaufbahnen anzeigen',
    )
    expect(tooltip.querySelector('.ctrl-info-tooltip-desc')?.textContent).toBe(
      'Zeigt elliptische Kepler-Bahnen aller Himmelskörper im Raum an.',
    )
    orbitsInfoBtn.dispatchEvent(new MouseEvent('mouseleave'))

    // Restore language to English
    i18n.setLanguage('en')
  })

  it('should include expanded full values for FPS and GPU in telemetry option summaries', () => {
    controlCenter.switchTab('system')
    const telemetryInfoBtn = controlCenter.drawerElement.querySelector(
      '.ctrl-info-btn[data-option-id="telemetry"]',
    ) as HTMLButtonElement
    expect(telemetryInfoBtn).toBeTruthy()

    // English
    i18n.setLanguage('en')
    telemetryInfoBtn.dispatchEvent(new MouseEvent('mouseenter'))
    let tooltip = container.querySelector('.ctrl-info-tooltip') as HTMLElement
    expect(tooltip.querySelector('.ctrl-info-tooltip-desc')?.textContent).toContain(
      'FPS (Frames Per Second)',
    )
    expect(tooltip.querySelector('.ctrl-info-tooltip-desc')?.textContent).toContain(
      'GPU (Graphics Processing Unit)',
    )
    telemetryInfoBtn.dispatchEvent(new MouseEvent('mouseleave'))

    // Bosnian
    i18n.setLanguage('bs')
    telemetryInfoBtn.dispatchEvent(new MouseEvent('mouseenter'))
    tooltip = container.querySelector('.ctrl-info-tooltip') as HTMLElement
    expect(tooltip.querySelector('.ctrl-info-tooltip-desc')?.textContent).toContain(
      'FPS (broj sličica u sekundi)',
    )
    expect(tooltip.querySelector('.ctrl-info-tooltip-desc')?.textContent).toContain(
      'GPU (grafički procesor)',
    )
    telemetryInfoBtn.dispatchEvent(new MouseEvent('mouseleave'))

    // German
    i18n.setLanguage('de')
    telemetryInfoBtn.dispatchEvent(new MouseEvent('mouseenter'))
    tooltip = container.querySelector('.ctrl-info-tooltip') as HTMLElement
    expect(tooltip.querySelector('.ctrl-info-tooltip-desc')?.textContent).toContain(
      'FPS (Bilder pro Sekunde)',
    )
    expect(tooltip.querySelector('.ctrl-info-tooltip-desc')?.textContent).toContain(
      'GPU-Last (Grafikprozessor)',
    )
    telemetryInfoBtn.dispatchEvent(new MouseEvent('mouseleave'))

    // Restore language
    i18n.setLanguage('en')
  })

  it('should not render time speed slider in time panel and correctly activate speed presets with Real-Time selected by default', () => {
    controlCenter.switchTab('time')
    const slider = controlCenter.drawerElement.querySelector(
      '.drawer-panel[data-panel="time"] .speed-slider-wrap input[type="range"]',
    )
    expect(slider).toBeNull()
    expect(
      controlCenter.drawerElement.querySelector('[data-i18n-key="controls.timeSpeed"]'),
    ).toBeNull()

    // Real-Time (1:1) preset active by default
    const realTimeBtn = controlCenter.drawerElement.querySelector(
      '.preset-btn[data-preset-key="realTime"]',
    ) as HTMLButtonElement
    expect(realTimeBtn).toBeTruthy()
    expect(realTimeBtn.classList.contains('active')).toBe(true)

    // 1 week / sec preset
    const weekBtn = controlCenter.drawerElement.querySelector(
      '.preset-btn[data-preset-key="oneWeek"]',
    ) as HTMLButtonElement
    expect(weekBtn).toBeTruthy()
    weekBtn.click()
    expect(mockSceneManager.timeScale).toBeCloseTo(SceneManager.SPEED_PRESETS.oneWeek, 5)
    expect(weekBtn.classList.contains('active')).toBe(true)

    // 1 month / sec preset
    const monthBtn = controlCenter.drawerElement.querySelector(
      '.preset-btn[data-preset-key="oneMonth"]',
    ) as HTMLButtonElement
    expect(monthBtn).toBeTruthy()
    monthBtn.click()
    expect(mockSceneManager.timeScale).toBeCloseTo(SceneManager.SPEED_PRESETS.oneMonth, 5)
    expect(monthBtn.classList.contains('active')).toBe(true)
    expect(weekBtn.classList.contains('active')).toBe(false)
  })

  it('should not render Celestial Navigation or Sim Date in settings drawer because they are present in the header', () => {
    controlCenter.switchTab('target')
    const targetPanel = controlCenter.drawerElement.querySelector(
      '.drawer-panel[data-panel="target"]',
    )
    expect(targetPanel).toBeTruthy()
    expect(
      targetPanel?.querySelector('[data-i18n-key="controls.sections.celestialNav"]'),
    ).toBeNull()
    expect(targetPanel?.querySelector('#unifiedTargetSelectRow')).toBeNull()
    expect(targetPanel?.querySelector('.target-select-row')).toBeNull()

    controlCenter.switchTab('time')
    const timePanel = controlCenter.drawerElement.querySelector('.drawer-panel[data-panel="time"]')
    expect(timePanel).toBeTruthy()
    expect(timePanel?.querySelector('[data-i18n-key="ui.simDate"]')).toBeNull()
    expect(timePanel?.querySelector('.ctrl-date-picker-wrap')).toBeNull()
    expect(timePanel?.querySelector('#controlCenterDatePicker')).toBeNull()
    expect(timePanel?.querySelector('.date-stepper-btn')).toBeNull()
    expect(timePanel?.querySelector('.quick-step-btn')).toBeNull()
  })

  it('should render Distance Measuring Tool toggle in System (Observatory Instruments) panel and localize across all 6 languages', async () => {
    await Promise.all(['en', 'bs', 'de', 'id', 'pl', 'sr'].map((code) => i18n.preloadLocale(code)))
    controlCenter.switchTab('system')

    const systemPanel = controlCenter.drawerElement.querySelector(
      '.drawer-panel[data-panel="system"]',
    )
    expect(systemPanel).toBeTruthy()

    const measureLabel = systemPanel?.querySelector('[data-i18n-key="controls.measureTool"]')
    expect(measureLabel).toBeTruthy()
    expect(measureLabel?.textContent).toBe('Distance Measuring Tool')

    const checkboxes = systemPanel!.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')
    expect(checkboxes.length).toBe(4) // minimap, telemetry, measureMode, audio (fullscreen unsupported in jsdom)
    const measureInput = checkboxes[2]
    expect(measureInput.checked).toBe(false)

    measureInput.checked = true
    measureInput.dispatchEvent(new Event('change'))
    expect(mockSceneManager.toggleMeasureMode).toHaveBeenCalledWith(true)

    mockSceneManager.measureMode = true
    controlCenter.syncSwitches()
    expect(measureInput.checked).toBe(true)

    mockSceneManager.measureMode = false
    controlCenter.syncSwitches()
    expect(measureInput.checked).toBe(false)

    // Verify localized label & tooltip across all 6 languages
    const infoBtn = systemPanel?.querySelector(
      '.ctrl-info-btn[data-option-id="measureMode"]',
    ) as HTMLButtonElement
    expect(infoBtn).toBeTruthy()

    const locales = ['en', 'bs', 'de', 'id', 'pl', 'sr'] as const
    for (const lang of locales) {
      i18n.setLanguage(lang)
      controlCenter.updateTranslations()
      expect(measureLabel?.textContent).toBe(i18n.t('controls.measureTool'))

      infoBtn.dispatchEvent(new MouseEvent('mouseenter'))
      const tooltip = container.querySelector('.ctrl-info-tooltip') as HTMLElement
      expect(tooltip).toBeTruthy()
      expect(tooltip.querySelector('.ctrl-info-tooltip-title')?.textContent).toBe(
        i18n.t('controls.measureTool'),
      )
      expect(tooltip.querySelector('.ctrl-info-tooltip-desc')?.textContent?.length).toBeGreaterThan(
        20,
      )
      infoBtn.dispatchEvent(new MouseEvent('mouseleave'))
    }

    i18n.setLanguage('en')
    controlCenter.updateTranslations()
  })

  it('defers building drawer panels until first open when lazyPanels is enabled', () => {
    controlCenter.dispose()
    const lazyHost = document.createElement('div')
    document.body.appendChild(lazyHost)
    const lazyCenter = new ControlCenter(
      mockUIManager as unknown as UIManager,
      mockSceneManager as unknown as SceneManager,
      lazyHost,
      { lazyPanels: true },
    )

    const drawerShell = lazyHost.querySelector('#unifiedControlCenter')
    expect(drawerShell).not.toBeNull()
    expect(drawerShell?.children.length).toBe(0)

    // Pre-open sync & translation calls must remain safe no-ops without hydrating panels
    lazyCenter.syncSwitches()
    lazyCenter.syncTimePanel()
    lazyCenter.updateActiveTargetChips('Mars')
    lazyCenter.updateTranslations()
    expect(drawerShell?.children.length).toBe(0)

    // First open hydrates header, tabs, and all 6 panels
    lazyCenter.open()
    expect(drawerShell?.querySelectorAll('.drawer-panel').length).toBe(6)
    expect(drawerShell?.querySelectorAll('.drawer-tab').length).toBe(6)

    // Tapping an info button opens its tooltip, and tapping elsewhere in the drawer dismisses it
    const infoBtn = drawerShell?.querySelector<HTMLButtonElement>('.ctrl-info-btn')
    expect(infoBtn).not.toBeNull()
    infoBtn?.click()
    expect(lazyCenter.tooltipElement?.classList.contains('visible')).toBe(true)
    drawerShell?.querySelector<HTMLElement>('.drawer-header')?.click()
    expect(lazyCenter.tooltipElement?.classList.contains('visible')).toBe(false)

    lazyCenter.dispose()
    lazyHost.remove()
  })

  it('dispatches canonical ISS spacecraft name, localizes chips, and exposes accessible switch/slider labels', () => {
    const emitSpy = vi.spyOn(EventBus, 'emit')
    const issChip = controlCenter.drawerElement.querySelector<HTMLButtonElement>(
      '.target-chip-btn:nth-child(12)',
    )
    const voyagerChip = controlCenter.drawerElement.querySelector<HTMLButtonElement>(
      '.target-chip-btn:nth-child(13)',
    )
    expect(issChip?.querySelector('.chip-name')?.textContent).toBe('ISS')
    issChip?.click()
    expect(mockUIManager.syncDropdownSelection).toHaveBeenCalledWith(
      'ISS (International Space Station)',
      'Spacecraft',
    )
    expect(emitSpy).toHaveBeenCalledWith('select-celestial-body', {
      name: 'ISS (International Space Station)',
    })

    // Serbian localization updates both ISS short label and Voyager 1 spacecraft name
    i18n.setLanguage('sr')
    expect(issChip?.querySelector('.chip-name')?.textContent).toBe('МСС')
    expect(voyagerChip?.querySelector('.chip-name')?.textContent).toBe('Војаџер 1')
    i18n.setLanguage('en')

    // Every toggle switch checkbox and range slider has a localized aria-label and id/for link
    const inputs = controlCenter.drawerElement.querySelectorAll<HTMLInputElement>(
      'input[type="checkbox"], input[type="range"]',
    )
    expect(inputs.length).toBeGreaterThanOrEqual(21)
    inputs.forEach((input) => {
      expect(input.getAttribute('aria-label')?.trim()).toBeTruthy()
      if (input.type === 'checkbox') {
        expect(input.id).toBeTruthy()
        expect(controlCenter.drawerElement.querySelector(`label[for="${input.id}"]`)).not.toBeNull()
      }
    })

    // Repeated tap on the same (i) info button toggles tooltip closed for touch devices
    controlCenter.switchTab('layers')
    const infoBtn = controlCenter.drawerElement.querySelector<HTMLButtonElement>(
      '.ctrl-info-btn[data-option-id="showOrbits"]',
    )!
    infoBtn.click()
    expect(controlCenter.tooltipElement?.classList.contains('visible')).toBe(true)
    infoBtn.click()
    expect(controlCenter.tooltipElement?.classList.contains('visible')).toBe(false)
  })

  it('supports keyboard tablist navigation, Escape precedence, fullscreen sync, and idempotent dispose', () => {
    const hudBtn = document.createElement('button')
    hudBtn.id = 'hudControlsBtn'
    document.body.appendChild(hudBtn)

    controlCenter.open('layers')
    expect(controlCenter.isOpen).toBe(true)
    expect(controlCenter.activeTab).toBe('layers')
    expect(hudBtn.getAttribute('aria-expanded')).toBe('true')

    // ArrowRight / ArrowLeft / Home / End navigate tabs cleanly
    const tablist = controlCenter.drawerElement.querySelector<HTMLElement>('[role="tablist"]')!
    tablist.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    expect(controlCenter.activeTab).toBe('camera')
    tablist.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
    expect(controlCenter.activeTab).toBe('layers')
    tablist.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }))
    expect(controlCenter.activeTab).toBe('system')
    tablist.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }))
    expect(controlCenter.activeTab).toBe('target')

    // Escape closes active option tooltip first before closing drawer
    controlCenter.openOptionInfoModal('showOrbits')
    expect(controlCenter.tooltipElement?.classList.contains('visible')).toBe(true)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(controlCenter.tooltipElement?.classList.contains('visible')).toBe(false)
    expect(controlCenter.isOpen).toBe(true)

    // Escape closes drawer when no higher overlay is open
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(controlCenter.isOpen).toBe(false)

    // Scroll & fullscreenchange handlers stay safe
    controlCenter.open('target')
    controlCenter.drawerElement.dispatchEvent(new Event('scroll'))
    document.dispatchEvent(new Event('fullscreenchange'))
    controlCenter.backdropElement.click()
    expect(controlCenter.isOpen).toBe(false)

    // Dispose is idempotent and guards subsequent open/toggle calls
    controlCenter.open('target')
    controlCenter.dispose()
    controlCenter.dispose()
    expect(controlCenter.isOpen).toBe(false)
    controlCenter.open('layers')
    controlCenter.toggle(true)
    expect(controlCenter.isOpen).toBe(false)

    hudBtn.remove()
  })
})
