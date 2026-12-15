import type { HeaderSlotCategory, HeaderSlotDefinition } from '../types'
import { CAMERA_HEADER_SLOTS } from './header-slots/camera-slots'
import { LAYER_HEADER_SLOTS, OPTICS_HEADER_SLOTS } from './header-slots/optics-layers-slots'
import { stripShortcutFromLabel } from './header-slots/slot-helpers'
import { TOOL_HEADER_SLOTS } from './header-slots/tool-slots'

export { stripShortcutFromLabel }
export type { HeaderSlotCategory, HeaderSlotDefinition }

export const AVAILABLE_HEADER_SLOTS: HeaderSlotDefinition[] = [
  ...CAMERA_HEADER_SLOTS,
  ...OPTICS_HEADER_SLOTS,
  ...LAYER_HEADER_SLOTS,
  ...TOOL_HEADER_SLOTS,
]
