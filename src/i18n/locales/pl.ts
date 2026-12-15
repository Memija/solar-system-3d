import type { TranslationSchema } from '../types'
import { plControls } from './pl/controls'
import { plDatepicker } from './pl/datepicker'
import { plDeepSpace } from './pl/deep-space'
import { plModal } from './pl/modal'
import { plSolarSystem } from './pl/solar-system'
import { plUi } from './pl/ui'

export const pl: TranslationSchema = {
  ...plUi,
  ...plControls,
  modal: plModal,
  datepicker: plDatepicker,
  ...plSolarSystem,
  ...plDeepSpace,
}
