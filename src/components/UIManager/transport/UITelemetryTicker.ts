import { i18n } from '../../../i18n'

const ORBITAL_VELOCITIES: ReadonlyArray<readonly [string, number, string, string?]> = [
  ['Mercury', 47.4, 'Mercury'],
  ['Venus', 35.0, 'Venus'],
  ['Earth', 29.8, 'Earth'],
  ['Mars', 24.1, 'Mars'],
  ['Jupiter', 13.1, 'Jupiter'],
  ['Saturn', 9.7, 'Saturn'],
  ['Uranus', 6.8, 'Uranus'],
  ['Neptune', 5.4, 'Neptune'],
  ['Pluto', 4.7, 'Pluto'],
  ['Moon', 1.0, 'Moon'],
  ['ISS', 7.7, 'ISS', 'Spacecraft'],
  ['Hubble', 7.6, 'Hubble Space Telescope', 'Spacecraft'],
  ['Voyager 2', 15.4, 'Voyager 2', 'Spacecraft'],
  ['Voyager', 17.0, 'Voyager 1', 'Spacecraft'],
  ['James Webb', 1.1, 'JWST', 'Spacecraft'],
  ['JWST', 1.1, 'JWST', 'Spacecraft'],
  ['Cassini', 18.0, 'Cassini', 'Spacecraft'],
  ['Halley', 54.6, "Halley's Comet", 'Comet'],
  ['Hale-Bopp', 44.0, 'Hale-Bopp', 'Comet'],
]

export function getOrbitalVelocity(bodyName: string): { speedKmS: number; label: string } {
  const cleanName = bodyName.trim()
  if (!cleanName) {
    return { speedKmS: 29.8, label: i18n.getLocalizedName('Earth') || 'Earth' }
  }
  if (cleanName === 'Sun') {
    const mwVal = i18n.t('ui.milkyWay')
    const mwText = mwVal && mwVal !== 'ui.milkyWay' ? mwVal : 'Milky Way'
    return { speedKmS: 220, label: `${i18n.getBodyName('Sun') || 'Sun'} (${mwText})` }
  }
  for (let i = 0; i < ORBITAL_VELOCITIES.length; i++) {
    const [matchKey, speedKmS, locKey, categoryHint] = ORBITAL_VELOCITIES[i]
    if (cleanName.includes(matchKey) || matchKey.includes(cleanName)) {
      return {
        speedKmS,
        label: i18n.getLocalizedName(locKey, categoryHint) || locKey,
      }
    }
  }
  return { speedKmS: 29.8, label: i18n.getLocalizedName(cleanName) || cleanName }
}

/**
 * Manages the real-time 1:1 orbital telemetry ticker embedded in the mission clock panel.
 */
export class UITelemetryTicker {
  public readonly element: HTMLElement
  private readonly bodyEl: HTMLElement
  private readonly speedEl: HTMLElement
  private readonly distEl: HTMLElement

  private realtimeDistanceKm: number = 0
  private lastRealtimeDateMs: number = 0
  private lastTickerTarget: string = ''
  private cachedTickerSpeedKmS: number = 29.8
  private lastTickerDistStep: number = NaN
  private lastTickerFormatMs: number = 0

  constructor() {
    const ticker = document.createElement('div')
    ticker.className = 'sim-telemetry-ticker'
    ticker.style.display = 'none'

    const bodyEl = document.createElement('span')
    bodyEl.className = 'ticker-body'

    const speedEl = document.createElement('span')
    speedEl.className = 'ticker-speed'

    const dividerEl = document.createElement('span')
    dividerEl.className = 'ticker-divider'
    dividerEl.textContent = '•'

    const distEl = document.createElement('span')
    distEl.className = 'ticker-dist'

    ticker.appendChild(bodyEl)
    ticker.appendChild(document.createTextNode(' '))
    ticker.appendChild(speedEl)
    ticker.appendChild(document.createTextNode(' '))
    ticker.appendChild(dividerEl)
    ticker.appendChild(document.createTextNode(' '))
    ticker.appendChild(distEl)

    this.element = ticker
    this.bodyEl = bodyEl
    this.speedEl = speedEl
    this.distEl = distEl
  }

  public resetCache(): void {
    this.lastTickerTarget = ''
    this.lastTickerDistStep = NaN
  }

  public syncDateMs(dateMs: number): void {
    this.lastRealtimeDateMs = dateMs
  }

  private formatOrbitTelemetryText(distanceKm: number): string {
    const distFormatted =
      distanceKm >= 1000
        ? `${i18n.formatNumber(Math.round(distanceKm))} km`
        : `${i18n.formatNumber(distanceKm, {
            minimumFractionDigits: 1,
            maximumFractionDigits: 1,
          })} km`
    const orbitVal = i18n.t('ui.orbitTelemetry', { dist: distFormatted })
    return orbitVal && orbitVal !== 'ui.orbitTelemetry' ? orbitVal : `Orbit: +${distFormatted}`
  }

  public update(
    isRealTime: boolean,
    simDate: Date | null | undefined,
    focusedBodyName: string,
    timestamp: number,
  ): void {
    if (!isRealTime || !simDate) {
      if (this.element.style.display !== 'none') {
        this.element.style.display = 'none'
      }
      if (simDate) {
        this.lastRealtimeDateMs = simDate.getTime()
      }
      return
    }

    if (this.element.style.display !== 'flex') {
      this.element.style.display = 'flex'
    }

    const currentSimMs = simDate.getTime()
    const targetName = focusedBodyName || 'Earth'
    const targetChanged = targetName !== this.lastTickerTarget

    if (targetChanged) {
      const vel = getOrbitalVelocity(targetName)
      this.lastTickerTarget = targetName
      this.cachedTickerSpeedKmS = vel.speedKmS
      this.bodyEl.textContent = vel.label
      this.speedEl.textContent = `${i18n.formatNumber(vel.speedKmS, { maximumFractionDigits: 2 })} km/s`
    }

    if (this.lastRealtimeDateMs > 0 && currentSimMs > this.lastRealtimeDateMs) {
      const elapsedSec = (currentSimMs - this.lastRealtimeDateMs) / 1000
      if (elapsedSec > 0 && elapsedSec < 5) {
        this.realtimeDistanceKm += elapsedSec * this.cachedTickerSpeedKmS
      }
    }
    this.lastRealtimeDateMs = currentSimMs

    const distStep =
      this.realtimeDistanceKm >= 1000
        ? Math.round(this.realtimeDistanceKm)
        : Math.round(this.realtimeDistanceKm * 10) / 10

    const needsInitialFormat = Number.isNaN(this.lastTickerDistStep) || !this.distEl.textContent
    const shouldRefreshDist =
      targetChanged ||
      needsInitialFormat ||
      (distStep !== this.lastTickerDistStep && timestamp - this.lastTickerFormatMs >= 100)

    if (shouldRefreshDist) {
      this.lastTickerDistStep = distStep
      this.lastTickerFormatMs = timestamp
      this.distEl.textContent = this.formatOrbitTelemetryText(this.realtimeDistanceKm)
    }
  }

  public updateTranslations(focusedBodyName: string): void {
    if (this.element.style.display === 'none') {
      return
    }
    const vel = getOrbitalVelocity(focusedBodyName || 'Earth')
    this.bodyEl.textContent = vel.label
    this.speedEl.textContent = `${i18n.formatNumber(vel.speedKmS, { maximumFractionDigits: 2 })} km/s`
    this.distEl.textContent = this.formatOrbitTelemetryText(this.realtimeDistanceKm)
  }
}
