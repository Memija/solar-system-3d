import * as THREE from 'three'

import { type BatchSlot, LineBatch } from './line-batch'

/**
 * Layer used to hide batched source lines from the camera.
 */
export const BATCHED_SOURCE_LAYER = 31

/** Mark a line so the LineBatcher merges it into a shared draw call. */
export function markLineBatchable(line: THREE.Line): void {
  line.userData.batchable = true
  LineBatcher.invalidateTopology()
}

/**
 * Merges many small `THREE.Line` objects (orbit paths, motion trails) into one draw call per
 * distinct material configuration.
 */
export class LineBatcher {
  private static topologyVersion = 1

  static invalidateTopology(): void {
    LineBatcher.topologyVersion++
  }

  private readonly scene: THREE.Scene
  private readonly batches = new Map<string, LineBatch>()
  private readonly slotBySource = new Map<THREE.Line, { batch: LineBatch; slot: BatchSlot }>()
  private readonly found: THREE.Line[] = []
  private syncedTopologyVersion = -1
  private static readonly _zero = new THREE.Vector3()

  constructor(scene: THREE.Scene) {
    this.scene = scene
  }

  /** Number of merged draw calls currently maintained (for diagnostics/tests). */
  get batchCount(): number {
    return this.batches.size
  }

  private static keyFor(material: THREE.LineBasicMaterial): string {
    return [
      material.transparent,
      material.blending,
      material.depthTest,
      material.depthWrite,
      material.toneMapped,
      material.fog,
    ].join('|')
  }

  private collect(): void {
    const found = this.found
    found.length = 0
    this.scene.traverse((object) => {
      if ((object as THREE.Line).isLine && object.userData.batchable === true) {
        found.push(object as THREE.Line)
      }
    })
  }

  private adopt(line: THREE.Line): void {
    const material = line.material as THREE.LineBasicMaterial
    const position = (line.geometry as THREE.BufferGeometry).getAttribute('position')
    if (
      Array.isArray(line.material) ||
      !material.isLineBasicMaterial ||
      (material as THREE.LineDashedMaterial).isLineDashedMaterial ||
      !position
    ) {
      return
    }
    const key = LineBatcher.keyFor(material)
    let batch = this.batches.get(key)
    if (!batch) {
      batch = new LineBatch(material)
      this.batches.set(key, batch)
      this.scene.add(batch.object)
    }
    const parent = line.parent
    const isStaticRoot =
      line.matrixAutoUpdate === false &&
      (parent === this.scene ||
        Boolean(parent && parent.matrixAutoUpdate === false && parent.parent === this.scene))
    const slot: BatchSlot = {
      line,
      offset: 0,
      capacity: position.count,
      count: 0,
      visible: false,
      posVersion: -1,
      matrix: new Float32Array(16).fill(NaN),
      color: material.color.clone(),
      opacity: material.transparent ? (material.opacity ?? 1) : 1,
      loop: (line as THREE.LineLoop).isLineLoop === true,
      segments: (line as THREE.LineSegments).isLineSegments === true,
      isStaticRoot,
      seen: true,
    }
    batch.slots.push(slot)
    batch.layoutDirty = true
    this.slotBySource.set(line, { batch, slot })
    line.layers.set(BATCHED_SOURCE_LAYER)
  }

  private release(line: THREE.Line): void {
    const entry = this.slotBySource.get(line)
    if (!entry) {
      return
    }
    const { batch, slot } = entry
    const i = batch.slots.indexOf(slot)
    if (i >= 0) {
      batch.slots.splice(i, 1)
    }
    batch.layoutDirty = true
    this.slotBySource.delete(line)
    line.layers.set(0)
  }

  sync(origin: THREE.Vector3 = LineBatcher._zero, rebaseThreshold: number = Infinity): void {
    if (this.syncedTopologyVersion !== LineBatcher.topologyVersion) {
      this.syncedTopologyVersion = LineBatcher.topologyVersion
      this.collect()

      for (const entry of this.slotBySource.values()) {
        entry.slot.seen = false
      }
      for (const line of this.found) {
        const entry = this.slotBySource.get(line)
        const position = (line.geometry as THREE.BufferGeometry).getAttribute('position')
        if (!entry) {
          this.adopt(line)
        } else if (
          !position ||
          position.count !== entry.slot.capacity ||
          LineBatcher.keyFor(line.material as THREE.LineBasicMaterial) !==
            LineBatcher.keyFor(entry.batch.material)
        ) {
          this.release(line)
          this.adopt(line)
        } else {
          entry.slot.seen = true
        }
      }
      for (const [line, entry] of this.slotBySource) {
        if (!entry.slot.seen) {
          this.release(line)
        }
      }
    }

    for (const [key, batch] of this.batches) {
      if (batch.slots.length === 0) {
        batch.dispose()
        this.batches.delete(key)
        continue
      }
      batch.sync(origin, rebaseThreshold)
    }
  }

  invalidateDynamic(): void {
    for (const { slot } of this.slotBySource.values()) {
      if (!slot.isStaticRoot) {
        slot.posVersion = -1
      }
    }
  }

  dispose(): void {
    for (const line of [...this.slotBySource.keys()]) {
      this.release(line)
    }
    for (const batch of this.batches.values()) {
      batch.dispose()
    }
    this.batches.clear()
  }
}
