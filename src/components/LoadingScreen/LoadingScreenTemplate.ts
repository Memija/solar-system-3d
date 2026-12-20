const DEFAULT_LOADING_MARKUP = `
  <div class="loading-content">
    <div class="loading-badge">
      <span class="status-live-dot" aria-hidden="true"></span>
      <span></span>
    </div>
    <div class="loading-orrery" aria-hidden="true">
      <div class="loading-sun"></div>
      <div class="loading-sun-corona"></div>
      <div class="loading-orbit-system">
        <div class="loading-orbit-ring ring-inner">
          <div class="loading-planet"></div>
        </div>
        <div class="loading-orbit-ring ring-middle">
          <div class="loading-planet"></div>
        </div>
        <div class="loading-orbit-ring ring-outer">
          <div class="loading-planet"></div>
        </div>
      </div>
    </div>
    <h1 class="loading-title">Solar System</h1>
    <p class="loading-subtitle"></p>
    <div class="loading-progress-wrapper">
      <div class="loading-status-text" role="status" aria-live="polite" aria-atomic="true"></div>
      <div class="loading-progress-bar-container" aria-hidden="true">
        <div class="loading-progress-bar"></div>
      </div>
      <div class="loading-telemetry-row">
        <span class="loading-percentage">0%</span>
        <span class="loading-subsystems"></span>
      </div>
    </div>
  </div>
`

/**
 * Builds the fallback #loading-screen shell with full ARIA parity to index.html.
 * Localized strings are populated safely via textContent in LoadingScreen.applyTranslations().
 */
export function createDefaultLoadingElement(): HTMLElement {
  const div = document.createElement('div')
  div.id = 'loading-screen'
  div.className = 'loading-screen'
  div.innerHTML = DEFAULT_LOADING_MARKUP
  return div
}
