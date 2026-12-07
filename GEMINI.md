# Coding Principles & Guidelines

Solar System 3D (`solar-system-3d`) is a **100% client-side, zero-backend** interactive 3D real-time Solar System simulation and deep space astronomical observatory built with **Three.js**, **TypeScript 6**, **Vite 8 (Rolldown)**, **Sass (SCSS)**, **Web Audio API**, **Web Speech API**, and **Vitest 4**.

---

## 1. DRY Principle (Don't Repeat Yourself)

**CRITICAL RULE:** Before writing ANY new code, verify whether similar functionality already exists in the codebase.

### Pre-Implementation Checklist

- [ ] **Search existing code** — Use grep/codebase search before writing new utilities, 3D builders, or UI helpers
- [ ] **Check shared UI & scene helpers** — Inspect `src/components/Modal/`, `src/components/Header/`, `src/components/Scene/`, and `src/utils/`
- [ ] **Check store & events** — Inspect `src/store/` (`preferences-manager.ts`, `event-bus.ts`) before introducing new persistent settings or cross-component communication
- [ ] **Check astronomical & UI datasets** — Inspect `src/data/` (`solar-system-data.ts`, `planets-data.ts`, `comets-data.ts`, `spacecraft-data.ts`, `constellation-data.ts`, `major-stars-data.ts`, `historical-events.ts`, `header-slots-data.ts`, `setting-options-data.ts`, `telemetry-details.ts`)
- [ ] **Check existing translation keys** — Search `src/i18n/types.ts` and `src/i18n/locales/en.ts` before adding duplicate keys

### Shared Code Locations

- `src/components/` — Feature UI components & 3D scene components (each in its own `PascalCase` folder)
- `src/config/` — App-level configuration constants and defaults
- `src/data/` — Static astronomical catalogs, spacecraft missions, space milestones, and setting metadata
- `src/store/` — Centralized persistent preferences (`PreferencesManager`) and typed event bus (`EventBus`)
- `src/types/` — Shared TypeScript interfaces and domain models
- `src/utils/` — Pure math/ephemeris helpers, audio, rendering pipelines, procedural texture generators, routing, and UI utilities
- `src/i18n/` — Lazy-loaded translations, locale metadata, and 404 page localizations
- `src/styles/` — Modular SCSS design tokens and component stylesheets

### Refactoring Triggers

Stop and extract a shared abstraction whenever you see:

1. Identical or near-identical logic in 2+ places
2. Duplicated Three.js geometry/material creation or disposal logic
3. Duplicated Keplerian math, date formatting, or DOM modal/control builders
4. Repeated CSS declarations that belong in `src/styles/_tokens.scss` or a shared stylesheet partial

---

## 2. Project Structure & Component Architecture

### Folder Organization

```text
index.html              # Observatory HTML shell (critical CSS & pre-paint boot injected by Vite)
404.html                # Standalone static 404 fallback page (pre-paint localization injected by Vite)
public/                 # Static assets served at base (/flags, /images, /textures, icons, sw.js, manifest.webmanifest)
scripts/                # Node CLI scripts (perf benchmark, texture baking, Lighthouse flows, security orchestration)
src/
├── components/         # Feature UI components + 3D Scene/ feature folders
├── config/             # App-level configuration constants
├── data/               # Astronomical datasets, milestones, header slots & settings metadata
├── i18n/               # Locales, lazy loader, locale metadata, 404 locales & types
├── store/              # PreferencesManager & typed EventBus
├── styles/             # Modular SCSS partials & design tokens (_loading.scss inlined into index.html)
├── test/               # Vitest global test setup (setup.ts)
├── types/              # Shared TypeScript interfaces and type aliases
├── utils/              # Pure utilities (astronomy, audio, rendering, routing, textures, ui/pre-paint-boot.ts)
├── main.ts             # Observatory entry point & render loop bootstrap
├── notFound.ts         # Standalone 404 page entry point
└── style.scss          # Global stylesheet manifest (excludes _loading.scss, which Vite inlines pre-paint)
```

### Separation of Markup, Scene Logic & Styles (No Inline Styles)

**CRITICAL RULE:** Keep logic, markup, and styling cleanly separated. Put all static styling in `src/styles/*.scss` using design tokens from `src/styles/_tokens.scss`—never embed static inline `style="..."` markup strings in TypeScript templates. Use DOM style properties only for dynamic runtime coordinates, transforms, or progress widths. Keep `index.html` lean: `vite.config.ts` (`prePaintBootPlugin`) compiles and inlines `src/styles/_loading.scss` (`#critical-loading-css`) and `src/utils/ui/pre-paint-boot.ts` automatically—never duplicate loading CSS or boot JS manually into `index.html` or re-import `_loading.scss` in `src/style.scss`.

### File Size & Extraction Limits

Keep files small and focused on a single responsibility. ESLint enforces hard ceilings in `eslint.config.js`:

- **Components & Scene Modules** (`src/components/**/*.ts`): Target `< 300` lines, hard max **`500` lines** (`max-lines-per-function: 420`)
- **Config, Store & Utils** (`src/{config,store,utils}/**/*.ts`): Target `< 200` lines, hard max **`400` lines** (`max-lines-per-function: 350`)
- **Scripts** (`scripts/**/*.{js,mjs}`): Hard max **`400` lines** (`max-lines-per-function: 80`, `complexity: 15`)

Extract sub-modules, builders, or pure helper files early—do not wait until a file hits the ESLint ceiling.

### Naming Conventions

| Artifact              | Convention                            | Example                                       |
| --------------------- | ------------------------------------- | --------------------------------------------- |
| Component dirs/files  | `PascalCase`                          | `Scene/CelestialBody/CelestialBody.ts`        |
| Utility / data files  | `kebab-case`                          | `math-utils.ts`, `solar-system-data.ts`       |
| Store / config files  | `kebab-case`                          | `preferences-manager.ts`, `app-config.ts`     |
| Functions & variables | `camelCase`                           | `computeKeplerianState`, `selectedBody`       |
| Constants             | `SCREAMING_SNAKE_CASE`                | `J2000_OBLIQUITY_DEG`, `SECURITY_HEADERS`     |
| Booleans              | Prefixed `is`, `has`, `can`, `should` | `isPlaying`, `hasAtmosphere`, `shouldPrewarm` |

---

## 3. State, Rendering & Performance (Client-Side WebGL2)

### Zero-Backend Local-First Architecture

- **Zero Backend:** Solar System 3D runs entirely in the browser with no backend server, telemetry, or remote API dependencies. All ephemerides, orbital mechanics, procedural textures, and audio run locally.
- **Centralized Preferences & Events:** Read and mutate persistent user preferences exclusively through `PreferencesManager` (`src/store/preferences-manager.ts`) and dispatch cross-module events through the typed `EventBus` (`src/store/event-bus.ts`)—never scatter raw `localStorage` reads/writes across UI or scene modules (only pre-paint boot helpers read `localStorage` before modules initialize).

### WebGL2 & Rendering Performance

- Always dispose Three.js `BufferGeometry`, `Material`, `Texture`, `WebGLRenderTarget`, `EffectComposer`, and `PMREMGenerator` instances in `dispose()` methods.
- Pause `requestAnimationFrame` when `document.hidden` is true and flush `clock.getDelta()` on resume to prevent orbital time jumps.
- Reuse scratch `THREE.Vector3`, `THREE.Quaternion`, and `THREE.Matrix4` objects inside hot per-frame `update()` loops to avoid GC pauses.
- Batch line geometry via `LineBatcher` and lazily construct heavy procedural spacecraft/planet meshes on demand.
- Remove DOM event listeners, timers, `ResizeObserver`, and `beforeunload` / HMR listeners cleanly on disposal.

---

## 4. TypeScript, Code Quality & Formatting

### Strict TypeScript (`tsconfig.json`)

- `strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true`, `noImplicitReturns: true`, `noImplicitOverride: true`, `noFallthroughCasesInSwitch: true`, `noUncheckedSideEffectImports: true`, `allowUnreachableCode: false`, `allowUnusedLabels: false`.
- `verbatimModuleSyntax: true` — Always use `import type { ... }` for type-only imports.
- `erasableSyntaxOnly: true` — Do **not** use TypeScript `enum`, runtime `namespace`, or constructor parameter properties; use union literal types or `as const` objects instead.
- Project references split browser app code (`tsconfig.app.json`: `target: ES2022`, DOM libs, `@/*` → `./src/*` via Vite `resolve.tsconfigPaths: true`) from Node config (`tsconfig.node.json`: `lib: ES2024`, `vite.config.ts`)—never statically import DOM modules into `vite.config.ts`.

### Mandatory ESLint & Quality Rules (`eslint.config.js`)

- **No `any` (`@typescript-eslint/no-explicit-any`):** Use concrete interfaces, generics, or `unknown` with type guards.
- **Curly braces always (`curly: ['error', 'all']`):** Every `if`, `else`, `for`, and `while` block MUST use `{ ... }`, even for a single line.
- **Strict equality (`eqeqeq`):** Always use `===` / `!==` (`== null` check is permitted).
- **Bounded complexity:** Max nesting depth `4` (`max-depth`), max function parameters `6` (`max-params` — group into an options object when > 3–4). Prefer early-return guard clauses and focused helpers.
- **No `console.log` in `src/`:** `no-console` permits only `console.warn`, `console.error`, and `console.debug` in application code.
- **No dead code:** Delete commented-out code and unused exports; extract magic numbers into named constants.

### Prettier Formatting (`.prettierrc`)

All files use Prettier (`npm run format`): **`semi: false`**, **`singleQuote: true`**, **`trailingComma: 'all'`**, **`printWidth: 100`**, **`tabWidth: 2`**, **`endOfLine: 'lf'`**.

### Import Sorting (`eslint-plugin-simple-import-sort`)

Imports are auto-sorted into **4 blank-line-separated groups** (`npm run lint:fix`):

```ts
// 1. Node built-ins and third-party packages
import * as THREE from 'three'

// 2. @/ aliased internal imports (when used)
import type { CelestialBodyData } from '@/types'

// 3. Relative internal imports
import { computeKeplerianState } from '../../utils/astronomy/math-utils'

// 4. Stylesheets
import './style.scss'
```

---

## 5. Error Handling, Security & Licensing

### Error Handling

- Never let async initialization, WebGL2 context acquisition, texture caching, AudioContext, or storage operations fail silently (`try / catch / finally`).
- Log technical context with `console.error` / `console.warn` and render localized fallback feedback when hardware WebGL2 is unavailable.

### Security & Data Integrity

- **Untrusted Inputs:** Validate `localStorage` preference payloads, URL query parameters/routes, and cached IndexedDB entries before applying them to runtime state.
- **XSS Prevention:** Never inject unescaped user-controlled strings into `innerHTML`—prefer `textContent` or safe DOM construction for dynamic values (such as paths or search queries).
- **Secrets & Environment Variables:** Never store secrets or tokens in the repo (`npm run security:secrets` and `npm run security:gitleaks` must pass).

### Licensing & Author Privacy

- Licensed under **PolyForm Noncommercial License 1.0.0** (`PolyForm-Noncommercial-1.0.0` in `LICENSE`, attribution in `NOTICE`, commercial terms in `COMMERCIAL.md`).
- **Author Privacy Rule:** Never insert a personal author name into source files, documentation, or package metadata—always use `Owner` or `Repository Owner`.
- **User-Facing Branding Rule:** Display `Solar System` (never `Solar System 3D`) in UI branding, `index.html` `<title>`/`<h1>`, and `public/manifest.webmanifest` (enforced by `UIManager.test.ts`).

---

## 6. Accessibility (A11y) & Lighthouse Gates (100% Rule)

**CRITICAL:** CI and local Lighthouse budgets (`lighthouserc.json` & `scripts/lighthouse-flow.mjs`) enforce **`100` (`1.0`)** on **Accessibility**, **Best Practices**, and **SEO**, **`CLS <= 0.1`**, and **zero console errors (`errors-in-console: 0`, pessimistic across all runs)**—with `Performance >= 0.8` (`>= 0.5` in user flows) across mobile, desktop, and user flows.

- **WCAG AA Color Contrast:** Every text/background pair in `src/styles/` must meet WCAG AA (`>= 4.5:1` normal text, `>= 3:1` large text & UI components).
- **WCAG 2.5.3 Label in Name:** Never attach an `aria-label` that overrides or omits a control's visible text. Omit `aria-label` when visible text is already descriptive, or ensure `aria-label` contains the exact visible text string.
- **Sequential Heading Order:** Follow strict `<h1>` → `<h2>` → `<h3>` hierarchy without skipping levels.
- **Accessible Controls:** Icon-only buttons MUST have localized `aria-label` (and `title`); images MUST have `alt` (`alt=""` if decorative); inputs MUST have `<label>` or `aria-label`; all interactive elements MUST be keyboard operable (`<button type="button">`).

---

## 7. Internationalization (i18n)

### Usage & Rules

Solar System 3D uses a lazy-loaded i18n system via `i18n` (`src/i18n/index.ts`) supporting 6 locales (`en`, `id`, `pl`, `bs`, `sr`, `de`):

```ts
import { i18n } from '@/i18n'

const label = i18n.t('shortcuts.resetView')
```

- **Zero hardcoded UI strings:** Every user-facing label, `aria-label`, `title`, placeholder, and tooltip must come from `i18n.t(...)`.
- **Typed key parity:** Maintain complete schema parity across all locales via `TranslationSchema` in `src/i18n/types.ts`.
- **German compound words:** Always write complete compound words rather than truncated hyphenations.

### Adding a New Language Checklist

1. **Declare Locale:** Add the locale code to `export type SupportedLanguage` in `src/i18n/types.ts`.
2. **Translations:** Create `src/i18n/locales/<locale>.ts` implementing `TranslationSchema`.
3. **Loader & Metadata:** Register the dynamic loader in `src/i18n/locale-loader.ts` and metadata/flag mapping in `src/i18n/locale-meta.ts`.
4. **404 Locales:** Add translations & flag metadata in `src/i18n/not-found-locales.ts` and the pre-paint dictionary in `src/utils/ui/not-found-pre-paint.ts` (automatically compiled, minified, and inlined into `404.html` by Vite).
5. **Pre-Paint Boot Localization:** Add the locale detection and boot dictionary in `src/utils/ui/pre-paint-boot.ts` (automatically compiled, minified, and inlined into `index.html` by Vite) and add the locale to `ALL_LOCALES` in `src/utils/ui/pre-paint-boot.test.ts`.
6. **Verify Parity:** Run `npm run test:run` (`src/i18n/i18n.test.ts`, `src/utils/ui/pre-paint-boot.test.ts`, and `src/utils/ui/not-found-pre-paint.test.ts` verify full translation & flag parity across all locales).

---

## 8. Testing, Validation & Commits

### Testing (`Vitest 4` + jsdom + Testing Library DOM)

- Co-locate unit and component tests alongside source files (`*.test.ts`, `*.spec.js`).
- `vite.config.ts` runs two Vitest projects (`pool: 'threads'`): `app` (`jsdom` for `src/**/*.{test,spec}.{ts,tsx}`) and `scripts` (`node` for `scripts/**/*.{test,spec}.{js,mjs}`).
- Test astronomical ephemeris accuracy, UI behavior, keyboard accessibility, locale switching, preferences persistence, and disposal lifecycle.
- Maintain V8 coverage thresholds enforced in `vite.config.ts`: **`lines >= 80%`**, **`statements >= 80%`**, **`functions >= 80%`**, **`branches >= 70%`**.

### Quality Gate Commands

- `npm run format:check` / `npm run format` — Prettier check / write
- `npm run lint` — ESLint with `--max-warnings 0`
- `npm run typecheck` — TypeScript project-references check (`tsc -b --noEmit`)
- `npm run test:run` / `npm run test:coverage` — Vitest test suite & V8 coverage
- `npm run lighthouse` / `npm run lighthouse:flows:quick` — Mobile, desktop & user-flow Lighthouse audits
- `npm run perf` — Real-GPU startup and steady-state WebGL FPS benchmark
- `npm run validate` — Full gate (format, lint, typecheck, secrets, gitleaks, audit, licenses, build, coverage, Lighthouse)

### Conventional Commits & Git Hooks (`commitlint.config.js` + Husky)

- **Commit messages** (`commit-msg` hook, header max `120` chars): validated by Commitlint (`feat:`, `fix:`, `refactor:`, `perf:`, `test:`, `docs:`, `chore:`, `ci:`, `build:`, `style:`, `revert:`).
- **Pre-commit** (`pre-commit` hook): runs `npm run security:secrets` and `lint-staged` (ESLint + Prettier on staged files).
- **Pre-push** (`pre-push` hook): runs `npm run typecheck` and `npm run security:audit`.

```text
feat(scene): add Saturn ring shadow projection
```
