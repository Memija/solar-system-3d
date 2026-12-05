import { i18n } from '../i18n'
import type { HistoricalSpaceEvent } from '../types'

export type { HistoricalSpaceEvent }

export const HISTORICAL_SPACE_EVENTS: HistoricalSpaceEvent[] = [
  {
    id: 'sputnik1',
    name: 'Sputnik 1 Launch',
    date: new Date('1957-10-04T19:28:35Z'),
    target: 'Sputnik 1',
    impact:
      'The launch of Sputnik 1 marked the beginning of the space age and the US-USSR space race, demonstrating the feasibility of artificial satellites.',
    iconName: 'spacecraft',
  },
  {
    id: 'apollo11',
    name: 'Apollo 11 Moon Landing',
    date: new Date('1969-07-20T12:00:00Z'),
    target: 'Apollo 11',
    impact:
      'First humans on the Moon, proving that crewed extraterrestrial travel was possible and achieving a major milestone in human history.',
    iconName: 'moons',
  },
  {
    id: 'voyager2',
    name: 'Voyager 2 Launch',
    date: new Date('1977-08-20T14:29:45Z'),
    target: 'Voyager 2',
    impact:
      'Completed the historic Grand Tour of Jupiter, Saturn, Uranus, and Neptune — remaining the only spacecraft ever to visit the ice giants before entering interstellar space.',
    iconName: 'rocket',
    showInCalendar: false,
  },
  {
    id: 'voyager1',
    name: 'Voyager 1 Launch',
    date: new Date('1977-09-05T12:56:01Z'),
    target: 'Voyager 1',
    impact:
      'Voyager 1 became the first human-made object to enter interstellar space, providing unprecedented images and data of the outer solar system.',
    iconName: 'rocket',
  },
  {
    id: 'hubble',
    name: 'Hubble Space Telescope Launch',
    date: new Date('1990-04-24T12:33:52Z'),
    target: 'Hubble Space Telescope',
    impact:
      'Revolutionized astronomy by providing clear, deep images of the universe, leading to discoveries about the age of the universe, dark energy, and exoplanets.',
    iconName: 'camera',
  },
  {
    id: 'cassini',
    name: 'Cassini-Huygens Launch',
    date: new Date('1997-10-15T08:43:01Z'),
    target: 'Cassini',
    impact:
      'First spacecraft to orbit Saturn, revealing liquid methane seas on Titan via the Huygens lander and subsurface ocean plumes on Enceladus across 13 years of exploration.',
    iconName: 'spacecraft',
    showInCalendar: false,
  },
  {
    id: 'iss',
    name: 'ISS First Module Launch',
    date: new Date('1998-11-20T06:40:01Z'),
    target: 'ISS (International Space Station)',
    impact:
      'Began the era of continuous human presence in space and international cooperation in scientific research in microgravity.',
    iconName: 'spacecraft',
  },
  {
    id: 'jwst',
    name: 'James Webb Telescope Launch',
    date: new Date('2021-12-25T12:20:01Z'),
    target: 'James Webb Space Telescope',
    impact:
      'Designed to observe the first galaxies formed in the universe and look inside dust clouds where stars and planetary systems are forming today.',
    iconName: 'constellations',
  },
]

export function getLocalizedEventName(evt: HistoricalSpaceEvent): string {
  const key = `datepicker.milestones.${evt.id}.name`
  const val = i18n.t(key)
  return val && val !== key ? val : evt.name
}

export function getLocalizedEventImpact(evt: HistoricalSpaceEvent): string {
  const key = `datepicker.milestones.${evt.id}.impact`
  const val = i18n.t(key)
  return val && val !== key ? val : evt.impact || ''
}
