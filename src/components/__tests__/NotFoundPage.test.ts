import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NotFoundPage, isKnownAppRoute, normalizeBaseUrl } from '../NotFoundPage';
import {
    NOT_FOUND_LOCALES,
    NOT_FOUND_TRANSLATIONS,
    detectNotFoundLanguage,
    persistNotFoundLanguage
} from '../../i18n/notFoundLocales';

describe('Route Utilities', () => {
    it('normalizes base URLs with leading and trailing slashes', () => {
        expect(normalizeBaseUrl('/solar-system-3d/')).toBe('/solar-system-3d/');
        expect(normalizeBaseUrl('/solar-system-3d')).toBe('/solar-system-3d/');
        expect(normalizeBaseUrl('solar-system-3d')).toBe('/solar-system-3d/');
        expect(normalizeBaseUrl('/')).toBe('/');
        expect(normalizeBaseUrl('')).toBe('/');
        expect(normalizeBaseUrl(undefined)).toBe('/');
    });

    it('accepts known app entry routes and rejects unknown paths', () => {
        const base = '/solar-system-3d/';
        expect(isKnownAppRoute('/solar-system-3d/', base)).toBe(true);
        expect(isKnownAppRoute('/solar-system-3d', base)).toBe(true);
        expect(isKnownAppRoute('/solar-system-3d/index.html', base)).toBe(true);
        expect(isKnownAppRoute('/', base)).toBe(true);
        expect(isKnownAppRoute('/index.html', base)).toBe(true);
        expect(isKnownAppRoute('/proxy/5173/solar-system-3d/', base)).toBe(true);
        expect(isKnownAppRoute('/dist/index.html', base)).toBe(true);

        expect(isKnownAppRoute('/solar-system-3d/404.html', base)).toBe(false);
        expect(isKnownAppRoute('/solar-system-3d/mars', base)).toBe(false);
        expect(isKnownAppRoute('/solar-system-3d/planets/nibiru/orbit', base)).toBe(false);
        expect(isKnownAppRoute('/solar-system-3d//double', base)).toBe(false);
        expect(isKnownAppRoute('/unknown-sector', '/')).toBe(false);
    });
});

describe('NotFound Locales', () => {
    beforeEach(() => {
        window.localStorage.clear();
    });

    afterEach(() => {
        vi.restoreAllMocks();
        window.localStorage.clear();
    });

    it('provides complete non-empty translations for all 6 supported languages', () => {
        expect(NOT_FOUND_LOCALES.map(l => l.code)).toEqual(['id', 'bs', 'de', 'en', 'pl', 'sr']);

        for (const loc of NOT_FOUND_LOCALES) {
            const bundle = NOT_FOUND_TRANSLATIONS[loc.code];
            expect(bundle).toBeDefined();
            for (const [key, val] of Object.entries(bundle)) {
                expect(val, `Empty translation for ${loc.code}.${key}`).toBeTruthy();
                expect(typeof val).toBe('string');
            }
        }
    });

    it('detects language from unified preferences, legacy key, or navigator.language', () => {
        window.localStorage.setItem('solar-system-3d', JSON.stringify({ language: 'de', showOrbits: true }));
        expect(detectNotFoundLanguage()).toBe('de');

        window.localStorage.clear();
        window.localStorage.setItem('solar_system_language', 'pl');
        expect(detectNotFoundLanguage()).toBe('pl');

        window.localStorage.clear();
        vi.spyOn(navigator, 'language', 'get').mockReturnValue('hr-HR');
        expect(detectNotFoundLanguage()).toBe('bs');

        vi.spyOn(navigator, 'language', 'get').mockReturnValue('sr-RS');
        expect(detectNotFoundLanguage()).toBe('sr');
    });

    it('persists language choice without overwriting existing Observatory preferences', () => {
        window.localStorage.setItem('solar-system-3d', JSON.stringify({ showOrbits: false, enableBloom: true }));
        persistNotFoundLanguage('bs');

        const saved = JSON.parse(window.localStorage.getItem('solar-system-3d') || '{}');
        expect(saved.language).toBe('bs');
        expect(saved.showOrbits).toBe(false);
        expect(saved.enableBloom).toBe(true);
    });
});

describe('NotFoundPage', () => {
    beforeEach(() => {
        window.localStorage.clear();
        document.body.innerHTML = '';
        document.documentElement.lang = 'en';
        document.title = 'Solar System';
    });

    afterEach(() => {
        vi.restoreAllMocks();
        document.body.innerHTML = '';
        window.localStorage.clear();
    });

    it('renders complete 404 markup when mounted dynamically and cleans up on dispose', () => {
        const page = new NotFoundPage({
            baseUrl: '/solar-system-3d/',
            requestedPath: '/solar-system-3d/planets/planet-nine',
            initialLanguage: 'en'
        });

        const root = page.getElement();
        expect(document.getElementById('not-found-page')).toBe(root);
        expect(root.querySelector('[data-nf-i18n="heading"]')?.textContent).toBe('Uncharted Coordinates');
        expect(root.querySelector('[data-nf-path]')?.textContent).toBe('/solar-system-3d/planets/planet-nine');

        const homeLink = root.querySelector<HTMLAnchorElement>('[data-nf-home]');
        expect(homeLink?.getAttribute('href')).toBe('/solar-system-3d/');

        const brandLink = root.querySelector<HTMLAnchorElement>('[data-nf-brand-link]');
        expect(brandLink?.getAttribute('href')).toBe('/solar-system-3d/');

        page.dispose();
        expect(document.getElementById('not-found-page')).toBeNull();
    });

    it('hydrates an existing #not-found-page element in place without removing it on dispose', () => {
        const host = document.createElement('div');
        host.id = 'not-found-page';
        host.className = 'not-found-page';
        host.innerHTML = `
            <a data-nf-brand-link href="/"></a>
            <div class="nf-lang-switcher">
                <button type="button" data-nf-lang-btn>
                    <span class="nf-lang-flag-current"></span>
                    <span class="nf-lang-code">en</span>
                </button>
                <div data-nf-lang-menu hidden></div>
            </div>
            <h1 data-nf-i18n="heading">Placeholder</h1>
            <code data-nf-path>/</code>
            <a data-nf-home href="/">Home</a>
            <button type="button" data-nf-back>Back</button>
        `;
        document.body.appendChild(host);

        const page = new NotFoundPage({
            baseUrl: '/solar-system-3d/',
            requestedPath: '/solar-system-3d/lost/sector',
            initialLanguage: 'de'
        });

        expect(page.getElement()).toBe(host);
        expect(host.querySelector('[data-nf-i18n="heading"]')?.textContent).toBe('Unkartierte Koordinaten');
        expect(host.querySelector('[data-nf-path]')?.textContent).toBe('/solar-system-3d/lost/sector');
        expect(host.querySelector('[data-nf-home]')?.getAttribute('href')).toBe('/solar-system-3d/');

        page.dispose();
        expect(document.getElementById('not-found-page')).toBe(host);
    });

    it('renders requested path safely without HTML injection (XSS protection)', () => {
        const maliciousPath = '/solar-system-3d/<img src=x onerror=window.__xss=1>';
        const page = new NotFoundPage({
            baseUrl: '/solar-system-3d/',
            requestedPath: maliciousPath,
            initialLanguage: 'en'
        });

        const pathEl = page.getElement().querySelector<HTMLElement>('[data-nf-path]');
        expect(pathEl?.textContent).toBe(maliciousPath);
        expect(pathEl?.querySelector('img')).toBeNull();
        expect((window as any).__xss).toBeUndefined();

        page.dispose();
    });

    it('switches languages interactively, updates title/lang/flags, and persists choice', () => {
        const page = new NotFoundPage({
            baseUrl: '/solar-system-3d/',
            requestedPath: '/solar-system-3d/missing',
            initialLanguage: 'en'
        });

        const root = page.getElement();
        const langBtn = root.querySelector<HTMLButtonElement>('[data-nf-lang-btn]')!;
        const langMenu = root.querySelector<HTMLElement>('[data-nf-lang-menu]')!;

        expect(langMenu.hidden).toBe(true);
        expect(langBtn.getAttribute('aria-expanded')).toBe('false');

        // Open menu
        langBtn.click();
        expect(langMenu.hidden).toBe(false);
        expect(langBtn.getAttribute('aria-expanded')).toBe('true');

        // Verify flag paths are rooted at baseUrl so nested 404 paths resolve properly
        const flagImgs = Array.from(langMenu.querySelectorAll<HTMLImageElement>('.nf-lang-flag-img'));
        expect(flagImgs.length).toBe(6);
        expect(flagImgs.every(img => img.getAttribute('src')?.startsWith('/solar-system-3d/flags/'))).toBe(true);

        // Select Serbian (Cyrillic)
        const srItem = langMenu.querySelector<HTMLButtonElement>('[data-lang="sr"]')!;
        srItem.click();

        expect(page.getLanguage()).toBe('sr');
        expect(root.querySelector('.nf-lang-code')?.textContent).toBe('sr');
        expect(document.documentElement.lang).toBe('sr');
        expect(document.title).toContain('Неуцртане координате');
        expect(root.querySelector('[data-nf-i18n="heading"]')?.textContent).toBe('Неуцртане координате');
        expect(root.querySelector('[data-nf-i18n="returnHome"]')?.textContent).toBe('Повратак у опсерваторију');
        expect(langMenu.hidden).toBe(true);

        // Persisted in unified localStorage key
        const saved = JSON.parse(window.localStorage.getItem('solar-system-3d') || '{}');
        expect(saved.language).toBe('sr');

        // Open menu again and verify Escape closes it
        langBtn.click();
        expect(langMenu.hidden).toBe(false);
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(langMenu.hidden).toBe(true);

        // Open menu again and verify outside click closes it
        langBtn.click();
        expect(langMenu.hidden).toBe(false);
        document.body.click();
        expect(langMenu.hidden).toBe(true);

        page.dispose();
    });

    it('invokes navigation callbacks for return-home and go-back actions', () => {
        const onHome = vi.fn();
        const onBack = vi.fn();
        const page = new NotFoundPage({
            baseUrl: '/solar-system-3d/',
            requestedPath: '/solar-system-3d/void',
            initialLanguage: 'en',
            onNavigateHome: onHome,
            onNavigateBack: onBack
        });

        page.getElement().querySelector<HTMLAnchorElement>('[data-nf-home]')!.click();
        expect(onHome).toHaveBeenCalledWith('/solar-system-3d/');

        page.getElement().querySelector<HTMLButtonElement>('[data-nf-back]')!.click();
        expect(onBack).toHaveBeenCalledTimes(1);

        page.dispose();
    });

    it('respects prefers-reduced-motion without starting continuous RAF loop', () => {
        const originalMatchMedia = window.matchMedia;
        const rafSpy = vi.spyOn(window, 'requestAnimationFrame');

        window.matchMedia = vi.fn().mockImplementation((query: string) => ({
            matches: query.includes('prefers-reduced-motion'),
            media: query,
            onchange: null,
            addListener: vi.fn(),
            removeListener: vi.fn(),
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            dispatchEvent: vi.fn()
        }));

        const page = new NotFoundPage({
            baseUrl: '/solar-system-3d/',
            requestedPath: '/solar-system-3d/quiet-space',
            initialLanguage: 'en'
        });

        expect(rafSpy).not.toHaveBeenCalled();

        page.dispose();
        window.matchMedia = originalMatchMedia;
    });
});
