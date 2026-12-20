import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { i18n } from '../../../i18n'
import { buildExtraInfoHtml } from './ModalStatsBuilder'

describe('ModalStatsBuilder', () => {
  beforeEach(() => {
    i18n.setLanguage('en')
  })

  afterEach(() => {
    i18n.setLanguage('en')
  })

  it('builds telemetry stats for moons, stars, constellations, comets, and spacecraft', () => {
    // Moon uses planet-relative distance/period tooltips
    const moonHtml = buildExtraInfoHtml({
      name: 'Europa',
      radius: 0.245,
      distance: 10,
      distanceAU: 0.0045,
      period: 0.0097,
      axialTilt: 0.1,
      color: 0xd8d0c0,
    })
    expect(moonHtml).toContain(i18n.t('modal.tooltips.distPlanet'))
    expect(moonHtml).toContain(i18n.t('modal.tooltips.orbitPlanet'))
    expect(moonHtml).toContain('0.1°')

    // Major star renders Right Ascension and Declination chips
    const starHtml = buildExtraInfoHtml({
      name: 'Sirius',
      ra: 6.75,
      dec: -16.72,
    })
    expect(starHtml).toContain('6.75h')
    expect(starHtml).toContain('-16.72°')

    // Constellation renders stars, brightest star, area, and family chips
    const constHtml = buildExtraInfoHtml({
      name: 'Orion',
      stars: [
        { name: 'Betelgeuse', ra: 5.9, dec: 7.4 },
        { name: 'Rigel', ra: 5.2, dec: -8.2 },
      ],
      connections: [[0, 1]],
      brightestStar: 'Rigel',
      area: 594,
      family: 'Orion',
      color: 0x38bdf8,
    })
    expect(constHtml).toContain('Rigel')
    expect(constHtml).toContain('594 sq°')
    expect(constHtml).toContain(i18n.t('modal.labels.family'))

    // Comet renders semi-major axis, eccentricity, period, and km radius without Earth subvalue
    const cometHtml = buildExtraInfoHtml({
      name: "Halley's Comet",
      radius: 0.00086,
      semiMajorAxis: 17.83,
      eccentricity: 0.9671,
      period: 75.3,
      inclination: 162.2,
      argumentOfPeriapsis: 111.3,
      color: 0xffffff,
    })
    expect(cometHtml).toContain('17.83 AU')
    expect(cometHtml).toContain('0.9671')
    expect(cometHtml).not.toContain('stat-subvalue')

    // Spacecraft includes type chip, mission status banner, and launch button when outside mission
    const scHtml = buildExtraInfoHtml(
      {
        name: 'Cassini-Huygens',
        targetBody: 'Saturn',
        distance: 10,
        period: 1,
        color: 0xffffff,
        launchDate: '1997-10-15T08:43:00Z',
        endDate: '2017-09-15T11:55:46Z',
      },
      new Date('2026-01-01T00:00:00Z'),
    )
    expect(scHtml).toContain(i18n.t('modal.labels.spacecraftType'))
    expect(scHtml).toContain('mission-status-banner is-ended')
    expect(scHtml).toContain('jump-to-date-btn')

    // Empty custom modal produces empty string
    expect(buildExtraInfoHtml({ name: 'Custom Note', description: 'Hello' })).toBe('')
  })
})
