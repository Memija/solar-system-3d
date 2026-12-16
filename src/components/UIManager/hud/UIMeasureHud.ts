import * as THREE from 'three'

import { i18n } from '../../../i18n'
import { PreferencesManager } from '../../../store'
import { svgIcon } from '../../../utils/ui'
import type { SceneManager } from '../../Scene/SceneManager'
import { escapeHtml } from '../UIModalFactory'

interface MeasureTargetLike {
  data?: { name?: string }
  name?: string
  mesh?: THREE.Object3D
  orbitGroup?: THREE.Object3D
}

export interface UIMeasureHudHost {
  sceneManager: SceneManager
  uiContainer: HTMLElement
  onMeasureClosed: () => void
}

function getLocalizedTargetName(target: MeasureTargetLike | null | undefined): string {
  if (!target) {
    return ''
  }
  const rawName = target.data?.name || target.name || ''
  const categoryHint =
    'tailParticles' in target
      ? 'Comet'
      : 'launchTimestamp' in target || 'baseGroup' in target
        ? 'Spacecraft'
        : undefined
  return i18n.getLocalizedName(rawName, categoryHint)
}

function getWorldPositionFallback(target: MeasureTargetLike, outVec: THREE.Vector3): void {
  if (target.mesh) {
    target.mesh.getWorldPosition(outVec)
  } else if (target.orbitGroup) {
    target.orbitGroup.getWorldPosition(outVec)
  }
}

/**
 * Manages the floating Distance Measurement Mode HUD bar (#measureHudBar).
 */
export class UIMeasureHud {
  private static readonly measurePosA = new THREE.Vector3()
  private static readonly measurePosB = new THREE.Vector3()

  private readonly host: UIMeasureHudHost
  private hudBar: HTMLElement | null = null
  private textEl: HTMLElement | null = null
  private clearBtn: HTMLElement | null = null
  private closeBtn: HTMLElement | null = null

  constructor(host: UIMeasureHudHost) {
    this.host = host
  }

  public init(): void {
    this.createBar()
    this.update()
  }

  public isVisible(): boolean {
    return Boolean(this.hudBar && this.hudBar.style.display !== 'none')
  }

  private createBar(): HTMLElement {
    if (this.hudBar) {
      return this.hudBar
    }

    const hud = document.createElement('div')
    hud.className = 'measure-hud-bar'
    hud.id = 'measureHudBar'
    hud.style.display = 'none'

    const icon = document.createElement('span')
    icon.className = 'measure-hud-icon'
    icon.innerHTML = svgIcon('measure')
    hud.appendChild(icon)

    const content = document.createElement('div')
    content.className = 'measure-hud-text'
    hud.appendChild(content)

    const actions = document.createElement('div')
    actions.className = 'measure-hud-actions'

    const clearBtn = document.createElement('button')
    clearBtn.type = 'button'
    clearBtn.className = 'measure-action-btn clear-btn'
    clearBtn.textContent = i18n.t('measurement.clear') || 'Clear'
    clearBtn.onclick = (event: MouseEvent) => {
      event.stopPropagation()
      if (typeof this.host.sceneManager.clearMeasureTargets === 'function') {
        this.host.sceneManager.clearMeasureTargets()
      }
    }
    actions.appendChild(clearBtn)

    const closeBtn = document.createElement('button')
    closeBtn.type = 'button'
    closeBtn.className = 'measure-action-btn close-btn'
    const closeTitle = i18n.t('measurement.close') || 'Exit Measurement'
    closeBtn.title = closeTitle
    closeBtn.setAttribute('aria-label', closeTitle)
    closeBtn.innerHTML = svgIcon('close')
    closeBtn.onclick = (event: MouseEvent) => {
      event.stopPropagation()
      if (typeof this.host.sceneManager.toggleMeasureMode === 'function') {
        this.host.sceneManager.toggleMeasureMode(false)
      } else {
        this.host.sceneManager.measureMode = false
        PreferencesManager.set('measureMode', false)
      }
      this.host.onMeasureClosed()
    }
    actions.appendChild(closeBtn)

    hud.appendChild(actions)

    this.hudBar = hud
    this.textEl = content
    this.clearBtn = clearBtn
    this.closeBtn = closeBtn
    this.host.uiContainer.appendChild(hud)
    return hud
  }

  private computeDistanceDisplay(
    targetA: MeasureTargetLike,
    targetB: MeasureTargetLike,
  ): { distanceAU: string; distanceMkm: string; unitAU: string; unitMkm: string } {
    const sm = this.host.sceneManager
    const unitAU = i18n.t('measurement.unitAU') || 'AU'
    const unitMkm = i18n.t('measurement.unitMkm') || 'Mkm'

    if (!sm.currentMeasureDistance && typeof sm.updateMeasurement === 'function') {
      sm.updateMeasurement()
    }

    if (sm.currentMeasureDistance) {
      return {
        distanceAU: sm.currentMeasureDistance.distanceAU,
        distanceMkm: sm.currentMeasureDistance.distanceMkm,
        unitAU,
        unitMkm,
      }
    }

    let distanceAUVal = 0
    if (typeof sm.getAstronomicalPositionAU === 'function') {
      sm.getAstronomicalPositionAU(
        targetA as Parameters<SceneManager['getAstronomicalPositionAU']>[0],
        UIMeasureHud.measurePosA,
      )
      sm.getAstronomicalPositionAU(
        targetB as Parameters<SceneManager['getAstronomicalPositionAU']>[0],
        UIMeasureHud.measurePosB,
      )
      distanceAUVal = UIMeasureHud.measurePosA.distanceTo(UIMeasureHud.measurePosB)
    } else {
      getWorldPositionFallback(targetA, UIMeasureHud.measurePosA)
      getWorldPositionFallback(targetB, UIMeasureHud.measurePosB)
      distanceAUVal = UIMeasureHud.measurePosA.distanceTo(UIMeasureHud.measurePosB) / 130
    }

    const auPrecision =
      distanceAUVal < 0.001 ? 6 : distanceAUVal < 0.01 ? 5 : distanceAUVal < 0.1 ? 4 : 3
    const mkmPrecision = distanceAUVal < 0.001 ? 4 : distanceAUVal < 0.01 ? 3 : 2
    const roundedAU = Number(distanceAUVal.toFixed(auPrecision))
    const distanceMkmVal = roundedAU * 149.6

    return {
      distanceAU: i18n.formatNumber(distanceAUVal, {
        minimumFractionDigits: auPrecision,
        maximumFractionDigits: auPrecision,
      }),
      distanceMkm: i18n.formatNumber(distanceMkmVal, {
        minimumFractionDigits: mkmPrecision,
        maximumFractionDigits: mkmPrecision,
      }),
      unitAU,
      unitMkm,
    }
  }

  public update(): void {
    if (!this.hudBar) {
      return
    }

    const sm = this.host.sceneManager
    if (!sm.measureMode) {
      if (this.hudBar.style.display !== 'none') {
        this.hudBar.style.display = 'none'
      }
      return
    }

    if (this.hudBar.style.display !== 'flex') {
      this.hudBar.style.display = 'flex'
    }

    const content = this.textEl ?? this.hudBar.querySelector<HTMLElement>('.measure-hud-text')
    const clearBtn =
      this.clearBtn ?? this.hudBar.querySelector<HTMLElement>('.measure-action-btn.clear-btn')
    const closeBtn =
      this.closeBtn ?? this.hudBar.querySelector<HTMLElement>('.measure-action-btn.close-btn')

    const clearText = i18n.t('measurement.clear') || 'Clear'
    if (clearBtn && clearBtn.textContent !== clearText) {
      clearBtn.textContent = clearText
    }
    if (closeBtn) {
      if (closeBtn.style.display !== 'inline-flex') {
        closeBtn.style.display = 'inline-flex'
      }
      const closeTitle = i18n.t('measurement.close') || 'Exit Measurement'
      if (closeBtn.title !== closeTitle) {
        closeBtn.title = closeTitle
        closeBtn.setAttribute('aria-label', closeTitle)
      }
    }

    if (!content) {
      return
    }

    const targetA = sm.measureTargetA as MeasureTargetLike | null
    const targetB = sm.measureTargetB as MeasureTargetLike | null

    if (targetA && targetB) {
      this.renderMeasuredResult(content, targetA, targetB)
      if (clearBtn) {
        clearBtn.style.display = 'inline-block'
      }
    } else if (targetA) {
      const nameA = getLocalizedTargetName(targetA)
      const prompt =
        i18n.t('measurement.selectSecondPrompt', { name: nameA }) ||
        `Selected: ${nameA}. Click a second body`
      content.innerHTML = `<span class="measure-hud-hint">${escapeHtml(prompt)}</span>`
      if (clearBtn) {
        clearBtn.style.display = 'inline-block'
      }
    } else {
      const prompt =
        i18n.t('measurement.selectFirstPrompt') || 'Click a celestial body to begin measuring'
      content.innerHTML = `<span class="measure-hud-hint">${escapeHtml(prompt)}</span>`
      if (clearBtn) {
        clearBtn.style.display = 'none'
      }
    }
  }

  private renderMeasuredResult(
    content: HTMLElement,
    targetA: MeasureTargetLike,
    targetB: MeasureTargetLike,
  ): void {
    const nameA = getLocalizedTargetName(targetA)
    const nameB = getLocalizedTargetName(targetB)
    const { distanceAU, distanceMkm, unitAU, unitMkm } = this.computeDistanceDisplay(
      targetA,
      targetB,
    )

    const valEl = content.querySelector<HTMLElement>('.measure-val')
    const mkmEl = content.querySelector<HTMLElement>('.measure-mkm')
    const resultEl = content.querySelector<HTMLElement>('.measure-hud-result')

    if (
      valEl &&
      mkmEl &&
      resultEl &&
      resultEl.dataset.targetA === nameA &&
      resultEl.dataset.targetB === nameB
    ) {
      const nextVal = `${distanceAU} ${unitAU}`
      const nextMkm = `(${distanceMkm} ${unitMkm})`
      if (valEl.textContent !== nextVal) {
        valEl.textContent = nextVal
      }
      if (mkmEl.textContent !== nextMkm) {
        mkmEl.textContent = nextMkm
      }
    } else {
      const safeA = escapeHtml(nameA)
      const safeB = escapeHtml(nameB)
      content.innerHTML = `<span class="measure-hud-result" data-target-a="${safeA}" data-target-b="${safeB}"><span class="measure-body">${safeA}</span> ↔ <span class="measure-body">${safeB}</span>: <strong class="measure-val">${escapeHtml(distanceAU)} ${escapeHtml(unitAU)}</strong> <span class="measure-mkm">(${escapeHtml(distanceMkm)} ${escapeHtml(unitMkm)})</span></span>`
    }
  }

  public dispose(): void {
    if (this.hudBar?.parentElement) {
      this.hudBar.parentElement.removeChild(this.hudBar)
      this.hudBar = null
    }
  }
}
