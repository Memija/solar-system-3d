import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { i18n } from '../i18n'
import { en } from '../i18n/locales/en'
import type { SupportedLanguage } from '../i18n/types'
import type { HistoricalSpaceEvent } from '../types'
import {
  getLocalizedEventImpact,
  getLocalizedEventName,
  HISTORICAL_SPACE_EVENTS,
} from './historical-events'
import { SpacecraftDataList } from './spacecraft-data'

const ALL_LOCALES: SupportedLanguage[] = ['en', 'bs', 'sr', 'de', 'id', 'pl']

describe('historical-events', () => {
  beforeEach(() => {
    i18n.setLanguage('en')
  })

  afterEach(() => {
    i18n.setLanguage('en')
  })

  it('defines chronologically ordered milestones matching SpacecraftDataList and i18n milestones', () => {
    expect(HISTORICAL_SPACE_EVENTS.length).toBeGreaterThan(0)
    const spacecraftNames = new Set(SpacecraftDataList.map((s) => s.name))
    const seenIds = new Set<string>()

    let prevTimestamp = -Infinity
    for (const evt of HISTORICAL_SPACE_EVENTS) {
      expect(seenIds.has(evt.id)).toBe(false)
      seenIds.add(evt.id)

      expect(evt.date).toBeInstanceOf(Date)
      const ts = evt.date.getTime()
      expect(Number.isFinite(ts)).toBe(true)
      expect(ts).toBeGreaterThan(prevTimestamp)
      prevTimestamp = ts

      expect(evt.target).toBeDefined()
      expect(spacecraftNames.has(evt.target!)).toBe(true)
      expect(en.datepicker.milestones[evt.id]).toBeDefined()
    }
  })

  it('localizes milestone names and impacts across all 6 languages', () => {
    for (const lang of ALL_LOCALES) {
      i18n.setLanguage(lang)
      for (const evt of HISTORICAL_SPACE_EVENTS) {
        const name = getLocalizedEventName(evt)
        const impact = getLocalizedEventImpact(evt)
        expect(name.trim().length, `Empty event name for ${lang}.${evt.id}`).toBeGreaterThan(0)
        expect(name).not.toContain('datepicker.milestones.')
        expect(impact.trim().length, `Empty event impact for ${lang}.${evt.id}`).toBeGreaterThan(0)
        expect(impact).not.toContain('datepicker.milestones.')
      }
    }
  })

  it('falls back to event defaults when a milestone has no i18n entry', () => {
    const customEvent: HistoricalSpaceEvent = {
      id: 'custom_untranslated_mission' as HistoricalSpaceEvent['id'],
      name: 'Custom Mission Launch',
      date: new Date('2035-01-01T00:00:00Z'),
      impact: 'Custom mission impact statement.',
      iconName: 'rocket',
    }
    expect(getLocalizedEventName(customEvent)).toBe('Custom Mission Launch')
    expect(getLocalizedEventImpact(customEvent)).toBe('Custom mission impact statement.')

    const impactlessEvent: HistoricalSpaceEvent = {
      id: 'custom_no_impact' as HistoricalSpaceEvent['id'],
      name: 'Minimal Milestone',
      date: new Date('2036-01-01T00:00:00Z'),
      iconName: 'rocket',
    }
    expect(getLocalizedEventImpact(impactlessEvent)).toBe('')
  })
})
