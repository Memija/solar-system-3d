# Solar System 3D 🪐

[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-0ea5e9.svg?logo=githubpages&logoColor=white)](https://memija.github.io/solar-system-3d/)
[![Quality Gate Status](https://sonarcloud.io/api/project_badges/measure?project=Memija_solar-system-3d&metric=alert_status)](https://sonarcloud.io/summary/new_code?id=Memija_solar-system-3d)
[![Coverage](https://sonarcloud.io/api/project_badges/measure?project=Memija_solar-system-3d&metric=coverage)](https://sonarcloud.io/summary/new_code?id=Memija_solar-system-3d)
[![Security Rating](https://sonarcloud.io/api/project_badges/measure?project=Memija_solar-system-3d&metric=security_rating)](https://sonarcloud.io/summary/new_code?id=Memija_solar-system-3d)
[![Maintainability Rating](https://sonarcloud.io/api/project_badges/measure?project=Memija_solar-system-3d&metric=sqale_rating)](https://sonarcloud.io/summary/new_code?id=Memija_solar-system-3d)
[![Vulnerabilities](https://sonarcloud.io/api/project_badges/measure?project=Memija_solar-system-3d&metric=vulnerabilities)](https://sonarcloud.io/summary/new_code?id=Memija_solar-system-3d)
[![Three.js](https://img.shields.io/badge/Three.js-0.181-black.svg?logo=threedotjs)](https://threejs.org/)
[![Vite](https://img.shields.io/badge/Vite-8-646cff.svg?logo=vite)](https://vite.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178c6.svg?logo=typescript)](https://www.typescriptlang.org/)
[![Vitest](https://img.shields.io/badge/Tested%20with-Vitest-6e9f18.svg?logo=vitest)](https://vitest.dev)
[![License: PolyForm Noncommercial 1.0.0](https://img.shields.io/badge/License-PolyForm%20Noncommercial%201.0.0-blue.svg)](./LICENSE)

An interactive, astronomically accurate, 100% client-side 3D Solar System simulation and deep space observatory built with **Three.js**, **Vite 8 (Rolldown)**, **TypeScript 6**, and **Sass**. Featuring JPL J2000/SBDB Keplerian ephemerides, physically based planetary surfaces and custom shaders, historic spacecraft missions with replayable trajectories, spatial Web Audio + multilingual narration, offline PWA caching, and a defense-in-depth security and quality verification pipeline.

> **Live Observatory:** [memija.github.io/solar-system-3d](https://memija.github.io/solar-system-3d/)

---

## ✨ Features

### 🌌 Astronomically Accurate 3D Simulation

- **JPL J2000 & SBDB Ephemerides**: Real-time Keplerian orbital propagation for the Sun, all 8 planets, major moons (including retrograde orbits like Triton and tidally locked Lunar phase alignment), dwarf planets (Pluto, Ceres, Eris, Haumea, Makemake), and iconic comets (Halley, Hale-Bopp).
- **Custom Shaders & Procedural PBR Surfaces**: Animated solar corona shader, planetary atmospheres, Earth day/night terminator with city lights, Saturn & Uranus ring systems, sculpted 3D surface reliefs (Haumea triaxial ellipsoid, Iapetus equatorial ridge, Mimas Herschel crater), asteroid/Kuiper belts, and pre-baked + cached procedural textures.
- **Deep Sky Context**: Equatorial-to-ecliptic starfield with Polaris alignment, major constellations with toggleable sky lines, habitable zone ring, and ecliptic coordinate grid.

### 🚀 Historic Spacecraft & Interactive Journeys

- **Detailed PBR 3D Models**: Lazily constructed multi-material models for **ISS**, **Hubble Space Telescope**, **James Webb Space Telescope (JWST at Sun-Earth L2)**, **Cassini-Huygens**, **Voyager 1 & 2**, **Apollo 11**, and **Sputnik 1**.
- **Authentic Mission Trajectories**: Replay real launch-to-destination journeys (including Voyager Grand Tour flybys) with pause, scrub, replay, and automatic simulation clock restoration.

### 🔭 Observatory Instruments & HUD

- **Ephemeris Time Machine**: Custom date picker with JD / J2000 readouts, real-time 1:1 clock, variable time-warp controls, and curated historical space milestones.
- **Control Center & Customizable Header**: Slide-out tabbed Control Center, customizable 8-slot quick-access header bar, distance measuring instrument, live 2D radar minimap, performance monitor, and high-resolution screenshot export.
- **Ambient Web Audio & Multilingual Voice Narration**: Synthesized deep space soundscape and localized Web Speech narration with script-aware voice matching.
- **Offline-First PWA & Custom 404**: Service worker asset caching, Web App Manifest, and an interactive localized `404.html` uncharted-coordinates recovery view.

### 🌍 Multi-Language Internationalization (i18n)

- Complete localization across **6 languages** (see [Supported Languages](#-supported-languages)) with lazy-loaded translation bundles, localized astronomical units (AU / km / °C), and pre-paint boot/404 localization.

---

## 🏗️ Architecture & Key Technical Decisions

The application follows clean-code principles, strict modularity, and modern WebGL2 engineering practices:

1. **TypeScript 6 Strict Mode & Project References**:
   - Strict TypeScript configuration (`strict`, `incremental`, `noImplicitReturns`, `noImplicitOverride`, `allowUnreachableCode: false`, `allowUnusedLabels: false`, `verbatimModuleSyntax`, `erasableSyntaxOnly`, zero `any`) shared across DRY `tsconfig.json`, `tsconfig.app.json` (`ES2022` browser target), and `tsconfig.node.json` (`ES2024` Node 22 lib) project references with `@/*` path aliasing.
2. **Vite 8 (Rolldown) & Multi-Entry Code Splitting**:
   - Multi-page configuration (`appType: 'mpa'`) with dedicated vendor chunk groups (`three-core`, `three-addons`), ES module Web Worker output, lazy-loaded `UIManager` and locale bundles, dual entry points (`index.html` and `404.html`), and hardened dev/preview HTTP security headers across static, redirect, and 404 responses.
3. **Modular Feature & Domain Architecture**:
   - Clean separation across `components/`, `config/`, `data/`, `i18n/`, `store/`, `styles/`, `types/`, and `utils/`, with strict ESLint file-size ceilings (`<= 500` lines for components, `<= 400` lines for utilities/store/config/scripts).
4. **GPU-Conscious WebGL2 Pipeline**:
   - Single-context WebGL2 boot handoff, parallel shader precompilation, `LineBatcher` draw-call reduction, `IndexedDB` + Web Worker texture caching, and visibility-aware render loop suspension.
5. **Comprehensive Vitest 4 Suite**:
   - Co-located unit, UI, accessibility, CLI script, and astronomical ephemeris accuracy test suites running via **Vitest 4** (`threads` pool with separate `jsdom` app and `node` script projects) with V8 code coverage thresholds (`>= 80%` lines/statements/functions, `>= 70%` branches) and SonarCloud execution reporting.

---

## 📁 Project Structure

```text
solar-system-3d/
├── .github/
│   ├── ISSUE_TEMPLATE/         # Bug report and feature request templates
│   ├── workflows/              # GitHub Actions CI/CD deploy, security, and quality workflows
│   ├── CODEOWNERS              # Repository code ownership rules
│   ├── dependabot.yml          # Automated weekly dependency updates
│   ├── PULL_REQUEST_TEMPLATE.md # Pull request checklist template
│   └── SECURITY.md             # Security vulnerability reporting policy
├── .husky/                     # Git hooks (pre-commit, commit-msg, pre-push)
├── public/                     # Static textures, images, country flags, PWA icons & service worker
├── scripts/                    # Performance benchmark, texture baking, Lighthouse & security scripts
├── src/
│   ├── components/             # Feature UI & 3D Scene components
│   │   ├── ControlCenter/      # Tabbed settings & instruments drawer
│   │   ├── DatePicker/         # Ephemeris time machine & historical milestones
│   │   ├── Header/             # Quick-access header slot management
│   │   ├── LoadingScreen/      # Boot progress orrery overlay
│   │   ├── Minimap/            # Interactive 2D radar minimap
│   │   ├── Modal/              # Celestial info modal, shortcuts & slot customizer
│   │   ├── NotFoundPage/       # Uncharted coordinates 404 experience
│   │   ├── Scene/              # Three.js CelestialBody, Comet, Constellations, Spacecraft & SceneManager
│   │   └── UIManager/          # HUD & observatory UI orchestrator
│   ├── config/                 # App-level configuration constants & preference defaults
│   ├── data/                   # Solar system, constellations, stars, milestones & setting catalogs
│   ├── i18n/                   # Lazy-loaded locales (en, de, bs, sr, id, pl), metadata & 404 strings
│   ├── store/                  # PreferencesManager & typed EventBus
│   ├── styles/                 # Modular SCSS tokens & component stylesheets
│   ├── test/                   # Vitest global test setup (setup.ts)
│   ├── types/                  # Shared TypeScript domain interfaces & global ambient types
│   ├── utils/                  # Astronomy math, audio, rendering, routing, textures & UI utilities
│   ├── main.ts                 # Observatory entry point
│   ├── notFound.ts             # Standalone 404 entry point
│   └── style.scss              # Root SCSS entrypoint
├── 404.html                    # Standalone localized 404 uncharted-coordinates page
├── CLAUDE.md / GEMINI.md       # Coding principles & engineering rulebook
├── CODE_OF_CONDUCT.md          # Community code of conduct
├── COMMERCIAL.md               # Commercial licensing terms (separate contract required)
├── CONTRIBUTING.md             # Contribution guidelines and workflow
├── LICENSE                     # PolyForm Noncommercial License 1.0.0
├── NOTICE                      # PolyForm required attribution notice
├── commitlint.config.js        # Conventional Commits lint configuration
├── eslint.config.js            # ESLint 9 flat config with TS, security & complexity rules
├── index.html                  # Primary observatory HTML entry point with pre-paint boot loader
├── lighthouserc.json           # Lighthouse CI performance, accessibility & SEO budgets
├── package.json                # Dependencies, engine constraints, and operational scripts
├── sonar-project.properties    # SonarCloud static analysis and coverage configuration
├── tsconfig.json               # Shared base TypeScript compiler options & project references
├── tsconfig.app.json           # Application & Vitest TypeScript configuration
├── tsconfig.node.json          # Node/Vite tooling TypeScript configuration
└── vite.config.ts              # Vite 8 (Rolldown) bundler and Vitest 4 runner configuration
```

---

## 💻 Local Development

### 📋 Prerequisites

- **Node.js**: `v22.13.0` or later (Node `v22` / `v24` LTS recommended)
- **npm**: `v10.0.0` or later

### 🚀 Getting Started

1. **Clone the repository:**

   ```bash
   git clone https://github.com/Memija/solar-system-3d.git
   cd solar-system-3d
   ```

2. **Install dependencies:**

   ```bash
   npm install
   ```

3. **Start the local development server:**

   ```bash
   npm run dev
   ```

   Open `http://localhost:5173/solar-system-3d/` in your browser.

4. **Build for production:**

   ```bash
   npm run build
   ```

5. **Preview the production build locally:**

   ```bash
   npm run preview
   ```

   Serves the production bundle at `http://localhost:4173/solar-system-3d/`.

---

## 🛠️ Available Scripts

| Category         | Script                           | Description                                                                                            |
| :--------------- | :------------------------------- | :----------------------------------------------------------------------------------------------------- |
| **Development**  | `npm run dev`                    | Launches local Vite development server on port `5173`                                                  |
|                  | `npm run watch`                  | Rebuilds production bundle continuously on file changes                                                |
|                  | `npm run build`                  | Typechecks (`tsc -b`) and builds production bundle (`vite build`)                                      |
|                  | `npm run preview`                | Serves production build locally on port `4173` for verification                                        |
|                  | `npm run generate:textures`      | Pre-bakes procedural planetary surface & cloud maps into `public/textures/planets/`                    |
| **Code Quality** | `npm run typecheck`              | Validates TypeScript types across project references without emitting files                            |
|                  | `npm run lint`                   | Lints codebase via ESLint (`--max-warnings 0`, including `eslint-plugin-security`)                     |
|                  | `npm run lint:fix`               | Auto-fixes ESLint issues with zero-warning enforcement                                                 |
|                  | `npm run format`                 | Auto-formats files with Prettier                                                                       |
|                  | `npm run format:check`           | Verifies code formatting without modifying files                                                       |
|                  | `npm run sonar:scan`             | Executes `sonar-scanner-npm` against local codebase and coverage telemetry                             |
| **Testing**      | `npm test`                       | Starts Vitest in interactive watch mode                                                                |
|                  | `npm run test:run`               | Executes all unit tests once and exits                                                                 |
|                  | `npm run test:coverage`          | Runs test suite with V8 code coverage and Sonar XML test execution report                              |
| **Performance**  | `npm run perf`                   | Runs cold + warm GPU startup and steady-state WebGL FPS benchmark                                      |
|                  | `npm run lighthouse`             | Runs Lighthouse CI (`lhci autorun`) for mobile & desktop (`lighthouse:mobile`, `lighthouse:desktop`)   |
|                  | `npm run lighthouse:flows`       | Runs Lighthouse user flows (supports `-- --quick`, `--desktop`, `--mobile`)                            |
|                  | `npm run lighthouse:flows:quick` | Runs quick desktop user-flow verification                                                              |
| **Security**     | `npm run security:all`           | Executes full local security scan suite (Trivy, OSV, Gitleaks, Zizmor, SBOM, etc.)                     |
|                  | `npm run security:audit`         | Audits dependencies for critical vulnerabilities (`npm audit`)                                         |
|                  | `npm run security:codeql`        | Runs local CodeQL database creation and static security analysis                                       |
|                  | `npm run security:dast`          | Runs local OWASP ZAP baseline DAST scan via Docker                                                     |
|                  | `npm run security:gitleaks`      | Scans git history and workspace for secrets with Gitleaks                                              |
|                  | `npm run security:licenses`      | Validates production dependency licenses against approved open-source list                             |
|                  | `npm run security:osv`           | Identifies open-source vulnerabilities via Google OSV-Scanner                                          |
|                  | `npm run security:sbom`          | Generates a CycloneDX Software Bill of Materials (`cyclonedx.sbom.json`)                               |
|                  | `npm run security:secrets`       | Scans git staged changes for accidentally committed credentials & keys                                 |
|                  | `npm run security:socket`        | Scans dependencies for supply-chain risks via Socket.dev CLI                                           |
|                  | `npm run security:trivy`         | Scans repository filesystem and dependencies for known CVEs via Aqua Trivy                             |
|                  | `npm run security:zizmor`        | Audits GitHub Actions workflows with Zizmor                                                            |
| **Pre-Flight**   | `npm run validate`               | Runs formatting, linting, typecheck, secret/dependency/license audits, build, coverage & Lighthouse CI |
| **Deployment**   | `npm run deploy`                 | Builds (`predeploy`) and deploys static bundle to GitHub Pages                                         |

---

## ⚡ Performance Benchmark (`npm run perf`)

`npm run perf` builds the app into a temporary directory, serves it with `vite preview` on a free port, and drives headless Google Chrome (GPU enabled; ANGLE/D3D11 on Windows) at a `1600×900` desktop viewport. Each run executes a **cold** first visit with a fresh browser profile followed by a **warm** returning visit reusing that profile (HTTP cache, IndexedDB, Cache Storage).

Per visit it records: time until `window.sceneManager` exists and `#loading-screen` is removed, boot long tasks, transferred bytes, steady-state average FPS, p50/p95/p99 frame time, and `renderer.info` draw calls, triangles, shader programs, and textures. Medians are printed and full data is saved to `perf-results/<timestamp>.json` (git-ignored).

```bash
npm run perf                                                         # 3 runs, 8 s steady state
npm run perf -- --runs 5 --seconds 10
npm run perf -- --compare perf-results/2026-01-01T12-00-00-000Z.json # print deltas vs previous run
npm run perf -- --url http://localhost:5173/solar-system-3d/         # benchmark a running server
```

| Flag                  | Default        | Description                                                                    |
| :-------------------- | :------------- | :----------------------------------------------------------------------------- |
| `--runs <n>`          | `3`            | Number of cold + warm iterations                                               |
| `--seconds <n>`       | `8`            | Steady-state measurement window per visit                                      |
| `--settle <n>`        | `3`            | Seconds to wait after load before measuring                                    |
| `--no-build`          |                | Serve the existing `dist/` instead of building                                 |
| `--url <url>`         |                | Benchmark an already running server (no build/serve)                           |
| `--compare <file>`    |                | Print deltas against a previous result JSON (`▲` marks >5% regressions)        |
| `--channel <name>`    | `chrome`       | Browser channel (`msedge`, `chrome-beta`, … or `bundled`). Env: `PERF_CHANNEL` |
| `--executable <path>` |                | Explicit browser binary. Env: `PERF_EXECUTABLE`                                |
| `--vsync`             | off            | Keep vsync frame-rate limit (default uncapped for throughput)                  |
| `--headed`            |                | Show the browser window                                                        |
| `--timeout <s>`       | `120`          | Max time to wait for the app to load                                           |
| `--out <dir>`         | `perf-results` | Output directory                                                               |

---

## 🛡️ Security & Quality Assurance Pipeline

This project employs a defense-in-depth security and performance pipeline enforced via GitHub Actions CI/CD:

- **SonarCloud**: Static analysis, quality gate enforcement, code coverage, duplication (CPD), and maintainability metrics.
- **CodeQL**: Semantic code analysis detecting security vulnerabilities, data leaks, and injection risks.
- **OWASP ZAP (DAST)**: Dynamic application security testing against the built web application and HTTP security headers.
- **Lighthouse CI**: Automated mobile, desktop, and interactive user-flow audits for performance, accessibility, best practices, and SEO.
- **Aqua Trivy**: Scans repository filesystem and dependencies for known CVEs.
- **Google OSV-Scanner**: Identifies open-source vulnerabilities via the Google OSV database.
- **Gitleaks**: Prevents hardcoded secrets, credentials, and API tokens from entering git history.
- **OpenSSF Scorecard**: Automated evaluation of supply-chain security and repository hygiene.
- **Socket.dev**: Detects malicious supply-chain package behavior and typosquatting.
- **Zizmor**: Static security audit and misconfiguration analyzer for GitHub Actions workflows.
- **CycloneDX & SPDX SBOM**: Automated generation of Software Bills of Materials for dependency transparency.
- **Husky, Lint-Staged & Commitlint**: Enforces pre-commit secret checks, zero-warning linting, Prettier formatting, Conventional Commits (`commit-msg`), and pre-push typechecking and dependency audits.

---

## 🌐 Supported Languages

| Language      | Code | Default Locale | Status   |
| :------------ | :--- | :------------- | :------- |
| 🇬🇧 English    | `en` | `en-US`        | Complete |
| 🇩🇪 German     | `de` | `de-DE`        | Complete |
| 🇧🇦 Bosnian    | `bs` | `bs-BA`        | Complete |
| 🇷🇸 Serbian    | `sr` | `sr-RS`        | Complete |
| 🇮🇩 Indonesian | `id` | `id-ID`        | Complete |
| 🇵🇱 Polish     | `pl` | `pl-PL`        | Complete |

---

## 🤝 Contributing & Security

- **Contributions**: Please read [CONTRIBUTING.md](./CONTRIBUTING.md) and our [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md) before submitting pull requests.
- **Security Vulnerabilities**: Please follow the responsible disclosure instructions in [.github/SECURITY.md](./.github/SECURITY.md) rather than opening a public issue.

---

## 📄 License

- **Personal & Non-Commercial Use**: Licensed under the **PolyForm Noncommercial License 1.0.0** — see [LICENSE](./LICENSE) for full details.
- **Commercial Use**: Any commercial use requires signing a separate written contract negotiated on a specific, case-by-case basis with the Owner — see [COMMERCIAL.md](./COMMERCIAL.md).
- **Attribution Notice**: Downstream redistributions must preserve the required plain-text attribution in [NOTICE](./NOTICE).
