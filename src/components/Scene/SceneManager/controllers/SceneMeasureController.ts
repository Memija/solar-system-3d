import * as THREE from 'three'

import { i18n } from '../../../../i18n'
import { EventBus, PreferencesManager } from '../../../../store'
import type { MeasureTargetSummary } from '../../../../types'
import type { CelestialBody } from '../../CelestialBody'
import type { Comet } from '../../Comet'
import type { Spacecraft } from '../../Spacecraft'
import { findSceneTargetByName, resolveTargetWorldPosition } from '../astronomy/SceneBodyLookup'
import type { AstronomicalPositionTarget, MeasureDistanceInfo, SceneTarget } from '../SceneTypes'

const vPosA = new THREE.Vector3()
const vPosB = new THREE.Vector3()
const vMid = new THREE.Vector3()
const vOffset = new THREE.Vector3()
const vAuA = new THREE.Vector3()
const vAuB = new THREE.Vector3()

export interface MeasureCacheState {
  lastMeasureRoundedAU: number
  lastMeasureTargetA: SceneTarget | null
  lastMeasureTargetB: SceneTarget | null
}

export interface MeasureControllerHost {
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  planets: CelestialBody[]
  comets: Comet[]
  spacecrafts: Spacecraft[]
  realisticDistances: boolean
  measureMode: boolean
  measureTargetA: SceneTarget | null
  measureTargetB: SceneTarget | null
  measureLine: THREE.Line | null
  measureLabel: THREE.Sprite | null
  currentMeasureDistance: MeasureDistanceInfo | null
  markRenderDirty: () => void
  createMeasureTools: () => void
  updateMeasureLabel: (text: string) => void
  getAstronomicalPositionAU: (
    target: AstronomicalPositionTarget,
    outVec: THREE.Vector3,
  ) => THREE.Vector3
}

export function createMeasureCacheState(): MeasureCacheState {
  return {
    lastMeasureRoundedAU: NaN,
    lastMeasureTargetA: null,
    lastMeasureTargetB: null,
  }
}

export function createMeasureToolsInScene(scene: THREE.Scene): {
  measureLine: THREE.Line
  measureLabel: THREE.Sprite
} {
  const material = new THREE.LineDashedMaterial({
    color: 0x34d399,
    linewidth: 2,
    scale: 1,
    dashSize: 10,
    gapSize: 5,
  })

  const geometry = new THREE.BufferGeometry()
  const linePositions = new Float32Array([0, 0, 0, 1, 1, 1])
  geometry.setAttribute('position', new THREE.BufferAttribute(linePositions, 3))
  const measureLine = new THREE.Line(geometry, material)
  measureLine.computeLineDistances()
  measureLine.visible = false
  measureLine.frustumCulled = false
  measureLine.renderOrder = 999
  scene.add(measureLine)

  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 128
  const texture = new THREE.CanvasTexture(canvas)
  const spriteMaterial = new THREE.SpriteMaterial({
    map: texture,
    depthTest: false,
    depthWrite: false,
  })
  const measureLabel = new THREE.Sprite(spriteMaterial)
  measureLabel.scale.set(60, 15, 1)
  measureLabel.visible = false
  measureLabel.renderOrder = 1000
  scene.add(measureLabel)

  return { measureLine, measureLabel }
}

export function updateMeasureLabelSprite(measureLabel: THREE.Sprite | null, text: string): void {
  if (!measureLabel || !measureLabel.material.map) {
    return
  }

  if (measureLabel.userData.lastText === text) {
    return
  }
  measureLabel.userData.lastText = text

  const canvas = measureLabel.material.map.image as HTMLCanvasElement
  const context = canvas.getContext('2d')
  if (!context) {
    return
  }

  const fontStyle = 'Bold 46px "Exo 2", "Space Grotesk", "Inter", -apple-system, Arial, sans-serif'
  context.font = fontStyle
  const textMetrics = context.measureText(text)
  const newWidth = Math.max(512, Math.ceil(textMetrics.width + 80))

  if (canvas.width !== newWidth) {
    canvas.width = newWidth
    context.font = fontStyle
  }

  context.clearRect(0, 0, canvas.width, canvas.height)

  context.fillStyle = 'rgba(8, 15, 32, 0.9)'
  context.beginPath()
  if (typeof context.roundRect === 'function') {
    context.roundRect(4, 4, canvas.width - 8, canvas.height - 8, 24)
  } else {
    context.rect(4, 4, canvas.width - 8, canvas.height - 8)
  }
  context.fill()
  context.strokeStyle = '#34d399'
  context.lineWidth = 4
  context.stroke()

  context.fillStyle = '#6ee7b7'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillText(text, canvas.width / 2, canvas.height / 2)

  measureLabel.material.map.needsUpdate = true

  const currentScaleY = measureLabel.scale.y
  measureLabel.scale.set(currentScaleY * (canvas.width / canvas.height), currentScaleY, 1)
}

function resetMeasureVisuals(host: MeasureControllerHost): void {
  host.currentMeasureDistance = null
  if (host.measureLine) {
    host.measureLine.visible = false
  }
  if (host.measureLabel) {
    host.measureLabel.visible = false
    host.measureLabel.userData.lastText = null
  }
}

export function updateSceneMeasurement(
  host: MeasureControllerHost,
  cache: MeasureCacheState,
): void {
  if (!host.measureMode) {
    if (host.measureLine) {
      host.measureLine.visible = false
    }
    if (host.measureLabel) {
      host.measureLabel.visible = false
    }
    return
  }
  if ((!host.measureLine || !host.measureLabel) && host.measureTargetA && host.measureTargetB) {
    host.createMeasureTools()
  }
  if (!host.measureLine || !host.measureLabel) {
    if (host.measureLine) {
      host.measureLine.visible = false
    }
    if (host.measureLabel) {
      host.measureLabel.visible = false
    }
    return
  }

  if (!host.measureTargetA || !host.measureTargetB) {
    host.currentMeasureDistance = null
    host.measureLine.visible = false
    host.measureLabel.visible = false
    return
  }

  resolveTargetWorldPosition(host.measureTargetA, vPosA)
  resolveTargetWorldPosition(host.measureTargetB, vPosB)

  // Update 6-float BufferAttribute in-place (zero per-frame typed-array allocation)
  const posAttr = host.measureLine.geometry.attributes.position as THREE.BufferAttribute
  const arr = posAttr.array as Float32Array
  arr[0] = vPosA.x
  arr[1] = vPosA.y
  arr[2] = vPosA.z
  arr[3] = vPosB.x
  arr[4] = vPosB.y
  arr[5] = vPosB.z
  posAttr.needsUpdate = true

  const distanceScale = vPosA.distanceTo(vPosB)
  const dashMat = host.measureLine.material as THREE.LineDashedMaterial
  if (dashMat) {
    dashMat.dashSize = Math.max(host.realisticDistances ? 0.0005 : 0.15, distanceScale * 0.025)
    dashMat.gapSize = dashMat.dashSize * 0.5
  }
  host.measureLine.computeLineDistances()
  host.measureLine.visible = true

  vMid.copy(vPosA).add(vPosB).multiplyScalar(0.5)

  // Clamp camera offset to 25% of midpoint distance so label never pops behind the camera lens
  vOffset.subVectors(host.camera.position, vMid)
  const distToCam = vOffset.length()
  if (distToCam > 1e-4) {
    vOffset.divideScalar(distToCam).multiplyScalar(Math.min(10, distToCam * 0.25))
  }
  host.measureLabel.position.copy(vMid).add(vOffset)

  host.getAstronomicalPositionAU(host.measureTargetA, vAuA)
  host.getAstronomicalPositionAU(host.measureTargetB, vAuB)
  const distanceAUVal = vAuA.distanceTo(vAuB)
  const auPrecision =
    distanceAUVal < 0.001 ? 6 : distanceAUVal < 0.01 ? 5 : distanceAUVal < 0.1 ? 4 : 3
  const mkmPrecision = distanceAUVal < 0.001 ? 4 : distanceAUVal < 0.01 ? 3 : 2
  const roundedAU = Number(distanceAUVal.toFixed(auPrecision))
  const distanceMkmVal = roundedAU * 149.6

  if (
    roundedAU === cache.lastMeasureRoundedAU &&
    host.measureTargetA === cache.lastMeasureTargetA &&
    host.measureTargetB === cache.lastMeasureTargetB &&
    host.currentMeasureDistance &&
    host.measureLabel.userData?.lastText
  ) {
    host.currentMeasureDistance.distanceScale = distanceScale
    host.currentMeasureDistance.distanceAUVal = distanceAUVal
    host.currentMeasureDistance.distanceMkmVal = distanceMkmVal
  } else {
    cache.lastMeasureRoundedAU = roundedAU
    cache.lastMeasureTargetA = host.measureTargetA
    cache.lastMeasureTargetB = host.measureTargetB

    const distanceAU = i18n.formatNumber(distanceAUVal, {
      minimumFractionDigits: auPrecision,
      maximumFractionDigits: auPrecision,
    })
    const distanceMkm = i18n.formatNumber(distanceMkmVal, {
      minimumFractionDigits: mkmPrecision,
      maximumFractionDigits: mkmPrecision,
    })
    const unitAU = i18n.t('measurement.unitAU') || 'AU'
    const unitMkm = i18n.t('measurement.unitMkm') || 'Mkm'
    const labelText =
      i18n.t('measurement.distLabel', {
        au: distanceAU,
        mkm: distanceMkm,
        unitAU,
        unitMkm,
      }) || `Dist: ${distanceAU} ${unitAU} / ${distanceMkm} ${unitMkm}`
    host.updateMeasureLabel(labelText)

    host.currentMeasureDistance = {
      distanceScale,
      distanceAUVal,
      distanceMkmVal,
      distanceAU,
      distanceMkm,
      unitAU,
      unitMkm,
    }
  }

  const camDist = host.camera.position.distanceTo(host.measureLabel.position)
  const minLabelScale = host.realisticDistances
    ? 0.0005
    : Math.min(10, Math.max(0.35, distanceScale * 0.2))
  const scaleY = Math.max(camDist * 0.05, minLabelScale)

  const canvas = host.measureLabel.material.map?.image as HTMLCanvasElement | undefined
  if (canvas) {
    const ratio = canvas.width / canvas.height
    host.measureLabel.scale.set(scaleY * ratio, scaleY, 1)
  } else {
    host.measureLabel.scale.set(scaleY * 4, scaleY, 1)
  }

  host.measureLabel.visible = true
}

export function toggleSceneMeasureMode(host: MeasureControllerHost, visible: boolean): void {
  host.measureMode = visible
  host.markRenderDirty()
  PreferencesManager.set('measureMode', visible)
  if (visible && (!host.measureLine || !host.measureLabel)) {
    host.createMeasureTools()
  }
  if (!visible) {
    host.measureTargetA = null
    host.measureTargetB = null
    resetMeasureVisuals(host)
  }
  EventBus.emit('measure-mode-changed', {
    active: visible,
    targetA: host.measureTargetA as unknown as MeasureTargetSummary | null,
    targetB: host.measureTargetB as unknown as MeasureTargetSummary | null,
  })
}

export function clearSceneMeasureTargets(host: MeasureControllerHost): void {
  host.measureTargetA = null
  host.measureTargetB = null
  host.markRenderDirty()
  resetMeasureVisuals(host)
  EventBus.emit('measure-targets-changed', {
    targetA: null,
    targetB: null,
  })
}

export function selectSceneMeasureTarget(
  host: MeasureControllerHost,
  cache: MeasureCacheState,
  name: string,
): void {
  host.markRenderDirty()
  const target = findSceneTargetByName(host.planets, host.comets, host.spacecrafts, name)
  if (!target) {
    return
  }

  if (!host.measureLine || !host.measureLabel) {
    host.createMeasureTools()
  }
  if (!host.measureTargetA) {
    host.measureTargetA = target
    resetMeasureVisuals(host)
  } else if (!host.measureTargetB && target !== host.measureTargetA) {
    host.measureTargetB = target
    if (host.measureLabel) {
      host.measureLabel.userData.lastText = null
    }
    updateSceneMeasurement(host, cache)
  } else {
    host.measureTargetA = target
    host.measureTargetB = null
    resetMeasureVisuals(host)
  }

  EventBus.emit('measure-targets-changed', {
    targetA: host.measureTargetA as unknown as MeasureTargetSummary | null,
    targetB: host.measureTargetB as unknown as MeasureTargetSummary | null,
  })
}
