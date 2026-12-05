import { i18n } from '../../i18n'
import { stripLeadingEmoji, svgIcon } from '../../utils/ui/svg-icons'

export function buildShortcutsContentHtml(): string {
  const s = (key: string) => i18n.t(`shortcuts.${key}`)
  const clean = (val: string) => stripLeadingEmoji(val)

  return `
    <div class="shortcuts-guide-modal">
      <div class="shortcuts-section">
        <h3 class="shortcuts-group-title">${svgIcon('target')} <span>${clean(s('navTitle'))}</span></h3>
        <div class="shortcuts-grid">
          <div class="shortcut-item"><kbd>1</kbd>–<kbd>8</kbd><span>${s('mercuryToNeptune')}</span></div>
          <div class="shortcut-item"><kbd>9</kbd><span>${s('pluto')}</span></div>
          <div class="shortcut-item"><kbd>0</kbd><span>${s('sun')}</span></div>
        </div>
      </div>

      <div class="shortcuts-section">
        <h3 class="shortcuts-group-title">${svgIcon('camera')} <span>${clean(s('cameraTitle') || 'Camera & Perspective')}</span></h3>
        <div class="shortcuts-grid">
          <div class="shortcut-item"><kbd>A</kbd><span>${s('attachCamera') || 'Focus / Attach Camera'}</span></div>
          <div class="shortcut-item"><kbd>V</kbd><span>${s('surfaceView') || 'View from Surface'}</span></div>
          <div class="shortcut-item"><kbd>D</kbd><span>${s('freeCamera') || 'Free Camera / Detach'}</span></div>
          <div class="shortcut-item"><kbd>T</kbd><span>${s('cinematicTour')}</span></div>
        </div>
      </div>

      <div class="shortcuts-section">
        <h3 class="shortcuts-group-title">${svgIcon('time')} <span>${clean(s('timeTitle'))}</span></h3>
        <div class="shortcuts-grid">
          <div class="shortcut-item"><kbd>Space</kbd><span>${s('pauseResume')}</span></div>
          <div class="shortcut-item"><kbd>[</kbd> / <kbd>]</kbd><span>${s('warpSpeed')}</span></div>
        </div>
      </div>

      <div class="shortcuts-section">
        <h3 class="shortcuts-group-title">${svgIcon('optics')} <span>${clean(s('opticsTitle') || 'Optics & Scale')}</span></h3>
        <div class="shortcuts-grid">
          <div class="shortcut-item"><kbd>B</kbd><span>${s('bloom') || 'Toggle Bloom Glow'}</span></div>
          <div class="shortcut-item"><kbd>L</kbd><span>${s('lighting') || 'Toggle Realistic Lighting'}</span></div>
          <div class="shortcut-item"><kbd>G</kbd><span>${s('eclipticGrid') || 'Toggle Ecliptic Grid'}</span></div>
          <div class="shortcut-item"><kbd>Z</kbd><span>${s('habitableZone') || 'Toggle Habitable Zone'}</span></div>
          <div class="shortcut-item"><kbd>X</kbd><span>${s('axes') || 'Toggle Coordinate Axes'}</span></div>
          <div class="shortcut-item"><kbd>R</kbd><span>${s('resetView')}</span></div>
        </div>
      </div>

      <div class="shortcuts-section">
        <h3 class="shortcuts-group-title">${svgIcon('layers')} <span>${clean(i18n.t('ui.layersCategory') || 'Celestial Layers')}</span></h3>
        <div class="shortcuts-grid">
          <div class="shortcut-item"><kbd>O</kbd><span>${s('orbits') || i18n.t('controls.showOrbits')}</span></div>
          <div class="shortcut-item"><kbd>N</kbd><span>${i18n.t('controls.showMoons')}</span></div>
          <div class="shortcut-item"><kbd>C</kbd><span>${s('constellations') || i18n.t('controls.showConstellations')}</span></div>
          <div class="shortcut-item"><kbd>E</kbd><span>${i18n.t('controls.showAsteroids')}</span></div>
          <div class="shortcut-item"><kbd>U</kbd><span>${i18n.t('controls.showKuiperBelt')}</span></div>
          <div class="shortcut-item"><kbd>W</kbd><span>${i18n.t('controls.showDwarfPlanets')}</span></div>
          <div class="shortcut-item"><kbd>Q</kbd><span>${i18n.t('controls.showComets')}</span></div>
          <div class="shortcut-item"><kbd>J</kbd><span>${i18n.t('controls.showSpacecraft')}</span></div>
          <div class="shortcut-item"><kbd>Y</kbd><span>${i18n.t('controls.showMeteors')}</span></div>
          <div class="shortcut-item"><kbd>I</kbd><span>${i18n.t('controls.showTrails')}</span></div>
        </div>
      </div>

      <div class="shortcuts-section">
        <h3 class="shortcuts-group-title">${svgIcon('system')} <span>${clean(s('toolsTitle'))}</span></h3>
        <div class="shortcuts-grid">
          <div class="shortcut-item"><kbd>M</kbd><span>${s('minimap')}</span></div>
          <div class="shortcut-item"><kbd>S</kbd><span>${s('audio')}</span></div>
          <div class="shortcut-item"><kbd>P</kbd><span>${s('telemetry')}</span></div>
          <div class="shortcut-item"><kbd>K</kbd><span>${s('snapshot')}</span></div>
          <div class="shortcut-item"><kbd>F</kbd><span>${s('fullscreen')}</span></div>
          <div class="shortcut-item"><kbd>?</kbd> / <kbd>H</kbd><span>${s('help')}</span></div>
          <div class="shortcut-item"><kbd>Esc</kbd><span>${s('esc')}</span></div>
        </div>
      </div>
    </div>
  `
}
