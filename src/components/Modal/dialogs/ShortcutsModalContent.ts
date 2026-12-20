import { i18n } from '../../../i18n'
import type { SvgIconName } from '../../../types'
import { stripLeadingEmoji, svgIcon } from '../../../utils/ui/svg-icons'
import { escapeAttr } from '../content/ModalFormatters'

interface ShortcutEntry {
  keys: readonly string[]
  separator?: string
  label: string
}

interface ShortcutSection {
  icon: SvgIconName
  title: string
  items: readonly ShortcutEntry[]
}

function renderShortcutItem(entry: ShortcutEntry): string {
  const keysHtml = entry.keys
    .map((key) => `<kbd>${escapeAttr(key)}</kbd>`)
    .join(entry.separator ?? '')
  return `<div class="shortcut-item">${keysHtml}<span>${escapeAttr(entry.label)}</span></div>`
}

function renderShortcutSection(section: ShortcutSection): string {
  return `
    <div class="shortcuts-section">
      <h3 class="shortcuts-group-title">${svgIcon(section.icon)} <span>${escapeAttr(stripLeadingEmoji(section.title))}</span></h3>
      <div class="shortcuts-grid">
        ${section.items.map(renderShortcutItem).join('')}
      </div>
    </div>
  `
}

export function buildShortcutsContentHtml(): string {
  const s = (key: string) => i18n.t(`shortcuts.${key}`)

  const sections: readonly ShortcutSection[] = [
    {
      icon: 'target',
      title: s('navTitle'),
      items: [
        { keys: ['1', '8'], separator: '–', label: s('mercuryToNeptune') },
        { keys: ['9'], label: s('pluto') },
        { keys: ['0'], label: s('sun') },
      ],
    },
    {
      icon: 'camera',
      title: s('cameraTitle'),
      items: [
        { keys: ['A'], label: s('attachCamera') },
        { keys: ['V'], label: s('surfaceView') },
        { keys: ['D'], label: s('freeCamera') },
        { keys: ['T'], label: s('cinematicTour') },
      ],
    },
    {
      icon: 'time',
      title: s('timeTitle'),
      items: [
        { keys: ['Space'], label: s('pauseResume') },
        { keys: ['[', ']'], separator: ' / ', label: s('warpSpeed') },
      ],
    },
    {
      icon: 'optics',
      title: s('opticsTitle'),
      items: [
        { keys: ['B'], label: s('bloom') },
        { keys: ['L'], label: s('lighting') },
        { keys: ['G'], label: s('eclipticGrid') },
        { keys: ['Z'], label: s('habitableZone') },
        { keys: ['X'], label: s('axes') },
        { keys: ['R'], label: s('resetView') },
      ],
    },
    {
      icon: 'layers',
      title: i18n.t('ui.layersCategory'),
      items: [
        { keys: ['O'], label: s('orbits') },
        { keys: ['N'], label: i18n.t('controls.showMoons') },
        { keys: ['C'], label: s('constellations') },
        { keys: ['E'], label: i18n.t('controls.showAsteroids') },
        { keys: ['U'], label: i18n.t('controls.showKuiperBelt') },
        { keys: ['W'], label: i18n.t('controls.showDwarfPlanets') },
        { keys: ['Q'], label: i18n.t('controls.showComets') },
        { keys: ['J'], label: i18n.t('controls.showSpacecraft') },
        { keys: ['Y'], label: i18n.t('controls.showMeteors') },
        { keys: ['I'], label: i18n.t('controls.showTrails') },
      ],
    },
    {
      icon: 'system',
      title: s('toolsTitle'),
      items: [
        { keys: ['M'], label: s('minimap') },
        { keys: ['S'], label: s('audio') },
        { keys: ['P'], label: s('telemetry') },
        { keys: ['K'], label: s('snapshot') },
        { keys: ['F'], label: s('fullscreen') },
        { keys: ['?', 'H'], separator: ' / ', label: s('help') },
        { keys: ['Esc'], label: s('esc') },
      ],
    },
  ]

  return `<div class="shortcuts-guide-modal">${sections.map(renderShortcutSection).join('')}</div>`
}
