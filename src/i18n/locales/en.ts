import type { TranslationSchema } from '../types'
import { enControls } from './en/controls'
import { enDatepicker } from './en/datepicker'
import { enDeepSpace } from './en/deep-space'
import { enModal } from './en/modal'
import { enObservatoryInfo } from './en/observatory-info'
import { enSolarSystem } from './en/solar-system'
import { enUi } from './en/ui'

export const en: TranslationSchema = {
  ...enUi,
  ...enControls,
  modal: enModal,
  datepicker: enDatepicker,
  ...enObservatoryInfo,
  ...enSolarSystem,
  ...enDeepSpace,
}
