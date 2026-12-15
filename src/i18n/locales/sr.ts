import type { TranslationSchema } from '../types'
import { srControls } from './sr/controls'
import { srDatepicker } from './sr/datepicker'
import { srDeepSpace } from './sr/deep-space'
import { srModal } from './sr/modal'
import { srObservatoryInfo } from './sr/observatory-info'
import { srSolarSystem } from './sr/solar-system'
import { srUi } from './sr/ui'

export const sr: TranslationSchema = {
  ...srUi,
  ...srControls,
  modal: srModal,
  datepicker: srDatepicker,
  ...srObservatoryInfo,
  ...srSolarSystem,
  ...srDeepSpace,
}
