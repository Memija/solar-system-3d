# Contributing to Solar System 3D 🪐

Thank you for your interest in contributing to Solar System 3D! We welcome contributions from everyone and are excited to have you join our community.

---

## ⚖️ Commercial Use & "Safe Harbor" for Contributors

This project uses the **PolyForm Noncommercial License 1.0.0** (see [LICENSE](./LICENSE), [NOTICE](./NOTICE), and [COMMERCIAL.md](./COMMERCIAL.md)), which restricts commercial use unless a separate written contract is signed with the Owner. However, we want to make it as easy as possible for developers to contribute!

**Important**: The Owner explicitly authorizes developing feedback, bug fixes, changes, or additions solely for the purpose of contributing them back to this repository under a standardized public software license (such as MIT, Apache-2.0, or BSD-2-Clause) without requiring a commercial license.

This means you and your company can fix bugs and submit pull requests without triggering commercial licensing requirements for that contribution activity. We value your help in making this software better for everyone!

---

## 🚀 Getting Started

### Prerequisites

- **Node.js** `>= 22.13.0`
- **npm** `>= 10.0.0`

### Setup

1. **Fork the repository** on GitHub.
2. **Clone your fork** to your local machine:

   ```bash
   git clone https://github.com/YOUR_USERNAME/solar-system-3d.git
   cd solar-system-3d
   ```

3. **Install dependencies** (this also configures Husky Git hooks):

   ```bash
   npm install
   ```

4. **Run the development server** (served at `http://localhost:5173/solar-system-3d/`):

   ```bash
   npm run dev
   ```

5. **Create a branch** for your feature or bug fix:

   ```bash
   git checkout -b feat/your-feature-name
   ```

---

## 🛠️ Development Standards

For the complete engineering rulebook—including file-size ceilings, TypeScript 6 compiler flags, import sorting, and the checklist for adding a new language—see [GEMINI.md](./GEMINI.md).

### 🔒 100% Client-Side & Privacy-First

Solar System 3D runs entirely in the user's browser with zero backend servers, tracking scripts, or telemetry. All ephemerides, orbital mechanics, procedural textures, audio synthesis, and user preferences execute locally.

### 🧩 Modular Architecture (No Inline Styles)

Keep UI markup, 3D scene logic, pure utilities, and stylesheets cleanly separated:

- **Components** (`src/components/<Feature>/`): Feature-scoped modules under 500 lines consuming SCSS partials in `src/styles/`.
- **Pre-Paint Assets**: `src/styles/_loading.scss`, `src/utils/ui/pre-paint-boot.ts`, and `src/utils/ui/not-found-pre-paint.ts` are automatically compiled, minified, and inlined into `index.html` / `404.html` by `vite.config.ts`—do not duplicate them manually in HTML or re-import `_loading.scss` in `src/style.scss`.
- **Data** (`src/data/`): Static astronomical datasets, space milestones, header slot definitions, and setting descriptions.
- **Store** (`src/store/`): Centralized `PreferencesManager` and typed `EventBus` (never scatter raw `localStorage` access outside pre-paint boot).
- **Utils** (`src/utils/`): Pure math/astronomy, audio, rendering, procedural textures, routing, and UI helpers under 400 lines.
- **Types** (`src/types/`): Shared TypeScript interfaces and domain models.
- **User-Facing Branding**: Display `Solar System` (never `Solar System 3D`) in UI branding, `index.html` `<title>`/`<h1>`, and `public/manifest.webmanifest`.

### 🌍 Internationalization (i18n)

- **Zero hardcoded UI strings**: Every user-facing label, `aria-label`, `title`, placeholder, and tooltip must come from `i18n.t(...)`.
- **Locale parity**: Keep translation keys in `src/i18n/types.ts` synchronized across all supported locales (`en`, `de`, `bs`, `sr`, `id`, `pl`)—including `src/utils/ui/pre-paint-boot.ts` and `src/utils/ui/not-found-pre-paint.ts` when updating boot/404 copy or adding a language—and always write complete German compound words.

### ♿ Accessibility & Lighthouse (`100%` Gate)

- CI and local Lighthouse audits enforce **`100` (`1.0`)** on **Accessibility**, **Best Practices**, and **SEO**, **`CLS <= 0.1`**, and **zero console errors (`errors-in-console: 0`, pessimistic across all runs)**—with `Performance >= 80` (`>= 50` in user flows) across mobile, desktop, and user flows.
- Maintain WCAG AA color contrast, follow sequential heading hierarchy (`<h1>` → `<h2>` → `<h3>`), and never attach an `aria-label` that omits a button's visible text (WCAG 2.5.3).

---

## ✅ Checklist for Pull Requests

Automated **Husky Git hooks** run `npm run security:secrets` and `lint-staged` on `pre-commit`, validate Conventional Commits via Commitlint (max 120-character header) on `commit-msg`, and run `npm run typecheck` + `npm run security:audit` on `pre-push`.

Before opening a pull request, please verify:

- [ ] **Formatting**: `npm run format:check` passes (or run `npm run format`).
- [ ] **Linting**: `npm run lint` passes with zero warnings (`--max-warnings 0`).
- [ ] **Type Safety & Build**: `npm run typecheck` (`tsc -b --noEmit`) and `npm run build` pass cleanly with zero `any` types.
- [ ] **Unit Tests & Coverage**: `npm run test:run` (or `npm run test:coverage`) passes in Vitest, maintaining V8 thresholds (`lines/statements/functions >= 80%`, `branches >= 70%`) with co-located `*.test.ts` / `*.spec.js` tests for new features or bug fixes.
- [ ] **Lighthouse Audits**: `npm run lighthouse` and `npm run lighthouse:flows:quick` pass if your change touches UI, styles, HTML, or routing.
- [ ] **Full Gate (Recommended)**: Run `npm run validate` to execute all formatting, linting, typechecking, security, build, coverage, and Lighthouse checks in one command.
- [ ] **Conventional Commits**: Use descriptive Conventional Commit messages (`feat:`, `fix:`, `refactor:`, `perf:`, `test:`, `docs:`, `chore:`, `ci:`, `build:`, `style:`, `revert:` — max 120 characters, e.g., `feat(scene): add Saturn ring shadow projection`).

---

## 📬 Reporting Issues

If you have found a bug or have a suggestion, please open a **[GitHub Issue](https://github.com/Memija/solar-system-3d/issues/new/choose)** with:

- A clear description of the issue or proposal.
- Steps to reproduce the bug.
- Expected vs. actual behavior.
- Screenshots, GPU/browser/OS details, or console output if applicable.

**Note:** For reporting security vulnerabilities, please refer to our [Security Policy](./.github/SECURITY.md) rather than opening a public issue.

---

## ❤️ Recognition

All contributors will be recognized in our documentation!

By contributing to this project, you agree to abide by our [Code of Conduct](./CODE_OF_CONDUCT.md).
