import '../styles/_not-found.scss';
import type { SupportedLanguage } from '../i18n/types';
import {
    NOT_FOUND_LOCALES,
    NOT_FOUND_TRANSLATIONS,
    detectNotFoundLanguage,
    getNotFoundLocaleMeta,
    isSupportedNotFoundLanguage,
    persistNotFoundLanguage
} from '../i18n/notFoundLocales';
import { isKnownAppRoute, normalizeBaseUrl } from '../utils/routeUtils';

export { isKnownAppRoute, normalizeBaseUrl };

export interface NotFoundPageOptions {
    container?: HTMLElement;
    baseUrl?: string;
    requestedPath?: string;
    initialLanguage?: SupportedLanguage;
    onNavigateHome?: (url: string) => void;
    onNavigateBack?: () => void;
}

interface StarParticle {
    x: number;
    y: number;
    radius: number;
    baseAlpha: number;
    twinkleSpeed: number;
    phase: number;
    depth: number;
    color: string;
}

const STAR_COLORS = [
    '248, 250, 252',
    '248, 250, 252',
    '125, 211, 252',
    '129, 140, 248',
    '251, 191, 36'
];

export class NotFoundPage {
    private root: HTMLElement;
    private ownsRoot: boolean = false;
    private baseUrl: string;
    private requestedPath: string;
    private currentLang: SupportedLanguage;
    private onNavigateHome?: (url: string) => void;
    private onNavigateBack?: () => void;

    private canvas: HTMLCanvasElement | null = null;
    private ctx: CanvasRenderingContext2D | null = null;
    private stars: StarParticle[] = [];
    private rafId: number | null = null;
    private pointerX: number = 0;
    private pointerY: number = 0;
    private targetPointerX: number = 0;
    private targetPointerY: number = 0;
    private reducedMotion: boolean = false;
    private isDisposed: boolean = false;
    private isLangMenuOpen: boolean = false;

    private langContainer: HTMLElement | null = null;
    private langButton: HTMLButtonElement | null = null;
    private langDropdown: HTMLElement | null = null;
    private homeLink: HTMLAnchorElement | null = null;
    private backButton: HTMLButtonElement | null = null;

    private cleanupFns: Array<() => void> = [];

    constructor(options: NotFoundPageOptions = {}) {
        const defaultBase =
            typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL
                ? import.meta.env.BASE_URL
                : '/';

        this.baseUrl = normalizeBaseUrl(options.baseUrl ?? defaultBase);
        this.requestedPath =
            options.requestedPath ??
            (typeof window !== 'undefined'
                ? `${window.location.pathname}${window.location.search}${window.location.hash}`
                : '/');
        this.currentLang = options.initialLanguage ?? detectNotFoundLanguage();
        this.onNavigateHome = options.onNavigateHome;
        this.onNavigateBack = options.onNavigateBack;

        this.reducedMotion =
            typeof window !== 'undefined' &&
            typeof window.matchMedia === 'function' &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        const existingRoot = options.container
            ? options.container.querySelector<HTMLElement>('#not-found-page')
            : document.getElementById('not-found-page');

        if (existingRoot) {
            this.root = existingRoot;
            this.ownsRoot = false;
        } else {
            this.root = this.createMarkup();
            this.ownsRoot = true;
            const targetParent = options.container ?? document.body;
            targetParent.appendChild(this.root);
        }

        this.bindElements();
        this.renderLanguageMenu();
        this.applyRequestedPath();
        this.applyHomeHref();
        this.applyTranslations(this.currentLang);
        this.bindEvents();
        this.initStarfield();
    }

    public getElement(): HTMLElement {
        return this.root;
    }

    public getLanguage(): SupportedLanguage {
        return this.currentLang;
    }

    public setLanguage(lang: SupportedLanguage | string): void {
        const resolved: SupportedLanguage = isSupportedNotFoundLanguage(lang) ? lang : 'en';
        this.currentLang = resolved;
        persistNotFoundLanguage(resolved);
        this.applyTranslations(resolved);
        this.updateLanguageSwitcherUI();
        this.setLangMenuOpen(false);
    }

    public dispose(): void {
        if (this.isDisposed) return;
        this.isDisposed = true;

        if (this.rafId !== null) {
            cancelAnimationFrame(this.rafId);
            this.rafId = null;
        }

        while (this.cleanupFns.length > 0) {
            const fn = this.cleanupFns.pop();
            fn?.();
        }

        if (this.ownsRoot && this.root.parentNode) {
            this.root.parentNode.removeChild(this.root);
        }
    }

    private bindElements(): void {
        this.canvas = this.root.querySelector<HTMLCanvasElement>('.nf-starfield');
        this.langContainer = this.root.querySelector<HTMLElement>('.nf-lang-switcher');
        this.langButton = this.root.querySelector<HTMLButtonElement>('[data-nf-lang-btn]');
        this.langDropdown = this.root.querySelector<HTMLElement>('[data-nf-lang-menu]');
        this.homeLink = this.root.querySelector<HTMLAnchorElement>('[data-nf-home]');
        this.backButton = this.root.querySelector<HTMLButtonElement>('[data-nf-back]');
    }

    private applyRequestedPath(): void {
        const pathEl = this.root.querySelector<HTMLElement>('[data-nf-path]');
        if (pathEl) {
            const safePath = this.requestedPath || '/';
            pathEl.textContent = safePath;
            pathEl.title = safePath;
        }
    }

    private applyHomeHref(): void {
        if (this.homeLink) {
            this.homeLink.setAttribute('href', this.baseUrl);
        }
        const brandLink = this.root.querySelector<HTMLAnchorElement>('[data-nf-brand-link]');
        if (brandLink) {
            brandLink.setAttribute('href', this.baseUrl);
        }
    }

    private applyTranslations(lang: SupportedLanguage): void {
        const t = NOT_FOUND_TRANSLATIONS[lang] ?? NOT_FOUND_TRANSLATIONS.en;

        if (typeof document !== 'undefined') {
            document.documentElement.lang = lang;
            document.title = t.pageTitle;
        }

        const setText = (selector: string, value: string) => {
            const el = this.root.querySelector<HTMLElement>(selector);
            if (el) el.textContent = value;
        };

        setText('[data-nf-i18n="observatoryName"]', t.observatoryName);
        setText('[data-nf-i18n="observatorySubtitle"]', t.observatorySubtitle);
        setText('[data-nf-i18n="badge"]', t.badge);
        setText('[data-nf-i18n="eyebrow"]', t.eyebrow);
        setText('[data-nf-i18n="heading"]', t.heading);
        setText('[data-nf-i18n="description"]', t.description);
        setText('[data-nf-i18n="sectorLabel"]', t.sectorLabel);
        setText('[data-nf-i18n="statusLabel"]', t.statusLabel);
        setText('[data-nf-i18n="statusValue"]', t.statusValue);
        setText('[data-nf-i18n="beaconLabel"]', t.beaconLabel);
        setText('[data-nf-i18n="beaconValue"]', t.beaconValue);
        setText('[data-nf-i18n="returnHome"]', t.returnHome);
        setText('[data-nf-i18n="goBack"]', t.goBack);

        const orrery = this.root.querySelector<HTMLElement>('.nf-orrery');
        if (orrery) {
            orrery.setAttribute('aria-label', t.orreryAriaLabel);
        }

        if (this.langButton) {
            this.langButton.title = t.languageToggle;
            this.langButton.setAttribute('aria-label', t.languageToggle);
        }

        this.updateLanguageSwitcherUI();
    }

    private renderLanguageMenu(): void {
        if (!this.langDropdown) return;
        this.langDropdown.innerHTML = '';

        for (const loc of NOT_FOUND_LOCALES) {
            const item = document.createElement('button');
            item.type = 'button';
            item.className = 'nf-lang-item';
            item.setAttribute('role', 'option');
            item.dataset.lang = loc.code;

            const flagWrap = document.createElement('span');
            flagWrap.className = 'nf-lang-flag';
            flagWrap.setAttribute('aria-hidden', 'true');

            const flagImg = document.createElement('img');
            flagImg.className = 'nf-lang-flag-img';
            flagImg.src = `${this.baseUrl}flags/${loc.flagFile}`;
            flagImg.alt = '';
            flagImg.width = 22;
            flagImg.height = 15;
            flagImg.loading = 'lazy';
            flagImg.addEventListener('error', () => {
                flagWrap.textContent = loc.flag;
            });
            flagWrap.appendChild(flagImg);

            const label = document.createElement('span');
            label.className = 'nf-lang-label';
            label.textContent = loc.nativeName;

            item.appendChild(flagWrap);
            item.appendChild(label);

            item.addEventListener('click', (e) => {
                e.stopPropagation();
                this.setLanguage(loc.code);
            });

            this.langDropdown.appendChild(item);
        }

        this.updateLanguageSwitcherUI();
    }

    private updateLanguageSwitcherUI(): void {
        const meta = getNotFoundLocaleMeta(this.currentLang);

        if (this.langButton) {
            const flagContainer = this.langButton.querySelector<HTMLElement>('.nf-lang-flag-current');
            const codeEl = this.langButton.querySelector<HTMLElement>('.nf-lang-code');

            if (flagContainer) {
                const expectedSrc = `${this.baseUrl}flags/${meta.flagFile}`;
                const existingImg = flagContainer.querySelector<HTMLImageElement>('img.nf-lang-btn-flag');
                if (!existingImg || existingImg.getAttribute('src') !== expectedSrc) {
                    flagContainer.innerHTML = '';
                    const img = document.createElement('img');
                    img.className = 'nf-lang-btn-flag';
                    img.src = expectedSrc;
                    img.alt = '';
                    img.width = 18;
                    img.height = 12;
                    img.addEventListener('error', () => {
                        flagContainer.textContent = meta.flag;
                    });
                    flagContainer.appendChild(img);
                }
            }

            if (codeEl) {
                codeEl.textContent = meta.code;
            }
        }

        if (this.langDropdown) {
            const items = this.langDropdown.querySelectorAll<HTMLButtonElement>('.nf-lang-item');
            items.forEach((btn) => {
                const isActive = btn.dataset.lang === this.currentLang;
                btn.classList.toggle('is-active', isActive);
                btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
            });
        }
    }

    private setLangMenuOpen(open: boolean): void {
        this.isLangMenuOpen = open;
        if (this.langContainer) {
            this.langContainer.classList.toggle('is-open', open);
        }
        if (this.langButton) {
            this.langButton.setAttribute('aria-expanded', open ? 'true' : 'false');
        }
        if (this.langDropdown) {
            this.langDropdown.hidden = !open;
        }
    }

    private bindEvents(): void {
        if (this.langButton) {
            const onToggleLang = (e: MouseEvent) => {
                e.stopPropagation();
                this.setLangMenuOpen(!this.isLangMenuOpen);
            };
            this.langButton.addEventListener('click', onToggleLang);
            this.cleanupFns.push(() => this.langButton?.removeEventListener('click', onToggleLang));
        }

        const onDocumentClick = (e: MouseEvent) => {
            if (!this.isLangMenuOpen) return;
            const target = e.target as Node | null;
            if (this.langContainer && target && !this.langContainer.contains(target)) {
                this.setLangMenuOpen(false);
            }
        };
        document.addEventListener('click', onDocumentClick);
        this.cleanupFns.push(() => document.removeEventListener('click', onDocumentClick));

        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && this.isLangMenuOpen) {
                this.setLangMenuOpen(false);
                this.langButton?.focus();
            }
        };
        document.addEventListener('keydown', onKeyDown);
        this.cleanupFns.push(() => document.removeEventListener('keydown', onKeyDown));

        if (this.homeLink && this.onNavigateHome) {
            const onHomeClick = (e: MouseEvent) => {
                e.preventDefault();
                this.onNavigateHome?.(this.baseUrl);
            };
            this.homeLink.addEventListener('click', onHomeClick);
            this.cleanupFns.push(() => this.homeLink?.removeEventListener('click', onHomeClick));
        }

        if (this.backButton) {
            const onBackClick = () => {
                if (this.onNavigateBack) {
                    this.onNavigateBack();
                    return;
                }
                if (typeof window !== 'undefined' && window.history.length > 1) {
                    window.history.back();
                } else if (typeof window !== 'undefined') {
                    window.location.assign(this.baseUrl);
                }
            };
            this.backButton.addEventListener('click', onBackClick);
            this.cleanupFns.push(() => this.backButton?.removeEventListener('click', onBackClick));
        }
    }

    private initStarfield(): void {
        if (!this.canvas || typeof window === 'undefined') return;

        let ctx: CanvasRenderingContext2D | null = null;
        try {
            ctx = this.canvas.getContext('2d');
        } catch {
            return;
        }
        if (!ctx) return;
        this.ctx = ctx;

        const seedStars = (width: number, height: number) => {
            const count = Math.min(130, Math.max(55, Math.round((width * height) / 11000)));
            const stars: StarParticle[] = [];
            // Deterministic LCG so SSR/tests and initial layout look balanced without clumping
            let seed = 4042026;
            const nextRand = () => {
                seed = (seed * 1664525 + 1013904223) >>> 0;
                return seed / 4294967296;
            };
            for (let i = 0; i < count; i++) {
                stars.push({
                    x: nextRand() * width,
                    y: nextRand() * height,
                    radius: 0.6 + nextRand() * 1.5,
                    baseAlpha: 0.25 + nextRand() * 0.65,
                    twinkleSpeed: 0.0008 + nextRand() * 0.0022,
                    phase: nextRand() * Math.PI * 2,
                    depth: 0.2 + nextRand() * 0.8,
                    color: STAR_COLORS[Math.floor(nextRand() * STAR_COLORS.length)]
                });
            }
            this.stars = stars;
        };

        const resize = () => {
            if (!this.canvas || !this.ctx) return;
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            const width = window.innerWidth || 1280;
            const height = window.innerHeight || 800;
            this.canvas.width = Math.floor(width * dpr);
            this.canvas.height = Math.floor(height * dpr);
            this.canvas.style.width = `${width}px`;
            this.canvas.style.height = `${height}px`;
            this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            seedStars(width, height);
            if (this.reducedMotion) {
                this.drawStarfield(0);
            }
        };

        resize();
        window.addEventListener('resize', resize, { passive: true });
        this.cleanupFns.push(() => window.removeEventListener('resize', resize));

        if (this.reducedMotion) {
            return;
        }

        const onPointerMove = (e: PointerEvent) => {
            const w = window.innerWidth || 1;
            const h = window.innerHeight || 1;
            this.targetPointerX = (e.clientX / w - 0.5) * 18;
            this.targetPointerY = (e.clientY / h - 0.5) * 18;
        };
        window.addEventListener('pointermove', onPointerMove, { passive: true });
        this.cleanupFns.push(() => window.removeEventListener('pointermove', onPointerMove));

        const tick = (now: number) => {
            if (this.isDisposed || document.hidden) {
                this.rafId = null;
                return;
            }
            this.pointerX += (this.targetPointerX - this.pointerX) * 0.06;
            this.pointerY += (this.targetPointerY - this.pointerY) * 0.06;
            this.drawStarfield(now);
            this.rafId = requestAnimationFrame(tick);
        };

        const onVisibilityChange = () => {
            if (document.hidden) {
                if (this.rafId !== null) {
                    cancelAnimationFrame(this.rafId);
                    this.rafId = null;
                }
            } else if (!this.isDisposed && this.rafId === null) {
                this.rafId = requestAnimationFrame(tick);
            }
        };
        document.addEventListener('visibilitychange', onVisibilityChange);
        this.cleanupFns.push(() => document.removeEventListener('visibilitychange', onVisibilityChange));

        this.rafId = requestAnimationFrame(tick);
    }

    private drawStarfield(timeMs: number): void {
        if (!this.canvas || !this.ctx) return;
        const width = window.innerWidth || 1280;
        const height = window.innerHeight || 800;

        this.ctx.clearRect(0, 0, width, height);

        for (const star of this.stars) {
            const twinkle = 0.65 + 0.35 * Math.sin(timeMs * star.twinkleSpeed + star.phase);
            const alpha = Math.max(0.08, Math.min(1, star.baseAlpha * twinkle));
            const sx = (star.x - this.pointerX * star.depth + width) % width;
            const sy = (star.y - this.pointerY * star.depth + height) % height;

            this.ctx.beginPath();
            this.ctx.arc(sx, sy, star.radius, 0, Math.PI * 2);
            this.ctx.fillStyle = `rgba(${star.color}, ${alpha.toFixed(3)})`;
            this.ctx.fill();
        }
    }

    private createMarkup(): HTMLElement {
        const wrapper = document.createElement('div');
        wrapper.id = 'not-found-page';
        wrapper.className = 'not-found-page';
        wrapper.innerHTML = `
            <canvas class="nf-starfield" aria-hidden="true"></canvas>
            <div class="nf-nebula-layer" aria-hidden="true"></div>

            <header class="nf-topbar">
                <a class="nf-brand" data-nf-brand-link href="${this.baseUrl}">
                    <span class="nf-brand-orb" aria-hidden="true"></span>
                    <span class="nf-brand-copy">
                        <span class="nf-brand-title" data-nf-i18n="observatoryName">Solar System</span>
                        <span class="nf-brand-subtitle" data-nf-i18n="observatorySubtitle">Deep Space Astronomical Observatory</span>
                    </span>
                </a>

                <div class="nf-lang-switcher">
                    <button
                        type="button"
                        class="nf-lang-btn"
                        data-nf-lang-btn
                        aria-haspopup="listbox"
                        aria-expanded="false"
                        aria-label="Change Language"
                    >
                        <span class="nf-lang-flag-current" aria-hidden="true"></span>
                        <span class="nf-lang-code">en</span>
                        <svg class="nf-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <path d="M6 9l6 6 6-6"></path>
                        </svg>
                    </button>
                    <div class="nf-lang-menu" data-nf-lang-menu role="listbox" hidden></div>
                </div>
            </header>

            <main class="nf-main">
                <section class="nf-card" aria-labelledby="nf-heading">
                    <div class="nf-status-badge" role="status">
                        <span class="nf-status-dot" aria-hidden="true"></span>
                        <span data-nf-i18n="badge">Error 404 • Signal Lost</span>
                    </div>

                    <div class="nf-hero">
                        <div class="nf-orrery" role="img" aria-label="Orbital anomaly telemetry diagram showing an uncharted trajectory">
                            <div class="nf-radar-pulse" aria-hidden="true"></div>
                            <div class="nf-beacon-core" aria-hidden="true"></div>
                            <div class="nf-orbit-system" aria-hidden="true">
                                <div class="nf-orbit-ring nf-ring-inner">
                                    <div class="nf-orbit-body"></div>
                                </div>
                                <div class="nf-orbit-ring nf-ring-middle">
                                    <div class="nf-orbit-body"></div>
                                </div>
                                <div class="nf-orbit-ring nf-ring-anomaly">
                                    <div class="nf-orbit-body nf-body-lost"></div>
                                </div>
                            </div>
                        </div>

                        <div class="nf-code-display" aria-hidden="true">
                            <span class="nf-code-digit">4</span>
                            <span class="nf-code-zero">0</span>
                            <span class="nf-code-digit">4</span>
                        </div>
                    </div>

                    <p class="nf-eyebrow" data-nf-i18n="eyebrow">Deep Space Telemetry Fault</p>
                    <h1 id="nf-heading" class="nf-heading" data-nf-i18n="heading">Uncharted Coordinates</h1>
                    <p class="nf-description" data-nf-i18n="description">
                        The trajectory you requested drifts beyond our charted ephemerides. Re-lock onto the Solar System Observatory to resume orbital navigation.
                    </p>

                    <div class="nf-telemetry-panel">
                        <div class="nf-sector-row">
                            <span class="nf-chip-label" data-nf-i18n="sectorLabel">Requested Sector</span>
                            <code class="nf-sector-path" data-nf-path>/</code>
                        </div>
                        <div class="nf-telemetry-grid">
                            <div class="nf-stat-chip">
                                <span class="nf-chip-label" data-nf-i18n="statusLabel">Ephemeris Status</span>
                                <span class="nf-chip-value nf-value-anomaly" data-nf-i18n="statusValue">404 • Off-Chart</span>
                            </div>
                            <div class="nf-stat-chip">
                                <span class="nf-chip-label" data-nf-i18n="beaconLabel">Nearest Beacon</span>
                                <span class="nf-chip-value nf-value-beacon" data-nf-i18n="beaconValue">Sol System • Earth (1.00 AU)</span>
                            </div>
                        </div>
                    </div>

                    <nav class="nf-actions" aria-label="Recovery navigation">
                        <a class="nf-btn nf-btn-primary" data-nf-home href="${this.baseUrl}">
                            <svg class="nf-btn-icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                <circle cx="12" cy="12" r="9"></circle>
                                <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" fill="currentColor" fill-opacity="0.2"></polygon>
                            </svg>
                            <span data-nf-i18n="returnHome">Return to Observatory</span>
                        </a>
                        <button type="button" class="nf-btn nf-btn-secondary" data-nf-back>
                            <svg class="nf-btn-icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                <path d="M15 18l-6-6 6-6"></path>
                            </svg>
                            <span data-nf-i18n="goBack">Previous Vector</span>
                        </button>
                    </nav>
                </section>
            </main>
        `;
        return wrapper;
    }
}
