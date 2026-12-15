import type { HeaderSlotCategory, HeaderSlotDefinition, HeaderSlotSceneContext } from '../../types'
import type { SvgIconName } from '../../utils/ui/svg-icons'
import { svgIcon } from '../../utils/ui/svg-icons'

type SceneBooleanKey = {
  [K in keyof HeaderSlotSceneContext]-?: NonNullable<HeaderSlotSceneContext[K]> extends boolean
    ? K
    : never
}[keyof HeaderSlotSceneContext]

type SceneToggleKey = {
  [K in keyof HeaderSlotSceneContext]-?: NonNullable<HeaderSlotSceneContext[K]> extends (
    v: boolean,
  ) => void
    ? K
    : never
}[keyof HeaderSlotSceneContext]

export function stripShortcutFromLabel(label: string): string {
  return label.replace(/\s*\([A-Z0-9?/\s-]+\)\s*$/i, '').trim()
}

export interface SceneToggleSlotOptions {
  id: string
  category: HeaderSlotCategory
  labelKey: string
  iconName: SvgIconName
  shortcut: string
  stateKey: SceneBooleanKey
  toggleKey: SceneToggleKey
}

export function createSceneToggleSlot(options: SceneToggleSlotOptions): HeaderSlotDefinition {
  const { id, category, labelKey, iconName, shortcut, stateKey, toggleKey } = options
  return {
    id,
    category,
    labelKey,
    icon: svgIcon(iconName),
    shortcut,
    domId: `hudSlot_${id}`,
    getState: (ui) => Boolean(ui.sceneManager?.[stateKey]),
    action: (ui) => {
      const sceneManager = ui.sceneManager
      const toggle = sceneManager?.[toggleKey]
      if (sceneManager && typeof toggle === 'function') {
        toggle.call(sceneManager, !sceneManager[stateKey])
      }
    },
  }
}
