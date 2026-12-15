import type { TranslationSchema } from '../types'
import { idControls } from './id/controls'
import { idDatepicker } from './id/datepicker'
import { idDeepSpace } from './id/deep-space'
import { idModal } from './id/modal'
import { idObservatoryInfo } from './id/observatory-info'
import { idSolarSystem } from './id/solar-system'
import { idUi } from './id/ui'

export const id: TranslationSchema = {
  ...idUi,
  ...idControls,
  modal: idModal,
  datepicker: idDatepicker,
  ...idObservatoryInfo,
  ...idSolarSystem,
  ...idDeepSpace,
}
