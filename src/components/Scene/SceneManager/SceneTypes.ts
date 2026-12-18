import type * as THREE from 'three'

import { i18n } from '../../../i18n'
import type { BootWebGLContext, SpacecraftJourneyPhase } from '../../../types/scene'
import type { CelestialBody } from '../CelestialBody'
import type { Comet } from '../Comet'
import type { Spacecraft } from '../Spacecraft'

export type { BootWebGLContext, SpacecraftJourneyPhase }

export type SceneTarget = CelestialBody | Comet | Spacecraft

export interface SpacecraftJourneyState {
  spacecraftName: string
  spacecraft: Spacecraft
  startMs: number
  endMs: number
  endsAtMissionEnd: boolean
  calmSolarFrame: boolean
  splitMs: number | null
  splitProgress: number
  holdDuration: number
  duration: number
  elapsed: number
  progress: number
  isPaused: boolean
  isComplete: boolean
  restoreTimeScale: number
  userTookCamera: boolean
  phase: SpacecraftJourneyPhase
}

export interface CameraTransitionState {
  startPos: THREE.Vector3
  endPos: THREE.Vector3
  startTarget: THREE.Vector3
  endTarget: THREE.Vector3
  targetBody?: SceneTarget | null
  endOffset?: THREE.Vector3
  progress: number
  duration: number
}

export interface MeasureDistanceInfo {
  distanceScale: number
  distanceAUVal: number
  distanceMkmVal: number
  distanceAU: string
  distanceMkm: string
  unitAU: string
  unitMkm: string
}

export type AstronomicalPositionTarget =
  | SceneTarget
  | {
      name?: string
      data?: { name?: string }
      mesh?: THREE.Object3D | null
      orbitGroup?: THREE.Object3D | null
    }
  | null
  | undefined

export const EARTH_YEAR_SIM_SECONDS = (2 * Math.PI) / 0.5
export const DAYS_PER_YEAR = 365.25
export const YEAR_MS = DAYS_PER_YEAR * 24 * 60 * 60 * 1000
export const AU_SCENE_UNITS = 130

export const SOLAR_LIGHT_INTENSITY = {
  ambientRealistic: 0.04,
  ambientSchematic: 0.16,
  pointRealistic: 3.45,
  pointSchematic: 3.1,
} as const

export function daysPerSecondToTimeScale(daysPerSec: number): number {
  return (daysPerSec * EARTH_YEAR_SIM_SECONDS) / DAYS_PER_YEAR
}

export function timeScaleToDaysPerSecond(timeScale: number): number {
  return (timeScale * DAYS_PER_YEAR) / EARTH_YEAR_SIM_SECONDS
}

export const SPEED_PRESETS = {
  realTime: daysPerSecondToTimeScale(1 / 86400),
  oneHour: daysPerSecondToTimeScale(1 / 24),
  oneDay: daysPerSecondToTimeScale(1.0),
  oneWeek: daysPerSecondToTimeScale(7.0),
  oneMonth: daysPerSecondToTimeScale(DAYS_PER_YEAR / 12),
}

export const REALISTIC_TIME_SCALE = SPEED_PRESETS.oneDay
export const DEFAULT_TIME_SCALE = SPEED_PRESETS.realTime

export function getSimTimePassedForDate(simDate: Date, baseDate: Date): number {
  const yearsSince2000 = (simDate.getTime() - baseDate.getTime()) / YEAR_MS
  return yearsSince2000 * EARTH_YEAR_SIM_SECONDS
}

export function easeInOutQuad(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
}

export function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

export function formatTimeSpeed(scale: number): string {
  const isEn = i18n.currentLanguage === 'en'
  if (scale === 0) {
    return isEn ? 'Paused' : i18n.t('controls.speedPresets.paused') || 'Paused'
  }
  if (scale <= SPEED_PRESETS.realTime * 1.5) {
    return isEn ? 'Real-Time (1:1)' : i18n.t('controls.speedPresets.realTime') || 'Real-Time (1:1)'
  }

  const fmt = (val: number) =>
    isEn
      ? val.toFixed(1)
      : i18n.formatNumber(val, { minimumFractionDigits: 1, maximumFractionDigits: 1 })

  const daysPerSec = timeScaleToDaysPerSecond(scale)
  const hoursPerSec = daysPerSec * 24
  if (daysPerSec < 0.9) {
    if (hoursPerSec < 0.1) {
      const minsPerSec = hoursPerSec * 60
      const minUnitVal = i18n.t('controls.speedUnits.minPerSec')
      const unit = isEn
        ? 'min/s'
        : minUnitVal && minUnitVal !== 'controls.speedUnits.minPerSec'
          ? minUnitVal
          : 'min/s'
      return `${fmt(minsPerSec)} ${unit}`
    }
    const unit = isEn ? 'hr/s' : i18n.t('controls.speedUnits.hrPerSec') || 'hr/s'
    return `${fmt(hoursPerSec)} ${unit}`
  }
  if (daysPerSec >= 0.9 && daysPerSec < 6.5) {
    const unit = isEn ? 'day/s' : i18n.t('controls.speedUnits.dayPerSec') || 'day/s'
    return `${fmt(daysPerSec)} ${unit}`
  }
  if (daysPerSec >= 6.5 && daysPerSec < 27) {
    const weeksPerSec = daysPerSec / 7
    const unit = isEn ? 'wk/s' : i18n.t('controls.speedUnits.wkPerSec') || 'wk/s'
    return `${fmt(weeksPerSec)} ${unit}`
  }
  const monthsPerSec = daysPerSec / (DAYS_PER_YEAR / 12)
  const unit = isEn ? 'mo/s' : i18n.t('controls.speedUnits.moPerSec') || 'mo/s'
  return `${fmt(monthsPerSec)} ${unit}`
}
