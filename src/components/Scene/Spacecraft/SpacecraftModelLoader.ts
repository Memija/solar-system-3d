type BuildSpacecraftModelFn = typeof import('./models/SpacecraftModelFactory').buildSpacecraftModel

let cachedModelBuilder: BuildSpacecraftModelFn | null = null
let modelFactoryPromise: Promise<BuildSpacecraftModelFn> | null = null

export function getCachedSpacecraftModelBuilder(): BuildSpacecraftModelFn | null {
  return cachedModelBuilder
}

export function loadSpacecraftModelFactory(): Promise<BuildSpacecraftModelFn> {
  if (cachedModelBuilder) {
    return Promise.resolve(cachedModelBuilder)
  }
  if (!modelFactoryPromise) {
    modelFactoryPromise = import('./models/SpacecraftModelFactory')
      .then((mod) => {
        cachedModelBuilder = mod.buildSpacecraftModel
        return cachedModelBuilder
      })
      .catch((err) => {
        modelFactoryPromise = null
        throw err
      })
  }
  return modelFactoryPromise
}

export function preloadSpacecraftModelFactory(): Promise<void> {
  return loadSpacecraftModelFactory().then(() => undefined)
}
