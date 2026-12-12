import * as THREE from 'three'

export interface BatchSlot {
  line: THREE.Line
  offset: number
  capacity: number
  count: number
  visible: boolean
  posVersion: number
  matrix: Float32Array
  color: THREE.Color
  opacity: number
  loop: boolean
  segments: boolean
  isStaticRoot: boolean
  seen: boolean
}

const _v = new THREE.Vector3()

/**
 * One merged draw call for every batchable line sharing the same material settings.
 */
export class LineBatch {
  readonly object: THREE.LineSegments
  readonly material: THREE.LineBasicMaterial
  private geometry: THREE.BufferGeometry
  private positions = new Float32Array(0)
  private colors = new Float32Array(0)
  private indices = new Uint32Array(0)
  private positionAttr!: THREE.BufferAttribute
  private colorAttr!: THREE.BufferAttribute
  private indexAttr!: THREE.BufferAttribute
  readonly slots: BatchSlot[] = []
  layoutDirty = true
  indexDirty = true
  private readonly origin = new THREE.Vector3()
  private originSet = false

  constructor(template: THREE.LineBasicMaterial) {
    this.material = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: template.transparent,
      opacity: 1,
      blending: template.blending,
      depthTest: template.depthTest,
      depthWrite: template.depthWrite,
      toneMapped: template.toneMapped,
      fog: template.fog,
    })
    this.geometry = new THREE.BufferGeometry()
    this.object = new THREE.LineSegments(this.geometry, this.material)
    this.object.name = 'LineBatch'
    this.object.frustumCulled = false
    this.object.matrixAutoUpdate = false
  }

  private relayout(): void {
    let total = 0
    for (const slot of this.slots) {
      slot.offset = total
      total += slot.capacity
    }
    const needed = Math.max(1, total)
    if (this.positions.length < needed * 3) {
      const capacity = Math.ceil(needed * 1.25)
      this.positions = new Float32Array(capacity * 3)
      this.colors = new Float32Array(capacity * 4)
      this.indices = new Uint32Array(capacity * 2 + 2 * Math.max(8, this.slots.length * 2))
      this.geometry.dispose()
      this.geometry = new THREE.BufferGeometry()
      this.positionAttr = new THREE.BufferAttribute(this.positions, 3).setUsage(
        THREE.DynamicDrawUsage,
      )
      this.colorAttr = new THREE.BufferAttribute(this.colors, 4)
      this.indexAttr = new THREE.BufferAttribute(this.indices, 1).setUsage(THREE.DynamicDrawUsage)
      this.geometry.setAttribute('position', this.positionAttr)
      this.geometry.setAttribute('color', this.colorAttr)
      this.geometry.setIndex(this.indexAttr)
      this.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Number.MAX_SAFE_INTEGER)
      this.object.geometry = this.geometry
    } else if (this.indices.length < needed * 2 + this.slots.length * 2) {
      this.indices = new Uint32Array(needed * 2 + 2 * Math.max(8, this.slots.length * 2))
      this.indexAttr = new THREE.BufferAttribute(this.indices, 1).setUsage(THREE.DynamicDrawUsage)
      this.geometry.setIndex(this.indexAttr)
    }
    for (const slot of this.slots) {
      slot.posVersion = -1
      this.writeColor(slot)
    }
    this.colorAttr.needsUpdate = true
    this.layoutDirty = false
    this.indexDirty = true
  }

  private writeColor(slot: BatchSlot): void {
    const { r, g, b } = slot.color
    const a = slot.opacity
    const end = (slot.offset + slot.capacity) * 4
    for (let i = slot.offset * 4; i < end; i += 4) {
      this.colors[i] = r
      this.colors[i + 1] = g
      this.colors[i + 2] = b
      this.colors[i + 3] = a
    }
  }

  private checkVisibility(
    slot: BatchSlot,
    line: THREE.Line,
    material: THREE.LineBasicMaterial,
    hasPosition: boolean,
  ): boolean {
    const parent = line.parent
    if (slot.isStaticRoot) {
      return (
        line.visible && material.visible !== false && hasPosition && (!parent || parent.visible)
      )
    }
    let visible = line.visible && material.visible !== false && hasPosition
    for (let p = parent; visible && p; p = p.parent) {
      if (!p.visible) {
        visible = false
      }
    }
    return visible
  }

  private hasMatrixChanged(
    slot: BatchSlot,
    elements: number[],
    ox: number,
    oy: number,
    oz: number,
  ): boolean {
    if (slot.isStaticRoot && slot.posVersion !== -1) {
      return false
    }
    const dxCam = elements[12] - ox
    const dyCam = elements[13] - oy
    const dzCam = elements[14] - oz
    const camDist = Math.sqrt(dxCam * dxCam + dyCam * dyCam + dzCam * dzCam)
    const transTol = Math.max(1e-4, camDist * 2e-4)
    let changed = false
    for (let i = 0; i < 16; i++) {
      const diff = Math.abs(slot.matrix[i] - elements[i])
      const tol = i >= 12 && i <= 14 ? transTol : 1e-4
      if (!(diff <= tol)) {
        changed = true
      }
    }
    if (changed) {
      for (let i = 0; i < 16; i++) {
        slot.matrix[i] = elements[i]
      }
    }
    return changed
  }

  sync(origin: THREE.Vector3, rebaseThreshold: number): void {
    if (this.layoutDirty) {
      this.relayout()
    }

    let rebased = false
    if (!this.originSet || this.origin.distanceTo(origin) > rebaseThreshold) {
      this.origin.copy(origin)
      this.originSet = true
      this.object.matrix.makeTranslation(this.origin.x, this.origin.y, this.origin.z)
      this.object.matrixWorld.copy(this.object.matrix)
      rebased = true
    }
    const ox = this.origin.x
    const oy = this.origin.y
    const oz = this.origin.z

    for (const slot of this.slots) {
      const line = slot.line
      const geometry = line.geometry as THREE.BufferGeometry
      const position = geometry.getAttribute('position') as THREE.BufferAttribute | undefined
      const material = line.material as THREE.LineBasicMaterial

      const visible = this.checkVisibility(slot, line, material, Boolean(position))
      const start = geometry.drawRange.start
      const rawCount =
        visible && position
          ? Math.max(0, Math.min(slot.capacity, position.count - start, geometry.drawRange.count))
          : 0
      const count = rawCount >= 2 ? rawCount : 0

      if (visible !== slot.visible || count !== slot.count) {
        slot.visible = visible
        slot.count = count
        this.indexDirty = true
        slot.posVersion = -1
      }
      if (!visible || count === 0 || !position) {
        continue
      }

      const nextOpacity = material.transparent ? (material.opacity ?? 1) : 1
      if (!slot.color.equals(material.color) || slot.opacity !== nextOpacity) {
        slot.color.copy(material.color)
        slot.opacity = nextOpacity
        this.writeColor(slot)
        this.colorAttr.needsUpdate = true
      }

      if (slot.isStaticRoot && !rebased && slot.posVersion === position.version) {
        continue
      }

      const matrixChanged = this.hasMatrixChanged(slot, line.matrixWorld.elements, ox, oy, oz)
      if (!matrixChanged && !rebased && slot.posVersion === position.version) {
        continue
      }
      slot.posVersion = position.version

      const src = position.array as ArrayLike<number>
      const dst = this.positions
      let d = slot.offset * 3
      for (let i = start; i < start + count; i++) {
        const s = i * 3
        _v.set(src[s], src[s + 1], src[s + 2]).applyMatrix4(line.matrixWorld)
        dst[d++] = _v.x - ox
        dst[d++] = _v.y - oy
        dst[d++] = _v.z - oz
      }
      this.positionAttr.needsUpdate = true
    }

    if (this.indexDirty) {
      this.rebuildIndex()
    }
  }

  private rebuildIndex(): void {
    const idx = this.indices
    let n = 0
    for (const slot of this.slots) {
      if (!slot.visible || slot.count < 2) {
        continue
      }
      const o = slot.offset
      if (slot.segments) {
        for (let i = 0; i + 1 < slot.count; i += 2) {
          idx[n++] = o + i
          idx[n++] = o + i + 1
        }
      } else {
        for (let i = 0; i + 1 < slot.count; i++) {
          idx[n++] = o + i
          idx[n++] = o + i + 1
        }
        if (slot.loop) {
          idx[n++] = o + slot.count - 1
          idx[n++] = o
        }
      }
    }
    this.geometry.setDrawRange(0, n)
    this.indexAttr.needsUpdate = true
    this.object.visible = n > 0
    this.indexDirty = false
  }

  dispose(): void {
    this.slots.length = 0
    this.geometry.dispose()
    this.material.dispose()
    this.object.removeFromParent()
  }
}
