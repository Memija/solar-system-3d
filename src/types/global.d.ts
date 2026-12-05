export {}

interface PerformanceMemoryInfo {
  usedJSHeapSize: number
  totalJSHeapSize: number
  jsHeapSizeLimit: number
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

  interface NetworkInformationLike {
    saveData?: boolean
    effectiveType?: string
  }

  interface Navigator {
    deviceMemory?: number
    connection?: NetworkInformationLike
  }
}
