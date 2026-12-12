import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { type BatchSlot, LineBatch } from './line-batch'

function makeSlot(
  line: THREE.Line,
  opts: { loop?: boolean; segments?: boolean; isStaticRoot?: boolean } = {},
): BatchSlot {
  const pos = line.geometry.getAttribute('position') as THREE.BufferAttribute
  const mat = line.material as THREE.LineBasicMaterial
  return {
    line,
    offset: 0,
    capacity: pos.count,
    count: 0,
    visible: false,
    posVersion: -1,
    matrix: new Float32Array(16).fill(NaN),
    color: mat.color.clone(),
    opacity: mat.transparent ? (mat.opacity ?? 1) : 1,
    loop: Boolean(opts.loop),
    segments: Boolean(opts.segments),
    isStaticRoot: Boolean(opts.isStaticRoot),
    seen: true,
  }
}

function makeLine(
  points: number[],
  kind: 'line' | 'loop' | 'segments' = 'line',
  color = 0x38bdf8,
): THREE.Line {
  const geom = new THREE.BufferGeometry()
  geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(points), 3))
  const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.8 })
  if (kind === 'loop') {
    return new THREE.LineLoop(geom, mat)
  }
  if (kind === 'segments') {
    return new THREE.LineSegments(geom, mat)
  }
  return new THREE.Line(geom, mat)
}

describe('LineBatch', () => {
  it('merges Line, LineLoop, and LineSegments slots with accurate index counts and visibility handling', () => {
    const parent = new THREE.Group()
    const openLine = makeLine([0, 0, 0, 10, 0, 0, 20, 0, 0], 'line')
    const loopLine = makeLine([0, 0, 0, 5, 0, 0, 5, 5, 0], 'loop')
    const segLine = makeLine([0, 0, 0, 1, 0, 0, 2, 0, 0, 3, 0, 0], 'segments')
    parent.add(openLine, loopLine, segLine)
    parent.updateMatrixWorld(true)

    const batch = new LineBatch(openLine.material as THREE.LineBasicMaterial)
    batch.slots.push(
      makeSlot(openLine),
      makeSlot(loopLine, { loop: true }),
      makeSlot(segLine, { segments: true }),
    )
    batch.sync(new THREE.Vector3(), Infinity)

    // openLine (3 pts -> 4 idx) + loopLine (3 pts -> 6 idx) + segLine (4 pts -> 4 idx) = 14 indices
    expect(batch.object.visible).toBe(true)
    expect(batch.object.geometry.drawRange.count).toBe(14)

    // Hiding ancestor group hides all child slots
    parent.visible = false
    batch.sync(new THREE.Vector3(), Infinity)
    expect(batch.object.visible).toBe(false)
    expect(batch.object.geometry.drawRange.count).toBe(0)

    // Restoring visibility and mutating material color/opacity updates color buffer
    parent.visible = true
    const mat = openLine.material as THREE.LineBasicMaterial
    mat.color.setHex(0xff0000)
    mat.opacity = 0.25
    batch.sync(new THREE.Vector3(), Infinity)
    const colorAttr = batch.object.geometry.getAttribute('color') as THREE.BufferAttribute
    expect(colorAttr.getX(0)).toBeCloseTo(1, 5)
    expect(colorAttr.getW(0)).toBeCloseTo(0.25, 5)

    batch.dispose()
    expect(batch.slots.length).toBe(0)
  })

  it('tracks static-root fast path, world matrix changes, and origin rebasing', () => {
    const scene = new THREE.Scene()
    const staticLine = makeLine([0, 0, 0, 10, 0, 0], 'line')
    staticLine.matrixAutoUpdate = false
    staticLine.updateMatrix()
    scene.add(staticLine)

    const dynamicLine = makeLine([0, 0, 0, 5, 0, 0], 'line')
    scene.add(dynamicLine)
    scene.updateMatrixWorld(true)

    const batch = new LineBatch(staticLine.material as THREE.LineBasicMaterial)
    scene.add(batch.object)
    batch.slots.push(makeSlot(staticLine, { isStaticRoot: true }), makeSlot(dynamicLine))

    // Initial sync
    batch.sync(new THREE.Vector3(0, 0, 0), 50)
    // Second sync with unchanged matrices hits static-root & dynamic skip paths
    batch.sync(new THREE.Vector3(1, 0, 0), 50)

    // Move dynamic line beyond tolerance -> triggers re-upload
    dynamicLine.position.set(100, 0, 0)
    dynamicLine.updateMatrixWorld(true)
    batch.sync(new THREE.Vector3(1, 0, 0), 50)
    const posAttr = batch.object.geometry.getAttribute('position') as THREE.BufferAttribute
    expect(posAttr.getX(2)).toBeCloseTo(100, 3)

    // Rebase camera origin past threshold -> subtracts new origin from vertex coordinates
    batch.sync(new THREE.Vector3(80, 0, 0), 50)
    expect(posAttr.getX(2)).toBeCloseTo(20, 3)

    batch.dispose()
    expect(scene.children).not.toContain(batch.object)
  })
})
