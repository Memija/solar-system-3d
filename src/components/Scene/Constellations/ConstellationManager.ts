import * as THREE from 'three'

import { MajorConstellations } from '../../../data/constellation-data'
import type { ConstellationData } from '../../../types'
import { equatorialToEcliptic3D } from '../../../utils/astronomy/math-utils'
import { LineBatcher, markLineBatchable } from '../../../utils/rendering/line-batcher'

const CONSTELLATION_SPHERE_RADIUS = 49000
const CONSTELLATION_STAR_RADIUS = 80
const CONSTELLATION_STAR_WIDTH_SEGMENTS = 6
const CONSTELLATION_STAR_HEIGHT_SEGMENTS = 4
const CONSTELLATION_LINE_OPACITY = 0.6
const MAX_UINT16_INDEX = 65535

function createConstellationLineSegments(
  constellation: ConstellationData,
  points: THREE.Vector3[],
): THREE.LineSegments | null {
  const lineVertices: number[] = []
  for (let i = 0; i < constellation.connections.length; i++) {
    const [aIdx, bIdx] = constellation.connections[i]
    const pA = points[aIdx]
    const pB = points[bIdx]
    if (pA && pB) {
      lineVertices.push(pA.x, pA.y, pA.z, pB.x, pB.y, pB.z)
    }
  }
  if (lineVertices.length === 0) {
    return null
  }

  const material = new THREE.LineBasicMaterial({
    color: constellation.color,
    transparent: true,
    opacity: CONSTELLATION_LINE_OPACITY,
    depthWrite: false,
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(lineVertices, 3))
  const lineSegments = new THREE.LineSegments(geometry, material)
  lineSegments.matrixAutoUpdate = false
  lineSegments.updateMatrix()
  lineSegments.userData = { ...constellation, type: 'ConstellationLine' }
  markLineBatchable(lineSegments)
  return lineSegments
}

export class ConstellationManager {
  scene: THREE.Scene
  constellationMeshes: THREE.Group[]
  interactableObjects: THREE.Object3D[]
  isVisible: boolean = true
  private sharedStarGeometry: THREE.SphereGeometry | null = null
  private sharedStarMaterial: THREE.MeshBasicMaterial | null = null
  private mergedStarsMesh: THREE.Mesh | null = null

  constructor(scene: THREE.Scene) {
    this.scene = scene
    this.constellationMeshes = []
    this.interactableObjects = []
  }

  toggleVisibility(visible?: boolean): boolean {
    this.isVisible = visible !== undefined ? visible : !this.isVisible
    this.constellationMeshes.forEach((group) => {
      group.visible = this.isVisible
    })
    if (this.mergedStarsMesh) {
      this.mergedStarsMesh.visible = this.isVisible
    }
    this.interactableObjects.forEach((obj) => {
      obj.visible = this.isVisible
    })
    return this.isVisible
  }

  createConstellations(): void {
    if (
      this.constellationMeshes.length > 0 ||
      this.interactableObjects.length > 0 ||
      this.mergedStarsMesh !== null ||
      this.sharedStarGeometry !== null
    ) {
      this.dispose()
    }

    const totalStarCount = MajorConstellations.reduce((sum, c) => sum + c.stars.length, 0)
    if (totalStarCount === 0) {
      return
    }

    const starGeometry = new THREE.SphereGeometry(
      CONSTELLATION_STAR_RADIUS,
      CONSTELLATION_STAR_WIDTH_SEGMENTS,
      CONSTELLATION_STAR_HEIGHT_SEGMENTS,
    )
    const starMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff })
    this.sharedStarGeometry = starGeometry
    this.sharedStarMaterial = starMaterial

    const basePosAttr = starGeometry.getAttribute('position') as THREE.BufferAttribute
    const baseIndex = starGeometry.getIndex()!
    const vertsPerStar = basePosAttr.count
    const indicesPerStar = baseIndex.count

    const mergedPositions = new Float32Array(totalStarCount * vertsPerStar * 3)
    const mergedIndices =
      totalStarCount * vertsPerStar <= MAX_UINT16_INDEX
        ? new Uint16Array(totalStarCount * indicesPerStar)
        : new Uint32Array(totalStarCount * indicesPerStar)
    let globalStarIdx = 0

    MajorConstellations.forEach((constellation) => {
      const constellationGroup = new THREE.Group()
      constellationGroup.userData = constellation
      constellationGroup.visible = this.isVisible

      const points: THREE.Vector3[] = []

      constellation.stars.forEach((star) => {
        const ecl = equatorialToEcliptic3D(star.ra, star.dec, CONSTELLATION_SPHERE_RADIUS)
        const pos = new THREE.Vector3(ecl.x, ecl.y, ecl.z)
        points.push(pos)

        // Lightweight unattached hit-target mesh for raycasting; visible geometry is drawn via mergedStarsMesh
        const starMesh = new THREE.Mesh(starGeometry, starMaterial)
        starMesh.position.copy(pos)
        starMesh.visible = this.isVisible
        starMesh.matrixAutoUpdate = false
        starMesh.updateMatrix()
        starMesh.updateMatrixWorld(true)
        starMesh.userData = { ...constellation, type: 'ConstellationStar' }
        this.interactableObjects.push(starMesh)

        const vOffset = globalStarIdx * vertsPerStar
        for (let v = 0; v < vertsPerStar; v++) {
          const dst = (vOffset + v) * 3
          mergedPositions[dst] = basePosAttr.getX(v) + ecl.x
          mergedPositions[dst + 1] = basePosAttr.getY(v) + ecl.y
          mergedPositions[dst + 2] = basePosAttr.getZ(v) + ecl.z
        }

        const iOffset = globalStarIdx * indicesPerStar
        for (let k = 0; k < indicesPerStar; k++) {
          mergedIndices[iOffset + k] = baseIndex.getX(k) + vOffset
        }
        globalStarIdx++
      })

      const lineSegments = createConstellationLineSegments(constellation, points)
      if (lineSegments) {
        constellationGroup.add(lineSegments)
      }

      constellationGroup.matrixAutoUpdate = false
      constellationGroup.updateMatrix()
      this.scene.add(constellationGroup)
      constellationGroup.updateMatrixWorld(true)
      constellationGroup.matrixWorldAutoUpdate = false
      this.constellationMeshes.push(constellationGroup)
    })

    const batchedStarGeo = new THREE.BufferGeometry()
    batchedStarGeo.setAttribute('position', new THREE.BufferAttribute(mergedPositions, 3))
    batchedStarGeo.setIndex(new THREE.BufferAttribute(mergedIndices, 1))
    this.mergedStarsMesh = new THREE.Mesh(batchedStarGeo, starMaterial)
    this.mergedStarsMesh.frustumCulled = false
    this.mergedStarsMesh.visible = this.isVisible
    this.mergedStarsMesh.matrixAutoUpdate = false
    this.mergedStarsMesh.updateMatrix()
    this.scene.add(this.mergedStarsMesh)
    this.mergedStarsMesh.updateMatrixWorld(true)
    this.mergedStarsMesh.matrixWorldAutoUpdate = false
  }

  getInteractableObjects(): THREE.Object3D[] {
    return this.interactableObjects
  }

  getConstellationCenter(name: string): THREE.Vector3 | null {
    const group = this.constellationMeshes.find((g) => g.userData?.name === name)
    if (!group) {
      return null
    }
    const box = new THREE.Box3().setFromObject(group)
    if (box.isEmpty()) {
      return null
    }
    const center = new THREE.Vector3()
    box.getCenter(center)
    return center
  }

  dispose(): void {
    const hadConstellations = this.constellationMeshes.length > 0
    this.constellationMeshes.forEach((group) => {
      group.traverse((child) => {
        if (child instanceof THREE.Line || child instanceof THREE.Mesh) {
          if (child.geometry && child.geometry !== this.sharedStarGeometry) {
            child.geometry.dispose()
          }
          if (Array.isArray(child.material)) {
            child.material.forEach((m) => {
              if (m !== this.sharedStarMaterial) {
                m.dispose()
              }
            })
          } else if (child.material && child.material !== this.sharedStarMaterial) {
            child.material.dispose()
          }
        }
      })
      this.scene.remove(group)
    })

    if (hadConstellations) {
      LineBatcher.invalidateTopology()
    }

    if (this.mergedStarsMesh) {
      this.mergedStarsMesh.geometry?.dispose()
      this.scene.remove(this.mergedStarsMesh)
      this.mergedStarsMesh = null
    }
    this.sharedStarGeometry?.dispose()
    this.sharedStarMaterial?.dispose()
    this.sharedStarGeometry = null
    this.sharedStarMaterial = null

    this.constellationMeshes = []
    this.interactableObjects = []
  }
}
