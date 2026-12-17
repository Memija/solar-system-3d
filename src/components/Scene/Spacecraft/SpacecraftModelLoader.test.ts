import { afterEach, describe, expect, it, vi } from 'vitest'

describe('SpacecraftModelLoader', () => {
  afterEach(() => {
    vi.resetModules()
    vi.doUnmock('./models/SpacecraftModelFactory')
    vi.restoreAllMocks()
  })

  it('loads, caches, deduplicates concurrent calls, and supports preloading', async () => {
    const loader = await import('./SpacecraftModelLoader')

    expect(loader.getCachedSpacecraftModelBuilder()).toBeNull()

    const [builderA, builderB] = await Promise.all([
      loader.loadSpacecraftModelFactory(),
      loader.loadSpacecraftModelFactory(),
    ])
    expect(typeof builderA).toBe('function')
    expect(builderA).toBe(builderB)
    expect(loader.getCachedSpacecraftModelBuilder()).toBe(builderA)

    // Subsequent load resolves immediately from cache
    const cached = await loader.loadSpacecraftModelFactory()
    expect(cached).toBe(builderA)

    // preloadSpacecraftModelFactory resolves cleanly to undefined
    await expect(loader.preloadSpacecraftModelFactory()).resolves.toBeUndefined()
  })

  it('clears the in-flight promise after a dynamic import error so retries succeed', async () => {
    vi.doMock('./models/SpacecraftModelFactory', () => {
      throw new Error('Simulated chunk failure')
    })

    const loader = await import('./SpacecraftModelLoader')
    await expect(loader.loadSpacecraftModelFactory()).rejects.toThrow()
    expect(loader.getCachedSpacecraftModelBuilder()).toBeNull()

    vi.doMock('./models/SpacecraftModelFactory', () => ({
      buildSpacecraftModel: vi.fn(),
    }))
    const recovered = await loader.loadSpacecraftModelFactory()
    expect(typeof recovered).toBe('function')
    expect(loader.getCachedSpacecraftModelBuilder()).toBe(recovered)
  })
})
