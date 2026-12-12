export interface SelectCelestialBodyPayload {
  name: string
  eventId?: string
  eventName?: string
  eventImpact?: string
}

export interface MeasureTargetSummary {
  name: string
  [key: string]: unknown
}

export type MeasureTargetRef = MeasureTargetSummary | string | null

export interface MeasureTargetsPayload {
  targetA?: MeasureTargetRef
  targetB?: MeasureTargetRef
}

export interface MeasureModeChangedPayload extends MeasureTargetsPayload {
  active: boolean
}

export interface AudioNarrationStatePayload {
  speaking: boolean
}

export interface SolarSystemEventMap {
  'tour-focus': string
  'jump-to-date': string
  'select-celestial-body': SelectCelestialBodyPayload | string
  'measure-mode-changed': MeasureModeChangedPayload
  'measure-targets-changed': MeasureTargetsPayload
  'audio-narration-state': AudioNarrationStatePayload
}

export type SolarSystemEventType = keyof SolarSystemEventMap
export type EventHandler<T> = (data: T) => void
