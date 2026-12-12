import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { BATCHED_SOURCE_LAYER, LineBatcher, markLineBatchable } from './line-batcher'

function createTestLine(pointCount: number, color: number, loop = false): THREE.Line {
  const positions = new Float32Array(pointCount * 3)
  for (let i = 0; i < pointCount; i++) {
    positions[i * 3] = i * 5
    positions[i * 3 + 1] = 0
    positions[i * 3 + 2] = i * 2
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  const material = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.6 })
  return loop ? new THREE.LineLoop(geometry, material) : new THREE.Line(geometry, material)
}

describe('LineBatcher', () => {
  it('merges batchable lines with matching material config into a shared draw call', () => {
    const scene = new THREE.Scene()
    const batcher = new LineBatcher(scene)

    const lineA = createTestLine(4, 0x38bdf8)
    const lineB = createTestLine(5, 0xf59e0b, true)
    markLineBatchable(lineA)
    markLineBatchable(lineB)
    scene.add(lineA, lineB)

    batcher.sync()
    expect(batcher.batchCount).toBe(1)
    expect(lineA.layers.test({ mask: 1 << BATCHED_SOURCE_LAYER } as THREE.Layers)).toBe(true)

    // Re-sync with origin rebase and dynamic invalidation
    batcher.invalidateDynamic()
    batcher.sync(new THREE.Vector3(100, 0, 100), 10)
    expect(batcher.batchCount).toBe(1)

    // Removing lines releases slots and removes empty batch
    scene.remove(lineA, lineB)
    LineBatcher.invalidateTopology()
    batcher.sync()
    expect(batcher.batchCount).toBe(0)

    batcher.dispose()
  })

  it('re-adopts lines whose vertex capacity changes and restores layers on dispose', () => {
    const scene = new THREE.Scene()
    const batcher = new LineBatcher(scene)

    const line = createTestLine(3, 0x10b981)
    markLineBatchable(line)
    scene.add(line)
    batcher.sync()
    expect(batcher.batchCount).toBe(1)

    // Replace geometry with different vertex count
    line.geometry.dispose()
    const nextGeom = new THREE.BufferGeometry()
    nextGeom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(18), 3))
    line.geometry = nextGeom
    LineBatcher.invalidateTopology()
    batcher.sync()
    expect(batcher.batchCount).toBe(1)

    batcher.dispose()
    expect(batcher.batchCount).toBe(0)
    expect(line.layers.test({ mask: 1 } as THREE.Layers)).toBe(true)
  })

  it('skips non-basic materials or geometry without positions and migrates lines across batches on material key changes', () => {
    const scene = new THREE.Scene()
    const batcher = new LineBatcher(scene)

    // Non-LineBasicMaterial and empty geometry are safely ignored
    const dashedLine = new THREE.Line(
      new THREE.BufferGeometry().setAttribute(
        'position',
        new THREE.BufferAttribute(new Float32Array(6), 3),
      ),
      new THREE.LineDashedMaterial(),
    )
    const emptyLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial())
    markLineBatchable(dashedLine)
    markLineBatchable(emptyLine)
    scene.add(dashedLine, emptyLine)
    batcher.sync()
    expect(batcher.batchCount).toBe(0)

    // Adopting a valid line and later flipping material.transparent moves it to a new batch
    const line = createTestLine(4, 0x38bdf8)
    markLineBatchable(line)
    scene.add(line)
    batcher.sync()
    expect(batcher.batchCount).toBe(1)

    ;(line.material as THREE.LineBasicMaterial).transparent = false
    LineBatcher.invalidateTopology()
    batcher.sync()
    expect(batcher.batchCount).toBe(1)

    // Unchanged topology second sync keeps slot alive without churn
    LineBatcher.invalidateTopology()
    batcher.sync()
    expect(batcher.batchCount).toBe(1)

    batcher.dispose()
  })
})
