import type { TranslationSchema } from '../types'
import { deControls } from './de/controls'
import { deDatepicker } from './de/datepicker'
import { deDeepSpace } from './de/deep-space'
import { deModal } from './de/modal'
import { deObservatoryInfo } from './de/observatory-info'
import { deSolarSystem } from './de/solar-system'
import { deUi } from './de/ui'

export const de: TranslationSchema = {
  ...deUi,
  ...deControls,
  modal: deModal,
  datepicker: deDatepicker,
  ...deObservatoryInfo,
  ...deSolarSystem,
  ...deDeepSpace,
}
