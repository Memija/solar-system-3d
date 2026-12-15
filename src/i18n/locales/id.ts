import type { TranslationSchema } from '../types'
import { idControls } from './id/controls'
import { idDatepicker } from './id/datepicker'
import { idDeepSpace } from './id/deep-space'
import { idModal } from './id/modal'
import { idSolarSystem } from './id/solar-system'
import { idUi } from './id/ui'

export const id: TranslationSchema = {
  ...idUi,
  ...idControls,
  modal: idModal,
  datepicker: idDatepicker,
  ...idSolarSystem,
  ...idDeepSpace,
}
