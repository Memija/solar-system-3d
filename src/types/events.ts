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

export interface SolarSystemEventMap {
  'tour-focus': string
  'jump-to-date': string
  'select-celestial-body': SelectCelestialBodyPayload | string
  'measure-mode-changed': {
    active: boolean
    targetA?: MeasureTargetSummary | string | null
    targetB?: MeasureTargetSummary | string | null
  }
  'measure-targets-changed': {
    targetA?: MeasureTargetSummary | string | null
    targetB?: MeasureTargetSummary | string | null
  }
  'audio-narration-state': {
    speaking: boolean
  }
}

export type SolarSystemEventType = keyof SolarSystemEventMap
export type EventHandler<T> = (data: T) => void
