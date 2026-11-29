import * as THREE from 'three';

/**
 * Procedural Equirectangular 2:1 Planet Texture Generator
 * Generates seamless, scientifically styled surface maps for all Solar System bodies.
 */
export class TextureGenerator {
    private static cache: Map<string, THREE.CanvasTexture> = new Map();
    public static maxAnisotropy: number = 16;

    /**
     * Configure maximum anisotropy based on hardware capabilities
     */
    static setMaxAnisotropy(max: number): void {
        this.maxAnisotropy = Math.max(1, max);
    }

    /**
     * Clear and dispose all cached textures to free GPU memory and canvas pixel buffers
     */
    static dispose(): void {
        this.deferredQueue.forEach(item => {
            if (!this.cache.has(item.name)) {
                if (!item.placeholderMap.userData?.shared) item.placeholderMap.dispose();
                if (item.placeholderBump && !item.placeholderBump.userData?.shared) item.placeholderBump.dispose();
            }
        });
        this.deferredQueue = [];
        this.loadingDeferred.clear();
        this.staticBitmapPromises.clear();
        if (this.sharedPlaceholderMap) {
            this.sharedPlaceholderMap.dispose();
            this.sharedPlaceholderMap = null;
        }
        if (this.sharedTransparentPlaceholderMap) {
            this.sharedTransparentPlaceholderMap.dispose();
            this.sharedTransparentPlaceholderMap = null;
        }
        if (this.sharedPlaceholderBump) {
            this.sharedPlaceholderBump.dispose();
            this.sharedPlaceholderBump = null;
        }
        this.cache.forEach(texture => {
            texture.dispose();
        });
        this.cache.clear();
        this.mimasFieldCache = null;
        this.iapetusFieldCache = null;
    }

    static hasCachedTexture(name: string): boolean {
        return this.cache.has(name);
    }

    static hasBumpMap(name: string): boolean {
        return this.BUMP_WORLDS.has(name);
    }

    /**
     * Get or create a 2:1 equirectangular texture for a celestial body
     */
    static getPlanetTexture(name: string): THREE.CanvasTexture {
        if (this.cache.has(name)) {
            return this.cache.get(name)!;
        }

        const isMobile = typeof window !== 'undefined' && (
            ('ontouchstart' in window) ||
            (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0) ||
            window.innerWidth <= 768
        );
        const width = isMobile ? 1024 : 2048;
        const height = isMobile ? 512 : 1024;
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');

        if (!ctx) {
            const fallback = new THREE.CanvasTexture(canvas);
            return fallback;
        }

        switch (name) {
            case 'Mercury':
                this.drawMercury(ctx, width, height);
                break;
            case 'Venus':
                this.drawVenus(ctx, width, height);
                break;
            case 'Earth':
                this.drawEarth(ctx, width, height);
                break;
            case 'EarthClouds':
                this.drawEarthClouds(ctx, width, height);
                break;
            case 'Moon':
            case 'Phobos':
            case 'Deimos':
                this.drawMoon(ctx, width, height);
                break;
            case 'Mars':
                this.drawMars(ctx, width, height);
                break;
            case 'Jupiter':
                this.drawJupiter(ctx, width, height);
                break;
            case 'Saturn':
                this.drawSaturn(ctx, width, height);
                break;
            case 'Uranus':
                this.drawUranus(ctx, width, height);
                break;
            case 'Neptune':
                this.drawNeptune(ctx, width, height);
                break;
            case 'Pluto':
                this.drawPluto(ctx, width, height);
                break;
            case 'Ceres':
                this.drawCeres(ctx, width, height);
                break;
            case 'Haumea':
                this.drawHaumea(ctx, width, height);
                break;
            case 'Makemake':
                this.drawMakemake(ctx, width, height);
                break;
            case 'Io':
                this.drawIo(ctx, width, height);
                break;
            case 'Europa':
                this.drawEuropa(ctx, width, height);
                break;
            case 'Ganymede':
                this.drawGanymede(ctx, width, height);
                break;
            case 'Callisto':
                this.drawCallisto(ctx, width, height);
                break;
            case 'Titan':
                this.drawTitan(ctx, width, height);
                break;
            case 'Enceladus':
                this.drawEnceladus(ctx, width, height);
                break;
            case 'Triton':
                this.drawTriton(ctx, width, height);
                break;
            case 'Iapetus':
                this.drawIapetus(ctx, width, height);
                break;
            case 'Mimas':
                this.drawMimas(ctx, width, height);
                break;
            default:
                this.drawGenericPlanet(ctx, width, height, name);
                break;
        }

        const texture = new THREE.CanvasTexture(canvas);
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.ClampToEdgeWrapping;
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = TextureGenerator.maxAnisotropy;
        texture.minFilter = THREE.LinearMipmapLinearFilter;
        texture.generateMipmaps = true;
        texture.needsUpdate = true;

        this.cache.set(name, texture);
        return texture;
    }

    private static readonly BUMP_WORLDS = new Set([
        'Mercury', 'Mars', 'Phobos', 'Deimos', 'Ceres', 'Pluto',
        'Ganymede', 'Callisto', 'Mimas', 'Iapetus', 'Enceladus',
        'Triton', 'Haumea', 'Makemake', 'Io', 'Europa'
    ]);

    private static readonly PREBAKED_BUMP_WORLDS = new Set([
        'Mercury', 'Mars', 'Mimas', 'Iapetus'
    ]);

    private static isSmallViewport(): boolean {
        return typeof window !== 'undefined' && window.innerWidth > 0 && window.innerWidth <= 768;
    }

    private static hashSeed(label: string): number {
        let h = 2166136261;
        for (let i = 0; i < label.length; i++) {
            h ^= label.charCodeAt(i);
            h = Math.imul(h, 16777619);
        }
        return (Math.abs(h) % 2147483645) + 1;
    }

    private static readonly IDB_NAME = 'solar-system-textures-v1';
    private static readonly IDB_STORE = 'textures';
    private static idbPromise: Promise<IDBDatabase | null> | null = null;

    private static openTextureCacheDB(): Promise<IDBDatabase | null> {
        if (typeof indexedDB === 'undefined') return Promise.resolve(null);
        if (this.idbPromise) return this.idbPromise;

        this.idbPromise = new Promise<IDBDatabase | null>((resolve) => {
            try {
                const req = indexedDB.open(this.IDB_NAME, 1);
                req.onupgradeneeded = () => {
                    const db = req.result;
                    if (!db.objectStoreNames.contains(this.IDB_STORE)) {
                        db.createObjectStore(this.IDB_STORE);
                    }
                };
                req.onsuccess = () => resolve(req.result);
                req.onerror = () => resolve(null);
            } catch {
                resolve(null);
            }
        });
        return this.idbPromise;
    }

    private static async getCachedTextureBlob(key: string): Promise<Blob | null> {
        const db = await this.openTextureCacheDB();
        if (!db) return null;
        return new Promise<Blob | null>((resolve) => {
            try {
                const tx = db.transaction(this.IDB_STORE, 'readonly');
                const req = tx.objectStore(this.IDB_STORE).get(key);
                req.onsuccess = () => resolve(req.result instanceof Blob ? req.result : null);
                req.onerror = () => resolve(null);
            } catch {
                resolve(null);
            }
        });
    }

    private static cacheWorker: Worker | null | undefined = undefined;

    /**
     * Lazily spawn the WebP encoder worker. Returns null where module workers, OffscreenCanvas
     * or ImageBitmap are unavailable so callers fall back to main-thread `toBlob`.
     */
    private static getCacheWorker(): Worker | null {
        if (this.cacheWorker !== undefined) return this.cacheWorker;
        this.cacheWorker = null;
        if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap !== 'function') {
            return null;
        }
        try {
            const worker = new Worker(new URL('./TextureCacheWorker.ts', import.meta.url), { type: 'module' });
            worker.onerror = () => {
                worker.terminate();
                if (this.cacheWorker === worker) this.cacheWorker = null;
            };
            this.cacheWorker = worker;
        } catch {
            this.cacheWorker = null;
        }
        return this.cacheWorker;
    }

    private static persistCanvasToCache(key: string, canvas: HTMLCanvasElement): void {
        if (typeof canvas.toBlob !== 'function' || typeof indexedDB === 'undefined') return;
        const schedule = typeof requestIdleCallback === 'function'
            ? requestIdleCallback
            : (cb: () => void) => setTimeout(cb, 50);

        schedule(() => {
            // Preferred path: snapshot the canvas and let a worker do the ~35 ms WebP encode + IDB write,
            // so first-visit cache population never janks the render loop.
            const worker = this.getCacheWorker();
            if (worker) {
                createImageBitmap(canvas).then(bitmap => {
                    worker.postMessage(
                        { key, bitmap, dbName: this.IDB_NAME, storeName: this.IDB_STORE, quality: 0.92 },
                        [bitmap]
                    );
                }).catch(() => {
                    // Snapshot failed; skip caching this texture
                });
                return;
            }

            try {
                canvas.toBlob(async (blob) => {
                    if (!blob) return;
                    const db = await this.openTextureCacheDB();
                    if (!db) return;
                    try {
                        const tx = db.transaction(this.IDB_STORE, 'readwrite');
                        tx.objectStore(this.IDB_STORE).put(blob, key);
                    } catch {
                        // Ignore quota or private-browsing errors
                    }
                }, 'image/webp', 0.92);
            } catch {
                // Ignore in headless/test environments
            }
        });
    }

    private static deferredQueue: Array<{
        name: string;
        material: THREE.MeshStandardMaterial;
        placeholderMap: THREE.CanvasTexture;
        placeholderBump: THREE.CanvasTexture | null;
    }> = [];
    private static loadingDeferred: Set<string> = new Set();
    private static sharedPlaceholderMap: THREE.CanvasTexture | null = null;
    private static sharedTransparentPlaceholderMap: THREE.CanvasTexture | null = null;
    private static sharedPlaceholderBump: THREE.CanvasTexture | null = null;

    private static getSharedPlaceholderMap(): THREE.CanvasTexture {
        if (!this.sharedPlaceholderMap) {
            const mapCanvas = document.createElement('canvas');
            mapCanvas.width = 8;
            mapCanvas.height = 4;
            const ctx = mapCanvas.getContext('2d');
            if (ctx) {
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, 8, 4);
            }
            const tex = new THREE.CanvasTexture(mapCanvas);
            tex.wrapS = THREE.RepeatWrapping;
            tex.wrapT = THREE.ClampToEdgeWrapping;
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.userData = { shared: true };
            tex.needsUpdate = true;
            this.sharedPlaceholderMap = tex;
        }
        return this.sharedPlaceholderMap;
    }

    private static getSharedTransparentPlaceholderMap(): THREE.CanvasTexture {
        if (!this.sharedTransparentPlaceholderMap) {
            const mapCanvas = document.createElement('canvas');
            mapCanvas.width = 8;
            mapCanvas.height = 4;
            const ctx = mapCanvas.getContext('2d');
            if (ctx) {
                ctx.clearRect(0, 0, 8, 4);
            }
            const tex = new THREE.CanvasTexture(mapCanvas);
            tex.wrapS = THREE.RepeatWrapping;
            tex.wrapT = THREE.ClampToEdgeWrapping;
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.userData = { shared: true };
            tex.needsUpdate = true;
            this.sharedTransparentPlaceholderMap = tex;
        }
        return this.sharedTransparentPlaceholderMap;
    }

    private static staticBitmapPromises: Map<string, Promise<ImageBitmap>> = new Map();

    /**
     * Kick off an off-thread `fetch` + `createImageBitmap` decode ahead of `SceneManager`
     * construction (for example before synchronous WebGL2 context acquisition) so the decoded
     * `ImageBitmap` is already waiting when `loadStaticImageTexture(url)` is later called.
     */
    static preloadStaticImageBitmap(url: string): Promise<ImageBitmap> | null {
        if (typeof fetch !== 'function' || typeof createImageBitmap !== 'function') {
            return null;
        }
        let existing = this.staticBitmapPromises.get(url);
        if (!existing) {
            existing = fetch(url, { mode: 'cors', credentials: 'same-origin' })
                .then(res => {
                    if (!res.ok) throw new Error(`HTTP ${res.status}`);
                    return res.blob();
                })
                .then(blob => createImageBitmap(blob, { imageOrientation: 'flipY' }));
            existing.catch(() => {});
            this.staticBitmapPromises.set(url, existing);
        }
        return existing;
    }

    /**
     * Load a static WebP/PNG texture off the main thread via `fetch` + `createImageBitmap`
     * (`imageOrientation: 'flipY'`, `flipY = false`), avoiding synchronous main-thread image
     * decoding and CPU `UNPACK_FLIP_Y_WEBGL` pixel-row flipping during WebGL texture upload.
     * Falls back cleanly to `THREE.TextureLoader` in headless/unit-test environments.
     */
    static loadStaticImageTexture(
        url: string,
        options?: {
            colorSpace?: THREE.ColorSpace;
            anisotropy?: number;
            wrapS?: THREE.Wrapping;
            wrapT?: THREE.Wrapping;
            minFilter?: THREE.MinificationTextureFilter;
            generateMipmaps?: boolean;
            onImageReady?: (img: CanvasImageSource, isFlippedY: boolean) => void;
        }
    ): THREE.Texture {
        const applyParams = (tex: THREE.Texture) => {
            if (options?.colorSpace !== undefined) tex.colorSpace = options.colorSpace;
            if (options?.anisotropy !== undefined) tex.anisotropy = options.anisotropy;
            if (options?.wrapS !== undefined) tex.wrapS = options.wrapS;
            if (options?.wrapT !== undefined) tex.wrapT = options.wrapT;
            if (options?.minFilter !== undefined) tex.minFilter = options.minFilter;
            if (options?.generateMipmaps !== undefined) tex.generateMipmaps = options.generateMipmaps;
        };

        if (typeof fetch === 'function' && typeof createImageBitmap === 'function') {
            const tex = new THREE.Texture();
            applyParams(tex);
            const bitmapPromise = this.preloadStaticImageBitmap(url)!;
            this.staticBitmapPromises.delete(url);
            void bitmapPromise
                .then(bitmap => {
                    tex.image = bitmap;
                    tex.flipY = false;
                    tex.needsUpdate = true;
                    options?.onImageReady?.(bitmap, true);
                })
                .catch(() => {
                    new THREE.ImageLoader().load(url, (img) => {
                        tex.image = img;
                        tex.flipY = true;
                        tex.needsUpdate = true;
                        options?.onImageReady?.(img, false);
                    });
                });
            return tex;
        }

        const tex = new THREE.TextureLoader().load(url, (loadedTex) => {
            if (loadedTex?.image) {
                options?.onImageReady?.(loadedTex.image as CanvasImageSource, false);
            }
        });
        applyParams(tex);
        return tex;
    }

    private static getSharedPlaceholderBump(): THREE.CanvasTexture {
        if (!this.sharedPlaceholderBump) {
            const bumpCanvas = document.createElement('canvas');
            bumpCanvas.width = 8;
            bumpCanvas.height = 4;
            const bctx = bumpCanvas.getContext('2d');
            if (bctx) {
                bctx.fillStyle = '#808080';
                bctx.fillRect(0, 0, 8, 4);
            }
            const tex = new THREE.CanvasTexture(bumpCanvas);
            tex.wrapS = THREE.RepeatWrapping;
            tex.wrapT = THREE.ClampToEdgeWrapping;
            tex.userData = { shared: true };
            tex.needsUpdate = true;
            this.sharedPlaceholderBump = tex;
        }
        return this.sharedPlaceholderBump;
    }

    /**
     * Trigger background loading of a deferred moon or dwarf planet surface map on demand
     * (e.g. when the camera approaches its planetary system or focuses on the body).
     */
    static ensureDeferredLoaded(name: string, onLoaded?: (name: string) => void): void {
        if (this.cache.has(name) || this.loadingDeferred.has(name)) return;
        const matching = this.deferredQueue.filter(it => it.name === name);
        if (matching.length === 0) return;
        this.deferredQueue = this.deferredQueue.filter(it => it.name !== name);
        this.loadingDeferred.add(name);

        const isMobile = this.isSmallViewport();

        void Promise.all([
            this.loadPrebakedTextureAsync(name, isMobile),
            this.PREBAKED_BUMP_WORLDS.has(name) ? this.loadPrebakedBumpAsync(name) : Promise.resolve(null)
        ]).then(([prebaked, prebakedBump]) => {
            const fullMap = prebaked ?? this.getPlanetTexture(name);
            const fullBump = name === 'Moon'
                ? fullMap
                : (prebakedBump ?? (this.BUMP_WORLDS.has(name) ? this.getPlanetBumpMap(name) : null));
            for (const item of matching) {
                item.material.map = fullMap;
                item.material.color.setHex(0xffffff);
                if (fullBump) {
                    item.material.bumpMap = fullBump;
                }
                if (!item.placeholderMap.userData?.shared) item.placeholderMap.dispose();
                if (item.placeholderBump && !item.placeholderBump.userData?.shared) item.placeholderBump.dispose();
            }
            this.loadingDeferred.delete(name);
            onLoaded?.(name);
        });
    }

    /**
     * Fetch a pre-baked static grayscale `.webp` bump map (`public/textures/planets/<Name>_bump.webp`)
     * and decode it off-thread into an `ImageBitmap` without any 2D `<canvas>` or `getImageData` readback.
     */
    private static async loadPrebakedBumpAsync(name: string): Promise<THREE.CanvasTexture | null> {
        if (!this.PREBAKED_BUMP_WORLDS.has(name) || typeof fetch !== 'function' || typeof createImageBitmap !== 'function') {
            return null;
        }
        const key = `${name}_Bump`;
        if (this.cache.has(key)) {
            return this.cache.get(key)!;
        }
        try {
            const baseUrl = (import.meta as any).env?.BASE_URL || '/';
            const url = `${baseUrl}textures/planets/${encodeURIComponent(name)}_bump.webp`;
            const res = await fetch(url);
            if (!res.ok) return null;
            const contentType = res.headers?.get?.('content-type') || '';
            if (contentType && !contentType.includes('image')) return null;

            const blob = await res.blob();
            const bitmap = await createImageBitmap(blob, { imageOrientation: 'flipY' });
            const bumpTex = new THREE.CanvasTexture(bitmap as unknown as HTMLCanvasElement);
            bumpTex.flipY = false;
            bumpTex.wrapS = THREE.RepeatWrapping;
            bumpTex.wrapT = THREE.ClampToEdgeWrapping;
            bumpTex.anisotropy = TextureGenerator.maxAnisotropy;
            bumpTex.minFilter = THREE.LinearMipmapLinearFilter;
            bumpTex.generateMipmaps = true;
            bumpTex.needsUpdate = true;
            this.cache.set(key, bumpTex);
            return bumpTex;
        } catch {
            return null;
        }
    }

    /**
     * Fetch a pre-baked static `.webp` surface map from `public/textures/planets/<Name>.webp`,
     * decode it off the main thread via `createImageBitmap` (`imageOrientation: 'flipY'`), and
     * only fall back to a 2D canvas when runtime bump-map pixel derivation or downscaling is needed.
     */
    private static async loadPrebakedTextureAsync(name: string, isMobile: boolean): Promise<THREE.CanvasTexture | null> {
        if (typeof fetch !== 'function' || typeof createImageBitmap !== 'function') {
            return null;
        }
        try {
            const baseUrl = (import.meta as any).env?.BASE_URL || '/';
            const url = name === 'Moon'
                ? `${baseUrl}textures/moon.webp`
                : `${baseUrl}textures/planets/${encodeURIComponent(name)}.webp`;
            const res = await fetch(url);
            if (!res.ok) return null;
            const contentType = res.headers?.get?.('content-type') || '';
            if (contentType && !contentType.includes('image')) return null;

            const blob = await res.blob();
            const needsCanvasForBump = this.BUMP_WORLDS.has(name) && !this.PREBAKED_BUMP_WORLDS.has(name);
            const needsMobileDownscale = isMobile && name === 'EarthClouds';
            if (!needsCanvasForBump && !needsMobileDownscale) {
                const bitmap = await createImageBitmap(blob, { imageOrientation: 'flipY' });
                const tex = new THREE.CanvasTexture(bitmap as unknown as HTMLCanvasElement);
                tex.flipY = false;
                tex.wrapS = THREE.RepeatWrapping;
                tex.wrapT = THREE.ClampToEdgeWrapping;
                tex.colorSpace = THREE.SRGBColorSpace;
                tex.anisotropy = TextureGenerator.maxAnisotropy;
                tex.minFilter = THREE.LinearMipmapLinearFilter;
                tex.generateMipmaps = true;
                tex.needsUpdate = true;
                this.cache.set(name, tex);
                return tex;
            }

            const bitmap = await createImageBitmap(blob);
            const targetW = isMobile ? Math.min(1024, bitmap.width) : bitmap.width;
            const targetH = isMobile ? Math.min(512, bitmap.height) : bitmap.height;

            const canvas = document.createElement('canvas');
            canvas.width = targetW;
            canvas.height = targetH;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
                bitmap.close?.();
                return null;
            }
            ctx.drawImage(bitmap, 0, 0, targetW, targetH);
            bitmap.close?.();

            const tex = new THREE.CanvasTexture(canvas);
            tex.wrapS = THREE.RepeatWrapping;
            tex.wrapT = THREE.ClampToEdgeWrapping;
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.anisotropy = TextureGenerator.maxAnisotropy;
            tex.minFilter = THREE.LinearMipmapLinearFilter;
            tex.generateMipmaps = true;
            tex.needsUpdate = true;
            this.cache.set(name, tex);
            return tex;
        } catch {
            return null;
        }
    }

    /**
     * Create a tiny 64x32 placeholder surface texture (plus 16x8 neutral bump map if applicable)
     * for non-boot moons & outer dwarf planets, and queue the material for background loading
     * after the main scene finishes booting. In test environments without `createImageBitmap`,
     * falls back synchronously to `getPlanetTexture`.
     */
    static getOrDeferPlanetSurface(
        name: string,
        baseColorHex: number,
        onCreateMaterial: (map: THREE.CanvasTexture, bumpMap: THREE.CanvasTexture | null) => THREE.MeshStandardMaterial
    ): THREE.MeshStandardMaterial {
        if (this.cache.has(name) || typeof createImageBitmap !== 'function') {
            const map = this.getPlanetTexture(name);
            const bumpMap = this.getPlanetBumpMap(name);
            return onCreateMaterial(map, bumpMap);
        }

        const placeholderMap = name === 'EarthClouds'
            ? this.getSharedTransparentPlaceholderMap()
            : this.getSharedPlaceholderMap();
        const placeholderBump = (this.BUMP_WORLDS.has(name) || name === 'Moon')
            ? this.getSharedPlaceholderBump()
            : null;

        const material = onCreateMaterial(placeholderMap, placeholderBump);
        material.color.setHex(name === 'EarthClouds' ? 0xffffff : (baseColorHex || 0x888888));
        this.deferredQueue.push({ name, material, placeholderMap, placeholderBump });
        return material;
    }

    /**
     * Asynchronously load all deferred moon/dwarf textures in the background after boot and swap
     * them onto their materials without triggering shader recompilation.
     */
    static async loadDeferredTexturesAsync(onEachLoaded?: (name: string) => void): Promise<void> {
        if (this.deferredQueue.length === 0) return;
        const items = this.deferredQueue.slice();
        this.deferredQueue = [];

        const isMobile = this.isSmallViewport();

        const uniqueNames = Array.from(new Set(items.map(it => it.name)));
        const fetchMap = new Map<string, Promise<THREE.CanvasTexture | null>>();
        for (const name of uniqueNames) {
            if (!this.cache.has(name)) {
                fetchMap.set(name, this.loadPrebakedTextureAsync(name, isMobile));
            }
        }

        for (const item of items) {
            let fullMap = this.cache.get(item.name) ?? null;
            if (!fullMap) {
                fullMap = (await fetchMap.get(item.name)) ?? null;
            }
            if (!fullMap) {
                fullMap = this.getPlanetTexture(item.name);
            }
            const prebakedBump = this.PREBAKED_BUMP_WORLDS.has(item.name)
                ? await this.loadPrebakedBumpAsync(item.name)
                : null;
            const fullBump = item.name === 'Moon'
                ? fullMap
                : (prebakedBump ?? (this.BUMP_WORLDS.has(item.name) ? this.getPlanetBumpMap(item.name) : null));

            item.material.map = fullMap;
            item.material.color.setHex(0xffffff);
            if (fullBump) {
                item.material.bumpMap = fullBump;
            }
            if (!item.placeholderMap.userData?.shared) item.placeholderMap.dispose();
            if (item.placeholderBump && !item.placeholderBump.userData?.shared) item.placeholderBump.dispose();
            onEachLoaded?.(item.name);

            // Yield between background texture swaps so steady-state frame pacing stays smooth
            await new Promise<void>(resolve => setTimeout(resolve, 16));
        }
    }

    /**
     * Asynchronously prewarm procedural textures across animation frames so boot UI never freezes.
     * Prefers pre-baked WebP assets under `public/textures/planets/`, falling back to IndexedDB
     * or procedural synthesis when unavailable.
     */
    static async prewarmTexturesAsync(
        names: string[],
        onProgress?: (done: number, total: number, name: string) => void
    ): Promise<void> {
        const total = names.length;
        const getNow = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
        let sliceStart = getNow();
        const canUseBitmapCache = typeof indexedDB !== 'undefined' && typeof createImageBitmap === 'function';
        const isMobile = this.isSmallViewport();
        const resSuffix = isMobile ? '1024x512' : '2048x1024';

        // Pipeline pre-baked WebP surface & bump fetches + off-thread ImageBitmap decodes in parallel
        const prebakedPromises = names.map(name =>
            this.cache.has(name) ? Promise.resolve(this.cache.get(name)!) : this.loadPrebakedTextureAsync(name, isMobile)
        );
        const prebakedBumpPromises = names.map(name =>
            this.PREBAKED_BUMP_WORLDS.has(name) ? this.loadPrebakedBumpAsync(name) : Promise.resolve(null)
        );

        for (let i = 0; i < total; i++) {
            const name = names[i];
            const wasCached = this.cache.has(name);
            let restored = false;

            const prebaked = await prebakedPromises[i];
            if (prebaked) {
                restored = true;
            } else if (!wasCached && canUseBitmapCache) {
                const blob = await this.getCachedTextureBlob(`${name}_${resSuffix}`);
                if (blob) {
                    try {
                        const needsCanvasForBump = this.BUMP_WORLDS.has(name) && !this.PREBAKED_BUMP_WORLDS.has(name);
                        if (!needsCanvasForBump) {
                            const bitmap = await createImageBitmap(blob, { imageOrientation: 'flipY' });
                            const tex = new THREE.CanvasTexture(bitmap as unknown as HTMLCanvasElement);
                            tex.flipY = false;
                            tex.wrapS = THREE.RepeatWrapping;
                            tex.wrapT = THREE.ClampToEdgeWrapping;
                            tex.colorSpace = THREE.SRGBColorSpace;
                            tex.anisotropy = TextureGenerator.maxAnisotropy;
                            tex.minFilter = THREE.LinearMipmapLinearFilter;
                            tex.generateMipmaps = true;
                            tex.needsUpdate = true;
                            this.cache.set(name, tex);
                            restored = true;
                        } else {
                            const bitmap = await createImageBitmap(blob);
                            const canvas = document.createElement('canvas');
                            canvas.width = bitmap.width;
                            canvas.height = bitmap.height;
                            const ctx = canvas.getContext('2d');
                            if (ctx) {
                                ctx.drawImage(bitmap, 0, 0);
                                const tex = new THREE.CanvasTexture(canvas);
                                tex.wrapS = THREE.RepeatWrapping;
                                tex.wrapT = THREE.ClampToEdgeWrapping;
                                tex.colorSpace = THREE.SRGBColorSpace;
                                tex.anisotropy = TextureGenerator.maxAnisotropy;
                                tex.minFilter = THREE.LinearMipmapLinearFilter;
                                tex.generateMipmaps = true;
                                tex.needsUpdate = true;
                                this.cache.set(name, tex);
                                restored = true;
                            }
                            bitmap.close?.();
                        }
                    } catch {
                        // Fall through to procedural synthesis
                    }
                }
            }

            const tex = this.getPlanetTexture(name);
            // Only persist freshly synthesized maps; re-encoding pre-baked or restored ones would waste ~35 ms each
            if (!wasCached && !restored && canUseBitmapCache && tex.image instanceof HTMLCanvasElement) {
                this.persistCanvasToCache(`${name}_${resSuffix}`, tex.image);
            }

            if (this.BUMP_WORLDS.has(name)) {
                const prebakedBump = await prebakedBumpPromises[i];
                if (!prebakedBump) {
                    this.getPlanetBumpMap(name);
                }
            }
            onProgress?.(i + 1, total, name);
            // Yield to browser paint loop only when the frame budget (~10ms) is exceeded
            if (getNow() - sliceStart >= 10) {
                await new Promise<void>(resolve => setTimeout(resolve, 0));
                sliceStart = getNow();
            }
        }
    }

    /**
     * Get or create a 2:1 equirectangular roughness map (e.g. for Earth ocean specular reflection).
     * Updated in-place via `updateEarthRoughnessFromImage` once CelestialBody loads `earth_equirectangular.webp`,
     * avoiding any duplicate network fetch.
     */
    static getPlanetRoughnessMap(name: string): THREE.CanvasTexture {
        const key = `${name}_Roughness`;
        if (this.cache.has(key)) {
            return this.cache.get(key)!;
        }

        const width = 1024;
        const height = 512;
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');

        const texture = new THREE.CanvasTexture(canvas);
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.ClampToEdgeWrapping;
        texture.needsUpdate = true;
        this.cache.set(key, texture);

        if (ctx) {
            ctx.fillStyle = '#cccccc';
            ctx.fillRect(0, 0, width, height);
        }

        return texture;
    }

    /**
     * Derive Earth ocean/ice/land roughness map directly from an already-loaded image element,
     * eliminating duplicate image downloads.
     */
    static updateEarthRoughnessFromImage(img: CanvasImageSource, isFlippedY: boolean = false): void {
        const texture = this.getPlanetRoughnessMap('Earth');
        const canvas = texture.image as HTMLCanvasElement | undefined;
        if (!canvas || typeof canvas.getContext !== 'function') return;
        const ctx = canvas.getContext('2d');
        if (!ctx || typeof ctx.getImageData !== 'function') return;

        const width = canvas.width;
        const height = canvas.height;
        try {
            if (isFlippedY && typeof ctx.save === 'function' && typeof ctx.translate === 'function' && typeof ctx.scale === 'function') {
                ctx.save();
                ctx.translate(0, height);
                ctx.scale(1, -1);
                ctx.drawImage(img, 0, 0, width, height);
                ctx.restore();
            } else {
                ctx.drawImage(img, 0, 0, width, height);
            }
            const imgData = ctx.getImageData(0, 0, width, height);
            if (!imgData || !imgData.data) return;
            const data = imgData.data;
            const total = width * height;
            const u32 = this.getUint32View(data, total);
            const OCEAN_ROUGH = (255 << 24) | (30 << 16) | (30 << 8) | 30;
            const ICE_ROUGH = (255 << 24) | (120 << 16) | (120 << 8) | 120;
            const LAND_ROUGH = (255 << 24) | (225 << 16) | (225 << 8) | 225;

            for (let i = 0; i < total; i++) {
                const p = i * 4;
                const r = data[p];
                const g = data[p + 1];
                const b = data[p + 2];

                const isOcean = b > 55 && r < 50 && g < 80;
                const isIce = r > 190 && g > 190 && b > 190;

                if (u32) {
                    u32[i] = isOcean ? OCEAN_ROUGH : isIce ? ICE_ROUGH : LAND_ROUGH;
                } else {
                    const roughness = isOcean ? 30 : isIce ? 120 : 225;
                    data[p] = roughness;
                    data[p + 1] = roughness;
                    data[p + 2] = roughness;
                    data[p + 3] = 255;
                }
            }
            ctx.putImageData(imgData, 0, 0);
            texture.needsUpdate = true;
        } catch {
            // Ignore in headless/mock canvas environments
        }
    }

    private static canvasFilterSupported: boolean | null = null;

    /** Whether CanvasRenderingContext2D.filter is implemented (Chromium, Firefox; not older Safari). */
    private static supportsCanvasFilter(ctx: CanvasRenderingContext2D): boolean {
        if (this.canvasFilterSupported === null) {
            this.canvasFilterSupported = typeof CanvasRenderingContext2D !== 'undefined' &&
                'filter' in CanvasRenderingContext2D.prototype &&
                ctx instanceof CanvasRenderingContext2D;
        }
        return this.canvasFilterSupported;
    }

    /**
     * Derive a grayscale relief bump map for rocky and icy cratered worlds so craters, ridges,
     * and canyons cast realistic 3D relief along the solar terminator.
     */
    static getPlanetBumpMap(name: string): THREE.CanvasTexture | null {
        if (!this.BUMP_WORLDS.has(name)) return null;
        const key = `${name}_Bump`;
        if (this.cache.has(key)) {
            return this.cache.get(key)!;
        }

        if (name === 'Mimas' || name === 'Iapetus') {
            const isMobile = this.isSmallViewport();
            const width = isMobile ? 1024 : 2048;
            const height = isMobile ? 512 : 1024;
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (!ctx) return null;
            if (name === 'Mimas') {
                this.drawMimasBump(ctx, width, height);
            } else {
                this.drawIapetusBump(ctx, width, height);
            }
            const bumpTex = new THREE.CanvasTexture(canvas);
            bumpTex.wrapS = THREE.RepeatWrapping;
            bumpTex.wrapT = THREE.ClampToEdgeWrapping;
            bumpTex.anisotropy = TextureGenerator.maxAnisotropy;
            bumpTex.minFilter = THREE.LinearMipmapLinearFilter;
            bumpTex.generateMipmaps = true;
            bumpTex.needsUpdate = true;
            this.cache.set(key, bumpTex);
            return bumpTex;
        }

        const baseTexture = this.getPlanetTexture(name);
        const srcCanvas = baseTexture.image as HTMLCanvasElement | undefined;
        if (!srcCanvas || typeof srcCanvas.getContext !== 'function') return null;

        const width = Math.min(1024, srcCanvas.width || 1024);
        const height = Math.min(512, srcCanvas.height || 512);
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;

        try {
            const useCanvasFilter = this.supportsCanvasFilter(ctx);
            if (useCanvasFilter) {
                // GPU path: luminance + midtone contrast applied by the canvas filter pipeline,
                // avoiding a synchronous GPU->CPU getImageData readback per bump map.
                ctx.filter = 'grayscale(1) contrast(1.35)';
                ctx.drawImage(srcCanvas, 0, 0, width, height);
                ctx.filter = 'none';
            } else {
                ctx.drawImage(srcCanvas, 0, 0, width, height);
            }
            if (!useCanvasFilter && typeof ctx.getImageData === 'function') {
                const imgData = ctx.getImageData(0, 0, width, height);
                if (imgData && imgData.data) {
                    const d = imgData.data;
                    const total = width * height;
                    const u32 = this.getUint32View(d, total);
                    for (let i = 0; i < total; i++) {
                        const p = i * 4;
                        // Perceptual luminance boosted around midtones for crisp crater/ridge normal relief
                        const lum = 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2];
                        const contrasted = Math.max(0, Math.min(255, ((lum - 128) * 1.35 + 128.5) | 0));
                        if (u32) {
                            u32[i] = (255 << 24) | (contrasted << 16) | (contrasted << 8) | contrasted;
                        } else {
                            d[p] = contrasted;
                            d[p + 1] = contrasted;
                            d[p + 2] = contrasted;
                            d[p + 3] = 255;
                        }
                    }
                    ctx.putImageData(imgData, 0, 0);
                }
            }
        } catch {
            // Safe fallback in test environment
        }

        const bumpTex = new THREE.CanvasTexture(canvas);
        bumpTex.wrapS = THREE.RepeatWrapping;
        bumpTex.wrapT = THREE.ClampToEdgeWrapping;
        bumpTex.anisotropy = TextureGenerator.maxAnisotropy;
        bumpTex.minFilter = THREE.LinearMipmapLinearFilter;
        bumpTex.generateMipmaps = true;
        bumpTex.needsUpdate = true;
        this.cache.set(key, bumpTex);
        return bumpTex;
    }

    /**
     * Draw an impact crater wrapped seamlessly across the equirectangular u = 0 / 1 boundary.
     */
    private static drawWrappedCrater(
        _ctx: CanvasRenderingContext2D,
        w: number,
        cx: number,
        cy: number,
        r: number,
        drawFn: (x: number, y: number, radius: number) => void
    ): void {
        drawFn(cx, cy, r);
        if (cx - r < 0) {
            drawFn(cx + w, cy, r);
        } else if (cx + r > w) {
            drawFn(cx - w, cy, r);
        }
    }

    // --- PROCEDURAL DRAWING HELPERS ---

    private static safeCreateImageData(ctx: CanvasRenderingContext2D, w: number, h: number): ImageData | null {
        try {
            if (typeof ctx.createImageData === 'function') {
                const data = ctx.createImageData(w, h);
                if (data && data.data) return data;
            }
        } catch {
            // fallback
        }
        return null;
    }

    private static getUint32View(data: Uint8ClampedArray, length: number): Uint32Array | null {
        if (data && data.buffer && data.buffer.byteLength >= length * 4) {
            return new Uint32Array(data.buffer, data.byteOffset || 0, length);
        }
        return null;
    }

    private static createNoise(w: number, h: number, octaves = 4, persistence = 0.5, seed = 1234567): Float32Array {
        const size = w * h;
        const result = new Float32Array(size);

        // Deterministic per-seed Lehmer PRNG so every planet/layer gets unique geology & cloud structure
        const baseNoise = new Float32Array(size);
        let s = (Math.abs(Math.floor(seed)) % 2147483645) + 1;
        for (let i = 0; i < size; i++) {
            // Schrage's method: bit-identical to (s * 16807) % 2147483647, but stays in int32
            // arithmetic instead of a floating-point modulo (~2.4x faster for 2M-texel maps)
            const hi = (s / 127773) | 0;
            s = 16807 * (s - hi * 127773) - 2836 * hi;
            if (s <= 0) s += 2147483647;
            baseNoise[i] = (s - 1) / 2147483646;
        }

        let maxVal = 0;
        let amplitude = 1;

        for (let o = 0; o < octaves; o++) {
            const step = Math.max(1, Math.floor(Math.pow(2, octaves - o)));
            const invStep = 1 / step;
            const sxLut = new Float32Array(step);
            for (let f = 0; f < step; f++) {
                const fx = f * invStep;
                sxLut[f] = fx * fx * (3 - 2 * fx);
            }

            for (let y = 0; y < h; y++) {
                const y0 = Math.floor(y * invStep) * step;
                const y1 = Math.min(h - 1, y0 + step);
                const fy = (y - y0) * invStep;
                const sy = fy * fy * (3 - 2 * fy);
                const row0 = y0 * w;
                const row1 = y1 * w;
                const outRow = y * w;

                for (let x0 = 0; x0 < w; x0 += step) {
                    const x1 = (x0 + step) % w;
                    const v00 = baseNoise[row0 + x0];
                    const v10 = baseNoise[row0 + x1];
                    const v01 = baseNoise[row1 + x0];
                    const v11 = baseNoise[row1 + x1];

                    const c0 = (v00 + (v01 - v00) * sy) * amplitude;
                    const c1 = (v10 + (v11 - v10) * sy) * amplitude;
                    const dc = c1 - c0;

                    const span = Math.min(step, w - x0);
                    const baseIdx = outRow + x0;
                    for (let f = 0; f < span; f++) {
                        result[baseIdx + f] += c0 + dc * sxLut[f];
                    }
                }
            }
            maxVal += amplitude;
            amplitude *= persistence;
        }

        const invMaxVal = maxVal > 0 ? 1 / maxVal : 1;
        for (let i = 0; i < size; i++) {
            result[i] *= invMaxVal;
        }

        return result;
    }

    private static drawMercury(ctx: CanvasRenderingContext2D, w: number, h: number) {
        const imgData = this.safeCreateImageData(ctx, w, h);
        if (!imgData) return;
        const data = imgData.data;
        const total = w * h;
        const u32 = this.getUint32View(data, total);
        const noise = this.createNoise(w, h, 6, 0.55, 10113);

        if (u32) {
            for (let idx = 0; idx < total; idx++) {
                const base = (100 + noise[idx] * 110) | 0;
                const r = base + 8 > 255 ? 255 : base + 8;
                const g = base + 4 > 255 ? 255 : base + 4;
                u32[idx] = (255 << 24) | (base << 16) | (g << 8) | r;
            }
        } else {
            for (let idx = 0; idx < total; idx++) {
                const base = (100 + noise[idx] * 110) | 0;
                const p = idx * 4;
                data[p] = Math.min(255, base + 8);
                data[p + 1] = Math.min(255, base + 4);
                data[p + 2] = base;
                data[p + 3] = 255;
            }
        }
        ctx.putImageData(imgData, 0, 0);

        // Add impact craters wrapped seamlessly across u = 0 / 1
        ctx.fillStyle = 'rgba(40, 40, 40, 0.4)';
        ctx.strokeStyle = 'rgba(210, 210, 210, 0.35)';
        ctx.lineWidth = 2;

        let seed = 42;
        const rand = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };

        for (let i = 0; i < 350; i++) {
            const cx = rand() * w;
            const cy = (0.1 + rand() * 0.8) * h;
            const r = 3 + rand() * 22;

            this.drawWrappedCrater(ctx, w, cx, cy, r, (x, y, rad) => {
                ctx.beginPath();
                ctx.arc(x, y, rad, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();

                if (rad > 12) {
                    ctx.fillStyle = 'rgba(230, 230, 230, 0.4)';
                    ctx.beginPath();
                    ctx.arc(x, y, rad * 0.25, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.fillStyle = 'rgba(40, 40, 40, 0.4)';
                }
            });
        }
    }

    private static drawVenus(ctx: CanvasRenderingContext2D, w: number, h: number) {
        const imgData = this.safeCreateImageData(ctx, w, h);
        if (!imgData) return;
        const data = imgData.data;
        const u32 = this.getUint32View(data, w * h);
        const noise1 = this.createNoise(w, h, 5, 0.5, 20229);
        const noise2 = this.createNoise(w, h, 3, 0.6, 20987);

        for (let y = 0; y < h; y++) {
            const lat = (y / h) * Math.PI;
            const latFlow = Math.sin(lat * 3) * 0.15;
            const shiftOffset = (Math.floor(latFlow * w) + w) % w;
            const rowBase = y * w;

            for (let x = 0; x < w; x++) {
                const shiftX = (x + shiftOffset) % w;
                const idx = rowBase + shiftX;
                const n = noise1[idx] * 0.6 + noise2[idx] * 0.4;
                const r = (220 + n * 35) | 0;
                const g = (180 + n * 45) | 0;
                const b = (110 + n * 40) | 0;
                const outIdx = rowBase + x;

                if (u32) {
                    u32[outIdx] = (255 << 24) | (b << 16) | (g << 8) | r;
                } else {
                    const p = outIdx * 4;
                    data[p] = r;
                    data[p + 1] = g;
                    data[p + 2] = b;
                    data[p + 3] = 255;
                }
            }
        }
        ctx.putImageData(imgData, 0, 0);

        // Add prominent horizontal cloud storm bands
        const grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, 'rgba(190, 140, 70, 0.35)');
        grad.addColorStop(0.2, 'rgba(245, 210, 140, 0.1)');
        grad.addColorStop(0.5, 'rgba(215, 165, 90, 0.25)');
        grad.addColorStop(0.8, 'rgba(245, 210, 140, 0.1)');
        grad.addColorStop(1, 'rgba(190, 140, 70, 0.35)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
    }

    private static drawEarth(ctx: CanvasRenderingContext2D, w: number, h: number) {
        const imgData = this.safeCreateImageData(ctx, w, h);
        if (!imgData) return;
        const data = imgData.data;
        const u32 = this.getUint32View(data, w * h);
        const noise = this.createNoise(w, h, 6, 0.55);

        const COL_ICE = (255 << 24) | (255 << 16) | (248 << 8) | 240;
        const COL_MTN = (255 << 24) | (120 << 16) | (145 << 8) | 165;
        const COL_DESERT = (255 << 24) | (110 << 16) | (170 << 8) | 195;
        const COL_FOREST = (255 << 24) | (45 << 16) | (115 << 8) | 45;
        const COL_COAST = (255 << 24) | (150 << 16) | (95 << 8) | 25;
        const COL_OCEAN = (255 << 24) | (105 << 16) | (40 << 8) | 10;

        for (let y = 0; y < h; y++) {
            const lat = (y / h); // 0 (North Pole) to 1 (South Pole)
            const isPolar = lat < 0.12 || lat > 0.88;
            const isSubPolar = lat < 0.18 || lat > 0.82;
            const isDesertLat = lat > 0.35 && lat < 0.55;
            const rowBase = y * w;

            for (let x = 0; x < w; x++) {
                const idx = rowBase + x;
                const n = noise[idx];

                if (u32) {
                    if (isPolar || (isSubPolar && n > 0.35)) {
                        u32[idx] = COL_ICE;
                    } else if (n > 0.52) {
                        u32[idx] = n > 0.68 ? COL_MTN : (isDesertLat && n > 0.58) ? COL_DESERT : COL_FOREST;
                    } else if (n > 0.49) {
                        u32[idx] = COL_COAST;
                    } else {
                        u32[idx] = COL_OCEAN;
                    }
                } else {
                    const p = idx * 4;
                    if (isPolar || (isSubPolar && n > 0.35)) {
                        data[p] = 240; data[p + 1] = 248; data[p + 2] = 255;
                    } else if (n > 0.52) {
                        if (n > 0.68) {
                            data[p] = 165; data[p + 1] = 145; data[p + 2] = 120;
                        } else if (isDesertLat && n > 0.58) {
                            data[p] = 195; data[p + 1] = 170; data[p + 2] = 110;
                        } else {
                            data[p] = 45; data[p + 1] = 115; data[p + 2] = 45;
                        }
                    } else if (n > 0.49) {
                        data[p] = 25; data[p + 1] = 95; data[p + 2] = 150;
                    } else {
                        data[p] = 10; data[p + 1] = 40; data[p + 2] = 105;
                    }
                    data[p + 3] = 255;
                }
            }
        }
        ctx.putImageData(imgData, 0, 0);
    }

    /**
     * Major world metropolitan regions & population corridors [latDeg, lonDeg, radiusDeg, weight]
     * used to synthesize geographically accurate nighttime city lights on Earth's unlit hemisphere.
     * In Three.js SphereGeometry + CanvasTexture (flipY = true), lonDeg in [-180, 180] maps to
     * u = (lonDeg + 180) / 360 and latDeg in [-90, 90] maps to canvas y = ((90 - latDeg) / 180) * h.
     */
    private static readonly EARTH_CITY_CLUSTERS: ReadonlyArray<readonly [number, number, number, number]> = [
        // Europe & Mediterranean
        [51.5, -0.1, 2.4, 1.0], [53.4, -2.2, 1.8, 0.85], [48.85, 2.35, 2.5, 1.0],
        [50.9, 6.9, 3.0, 1.0], [52.3, 4.9, 2.0, 0.95], [52.5, 13.4, 2.3, 0.9],
        [48.1, 11.6, 2.0, 0.82], [47.4, 8.5, 1.7, 0.8], [45.5, 9.2, 2.8, 0.98],
        [41.9, 12.5, 2.1, 0.9], [40.8, 14.3, 1.8, 0.85], [40.4, -3.7, 2.2, 0.92],
        [41.4, 2.2, 1.9, 0.88], [38.7, -9.1, 1.7, 0.82], [48.2, 16.4, 2.0, 0.85],
        [50.1, 14.4, 1.8, 0.8], [52.2, 21.0, 2.3, 0.88], [47.5, 19.0, 1.9, 0.82],
        [44.4, 26.1, 1.8, 0.78], [38.0, 23.7, 1.8, 0.85], [41.0, 29.0, 2.4, 0.98],
        [59.3, 18.1, 1.8, 0.78], [55.7, 12.6, 1.7, 0.78], [59.9, 10.7, 1.5, 0.72],
        [55.75, 37.6, 3.0, 1.0], [59.9, 30.3, 2.1, 0.88], [50.45, 30.5, 2.1, 0.82],
        // Middle East & Africa
        [30.05, 31.25, 2.4, 1.0], [31.2, 29.9, 1.8, 0.9], [26.2, 32.7, 1.8, 0.82],
        [32.1, 34.8, 1.7, 0.9], [33.9, 35.5, 1.4, 0.78], [35.7, 51.4, 2.4, 0.95],
        [25.2, 55.3, 2.0, 0.95], [24.7, 46.7, 2.0, 0.9], [21.5, 39.2, 1.7, 0.82],
        [33.3, 44.4, 1.9, 0.82], [33.6, -7.6, 1.9, 0.82], [36.75, 3.05, 1.8, 0.8],
        [36.8, 10.2, 1.6, 0.78], [6.5, 3.4, 2.3, 0.92], [5.6, -0.2, 1.6, 0.75],
        [-1.3, 36.8, 1.6, 0.72], [-26.2, 28.0, 2.3, 0.9], [-33.9, 18.4, 1.6, 0.78],
        // South, Southeast & East Asia
        [28.6, 77.2, 3.4, 1.0], [26.8, 80.9, 3.0, 0.95], [22.6, 88.36, 2.8, 0.95],
        [19.1, 72.9, 2.6, 1.0], [18.5, 73.85, 2.0, 0.86], [13.0, 77.6, 2.2, 0.9],
        [13.1, 80.3, 2.0, 0.88], [17.4, 78.5, 2.0, 0.86], [23.0, 72.6, 2.0, 0.86],
        [24.86, 67.0, 2.2, 0.9], [31.5, 74.3, 2.4, 0.92], [23.8, 90.4, 2.4, 0.9],
        [13.75, 100.5, 2.3, 0.94], [3.14, 101.7, 1.8, 0.86], [1.35, 103.8, 1.6, 0.95],
        [-6.2, 106.85, 2.5, 0.98], [-7.25, 112.75, 2.3, 0.9], [14.6, 121.0, 2.0, 0.9],
        [10.8, 106.7, 2.0, 0.88], [21.0, 105.85, 1.9, 0.85], [22.3, 114.17, 2.8, 1.0],
        [23.1, 113.26, 2.6, 1.0], [31.23, 121.47, 3.4, 1.0], [32.06, 118.8, 2.5, 0.92],
        [39.9, 116.4, 3.3, 1.0], [39.1, 117.2, 2.5, 0.95], [36.65, 117.0, 2.8, 0.9],
        [34.75, 113.65, 2.8, 0.9], [30.6, 114.3, 2.4, 0.9], [30.6, 104.06, 2.5, 0.92],
        [29.56, 106.55, 2.2, 0.88], [34.26, 108.95, 2.1, 0.85], [41.8, 123.4, 2.2, 0.85],
        [25.03, 121.56, 1.8, 0.94], [37.56, 126.97, 2.4, 1.0], [35.18, 129.07, 1.8, 0.9],
        [35.68, 139.76, 2.8, 1.0], [34.69, 135.5, 2.4, 0.98], [35.18, 136.9, 2.0, 0.92],
        [33.59, 130.4, 1.7, 0.85],
        // Oceania
        [-33.87, 151.2, 1.9, 0.92], [-37.8, 144.96, 1.9, 0.9], [-27.47, 153.02, 1.6, 0.82],
        [-31.95, 115.86, 1.5, 0.78], [-36.85, 174.76, 1.4, 0.75],
        // North America
        [40.71, -74.0, 3.2, 1.0], [42.36, -71.06, 2.3, 0.92], [39.95, -75.16, 2.4, 0.95],
        [38.9, -77.04, 2.4, 0.94], [43.65, -79.38, 2.4, 0.94], [45.5, -73.57, 2.0, 0.88],
        [41.88, -87.63, 3.0, 1.0], [42.33, -83.05, 2.4, 0.9], [39.1, -84.5, 2.4, 0.85],
        [33.75, -84.39, 2.5, 0.92], [25.76, -80.19, 2.1, 0.92], [28.54, -81.38, 2.0, 0.88],
        [29.76, -95.37, 2.5, 0.95], [32.78, -96.8, 2.5, 0.95], [39.74, -104.99, 1.9, 0.84],
        [33.45, -112.07, 2.0, 0.88], [36.17, -115.14, 1.6, 0.88], [34.05, -118.24, 2.8, 1.0],
        [32.72, -117.16, 1.9, 0.88], [37.77, -122.42, 2.4, 0.95], [47.6, -122.33, 2.0, 0.88],
        [49.28, -123.12, 1.8, 0.84], [44.98, -93.26, 2.0, 0.84], [38.63, -90.2, 2.0, 0.82],
        [19.43, -99.13, 2.6, 1.0], [20.67, -103.35, 2.0, 0.86], [25.68, -100.31, 1.8, 0.84],
        // Central & South America
        [4.71, -74.07, 2.0, 0.86], [10.48, -66.9, 1.7, 0.8], [-12.05, -77.04, 1.9, 0.85],
        [-33.45, -70.66, 2.0, 0.88], [-34.6, -58.38, 2.6, 0.96], [-23.55, -46.63, 2.8, 1.0],
        [-22.9, -43.17, 2.3, 0.94], [-19.92, -43.94, 2.0, 0.85], [-15.79, -47.88, 1.8, 0.8],
        [-8.05, -34.88, 1.8, 0.8], [-12.97, -38.5, 1.8, 0.8]
    ];

    /**
     * Generate and cache a 2:1 equirectangular human settlement night-lights intensity texture.
     * Combined in Earth's fragment shader with the 2048x1024 land/coastline roughness mask so
     * city clusters follow exact continental shorelines without extra network assets or GPU readbacks.
     */
    static getEarthNightLightsMap(): THREE.CanvasTexture {
        const key = 'Earth_NightLights';
        if (this.cache.has(key)) {
            return this.cache.get(key)!;
        }

        const isMobile = this.isSmallViewport();
        const w = isMobile ? 512 : 1024;
        const h = isMobile ? 256 : 512;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        const imgData = ctx ? this.safeCreateImageData(ctx, w, h) : null;

        if (ctx && imgData) {
            const data = imgData.data;
            const u32 = this.getUint32View(data, w * h);
            const density = new Float32Array(w * h);
            const fineNoise = this.createNoise(w, h, 5, 0.62, 90821);

            for (let c = 0; c < this.EARTH_CITY_CLUSTERS.length; c++) {
                const [latDeg, lonDeg, radiusDeg, weight] = this.EARTH_CITY_CLUSTERS[c];
                const cx = ((lonDeg + 180) / 360) * w;
                const cy = ((90 - latDeg) / 180) * h;
                const cosLat = Math.max(0.28, Math.cos((latDeg * Math.PI) / 180));
                const rx = (radiusDeg / 360) * w / cosLat;
                const ry = (radiusDeg / 180) * h;
                const reachScale = 2.55;
                const minY = Math.max(0, Math.floor(cy - ry * reachScale));
                const maxY = Math.min(h - 1, Math.ceil(cy + ry * reachScale));
                const spanX = Math.ceil(rx * reachScale);
                const invRx2 = 1 / Math.max(1e-4, rx * rx);
                const invRy2 = 1 / Math.max(1e-4, ry * ry);

                for (let y = minY; y <= maxY; y++) {
                    const dy = y - cy;
                    const dyTerm = dy * dy * invRy2;
                    const rowOffset = y * w;
                    for (let dx = -spanX; dx <= spanX; dx++) {
                        const dist2 = dx * dx * invRx2 + dyTerm;
                        if (dist2 > 6.5) continue;
                        const x = ((Math.round(cx) + dx) % w + w) % w;
                        // Bright pinpoint urban core + wider suburban/highway corridor halo
                        const core = Math.exp(-dist2 * 2.4);
                        const sprawl = Math.exp(-dist2 * 0.52) * 0.48;
                        const val = weight * (core + sprawl);
                        const idx = rowOffset + x;
                        density[idx] = Math.min(1.35, density[idx] + val * (1.0 - density[idx] * 0.42));
                    }
                }
            }

            for (let i = 0; i < w * h; i++) {
                const env = density[i];
                let out = 0;
                if (env > 0.015) {
                    const n = fineNoise[i];
                    // High-frequency town/road network sparkle with solid bright metropolitan centers
                    const hash = (((i * 2654435761) >>> 16) & 255) / 255;
                    const web = Math.max(0, (n - 0.34) * 1.52);
                    const pinpoint = hash > 0.78 ? (hash - 0.78) * 2.6 * env : 0;
                    const coreLock = Math.max(0, env - 0.58) * 1.35;
                    out = Math.min(255, Math.round(Math.min(1, env * web * 1.28 + coreLock + pinpoint) * 255));
                }

                if (u32) {
                    u32[i] = (255 << 24) | (out << 16) | (out << 8) | out;
                } else {
                    const p = i * 4;
                    data[p] = out;
                    data[p + 1] = out;
                    data[p + 2] = out;
                    data[p + 3] = 255;
                }
            }
            ctx.putImageData(imgData, 0, 0);
        }

        const texture = new THREE.CanvasTexture(canvas);
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.ClampToEdgeWrapping;
        texture.anisotropy = TextureGenerator.maxAnisotropy;
        texture.minFilter = THREE.LinearMipmapLinearFilter;
        texture.generateMipmaps = true;
        texture.needsUpdate = true;
        this.cache.set(key, texture);
        return texture;
    }

    private static drawEarthClouds(ctx: CanvasRenderingContext2D, w: number, h: number) {
        const imgData = this.safeCreateImageData(ctx, w, h);
        if (!imgData) return;
        const data = imgData.data;
        const u32 = this.getUint32View(data, w * h);
        const noise1 = this.createNoise(w, h, 6, 0.55, 31337);
        const noise2 = this.createNoise(w, h, 4, 0.65, 32993);
        const noise3 = this.createNoise(w, h, 2, 0.75, 34711);

        // Precompute longitude trig tables so Math.sin is not called 2M times in the inner pixel loop
        const sinLonLut = new Float32Array(w);
        const cosLonLut = new Float32Array(w);
        for (let x = 0; x < w; x++) {
            const angle = (x / w) * Math.PI * 8;
            sinLonLut[x] = Math.sin(angle);
            cosLonLut[x] = Math.cos(angle);
        }

        for (let y = 0; y < h; y++) {
            const lat = y / h; // 0 = North pole, 0.5 = Equator, 1 = South pole

            // Earth atmospheric meteorological circulation belts:
            // 1. ITCZ: Intense equatorial convective cloud band
            const itcz = Math.exp(-Math.pow((lat - 0.5) * 16, 2)) * 0.18;

            // 2. Mid-latitude storm tracks (35 - 55 deg N & S) with cyclonic waves
            const midLatWaveNorth = Math.exp(-Math.pow((lat - 0.28) * 9, 2)) * 0.16;
            const midLatWaveSouth = Math.exp(-Math.pow((lat - 0.72) * 9, 2)) * 0.16;
            const midLatBelts = midLatWaveNorth + midLatWaveSouth;

            // 3. Subtropical high-pressure clear belts (Sahara, Kalahari, oceanic dry zones at ~20-30 deg)
            const dryZoneNorth = Math.exp(-Math.pow((lat - 0.38) * 12, 2)) * 0.12;
            const dryZoneSouth = Math.exp(-Math.pow((lat - 0.62) * 12, 2)) * 0.12;
            const dryZones = dryZoneNorth + dryZoneSouth;

            const latBias = itcz + midLatBelts - dryZones;
            const hasVorticity = midLatBelts > 0.05;
            const sinLat14 = hasVorticity ? Math.sin(lat * 14) * 0.07 : 0;
            const cosLat14 = hasVorticity ? Math.cos(lat * 14) * 0.07 : 0;
            const rowBase = y * w;

            for (let x = 0; x < w; x++) {
                const idx = rowBase + x;
                const cycloneVorticity = hasVorticity
                    ? (sinLonLut[x] * cosLat14 + cosLonLut[x] * sinLat14)
                    : 0;

                // Multi-scale cloud noise synthesis
                const rawN = (noise1[idx] * 0.52 + noise2[idx] * 0.33 + noise3[idx] * 0.15);
                const n = rawN + latBias + cycloneVorticity;

                if (n > 0.53) {
                    let alpha: number;
                    if (n > 0.58) {
                        alpha = Math.min(255, (210 + (n - 0.58) * 450) | 0);
                    } else {
                        const t = (n - 0.53) * 20;
                        alpha = (60 + t * 150) | 0;
                    }

                    if (u32) {
                        u32[idx] = (alpha << 24) | 0x00ffffff;
                    } else {
                        const p = idx * 4;
                        data[p] = 255;
                        data[p + 1] = 255;
                        data[p + 2] = 255;
                        data[p + 3] = alpha;
                    }
                } else if (u32) {
                    u32[idx] = 0x00ffffff;
                } else {
                    const p = idx * 4;
                    data[p] = 255;
                    data[p + 1] = 255;
                    data[p + 2] = 255;
                    data[p + 3] = 0;
                }
            }
        }
        ctx.putImageData(imgData, 0, 0);
    }

    private static drawMars(ctx: CanvasRenderingContext2D, w: number, h: number) {
        const imgData = this.safeCreateImageData(ctx, w, h);
        if (!imgData) return;
        const data = imgData.data;
        const u32 = this.getUint32View(data, w * h);
        const noise = this.createNoise(w, h, 6, 0.52, 41519);
        const fineNoise = this.createNoise(w, h, 3, 0.6, 42899);
        const invW2Pi = (Math.PI * 2) / w;

        for (let y = 0; y < h; y++) {
            const lat = y / h; // 0 = North pole, 1 = South pole
            const nearNorthPole = lat < 0.08;
            const nearSouthPole = lat > 0.92;
            const rowBase = y * w;

            for (let x = 0; x < w; x++) {
                const idx = rowBase + x;
                const n = noise[idx];

                // Base Martian iron-oxide colors
                let r: number;
                let g: number;
                let b: number;

                if (n > 0.58) {
                    // Dark volcanic basaltic provinces (Syrtis Major, Acidalia, etc.)
                    r = (135 + n * 45) | 0;
                    g = (55 + n * 25) | 0;
                    b = (35 + n * 18) | 0;
                } else {
                    // Rusty reddish-ochre desert regolith & sand seas
                    r = (190 + n * 45) | 0;
                    g = (82 + n * 30) | 0;
                    b = (45 + n * 20) | 0;
                }

                // Natural organic polar ice caps with spiral pinwheel chasmata (Chasma Boreale)
                if (nearNorthPole) {
                    const lon = x * invW2Pi;
                    const northSpiral = Math.sin(lon * 3 + (1.0 - lat * 15)) * 0.008;
                    const northCapEdge = 0.035 + (n * 0.015) + northSpiral;

                    if (lat < northCapEdge + 0.02) {
                        const fn = fineNoise[idx];
                        const frostFactor = Math.min(1, Math.max(0, (northCapEdge + 0.02 - lat) / 0.025 * (0.6 + fn * 0.4)));
                        const iceR = 230 + ((fn * 20) | 0);
                        const iceG = 220 + ((fn * 20) | 0);
                        const iceB = 210 + ((fn * 25) | 0);

                        r = (r * (1 - frostFactor) + iceR * frostFactor) | 0;
                        g = (g * (1 - frostFactor) + iceG * frostFactor) | 0;
                        b = (b * (1 - frostFactor) + iceB * frostFactor) | 0;
                    }
                } else if (nearSouthPole) {
                    const lon = x * invW2Pi;
                    const southSpiral = Math.sin(lon * 2 + (lat * 15)) * 0.006;
                    const southCapEdge = 0.965 - (n * 0.012) + southSpiral;

                    if (lat > southCapEdge - 0.02) {
                        const fn = fineNoise[idx];
                        const frostFactor = Math.min(1, Math.max(0, (lat - (southCapEdge - 0.02)) / 0.025 * (0.6 + fn * 0.4)));
                        const iceR = 230 + ((fn * 20) | 0);
                        const iceG = 220 + ((fn * 20) | 0);
                        const iceB = 210 + ((fn * 25) | 0);

                        r = (r * (1 - frostFactor) + iceR * frostFactor) | 0;
                        g = (g * (1 - frostFactor) + iceG * frostFactor) | 0;
                        b = (b * (1 - frostFactor) + iceB * frostFactor) | 0;
                    }
                }

                const cr = r > 255 ? 255 : r;
                const cg = g > 255 ? 255 : g;
                const cb = b > 255 ? 255 : b;
                if (u32) {
                    u32[idx] = (255 << 24) | (cb << 16) | (cg << 8) | cr;
                } else {
                    const p = idx * 4;
                    data[p] = cr;
                    data[p + 1] = cg;
                    data[p + 2] = cb;
                    data[p + 3] = 255;
                }
            }
        }
        ctx.putImageData(imgData, 0, 0);

        // Olympus Mons volcano
        ctx.fillStyle = 'rgba(120, 45, 25, 0.7)';
        ctx.beginPath();
        ctx.arc(w * 0.26, h * 0.43, 24, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(55, 18, 10, 0.8)';
        ctx.beginPath();
        ctx.arc(w * 0.26, h * 0.43, 8, 0, Math.PI * 2);
        ctx.fill();

        // Impact craters in southern highlands
        ctx.fillStyle = 'rgba(45, 15, 10, 0.35)';
        ctx.strokeStyle = 'rgba(215, 120, 80, 0.3)';
        ctx.lineWidth = 1.5;
        let seed = 777;
        const rand = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
        for (let i = 0; i < 120; i++) {
            const cx = rand() * w;
            const cy = (0.45 + rand() * 0.45) * h;
            const cr = 2 + rand() * 12;
            this.drawWrappedCrater(ctx, w, cx, cy, cr, (x, y, rad) => {
                ctx.beginPath();
                ctx.arc(x, y, rad, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
            });
        }
    }

    private static drawJupiter(ctx: CanvasRenderingContext2D, w: number, h: number) {
        const imgData = this.safeCreateImageData(ctx, w, h);
        if (!imgData) return;
        const data = imgData.data;
        const u32 = this.getUint32View(data, w * h);
        const noise = this.createNoise(w, h, 5, 0.5);

        for (let y = 0; y < h; y++) {
            const lat = (y / h) * Math.PI;
            // Characteristic horizontal band turbulence
            const bandBase = (Math.sin(lat * 16) * 0.5 + Math.sin(lat * 32) * 0.2 + 0.7) * 0.5;
            const rowBase = y * w;

            for (let x = 0; x < w; x++) {
                const idx = rowBase + x;
                const n = noise[idx];
                const combined = bandBase + n * 0.3;
                let r: number;
                let g: number;
                let b: number;

                // Belts and zones (russet, ochre, cream, and white)
                if (combined > 0.65) {
                    r = 185 + ((n * 35) | 0);
                    g = 105 + ((n * 30) | 0);
                    b = 65 + ((n * 20) | 0);
                } else if (combined > 0.45) {
                    r = 215 + ((n * 30) | 0);
                    g = 165 + ((n * 30) | 0);
                    b = 120 + ((n * 25) | 0);
                } else {
                    r = 240 + ((n * 15) | 0);
                    g = 220 + ((n * 20) | 0);
                    b = 190 + ((n * 25) | 0);
                }

                if (u32) {
                    u32[idx] = (255 << 24) | (b << 16) | (g << 8) | r;
                } else {
                    const p = idx * 4;
                    data[p] = r;
                    data[p + 1] = g;
                    data[p + 2] = b;
                    data[p + 3] = 255;
                }
            }
        }
        ctx.putImageData(imgData, 0, 0);

        // Draw Great Red Spot (southern hemisphere)
        const grsX = w * 0.62;
        const grsY = h * 0.68;
        const radX = 65;
        const radY = 40;

        const grsGrad = ctx.createRadialGradient(grsX, grsY, 5, grsX, grsY, radX);
        grsGrad.addColorStop(0, 'rgba(215, 65, 30, 0.95)');
        grsGrad.addColorStop(0.6, 'rgba(235, 120, 60, 0.85)');
        grsGrad.addColorStop(1, 'rgba(215, 165, 90, 0.0)');

        ctx.fillStyle = grsGrad;
        ctx.beginPath();
        ctx.ellipse(grsX, grsY, radX, radY, 0, 0, Math.PI * 2);
        ctx.fill();

        // GRS central vortex core
        ctx.fillStyle = 'rgba(180, 45, 20, 0.9)';
        ctx.beginPath();
        ctx.ellipse(grsX - 4, grsY, radX * 0.35, radY * 0.4, 0.1, 0, Math.PI * 2);
        ctx.fill();
    }

    private static drawSaturn(ctx: CanvasRenderingContext2D, w: number, h: number) {
        const imgData = this.safeCreateImageData(ctx, w, h);
        if (!imgData) return;
        const data = imgData.data;
        const u32 = this.getUint32View(data, w * h);
        const noise = this.createNoise(w, h, 4, 0.45);

        for (let y = 0; y < h; y++) {
            const lat = (y / h) * Math.PI;
            const band = Math.sin(lat * 20) * 0.25 + Math.sin(lat * 8) * 0.4;
            const rowBase = y * w;

            for (let x = 0; x < w; x++) {
                const idx = rowBase + x;
                const v = band + noise[idx] * 0.2;
                const r = (220 + v * 30) | 0;
                const g = (195 + v * 35) | 0;
                const b = (145 + v * 30) | 0;

                if (u32) {
                    u32[idx] = (255 << 24) | (b << 16) | (g << 8) | r;
                } else {
                    const p = idx * 4;
                    data[p] = r;
                    data[p + 1] = g;
                    data[p + 2] = b;
                    data[p + 3] = 255;
                }
            }
        }
        ctx.putImageData(imgData, 0, 0);
    }

    private static drawUranus(ctx: CanvasRenderingContext2D, w: number, h: number) {
        const imgData = this.safeCreateImageData(ctx, w, h);
        if (!imgData) return;
        const data = imgData.data;
        const u32 = this.getUint32View(data, w * h);
        const noise = this.createNoise(w, h, 3, 0.4);

        for (let y = 0; y < h; y++) {
            const lat = (y / h) * Math.PI;
            const polarGlow = Math.cos(lat) * 0.15;
            const baseR = 145 + polarGlow * 30;
            const baseG = 215 + polarGlow * 20;
            const rowBase = y * w;

            for (let x = 0; x < w; x++) {
                const idx = rowBase + x;
                const n = noise[idx] * 0.1;
                const r = (baseR + n * 20) | 0;
                const g = (baseG + n * 15) | 0;
                const b = (235 + n * 15) | 0;

                if (u32) {
                    u32[idx] = (255 << 24) | (b << 16) | (g << 8) | r;
                } else {
                    const p = idx * 4;
                    data[p] = r;
                    data[p + 1] = g;
                    data[p + 2] = b;
                    data[p + 3] = 255;
                }
            }
        }
        ctx.putImageData(imgData, 0, 0);
    }

    private static drawNeptune(ctx: CanvasRenderingContext2D, w: number, h: number) {
        const imgData = this.safeCreateImageData(ctx, w, h);
        if (!imgData) return;
        const data = imgData.data;
        const u32 = this.getUint32View(data, w * h);
        const noise = this.createNoise(w, h, 4, 0.5);

        for (let y = 0; y < h; y++) {
            const lat = (y / h) * Math.PI;
            const band = Math.sin(lat * 14) * 0.2;
            const rowBase = y * w;

            for (let x = 0; x < w; x++) {
                const idx = rowBase + x;
                const n = noise[idx];
                const bn = band + n;
                const r = (35 + bn * 30) | 0;
                const g = (80 + bn * 45) | 0;
                const b = (210 + n * 35) | 0;

                if (u32) {
                    u32[idx] = (255 << 24) | (b << 16) | (g << 8) | r;
                } else {
                    const p = idx * 4;
                    data[p] = r;
                    data[p + 1] = g;
                    data[p + 2] = b;
                    data[p + 3] = 255;
                }
            }
        }
        ctx.putImageData(imgData, 0, 0);
    }

    private static drawPluto(ctx: CanvasRenderingContext2D, w: number, h: number) {
        const imgData = this.safeCreateImageData(ctx, w, h);
        if (!imgData) return;
        const data = imgData.data;
        const total = w * h;
        const u32 = this.getUint32View(data, total);
        const noise = this.createNoise(w, h, 6, 0.55);

        for (let idx = 0; idx < total; idx++) {
            const base = 120 + noise[idx] * 80;
            const r = (base + 35) | 0;
            const g = (base * 0.75) | 0;
            const b = (base * 0.6) | 0;
            if (u32) {
                u32[idx] = (255 << 24) | (b << 16) | (g << 8) | r;
            } else {
                const p = idx * 4;
                data[p] = r;
                data[p + 1] = g;
                data[p + 2] = b;
                data[p + 3] = 255;
            }
        }
        ctx.putImageData(imgData, 0, 0);
    }

    private static drawMoon(ctx: CanvasRenderingContext2D, w: number, h: number) {
        const imgData = this.safeCreateImageData(ctx, w, h);
        if (!imgData) return;
        const data = imgData.data;
        const total = w * h;
        const u32 = this.getUint32View(data, total);
        const noise = this.createNoise(w, h, 6, 0.55);

        if (u32) {
            for (let idx = 0; idx < total; idx++) {
                const n = noise[idx];
                const base = (n < 0.45 ? 65 + n * 60 : 140 + n * 90) | 0;
                u32[idx] = 0xFF000000 | (base << 16) | (base << 8) | base;
            }
        } else {
            for (let idx = 0; idx < total; idx++) {
                const n = noise[idx];
                const p = idx * 4;
                const base = (n < 0.45 ? 65 + n * 60 : 140 + n * 90) | 0;
                data[p] = base;
                data[p + 1] = base;
                data[p + 2] = base;
                data[p + 3] = 255;
            }
        }
        ctx.putImageData(imgData, 0, 0);

        // Impact craters and ray systems
        ctx.fillStyle = 'rgba(30, 30, 30, 0.5)';
        ctx.strokeStyle = 'rgba(240, 240, 240, 0.4)';
        ctx.lineWidth = 1.5;

        let seed = 101;
        const rand = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };

        for (let i = 0; i < 400; i++) {
            const cx = rand() * w;
            const cy = (0.05 + rand() * 0.9) * h;
            const r = 2 + rand() * 18;

            this.drawWrappedCrater(ctx, w, cx, cy, r, (x, y, rad) => {
                ctx.beginPath();
                ctx.arc(x, y, rad, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
            });
        }
    }

    private static drawCeres(ctx: CanvasRenderingContext2D, w: number, h: number) {
        this.drawMoon(ctx, w, h);
        // Bright salt spots (Occator crater)
        ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
        ctx.beginPath();
        ctx.arc(w * 0.48, h * 0.42, 6, 0, Math.PI * 2);
        ctx.fill();
    }

    private static drawHaumea(ctx: CanvasRenderingContext2D, w: number, h: number) {
        const imgData = this.safeCreateImageData(ctx, w, h);
        if (!imgData) return;
        const data = imgData.data;
        const total = w * h;
        const u32 = this.getUint32View(data, total);
        const noise = this.createNoise(w, h, 4, 0.5);

        if (u32) {
            for (let i = 0; i < total; i++) {
                const r = (180 + noise[i] * 65) | 0;
                const g = r + 10 > 255 ? 255 : r + 10;
                const b = r + 15 > 255 ? 255 : r + 15;
                u32[i] = 0xFF000000 | (b << 16) | (g << 8) | r;
            }
        } else {
            for (let i = 0; i < total; i++) {
                const n = noise[i];
                const p = i * 4;
                const b = 180 + n * 65;
                data[p] = b;
                data[p + 1] = b + 10;
                data[p + 2] = b + 15;
                data[p + 3] = 255;
            }
        }
        ctx.putImageData(imgData, 0, 0);

        // Dark red spot
        ctx.fillStyle = 'rgba(160, 60, 40, 0.6)';
        ctx.beginPath();
        ctx.arc(w * 0.35, h * 0.5, 30, 0, Math.PI * 2);
        ctx.fill();
    }

    private static drawMakemake(ctx: CanvasRenderingContext2D, w: number, h: number) {
        const imgData = this.safeCreateImageData(ctx, w, h);
        if (!imgData) return;
        const data = imgData.data;
        const total = w * h;
        const u32 = this.getUint32View(data, total);
        const noise = this.createNoise(w, h, 5, 0.5);

        if (u32) {
            for (let i = 0; i < total; i++) {
                const n = noise[i];
                const r = (180 + n * 50) | 0;
                const g = (100 + n * 40) | 0;
                const b = (70 + n * 30) | 0;
                u32[i] = 0xFF000000 | (b << 16) | (g << 8) | r;
            }
        } else {
            for (let i = 0; i < total; i++) {
                const n = noise[i];
                const p = i * 4;
                data[p] = (180 + n * 50) | 0;     // Reddish brown
                data[p + 1] = (100 + n * 40) | 0;
                data[p + 2] = (70 + n * 30) | 0;
                data[p + 3] = 255;
            }
        }
        ctx.putImageData(imgData, 0, 0);
    }

    private static drawIo(ctx: CanvasRenderingContext2D, w: number, h: number) {
        const imgData = this.safeCreateImageData(ctx, w, h);
        if (!imgData) return;
        const data = imgData.data;
        const total = w * h;
        const u32 = this.getUint32View(data, total);
        const noise = this.createNoise(w, h, 5, 0.5);

        if (u32) {
            for (let i = 0; i < total; i++) {
                const n = noise[i];
                const r = (220 + n * 35) | 0;
                const g = (190 + n * 40) | 0;
                const b = (40 + n * 30) | 0;
                u32[i] = 0xFF000000 | (b << 16) | (g << 8) | r;
            }
        } else {
            for (let i = 0; i < total; i++) {
                const n = noise[i];
                const p = i * 4;
                data[p] = (220 + n * 35) | 0;     // Sulfur yellow & orange
                data[p + 1] = (190 + n * 40) | 0;
                data[p + 2] = (40 + n * 30) | 0;
                data[p + 3] = 255;
            }
        }
        ctx.putImageData(imgData, 0, 0);

        // Volcanic calderas (Loki Patera, Pele)
        ctx.fillStyle = 'rgba(80, 20, 10, 0.85)';
        for (let i = 0; i < 40; i++) {
            ctx.beginPath();
            ctx.arc((i * 53) % w, (i * 29) % h, 4 + (i % 6), 0, Math.PI * 2);
            ctx.fill();
        }
    }

    private static drawEuropa(ctx: CanvasRenderingContext2D, w: number, h: number) {
        const imgData = this.safeCreateImageData(ctx, w, h);
        if (!imgData) return;
        const data = imgData.data;
        const total = w * h;
        const u32 = this.getUint32View(data, total);
        const noise = this.createNoise(w, h, 4, 0.4);

        if (u32) {
            for (let i = 0; i < total; i++) {
                const r = (220 + noise[i] * 35) | 0;
                const b = r + 5 > 255 ? 255 : r + 5;
                u32[i] = 0xFF000000 | (b << 16) | (r << 8) | r;
            }
        } else {
            for (let i = 0; i < total; i++) {
                const n = noise[i];
                const p = i * 4;
                const b = 220 + n * 35;
                data[p] = b;
                data[p + 1] = b;
                data[p + 2] = b + 5;
                data[p + 3] = 255;
            }
        }
        ctx.putImageData(imgData, 0, 0);

        // Lineae (reddish-brown cracked ice fractures)
        ctx.strokeStyle = 'rgba(160, 75, 45, 0.65)';
        ctx.lineWidth = 2.5;
        for (let i = 0; i < 30; i++) {
            ctx.beginPath();
            ctx.moveTo((i * 70) % w, (i * 35) % h);
            ctx.bezierCurveTo(
                (i * 70 + 200) % w, (i * 35 + 100) % h,
                (i * 70 + 400) % w, (i * 35 - 80 + h) % h,
                (i * 70 + 600) % w, (i * 35 + 40) % h
            );
            ctx.stroke();
        }
    }

    private static drawGanymede(ctx: CanvasRenderingContext2D, w: number, h: number) {
        const imgData = this.safeCreateImageData(ctx, w, h);
        if (!imgData) return;
        const data = imgData.data;
        const total = w * h;
        const u32 = this.getUint32View(data, total);
        const noise = this.createNoise(w, h, 5, 0.5);

        if (u32) {
            for (let i = 0; i < total; i++) {
                const b = (110 + noise[i] * 80) | 0;
                u32[i] = 0xFF000000 | (b << 16) | ((b + 5) << 8) | (b + 10);
            }
        } else {
            for (let i = 0; i < total; i++) {
                const n = noise[i];
                const p = i * 4;
                const b = 110 + n * 80;
                data[p] = b + 10;
                data[p + 1] = b + 5;
                data[p + 2] = b;
                data[p + 3] = 255;
            }
        }
        ctx.putImageData(imgData, 0, 0);
    }

    private static drawCallisto(ctx: CanvasRenderingContext2D, w: number, h: number) {
        const imgData = this.safeCreateImageData(ctx, w, h);
        if (!imgData) return;
        const data = imgData.data;
        const total = w * h;
        const u32 = this.getUint32View(data, total);
        const noise = this.createNoise(w, h, 6, 0.55);

        if (u32) {
            for (let i = 0; i < total; i++) {
                const b = (70 + noise[i] * 65) | 0;
                u32[i] = 0xFF000000 | (b << 16) | (b << 8) | b;
            }
        } else {
            for (let i = 0; i < total; i++) {
                const n = noise[i];
                const p = i * 4;
                const b = 70 + n * 65;
                data[p] = b;
                data[p + 1] = b;
                data[p + 2] = b;
                data[p + 3] = 255;
            }
        }
        ctx.putImageData(imgData, 0, 0);
    }

    private static drawTitan(ctx: CanvasRenderingContext2D, w: number, h: number) {
        const imgData = this.safeCreateImageData(ctx, w, h);
        if (!imgData) return;
        const data = imgData.data;
        const total = w * h;
        const u32 = this.getUint32View(data, total);
        const noise = this.createNoise(w, h, 3, 0.4);

        if (u32) {
            for (let i = 0; i < total; i++) {
                const n = noise[i];
                const r = (220 + n * 25) | 0;
                const g = (140 + n * 30) | 0;
                const b = (40 + n * 20) | 0;
                u32[i] = 0xFF000000 | (b << 16) | (g << 8) | r;
            }
        } else {
            for (let i = 0; i < total; i++) {
                const n = noise[i];
                const p = i * 4;
                data[p] = (220 + n * 25) | 0;     // Deep orange photochemical haze
                data[p + 1] = (140 + n * 30) | 0;
                data[p + 2] = (40 + n * 20) | 0;
                data[p + 3] = 255;
            }
        }
        ctx.putImageData(imgData, 0, 0);
    }

    private static drawEnceladus(ctx: CanvasRenderingContext2D, w: number, h: number) {
        const imgData = this.safeCreateImageData(ctx, w, h);
        if (!imgData) return;
        const data = imgData.data;
        const total = w * h;
        const u32 = this.getUint32View(data, total);
        const noise = this.createNoise(w, h, 4, 0.4);

        if (u32) {
            for (let i = 0; i < total; i++) {
                const b = (240 + noise[i] * 15) | 0;
                const c = b > 255 ? 255 : b;
                u32[i] = 0xFF000000 | (c << 16) | (c << 8) | c;
            }
        } else {
            for (let i = 0; i < total; i++) {
                const n = noise[i];
                const p = i * 4;
                const b = 240 + n * 15;
                data[p] = b;
                data[p + 1] = b;
                data[p + 2] = b;
                data[p + 3] = 255;
            }
        }
        ctx.putImageData(imgData, 0, 0);

        // Tiger stripes (South polar geyser rifts)
        ctx.strokeStyle = 'rgba(100, 160, 220, 0.7)';
        ctx.lineWidth = 3;
        for (let i = 0; i < 4; i++) {
            ctx.beginPath();
            ctx.moveTo(w * 0.4 + i * 40, h * 0.88);
            ctx.lineTo(w * 0.45 + i * 40, h * 0.96);
            ctx.stroke();
        }
    }

    private static drawTriton(ctx: CanvasRenderingContext2D, w: number, h: number) {
        const imgData = this.safeCreateImageData(ctx, w, h);
        if (!imgData) return;
        const data = imgData.data;
        const total = w * h;
        const u32 = this.getUint32View(data, total);
        const noise = this.createNoise(w, h, 5, 0.5);

        if (u32) {
            for (let i = 0; i < total; i++) {
                const n = noise[i];
                const r = (205 + n * 35) | 0;
                const g = (215 + n * 30) | 0;
                const b = (220 + n * 30) | 0;
                u32[i] = 0xFF000000 | (b << 16) | (g << 8) | r;
            }
        } else {
            for (let i = 0; i < total; i++) {
                const n = noise[i];
                const p = i * 4;
                data[p] = (205 + n * 35) | 0;     // Cantaloupe terrain & nitrogen frost
                data[p + 1] = (215 + n * 30) | 0;
                data[p + 2] = (220 + n * 30) | 0;
                data[p + 3] = 255;
            }
        }
        ctx.putImageData(imgData, 0, 0);
    }

    private static computeIapetusFields(w: number, h: number): {
        bumpField: Float32Array;
        craterFloorMask: Float32Array;
        ridgeMask: Float32Array;
        fineNoise: Float32Array;
        baseNoise: Float32Array;
    } {
        // Synthesizes Iapetus's true spherical topography & Cassini-style geology:
        // - Saturated multi-scale impact cratering + giant ancient scalloped basins (Engelier, Turgis, Gerin, Falsaron, Roland)
        // - Rugged discontinuous equatorial mountain ridge (Toledo Montes / Voyager Mountains) across Cassini Regio
        // - Crater-floor & slope fields used to drive physically realistic thermal-segregation frost/tholin contrast
        const total = w * h;
        const baseNoise = this.createNoise(w, h, 6, 0.56, 81817);
        const fineNoise = this.createNoise(w, h, 4, 0.62, 82997);
        const bumpField = new Float32Array(total);
        const craterFloorMask = new Float32Array(total);
        const ridgeMask = new Float32Array(total);

        const cosLatLut = new Float32Array(h);
        const sinLatLut = new Float32Array(h);
        const latLut = new Float32Array(h);
        for (let y = 0; y < h; y++) {
            const lat = (0.5 - (y + 0.5) / h) * Math.PI;
            latLut[y] = lat;
            cosLatLut[y] = Math.cos(lat);
            sinLatLut[y] = Math.sin(lat);
        }
        const cosPhiLut = new Float32Array(w);
        const sinPhiLut = new Float32Array(w);
        for (let x = 0; x < w; x++) {
            const phi = ((x + 0.5) / w) * Math.PI * 2;
            cosPhiLut[x] = Math.cos(phi);
            sinPhiLut[x] = Math.sin(phi);
        }

        // Fast seamless 3D value noise & ridged fBM on unit sphere coordinates
        const hash3 = (ix: number, iy: number, iz: number): number => {
            let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(iz, 2147483647);
            n = (n ^ (n >>> 13)) >>> 0;
            n = Math.imul(n, 1274126177) >>> 0;
            return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
        };
        const noise3D = (x: number, y: number, z: number): number => {
            const ix = Math.floor(x);
            const iy = Math.floor(y);
            const iz = Math.floor(z);
            const fx = x - ix;
            const fy = y - iy;
            const fz = z - iz;
            const ux = fx * fx * (3 - 2 * fx);
            const uy = fy * fy * (3 - 2 * fy);
            const uz = fz * fz * (3 - 2 * fz);
            const n000 = hash3(ix, iy, iz);
            const n100 = hash3(ix + 1, iy, iz);
            const n010 = hash3(ix, iy + 1, iz);
            const n110 = hash3(ix + 1, iy + 1, iz);
            const n001 = hash3(ix, iy, iz + 1);
            const n101 = hash3(ix + 1, iy, iz + 1);
            const n011 = hash3(ix, iy + 1, iz + 1);
            const n111 = hash3(ix + 1, iy + 1, iz + 1);
            const nx00 = n000 + (n100 - n000) * ux;
            const nx10 = n010 + (n110 - n010) * ux;
            const nx01 = n001 + (n101 - n001) * ux;
            const nx11 = n011 + (n111 - n011) * ux;
            const nxy0 = nx00 + (nx10 - nx00) * uy;
            const nxy1 = nx01 + (nx11 - nx01) * uy;
            return nxy0 + (nxy1 - nxy0) * uz;
        };
        const ridged3D = (x: number, y: number, z: number, octaves: number): number => {
            let val = 0;
            let amp = 0.55;
            let freq = 1;
            let norm = 0;
            for (let o = 0; o < octaves; o++) {
                const n = 1.0 - Math.abs(noise3D(x * freq, y * freq, z * freq) * 2.0 - 1.0);
                val += n * n * amp;
                norm += amp;
                freq *= 2.13;
                amp *= 0.48;
            }
            return val / norm;
        };

        // Base multi-scale icy/dusty regolith roughness
        for (let i = 0; i < total; i++) {
            bumpField[i] = (baseNoise[i] - 0.5) * 0.14 + (fineNoise[i] - 0.5) * 0.09;
        }

        let seed = 16711025; // Cassini discovered Iapetus on Oct 25, 1671
        const rand = () => {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            return seed / 4294967296;
        };
        const randLat = () => Math.asin(Math.max(-0.996, Math.min(0.996, rand() * 2 - 1)));

        const stampCrater = (
            centerU: number,
            centerLat: number,
            angRadius: number,
            depth: number,
            hasPeak: boolean,
            sharpness: number,
            isGiantBasin: boolean = false
        ) => {
            const cPhi = centerU * Math.PI * 2;
            const cCosLat = Math.cos(centerLat);
            const cx = -Math.cos(cPhi) * cCosLat;
            const cy = Math.sin(centerLat);
            const cz = Math.sin(cPhi) * cCosLat;

            const tx = Math.sin(cPhi);
            const tz = Math.cos(cPhi);
            const bx = Math.cos(cPhi) * cy;
            const by = cCosLat;
            const bz = -Math.sin(cPhi) * cy;

            const p2 = rand() * 6.283;
            const p3 = rand() * 6.283;
            const p5 = rand() * 6.283;
            const a2 = (rand() - 0.5) * 0.055;
            const a3 = (rand() - 0.5) * 0.048;
            const a5 = (rand() - 0.5) * 0.032;

            const outerReach = angRadius * (isGiantBasin ? 1.44 : 1.42);
            const minLat = Math.max(-Math.PI * 0.5, centerLat - outerReach);
            const maxLat = Math.min(Math.PI * 0.5, centerLat + outerReach);
            const minY = Math.max(0, Math.floor((0.5 - maxLat / Math.PI) * h));
            const maxY = Math.min(h - 1, Math.ceil((0.5 - minLat / Math.PI) * h));

            const lonHalfSpan = cCosLat > 0.12
                ? Math.min(Math.PI, outerReach / Math.max(0.14, Math.cos(Math.min(Math.PI * 0.48, Math.abs(centerLat) + outerReach))))
                : Math.PI;
            const spanX = Math.ceil((lonHalfSpan / (Math.PI * 2)) * w);
            const centerPx = Math.round(centerU * w);
            const cosOuter = Math.cos(outerReach);
            const useScallop = angRadius > 0.014;

            for (let y = minY; y <= maxY; y++) {
                const cLat = cosLatLut[y];
                const sLat = sinLatLut[y];
                const rowBase = y * w;
                const fullRow = spanX * 2 >= w;
                const dxStart = fullRow ? 0 : -spanX;
                const dxEnd = fullRow ? w - 1 : spanX;

                for (let dx = dxStart; dx <= dxEnd; dx++) {
                    const x = fullRow ? dx : ((centerPx + dx) % w + w) % w;
                    const px = -cosPhiLut[x] * cLat;
                    const py = sLat;
                    const pz = sinPhiLut[x] * cLat;

                    const dot = cx * px + cy * py + cz * pz;
                    if (dot < cosOuter) continue;

                    const ang = Math.acos(Math.max(-1, Math.min(1, dot)));
                    let rNorm: number;
                    if (useScallop) {
                        const localX = (px - cx) * tx + (pz - cz) * tz;
                        const localY = (px - cx) * bx + (py - cy) * by + (pz - cz) * bz;
                        const az = Math.atan2(localY, localX);
                        const scallop = 1.0 + a2 * Math.sin(az * 2 + p2) + a3 * Math.cos(az * 3 + p3) + a5 * Math.sin(az * 5 + p5);
                        rNorm = ang / (angRadius * scallop);
                    } else {
                        rNorm = ang / angRadius;
                    }
                    if (rNorm >= (isGiantBasin ? 1.40 : 1.38)) continue;

                    const idx = rowBase + x;
                    let dh = 0;
                    let preserve = 0.88;

                    if (rNorm < 1.0) {
                        const wallT = Math.pow(rNorm, sharpness);
                        const rimLip = Math.exp(-Math.pow((rNorm - 1.0) / 0.085, 2));
                        dh = -depth * (1.0 - wallT) + depth * 0.35 * rimLip;

                        if (isGiantBasin) {
                            // Terraced slumped cliff walls & rough craggy floor for Engelier / Turgis / Gerin
                            const nCrag = ridged3D(px * 32 + 2.4, py * 32 - 3.1, pz * 32 + 4.7, 3);
                            if (rNorm > 0.76) {
                                const wt = (rNorm - 0.76) / 0.24;
                                dh += Math.sin(wt * Math.PI * 3.0) * depth * 0.11 * Math.sin(wt * Math.PI);
                            } else {
                                dh += (nCrag - 0.45) * depth * 0.24;
                            }
                        }

                        if (hasPeak && rNorm < 0.30) {
                            const peakR = rNorm / 0.30;
                            const peakH = Math.pow(1.0 - peakR, 1.55) * depth * (isGiantBasin ? 0.68 : 0.56);
                            dh += peakH;
                        }
                        preserve = rNorm < 0.84 ? (isGiantBasin ? 0.18 : 0.28) : (0.28 + ((rNorm - 0.84) / 0.16) * 0.54);

                        // Track concave crater floor interior for thermal dark-dust trapping along the boundary
                        const floorWeight = (1.0 - wallT) * Math.min(1.0, depth * 2.8);
                        if (floorWeight > craterFloorMask[idx]) {
                            craterFloorMask[idx] = floorWeight;
                        }
                    } else {
                        const outT = (rNorm - 1.0) / (isGiantBasin ? 0.40 : 0.38);
                        const rimFall = Math.pow(Math.max(0, 1.0 - outT), 2.45);
                        dh = depth * 0.35 * rimFall;
                        preserve = 0.72 + Math.min(1, outT) * 0.28;
                    }

                    bumpField[idx] = bumpField[idx] * preserve + dh;
                }
            }
        };

        // 1. Ancient saturated background craters across Iapetus
        for (let i = 0; i < 20; i++) {
            stampCrater(rand(), randLat(), 0.085 + rand() * 0.065, 0.28 + rand() * 0.12, rand() > 0.4, 2.9, false);
        }
        for (let i = 0; i < 105; i++) {
            stampCrater(rand(), randLat(), 0.038 + rand() * 0.044, 0.26 + rand() * 0.12, rand() > 0.72, 3.3, false);
        }
        for (let i = 0; i < 320; i++) {
            stampCrater(rand(), randLat(), 0.018 + rand() * 0.022, 0.23 + rand() * 0.10, false, 3.5, false);
        }

        // 2. Iconic Named Giant Impact Basins of Iapetus (matched to CelestialBody.applyIapetusShape)
        // Engelier Basin (~504 km in southern bright Saragossa Terra — dominant feature of bright hemisphere!)
        stampCrater(0.80, -0.58, 0.30, 0.48, true, 3.5, true);
        // Gerin Basin (~445 km overlapping south-southwest of Engelier)
        stampCrater(0.71, -0.82, 0.22, 0.38, true, 3.3, true);
        // Turgis Basin (~580 km inside northern Cassini Regio)
        stampCrater(0.52, 0.34, 0.32, 0.46, true, 3.4, true);
        // Falsaron Basin (~424 km near northern transition)
        stampCrater(0.37, 0.56, 0.21, 0.38, true, 3.3, true);
        // Roland Basin (~144 km in northern bright Roncevaux Terra)
        stampCrater(0.89, 0.88, 0.13, 0.34, true, 3.5, false);
        // Abisme & Malun Basins near the equatorial transition
        stampCrater(0.24, 0.09, 0.14, 0.33, true, 3.4, false);
        stampCrater(0.64, -0.22, 0.16, 0.34, true, 3.4, false);

        // 3. Rugged Discontinuous Equatorial Mountain Ridge (Toledo Montes / Voyager Mountains)
        // Concentrated across dark leading hemisphere Cassini Regio (px > -0.20), breaking into craggy massifs
        const ridgeBandMinY = Math.max(0, Math.floor((0.5 - 0.11 / Math.PI) * h));
        const ridgeBandMaxY = Math.min(h - 1, Math.ceil((0.5 + 0.11 / Math.PI) * h));
        for (let y = ridgeBandMinY; y <= ridgeBandMaxY; y++) {
            const lat = latLut[y];
            const absLat = Math.abs(lat);
            const cLat = cosLatLut[y];
            const sLat = sinLatLut[y];
            const rowBase = y * w;
            for (let x = 0; x < w; x++) {
                const px = -cosPhiLut[x] * cLat;
                if (px <= -0.20) continue;
                const pz = sinPhiLut[x] * cLat;
                const lon = Math.atan2(pz, px);

                const spanT = Math.max(0, Math.min(1, (px + 0.20) / 0.46));
                const cassiniSpan = spanT * spanT * (3 - 2 * spanT);
                const peakMod = 0.62
                    + 0.22 * Math.sin(lon * 5 + 0.4)
                    + 0.14 * Math.cos(lon * 11 - 1.1)
                    + 0.08 * Math.sin(lon * 17 + 2.3);
                const ridgeWidth = 0.068 + 0.018 * Math.max(0, peakMod);
                if (absLat >= ridgeWidth) continue;

                const idx = rowBase + x;
                const ridgeFactor = 1.0 - absLat / ridgeWidth;
                const crag = ridged3D(px * 26 + 3.1, sLat * 34 - 1.2, pz * 26 + 5.7, 3);
                const subRidge = ridged3D(px * 64 - 4.3, sLat * 70 + 2.1, pz * 64 - 2.9, 2);
                const hRidge = Math.pow(ridgeFactor, 1.75) * cassiniSpan * Math.max(0.25, peakMod) * (0.28 + 0.34 * crag + 0.14 * subRidge);
                bumpField[idx] += hRidge;
                ridgeMask[idx] = Math.min(1, ridgeFactor * cassiniSpan * (0.55 + 0.65 * crag));
            }
        }

        // 4. Younger crisp craters stamped over ALL terrain (including Engelier/Turgis floors & equatorial ridge!)
        for (let i = 0; i < 85; i++) {
            stampCrater(rand(), randLat(), 0.014 + rand() * 0.024, 0.24 + rand() * 0.11, false, 3.6, false);
        }
        for (let i = 0; i < 520; i++) {
            stampCrater(rand(), randLat(), 0.007 + rand() * 0.012, 0.19 + rand() * 0.09, false, 3.6, false);
        }
        for (let i = 0; i < 1850; i++) {
            stampCrater(rand(), randLat(), 0.0033 + rand() * 0.0056, 0.15 + rand() * 0.08, false, 3.5, false);
        }

        return { bumpField, craterFloorMask, ridgeMask, fineNoise, baseNoise };
    }

    private static iapetusFieldCache: {
        w: number;
        h: number;
        fields: {
            bumpField: Float32Array;
            craterFloorMask: Float32Array;
            ridgeMask: Float32Array;
            fineNoise: Float32Array;
            baseNoise: Float32Array;
        };
    } | null = null;

    private static getIapetusFields(w: number, h: number) {
        if (!this.iapetusFieldCache || this.iapetusFieldCache.w !== w || this.iapetusFieldCache.h !== h) {
            this.iapetusFieldCache = { w, h, fields: this.computeIapetusFields(w, h) };
        }
        return this.iapetusFieldCache.fields;
    }

    private static drawIapetus(ctx: CanvasRenderingContext2D, w: number, h: number) {
        const imgData = this.safeCreateImageData(ctx, w, h);
        if (!imgData) return;
        const data = imgData.data;
        const total = w * h;
        const u32 = this.getUint32View(data, total);

        const { bumpField, craterFloorMask, ridgeMask, fineNoise, baseNoise } = this.getIapetusFields(w, h);

        // Seamless 3D organic noise for Cassini Regio's ovoid boundary & thermal-segregation mottling
        const hash3 = (ix: number, iy: number, iz: number): number => {
            let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(iz, 2147483647);
            n = (n ^ (n >>> 13)) >>> 0;
            n = Math.imul(n, 1274126177) >>> 0;
            return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
        };
        const noise3D = (x: number, y: number, z: number): number => {
            const ix = Math.floor(x);
            const iy = Math.floor(y);
            const iz = Math.floor(z);
            const fx = x - ix;
            const fy = y - iy;
            const fz = z - iz;
            const ux = fx * fx * (3 - 2 * fx);
            const uy = fy * fy * (3 - 2 * fy);
            const uz = fz * fz * (3 - 2 * fz);
            const n000 = hash3(ix, iy, iz);
            const n100 = hash3(ix + 1, iy, iz);
            const n010 = hash3(ix, iy + 1, iz);
            const n110 = hash3(ix + 1, iy + 1, iz);
            const n001 = hash3(ix, iy, iz + 1);
            const n101 = hash3(ix + 1, iy, iz + 1);
            const n011 = hash3(ix, iy + 1, iz + 1);
            const n111 = hash3(ix + 1, iy + 1, iz + 1);
            const nx00 = n000 + (n100 - n000) * ux;
            const nx10 = n010 + (n110 - n010) * ux;
            const nx01 = n001 + (n101 - n001) * ux;
            const nx11 = n011 + (n111 - n011) * ux;
            const nxy0 = nx00 + (nx10 - nx00) * uy;
            const nxy1 = nx01 + (nx11 - nx01) * uy;
            return nxy0 + (nxy1 - nxy0) * uz;
        };
        const fbm3D = (x: number, y: number, z: number, octaves: number): number => {
            let val = 0;
            let amp = 0.5;
            let freq = 1;
            let norm = 0;
            for (let o = 0; o < octaves; o++) {
                val += noise3D(x * freq, y * freq, z * freq) * amp;
                norm += amp;
                freq *= 2.09;
                amp *= 0.5;
            }
            return val / norm;
        };

        const cosLatLut = new Float32Array(h);
        const sinLatLut = new Float32Array(h);
        for (let y = 0; y < h; y++) {
            const lat = (0.5 - (y + 0.5) / h) * Math.PI;
            cosLatLut[y] = Math.cos(lat);
            sinLatLut[y] = Math.sin(lat);
        }
        const cosPhiLut = new Float32Array(w);
        const sinPhiLut = new Float32Array(w);
        for (let x = 0; x < w; x++) {
            const phi = ((x + 0.5) / w) * Math.PI * 2;
            cosPhiLut[x] = Math.cos(phi);
            sinPhiLut[x] = Math.sin(phi);
        }

        const smoothstep = (e0: number, e1: number, v: number) => {
            const t = Math.max(0, Math.min(1, (v - e0) / (e1 - e0)));
            return t * t * (3 - 2 * t);
        };

        for (let y = 0; y < h; y++) {
            const cLat = cosLatLut[y];
            const sLat = sinLatLut[y];
            const absSy = Math.abs(sLat);
            // Smooth polar penalty ensures BOTH poles stay 100% pure bright icy water frost (zero cow-camo poles!)
            const polarPenalty = Math.pow(absSy / 0.72, 2.45);
            const rowBase = y * w;
            const yUp = Math.max(0, y - 1) * w;
            const yDn = Math.min(h - 1, y + 1) * w;
            // Sign of hemisphere for pole-facing vs equator-facing thermal slope segregation
            const hemiSign = sLat >= 0 ? 1 : -1;

            for (let x = 0; x < w; x++) {
                const idx = rowBase + x;
                const px = -cosPhiLut[x] * cLat;
                const py = sLat;
                const pz = sinPhiLut[x] * cLat;

                const xL = x === 0 ? w - 1 : x - 1;
                const xR = x === w - 1 ? 0 : x + 1;
                const hC = bumpField[idx];
                const hUp = bumpField[yUp + x];
                const hDn = bumpField[yDn + x];
                const hAvg = (bumpField[rowBase + xL] + bumpField[rowBase + xR] + hUp + hDn) * 0.25;
                const curvature = Math.max(-14, Math.min(16, (hC - hAvg) * 52));

                // Slope toward equator vs pole: in northern hemisphere (yUp is north/pole),
                // hUp > hDn means terrain slopes DOWN toward equator (warm sun-facing -> traps dark dust!)
                const slopeToEquator = (hUp - hDn) * hemiSign;

                // Ovoid Cassini Regio signed field: strongly positive inside Cassini Regio,
                // strongly negative on trailing bright hemisphere AND both polar caps
                const macroWarp = (fbm3D(px * 2.5 + 1.3, py * 2.5 - 0.9, pz * 2.5 + 2.1, 3) - 0.5) * 0.34;
                const baseEnvelope = (px + 0.14) - polarPenalty * 0.95 + macroWarp;

                // Smooth-edged high-contrast dark fraction (0 = pure bright Roncevaux ice, 1 = deep dark Cassini Regio)
                // Short-circuit outside the transition envelope where thermal segregation cannot flip the clamp
                let darkFrac: number;
                if (baseEnvelope < -0.72) {
                    darkFrac = 0;
                } else if (baseEnvelope > 0.62) {
                    darkFrac = 1;
                } else {
                    const midPatch = (fbm3D(px * 9.5 - 2.4, py * 9.5 + 3.1, pz * 9.5 - 1.7, 3) - 0.5) * 0.30;
                    const fineMottle = (fbm3D(px * 28 + 4.1, py * 28 - 2.7, pz * 28 + 1.9, 2) - 0.5) * 0.20;
                    // Physically inspired thermal segregation (Spencer & Denk 2010):
                    // Warm crater floors & equator-facing scarps trap dark dust; cold pole-facing slopes & sharp rims keep white frost
                    const craterTrap = craterFloorMask[idx] * 0.36;
                    const thermalSlope = Math.max(-0.28, Math.min(0.28, slopeToEquator * 3.8));
                    const polarGuard = smoothstep(0.76, 0.52, absSy); // Suppresses dust near cold polar caps
                    const transitionZone = 1.0 - smoothstep(0.18, 0.72, Math.abs(baseEnvelope));
                    const localSegregation = (midPatch + fineMottle + craterTrap + thermalSlope) * (0.30 + 0.95 * transitionZone) * polarGuard;
                    darkFrac = smoothstep(-0.08, 0.09, baseEnvelope + localSegregation);
                }

                // Subtle cold-slope icy frosting along steep pole-facing scarps of the tallest Cassini Regio ridge peaks
                const ridgeFrost = ridgeMask[idx] * Math.max(0, -slopeToEquator * 3.2 - 0.08) * 0.42;
                darkFrac = Math.max(0, Math.min(1, darkFrac - ridgeFrost));

                // Authentic Cassini ISS colors:
                // Dark Cassini Regio: warm reddish-sepia / dark chocolate-charcoal (NOT flat dead black)
                const regolith = (baseNoise[idx] - 0.5) * 16 + (fineNoise[idx] - 0.5) * 12;
                const apexRedness = Math.max(0, px) * 7;
                const darkR = Math.max(28, Math.min(108, 56 + apexRedness + regolith * 0.55 + curvature * 0.45));
                const darkG = Math.max(24, Math.min(96, 48 + apexRedness * 0.5 + regolith * 0.48 + curvature * 0.40));
                const darkB = Math.max(20, Math.min(84, 39 + regolith * 0.40 + curvature * 0.35));

                // Bright Roncevaux / Saragossa Terra & Poles: dusty silver-white water ice
                const polarSnow = smoothstep(0.62, 0.92, absSy) * 10;
                const iceBase = 204 + polarSnow + regolith * 0.75 + curvature * 0.65;
                const brightR = Math.max(152, Math.min(244, iceBase - 1));
                const brightG = Math.max(154, Math.min(246, iceBase));
                const brightB = Math.max(156, Math.min(249, iceBase + 3));

                // Warm dusty sepia tint right along the subtle feathered transition rim
                const dustHalo = darkFrac * (1.0 - darkFrac) * 4.0;
                const r = Math.max(22, Math.min(246, Math.round(brightR * (1 - darkFrac) + darkR * darkFrac - dustHalo * 6)));
                const g = Math.max(20, Math.min(248, Math.round(brightG * (1 - darkFrac) + darkG * darkFrac - dustHalo * 9)));
                const b = Math.max(18, Math.min(250, Math.round(brightB * (1 - darkFrac) + darkB * darkFrac - dustHalo * 13)));

                if (u32) {
                    u32[idx] = 0xFF000000 | (b << 16) | (g << 8) | r;
                } else {
                    const p = idx * 4;
                    data[p] = r;
                    data[p + 1] = g;
                    data[p + 2] = b;
                    data[p + 3] = 255;
                }
            }
        }
        ctx.putImageData(imgData, 0, 0);
    }

    private static drawIapetusBump(ctx: CanvasRenderingContext2D, w: number, h: number) {
        const imgData = this.safeCreateImageData(ctx, w, h);
        if (!imgData) return;
        const data = imgData.data;
        const total = w * h;
        const u32 = this.getUint32View(data, total);

        const { bumpField } = this.getIapetusFields(w, h);
        this.iapetusFieldCache = null;

        // Map continuous heightfield cleanly across [8..250] for crisp unclipped 3D crater & mountain ridge normals
        for (let i = 0; i < total; i++) {
            const v = Math.max(8, Math.min(250, Math.round(138 + bumpField[i] * 175)));
            if (u32) {
                u32[i] = 0xFF000000 | (v << 16) | (v << 8) | v;
            } else {
                const p = i * 4;
                data[p] = v;
                data[p + 1] = v;
                data[p + 2] = v;
                data[p + 3] = 255;
            }
        }
        ctx.putImageData(imgData, 0, 0);
    }

    private static computeMimasFields(w: number, h: number): {
        bumpField: Float32Array;
        albedoMod: Float32Array;
        baseNoise: Float32Array;
        fineNoise: Float32Array;
    } {
        // Synthesizes a true spherical height-field (saturated multi-scale Cassini-style impact craters +
        // organically terraced Herschel Crater + jagged multi-lobe central mountain massif) used for both
        // Mimas's silvery-ice albedo map and its full-resolution dedicated heightfield bump map.
        const total = w * h;
        const baseNoise = this.createNoise(w, h, 6, 0.56, 178901);
        const fineNoise = this.createNoise(w, h, 4, 0.62, 178907);
        const bumpField = new Float32Array(total);
        const albedoMod = new Float32Array(total);

        // Precompute spherical unit directions per pixel row/column so craters remain circular across latitudes
        const cosLatLut = new Float32Array(h);
        const sinLatLut = new Float32Array(h);
        for (let y = 0; y < h; y++) {
            const lat = (0.5 - (y + 0.5) / h) * Math.PI;
            cosLatLut[y] = Math.cos(lat);
            sinLatLut[y] = Math.sin(lat);
        }
        const cosPhiLut = new Float32Array(w);
        const sinPhiLut = new Float32Array(w);
        for (let x = 0; x < w; x++) {
            const phi = ((x + 0.5) / w) * Math.PI * 2;
            cosPhiLut[x] = Math.cos(phi);
            sinPhiLut[x] = Math.sin(phi);
        }

        // Fast seamless 3D value noise & ridged fBM on unit sphere coordinates (zero polar distortion / periodic petals)
        const hash3 = (ix: number, iy: number, iz: number): number => {
            let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(iz, 2147483647);
            n = (n ^ (n >>> 13)) >>> 0;
            n = Math.imul(n, 1274126177) >>> 0;
            return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
        };
        const noise3D = (x: number, y: number, z: number): number => {
            const ix = Math.floor(x);
            const iy = Math.floor(y);
            const iz = Math.floor(z);
            const fx = x - ix;
            const fy = y - iy;
            const fz = z - iz;
            const ux = fx * fx * (3 - 2 * fx);
            const uy = fy * fy * (3 - 2 * fy);
            const uz = fz * fz * (3 - 2 * fz);
            const n000 = hash3(ix, iy, iz);
            const n100 = hash3(ix + 1, iy, iz);
            const n010 = hash3(ix, iy + 1, iz);
            const n110 = hash3(ix + 1, iy + 1, iz);
            const n001 = hash3(ix, iy, iz + 1);
            const n101 = hash3(ix + 1, iy, iz + 1);
            const n011 = hash3(ix, iy + 1, iz + 1);
            const n111 = hash3(ix + 1, iy + 1, iz + 1);
            const nx00 = n000 + (n100 - n000) * ux;
            const nx10 = n010 + (n110 - n010) * ux;
            const nx01 = n001 + (n101 - n001) * ux;
            const nx11 = n011 + (n111 - n011) * ux;
            const nxy0 = nx00 + (nx10 - nx00) * uy;
            const nxy1 = nx01 + (nx11 - nx01) * uy;
            return nxy0 + (nxy1 - nxy0) * uz;
        };
        const fbm3D = (x: number, y: number, z: number, octaves: number): number => {
            let val = 0;
            let amp = 0.5;
            let freq = 1;
            let norm = 0;
            for (let o = 0; o < octaves; o++) {
                val += noise3D(x * freq, y * freq, z * freq) * amp;
                norm += amp;
                freq *= 2.07;
                amp *= 0.5;
            }
            return val / norm;
        };
        const ridged3D = (x: number, y: number, z: number, octaves: number): number => {
            let val = 0;
            let amp = 0.55;
            let freq = 1;
            let norm = 0;
            for (let o = 0; o < octaves; o++) {
                const n = 1.0 - Math.abs(noise3D(x * freq, y * freq, z * freq) * 2.0 - 1.0);
                val += n * n * amp;
                norm += amp;
                freq *= 2.13;
                amp *= 0.48;
            }
            return val / norm;
        };

        // Base multi-scale icy regolith undulations (subtle regional albedo mottling, zero dark blobs)
        for (let i = 0; i < total; i++) {
            bumpField[i] = (baseNoise[i] - 0.5) * 0.14 + (fineNoise[i] - 0.5) * 0.10;
            albedoMod[i] = (baseNoise[i] - 0.5) * 22 + (fineNoise[i] - 0.5) * 11;
        }

        // Deterministic PRNG for power-law saturated Cassini-style cratering across Mimas
        let seed = 1789421;
        const rand = () => {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            return seed / 4294967296;
        };

        const stampCrater = (
            centerU: number,
            centerLat: number,
            angRadius: number,
            depth: number,
            hasPeak: boolean,
            rimBright: number,
            sharpness: number
        ) => {
            const cPhi = centerU * Math.PI * 2;
            const cCosLat = Math.cos(centerLat);
            const cx = -Math.cos(cPhi) * cCosLat;
            const cy = Math.sin(centerLat);
            const cz = Math.sin(cPhi) * cCosLat;

            const tx = Math.sin(cPhi);
            const tz = Math.cos(cPhi);
            const bx = Math.cos(cPhi) * cy;
            const by = cCosLat;
            const bz = -Math.sin(cPhi) * cy;

            const p2 = rand() * 6.283;
            const p3 = rand() * 6.283;
            const p5 = rand() * 6.283;
            const a2 = (rand() - 0.5) * 0.055;
            const a3 = (rand() - 0.5) * 0.048;
            const a5 = (rand() - 0.5) * 0.032;

            const outerReach = angRadius * 1.46;
            const minLat = Math.max(-Math.PI * 0.5, centerLat - outerReach);
            const maxLat = Math.min(Math.PI * 0.5, centerLat + outerReach);
            const minY = Math.max(0, Math.floor((0.5 - maxLat / Math.PI) * h));
            const maxY = Math.min(h - 1, Math.ceil((0.5 - minLat / Math.PI) * h));

            const lonHalfSpan = cCosLat > 0.12
                ? Math.min(Math.PI, outerReach / Math.max(0.14, Math.cos(Math.min(Math.PI * 0.48, Math.abs(centerLat) + outerReach))))
                : Math.PI;
            const spanX = Math.ceil((lonHalfSpan / (Math.PI * 2)) * w);
            const centerPx = Math.round(centerU * w);
            const cosOuter = Math.cos(outerReach);
            const useScallop = angRadius > 0.015;

            for (let y = minY; y <= maxY; y++) {
                const cLat = cosLatLut[y];
                const sLat = sinLatLut[y];
                const rowBase = y * w;
                const fullRow = spanX * 2 >= w;
                const dxStart = fullRow ? 0 : -spanX;
                const dxEnd = fullRow ? w - 1 : spanX;

                for (let dx = dxStart; dx <= dxEnd; dx++) {
                    const x = fullRow ? dx : ((centerPx + dx) % w + w) % w;
                    const px = -cosPhiLut[x] * cLat;
                    const py = sLat;
                    const pz = sinPhiLut[x] * cLat;

                    const dot = cx * px + cy * py + cz * pz;
                    if (dot < cosOuter) continue;

                    const ang = Math.acos(Math.max(-1, Math.min(1, dot)));
                    let rNorm: number;
                    if (useScallop) {
                        const localX = (px - cx) * tx + (pz - cz) * tz;
                        const localY = (px - cx) * bx + (py - cy) * by + (pz - cz) * bz;
                        const az = Math.atan2(localY, localX);
                        const scallop = 1.0 + a2 * Math.sin(az * 2 + p2) + a3 * Math.cos(az * 3 + p3) + a5 * Math.sin(az * 5 + p5);
                        rNorm = ang / (angRadius * scallop);
                    } else {
                        rNorm = ang / angRadius;
                    }
                    if (rNorm >= 1.42) continue;

                    const idx = rowBase + x;
                    let dh = 0;
                    let da = 0;
                    let preserve = 0.88;

                    if (rNorm < 1.0) {
                        // Steep sharp-walled lunar/icy impact bowl (high exponent gives crisp rim cliff edge)
                        const wallT = Math.pow(rNorm, sharpness);
                        const rimLip = Math.exp(-Math.pow((rNorm - 1.0) / 0.085, 2));
                        dh = -depth * (1.0 - wallT) + depth * 0.36 * rimLip;
                        // Subtle natural icy albedo modulation (avoid uniform chalk-white outline rings)
                        const scarp = Math.exp(-Math.pow((rNorm - 0.95) / 0.11, 2));
                        da = -depth * 6.0 * (1.0 - wallT) + rimBright * 0.32 * scarp;
                        preserve = rNorm < 0.84 ? 0.28 : (0.28 + ((rNorm - 0.84) / 0.16) * 0.54);

                        if (hasPeak && rNorm < 0.32) {
                            const peakR = rNorm / 0.32;
                            const peakH = Math.pow(1.0 - peakR, 1.75) * depth * 0.58;
                            dh += peakH;
                            da += peakH * 14;
                        }
                    } else {
                        // Crisp raised exterior rim ridge tapering cleanly into surrounding terrain
                        const outT = (rNorm - 1.0) / 0.40;
                        const rimFall = Math.pow(Math.max(0, 1.0 - outT), 2.4);
                        dh = depth * 0.36 * rimFall;
                        da = rimBright * 0.30 * rimFall;
                        preserve = 0.72 + Math.min(1, outT) * 0.28;
                    }

                    bumpField[idx] = bumpField[idx] * preserve + dh;
                    albedoMod[idx] = albedoMod[idx] * (0.70 + 0.30 * preserve) + da;
                }
            }
        };

        // 1. Pre-Herschel saturated ancient & mature craters (uniform spherical distribution via asin(2u-1))
        const randLat = () => Math.asin(Math.max(-0.996, Math.min(0.996, rand() * 2 - 1)));
        for (let i = 0; i < 24; i++) {
            stampCrater(rand(), randLat(), 0.080 + rand() * 0.075, 0.32 + rand() * 0.14, rand() > 0.45, 9, 2.9);
        }
        for (let i = 0; i < 110; i++) {
            stampCrater(rand(), randLat(), 0.040 + rand() * 0.044, 0.30 + rand() * 0.14, rand() > 0.72, 10, 3.3);
        }
        for (let i = 0; i < 340; i++) {
            stampCrater(rand(), randLat(), 0.019 + rand() * 0.022, 0.26 + rand() * 0.12, false, 9, 3.5);
        }
        for (let i = 0; i < 950; i++) {
            stampCrater(rand(), randLat(), 0.009 + rand() * 0.011, 0.21 + rand() * 0.10, false, 8, 3.6);
        }

        // 2. Colossal Herschel Crater (exact match to CelestialBody.applyMimasShape: u = 0.42, lat = 0, angRadius = 0.345 rad)
        const hU = 0.42;
        const hPhi = hU * Math.PI * 2;
        const hCx = -Math.cos(hPhi);
        const hCy = 0;
        const hCz = Math.sin(hPhi);
        const hTx = Math.sin(hPhi);
        const hTz = Math.cos(hPhi);
        const hRadius = 0.345;
        const hOuter = hRadius * 1.54;

        const hMinY = Math.max(0, Math.floor((0.5 - hOuter / Math.PI) * h));
        const hMaxY = Math.min(h - 1, Math.ceil((0.5 + hOuter / Math.PI) * h));
        const hSpanX = Math.ceil((hOuter / (Math.PI * 2)) * w * 1.25);
        const hCenterPx = Math.round(hU * w);
        const cosHOuter = Math.cos(hOuter);

        for (let y = hMinY; y <= hMaxY; y++) {
            const cLat = cosLatLut[y];
            const sLat = sinLatLut[y];
            const rowBase = y * w;
            for (let dx = -hSpanX; dx <= hSpanX; dx++) {
                const x = ((hCenterPx + dx) % w + w) % w;
                const px = -cosPhiLut[x] * cLat;
                const py = sLat;
                const pz = sinPhiLut[x] * cLat;

                const dot = hCx * px + hCy * py + hCz * pz;
                if (dot < cosHOuter) continue;

                const idx = rowBase + x;
                const ang = Math.acos(Math.max(-1, Math.min(1, dot)));
                const localX = (px - hCx) * hTx + (pz - hCz) * hTz;
                const localY = py;
                const az = Math.atan2(localY, localX);

                // Seamless 3D organic noise — zero periodic petals or symmetrical star peaks
                const nRim = fbm3D(px * 9.5 + 3.1, py * 9.5 - 1.7, pz * 9.5 + 2.3, 3) - 0.5;
                const rimWarp = 1.0
                    + 0.036 * Math.sin(az * 2 + 0.9)
                    + 0.028 * Math.cos(az * 3 - 0.5)
                    + 0.022 * Math.sin(az * 5 + 1.4)
                    + 0.014 * Math.cos(az * 7 - 0.8)
                    + nRim * 0.055;
                const rNorm = ang / (hRadius * rimWarp);
                if (rNorm >= 1.50) continue;

                const nFloor = ridged3D(px * 26 + 5.4, py * 26 + 1.9, pz * 26 - 4.2, 3);
                const nCrag = ridged3D(px * 58 - 3.7, py * 58 + 4.1, pz * 58 - 1.8, 3);
                const nFine = fbm3D(px * 44 - 2.1, py * 44 + 7.3, pz * 44 + 3.6, 2) - 0.5;

                if (rNorm < 1.0) {
                    // Organic slumped icy landslide chutes along the steep inner wall (radial-stretched 3D noise)
                    const uxAz = Math.cos(az);
                    const uyAz = Math.sin(az);
                    const chuteNoise = fbm3D(uxAz * 5.2 + 1.4, uyAz * 5.2 - 2.8, rNorm * 1.6 + 0.7, 3);
                    const fineChute = fbm3D(uxAz * 15.0 - 3.2, uyAz * 15.0 + 1.1, rNorm * 2.8, 3);

                    let bowlH: number;
                    let wallIce = 0;
                    if (rNorm > 0.72) {
                        const wt = (rNorm - 0.72) / 0.28; // 0 at floor edge, 1 at sharp rim crest
                        // Irregular discontinuous slumped cliff terraces & craggy fractured wall chutes
                        const terraceShift = (chuteNoise - 0.5) * 0.44;
                        const terracePhase = (wt + terraceShift) * Math.PI * 3.0;
                        const terraceStep = Math.sin(terracePhase) * 0.075 * Math.sin(wt * Math.PI);
                        const chuteGroove = ((fineChute - 0.5) * 0.12 + (nCrag - 0.5) * 0.085) * Math.sin(wt * Math.PI);
                        // Knife-sharp rim crest peak right at rNorm = 1.0
                        const rimCrest = Math.exp(-Math.pow((1.0 - wt) / 0.11, 2)) * 0.17;
                        bowlH = -0.52 + Math.pow(wt, 1.55) * 0.84 + terraceStep + chuteGroove + rimCrest;
                        // Bright fresh water-ice streaks on steeper wall scarps
                        const wallMask = Math.sin(wt * Math.PI);
                        wallIce = wallMask * (4.0 + 16.0 * Math.max(0, chuteNoise - 0.42) + 9.0 * Math.max(0, fineChute - 0.48));
                    } else {
                        // Broad craggy hummocky icy floor (packed with impact melt ridges & micro-roughness)
                        const ft = rNorm / 0.72;
                        bowlH = -0.56 + ft * ft * 0.04 + (nFloor - 0.45) * 0.19 + (nCrag - 0.48) * 0.09 + nFine * 0.07;
                    }

                    // Prominent asymmetric craggy multi-lobe central mountain massif matching applyMimasShape
                    let peakH = 0;
                    if (rNorm < 0.34) {
                        const lx = localX / hRadius;
                        const ly = localY / hRadius;
                        const d1 = Math.hypot((lx - 0.018) * 1.12, (ly - 0.012) * 0.92);
                        const d2 = Math.hypot((lx + 0.072) * 1.02, (ly + 0.036) * 1.22);
                        const d3 = Math.hypot((lx - 0.062) * 1.28, (ly + 0.054) * 1.08);
                        const p1 = d1 < 0.25 ? Math.pow(1.0 - d1 / 0.25, 1.35) * 0.74 : 0;
                        const p2 = d2 < 0.19 ? Math.pow(1.0 - d2 / 0.19, 1.45) * 0.46 : 0;
                        const p3 = d3 < 0.17 ? Math.pow(1.0 - d3 / 0.17, 1.50) * 0.38 : 0;
                        const peakRidge = ridged3D(px * 34 - 4.1, py * 34 + 2.2, pz * 34 + 6.7, 3);
                        const rawPeak = Math.max(p1, Math.max(p2, p3) + p1 * 0.35);
                        peakH = rawPeak * (0.64 + 0.62 * peakRidge);
                    }

                    bumpField[idx] = bumpField[idx] * 0.12 + bowlH + peakH;

                    // Authentic bright Cassini icy albedo: Herschel's floor stays silver-grey (NOT dark!)
                    // while exposed upper icy scarps and rocky central summit catch subtle bright albedo lift
                    const subtleFloorAO = -4.5 * (1.0 - Math.pow(rNorm, 2.4));
                    const peakBright = peakH * 20.0;
                    albedoMod[idx] = albedoMod[idx] * 0.42 + subtleFloorAO + wallIce + peakBright + (nFloor - 0.5) * 9.0;
                } else if (rNorm < 1.38) {
                    // Crisp raised outer rim & hummocky ejecta apron fading organically into cratered plains
                    const outT = (rNorm - 1.0) / 0.38;
                    const rimDecay = Math.pow(1.0 - outT, 2.2);
                    const ejectaNoise = fbm3D(Math.cos(az) * 4.5 + 6.2, Math.sin(az) * 4.5 - 1.5, outT * 2.2, 3);
                    const hummock = ((nFloor - 0.45) * 0.16 + (nCrag - 0.48) * 0.08) * rimDecay;
                    const blendOld = 0.24 + 0.76 * outT;
                    bumpField[idx] = bumpField[idx] * blendOld + (0.38 * rimDecay + hummock);
                    albedoMod[idx] += rimDecay * (5.0 + 13.0 * ejectaNoise);
                }
            }
        }

        // 3. Post-Herschel crisp younger impacts stamped across ALL terrain (including Herschel's floor, walls & rim!)
        // Notable craters breaking Herschel's southern rim & pockmarking its floor (as seen in Cassini ISS imagery)
        stampCrater(0.402, -0.310, 0.044, 0.34, false, 12, 3.6);
        stampCrater(0.448, 0.275, 0.030, 0.29, false, 11, 3.6);
        stampCrater(0.394, 0.070, 0.025, 0.27, false, 10, 3.6);
        stampCrater(0.438, -0.105, 0.023, 0.26, false, 10, 3.6);
        stampCrater(0.408, -0.155, 0.018, 0.23, false, 9, 3.6);
        stampCrater(0.428, 0.165, 0.019, 0.23, false, 9, 3.6);
        stampCrater(0.382, -0.085, 0.017, 0.22, false, 9, 3.6);
        stampCrater(0.454, -0.020, 0.020, 0.24, false, 9, 3.6);

        for (let i = 0; i < 95; i++) {
            stampCrater(rand(), randLat(), 0.014 + rand() * 0.024, 0.24 + rand() * 0.12, false, 10, 3.6);
        }
        for (let i = 0; i < 450; i++) {
            stampCrater(rand(), randLat(), 0.007 + rand() * 0.011, 0.19 + rand() * 0.09, false, 8, 3.6);
        }
        for (let i = 0; i < 1600; i++) {
            stampCrater(rand(), randLat(), 0.0034 + rand() * 0.0055, 0.15 + rand() * 0.08, false, 7, 3.5);
        }

        return { bumpField, albedoMod, baseNoise, fineNoise };
    }

    private static mimasFieldCache: {
        w: number;
        h: number;
        fields: { bumpField: Float32Array; albedoMod: Float32Array; baseNoise: Float32Array; fineNoise: Float32Array };
    } | null = null;

    private static getMimasFields(w: number, h: number) {
        if (!this.mimasFieldCache || this.mimasFieldCache.w !== w || this.mimasFieldCache.h !== h) {
            this.mimasFieldCache = { w, h, fields: this.computeMimasFields(w, h) };
        }
        return this.mimasFieldCache.fields;
    }

    private static drawMimas(ctx: CanvasRenderingContext2D, w: number, h: number) {
        const imgData = this.safeCreateImageData(ctx, w, h);
        if (!imgData) return;
        const data = imgData.data;
        const total = w * h;
        const u32 = this.getUint32View(data, total);

        const { bumpField, albedoMod, fineNoise } = this.getMimasFields(w, h);

        // Render authentic silvery-grey Cassini water-ice albedo (zero painted dark-gray crater blobs
        // or chalky uniform white outlines; crisp 3D shadows & sunlit cliffs come from geometry + Mimas_bump.webp)
        for (let y = 0; y < h; y++) {
            const rowBase = y * w;
            const yUp = Math.max(0, y - 1) * w;
            const yDn = Math.min(h - 1, y + 1) * w;
            for (let x = 0; x < w; x++) {
                const idx = rowBase + x;
                const xL = x === 0 ? w - 1 : x - 1;
                const xR = x === w - 1 ? 0 : x + 1;

                const hC = bumpField[idx];
                const hAvg = (bumpField[rowBase + xL] + bumpField[rowBase + xR] + bumpField[yUp + x] + bumpField[yDn + x]) * 0.25;
                // Subtle high-frequency edge gleam & pit micro-AO without bright chalky ring artifacts
                const curvature = Math.max(-14, Math.min(16, (hC - hAvg) * 58));
                const regolithGrit = (fineNoise[idx] - 0.5) * 14;

                const baseGrey = 172 + albedoMod[idx] + curvature + regolithGrit;
                const r = Math.max(108, Math.min(240, Math.round(baseGrey - 1)));
                const g = Math.max(110, Math.min(242, Math.round(baseGrey)));
                const b = Math.max(113, Math.min(246, Math.round(baseGrey + 3)));

                if (u32) {
                    u32[idx] = 0xFF000000 | (b << 16) | (g << 8) | r;
                } else {
                    const p = idx * 4;
                    data[p] = r;
                    data[p + 1] = g;
                    data[p + 2] = b;
                    data[p + 3] = 255;
                }
            }
        }
        ctx.putImageData(imgData, 0, 0);
    }

    private static drawMimasBump(ctx: CanvasRenderingContext2D, w: number, h: number) {
        const imgData = this.safeCreateImageData(ctx, w, h);
        if (!imgData) return;
        const data = imgData.data;
        const total = w * h;
        const u32 = this.getUint32View(data, total);

        const { bumpField } = this.getMimasFields(w, h);
        // Release cached intermediate heightfield once both albedo and bump have been extracted
        this.mimasFieldCache = null;

        // Map continuous heightfield cleanly across [12..246] for crisp unclipped 3D bump normals
        for (let i = 0; i < total; i++) {
            const v = Math.max(8, Math.min(250, Math.round(142 + bumpField[i] * 175)));
            if (u32) {
                u32[i] = 0xFF000000 | (v << 16) | (v << 8) | v;
            } else {
                const p = i * 4;
                data[p] = v;
                data[p + 1] = v;
                data[p + 2] = v;
                data[p + 3] = 255;
            }
        }
        ctx.putImageData(imgData, 0, 0);
    }

    private static drawGenericPlanet(ctx: CanvasRenderingContext2D, w: number, h: number, name: string) {
        const imgData = this.safeCreateImageData(ctx, w, h);
        if (!imgData) return;
        const data = imgData.data;
        const total = w * h;
        const u32 = this.getUint32View(data, total);
        const noise = this.createNoise(w, h, 4, 0.5, this.hashSeed(name));

        if (u32) {
            for (let i = 0; i < total; i++) {
                const b = (120 + noise[i] * 80) | 0;
                u32[i] = 0xFF000000 | (b << 16) | (b << 8) | b;
            }
        } else {
            for (let i = 0; i < total; i++) {
                const p = i * 4;
                const b = (120 + noise[i] * 80) | 0;
                data[p] = b;
                data[p + 1] = b;
                data[p + 2] = b;
                data[p + 3] = 255;
            }
        }
        ctx.putImageData(imgData, 0, 0);
    }

    /**
     * Radial ring texture generator (Cassini division, A/B/C rings, Encke gap)
     * Uses 1024x4 resolution with full trilinear mipmaps + anisotropic filtering so grazing-angle
     * ring planes never shimmer or alias.
     */
    static getRingTexture(name: string): THREE.CanvasTexture {
        const key = `${name}_Rings`;
        if (this.cache.has(key)) {
            return this.cache.get(key)!;
        }

        const width = 1024;
        const height = 4;
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');

        const texture = new THREE.CanvasTexture(canvas);
        texture.wrapS = THREE.ClampToEdgeWrapping;
        texture.wrapT = THREE.ClampToEdgeWrapping;
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = TextureGenerator.maxAnisotropy;
        texture.minFilter = THREE.LinearMipmapLinearFilter;
        texture.magFilter = THREE.LinearFilter;
        texture.generateMipmaps = true;
        texture.needsUpdate = true;
        this.cache.set(key, texture);

        if (!ctx) return texture;

        const imgData = this.safeCreateImageData(ctx, width, height);
        if (!imgData) return texture;
        const data = imgData.data;

        for (let x = 0; x < width; x++) {
            const t = x / width; // 0 at inner radius, 1 at outer radius
            let r = 215, g = 195, b = 155, alpha = 0;

            if (name === 'Saturn') {
                // C Ring (inner, translucent dusty charcoal-amber): 0.0 to 0.25
                if (t < 0.25) {
                    const cWave = Math.sin(t * 260) * 14;
                    alpha = Math.max(0, Math.min(255, Math.floor(t * 4 * 115 + cWave)));
                    r = 164; g = 148; b = 126;
                }
                // B Ring (main, bright, high optical depth with fine Cassini ringlets): 0.25 to 0.63
                else if (t < 0.63) {
                    const ringlet = Math.sin(t * 210) * 18 + Math.sin(t * 590) * 9;
                    alpha = Math.min(250, Math.floor(232 + Math.sin(t * 95) * 14));
                    r = Math.min(255, Math.floor(228 + ringlet));
                    g = Math.min(255, Math.floor(208 + ringlet));
                    b = Math.min(255, Math.floor(168 + ringlet));
                }
                // Cassini Division (Huygens gap): 0.63 to 0.71
                else if (t < 0.71) {
                    alpha = 12;
                    r = 58; g = 48; b = 40;
                }
                // A Ring (outer bright icy ring with Encke & Keeler gaps): 0.71 to 0.98
                else if (t < 0.98) {
                    if (t > 0.895 && t < 0.915) {
                        // Encke Gap
                        alpha = 8;
                    } else if (t > 0.962 && t < 0.968) {
                        // Keeler Gap
                        alpha = 14;
                    } else {
                        const aWave = Math.sin(t * 280) * 12;
                        alpha = Math.floor(188 + aWave * 0.5);
                        r = Math.min(255, Math.floor(212 + aWave));
                        g = Math.min(255, Math.floor(192 + aWave));
                        b = Math.min(255, Math.floor(158 + aWave));
                    }
                }
                // Faint F-ring / outer feathering
                else {
                    alpha = Math.max(0, Math.floor((1.0 - t) * 50 * 48));
                }
            } else {
                // Uranus / Neptune / ice-giant narrow ringlets
                const band1 = (t > 0.24 && t < 0.34) ? 120 : 0;
                const band2 = (t > 0.45 && t < 0.58) ? 145 : 0;
                const epsilon = (t > 0.74 && t < 0.88) ? 185 : 0;
                alpha = Math.max(band1, band2, epsilon);
                r = 182; g = 206; b = 228;
            }

            for (let y = 0; y < height; y++) {
                const p = (y * width + x) * 4;
                data[p] = r;
                data[p + 1] = g;
                data[p + 2] = b;
                data[p + 3] = alpha;
            }
        }

        ctx.putImageData(imgData, 0, 0);
        return texture;
    }
}
