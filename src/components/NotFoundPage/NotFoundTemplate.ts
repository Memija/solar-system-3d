import { NOT_FOUND_TRANSLATIONS } from '../../i18n/not-found-locales'

const EN = NOT_FOUND_TRANSLATIONS.en

const NOT_FOUND_MARKUP = `
  <canvas class="nf-starfield" aria-hidden="true"></canvas>
  <div class="nf-nebula-layer" aria-hidden="true"></div>
  <header class="nf-topbar">
    <a class="nf-brand" data-nf-brand-link href="/">
      <span class="nf-brand-orb" aria-hidden="true"></span>
      <span class="nf-brand-copy">
        <span class="nf-brand-title" data-nf-i18n="observatoryName">${EN.observatoryName}</span>
        <span class="nf-brand-subtitle" data-nf-i18n="observatorySubtitle">${EN.observatorySubtitle}</span>
      </span>
    </a>
    <div class="nf-lang-switcher">
      <button
        type="button"
        id="nf-lang-btn"
        class="nf-lang-btn"
        data-nf-lang-btn
        aria-haspopup="listbox"
        aria-expanded="false"
        aria-controls="nf-lang-menu"
        aria-label="EN — ${EN.languageToggle}"
        title="${EN.languageToggle}"
      >
        <span class="nf-lang-flag-current" aria-hidden="true"></span>
        <span class="nf-lang-code">en</span>
        <svg
          class="nf-chevron"
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M6 9l6 6 6-6"></path>
        </svg>
      </button>
      <div
        id="nf-lang-menu"
        class="nf-lang-menu"
        data-nf-lang-menu
        role="listbox"
        aria-labelledby="nf-lang-btn"
        hidden
      ></div>
    </div>
  </header>
  <main class="nf-main">
    <section class="nf-card" aria-labelledby="nf-heading">
      <div class="nf-status-badge" role="status">
        <span class="nf-status-dot" aria-hidden="true"></span>
        <span data-nf-i18n="badge">${EN.badge}</span>
      </div>
      <div class="nf-hero">
        <div class="nf-orrery" role="img" aria-label="${EN.orreryAriaLabel}">
          <div class="nf-radar-pulse" aria-hidden="true"></div>
          <div class="nf-beacon-core" aria-hidden="true"></div>
          <div class="nf-orbit-system" aria-hidden="true">
            <div class="nf-orbit-ring nf-ring-inner"><div class="nf-orbit-body"></div></div>
            <div class="nf-orbit-ring nf-ring-middle"><div class="nf-orbit-body"></div></div>
            <div class="nf-orbit-ring nf-ring-anomaly"><div class="nf-orbit-body nf-body-lost"></div></div>
          </div>
        </div>
        <div class="nf-code-display" aria-hidden="true">
          <span class="nf-code-digit">4</span>
          <span class="nf-code-zero">0</span>
          <span class="nf-code-digit">4</span>
        </div>
      </div>
      <p class="nf-eyebrow" data-nf-i18n="eyebrow">${EN.eyebrow}</p>
      <h1 id="nf-heading" class="nf-heading" data-nf-i18n="heading">${EN.heading}</h1>
      <p class="nf-description" data-nf-i18n="description">${EN.description}</p>
      <div class="nf-telemetry-panel">
        <div class="nf-sector-row">
          <span class="nf-chip-label" data-nf-i18n="sectorLabel">${EN.sectorLabel}</span>
          <code class="nf-sector-path" data-nf-path>/</code>
        </div>
        <div class="nf-telemetry-grid">
          <div class="nf-stat-chip">
            <span class="nf-chip-label" data-nf-i18n="statusLabel">${EN.statusLabel}</span>
            <span class="nf-chip-value nf-value-anomaly" data-nf-i18n="statusValue">${EN.statusValue}</span>
          </div>
          <div class="nf-stat-chip">
            <span class="nf-chip-label" data-nf-i18n="beaconLabel">${EN.beaconLabel}</span>
            <span class="nf-chip-value nf-value-beacon" data-nf-i18n="beaconValue">${EN.beaconValue}</span>
          </div>
        </div>
      </div>
      <nav class="nf-actions" aria-label="${EN.recoveryNavAriaLabel}">
        <a class="nf-btn nf-btn-primary" data-nf-home href="/">
          <svg
            class="nf-btn-icon"
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.9"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="9"></circle>
            <polygon
              points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"
              fill="currentColor"
              fill-opacity="0.2"
            ></polygon>
          </svg>
          <span data-nf-i18n="returnHome">${EN.returnHome}</span>
        </a>
        <button type="button" class="nf-btn nf-btn-secondary" data-nf-back>
          <svg
            class="nf-btn-icon"
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M15 18l-6-6 6-6"></path>
          </svg>
          <span data-nf-i18n="goBack">${EN.goBack}</span>
        </button>
      </nav>
    </section>
  </main>
`

/**
 * Creates the static DOM shell for dynamic 404 mounting (parity with 404.html).
 * Dynamic values such as `href` and requested path are applied safely via DOM properties afterward.
 */
export function createNotFoundMarkup(): HTMLElement {
  const wrapper = document.createElement('div')
  wrapper.id = 'not-found-page'
  wrapper.className = 'not-found-page'
  wrapper.innerHTML = NOT_FOUND_MARKUP
  return wrapper
}
