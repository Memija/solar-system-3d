import type { TranslationSchema } from '../types'
import { bsControls } from './bs/controls'
import { bsDatepicker } from './bs/datepicker'
import { bsDeepSpace } from './bs/deep-space'
import { bsModal } from './bs/modal'
import { bsObservatoryInfo } from './bs/observatory-info'
import { bsSolarSystem } from './bs/solar-system'
import { bsUi } from './bs/ui'

export const bs: TranslationSchema = {
  ...bsUi,
  ...bsControls,
  modal: bsModal,
  datepicker: bsDatepicker,
  ...bsObservatoryInfo,
  ...bsSolarSystem,
  ...bsDeepSpace,
}
