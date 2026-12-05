import type * as THREE from 'three'

/** WebGL2 canvas/context pair acquired during boot capability probing, adopted by the renderer. */
export interface BootWebGLContext {
  canvas: HTMLCanvasElement
  context: WebGL2RenderingContext
}

export type SpacecraftJourneyPhase =
  'launch' | 'transfer' | 'cruise' | 'orbit' | 'return' | 'interstellar' | 'arrived' | 'ended'

export interface StarfieldHandle {
  skybox: THREE.Mesh
  starPoints: THREE.Points
  starMeshes: THREE.Object3D[]
  update: (elapsedDelta: number) => void
  dispose: () => void
}

export interface EnvironmentMapHandle {
  texture: THREE.Texture | null
  dispose: () => void
}
