export {}

interface PerformanceMemoryInfo {
  usedJSHeapSize: number
  totalJSHeapSize: number
  jsHeapSizeLimit: number
}

interface NetworkInformationLike {
  saveData?: boolean
  effectiveType?: string
}

declare global {
  interface Window {
    loadingScreenInitialized?: boolean
    sceneManager?: unknown
    uiManager?: unknown
    loadingScreen?: unknown
    stopSimulation?: () => void
    startSimulation?: () => void
    webkitAudioContext?: typeof AudioContext
  }

  interface Performance {
    memory?: PerformanceMemoryInfo
  }

  interface Navigator {
    deviceMemory?: number
    connection?: NetworkInformationLike
  }
}
