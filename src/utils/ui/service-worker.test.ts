import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { describe, expect, it, vi } from 'vitest'

import { AVAILABLE_LOCALES } from '../../i18n/locale-meta'

interface MockResponseInit {
  status?: number
  statusText?: string
  type?: ResponseType
  body?: string
  headers?: Record<string, string>
}

interface MockResponse {
  status: number
  statusText: string
  ok: boolean
  type: ResponseType
  body: string
  headers: Headers
  clone: () => MockResponse
}

function createMockResponse(init: MockResponseInit = {}): MockResponse {
  const status = init.status ?? 200
  const response: MockResponse = {
    status,
    statusText: init.statusText ?? 'OK',
    ok: status >= 200 && status < 300,
    type: init.type ?? 'basic',
    body: init.body ?? '',
    headers: new Headers(init.headers),
    clone: () => createMockResponse(init),
  }
  return response
}

class MockResponseCtor {
  public readonly status: number
  public readonly statusText: string
  public readonly ok: boolean
  public readonly type: ResponseType
  public readonly body: string
  public readonly headers: Headers

  constructor(body = '', init: MockResponseInit = {}) {
    this.status = init.status ?? 200
    this.statusText = init.statusText ?? 'OK'
    this.ok = this.status >= 200 && this.status < 300
    this.type = init.type ?? 'basic'
    this.body = body
    this.headers = new Headers(init.headers)
  }

  clone(): MockResponse {
    return createMockResponse({
      status: this.status,
      statusText: this.statusText,
      type: this.type,
      body: this.body,
    })
  }

  static error(): MockResponse {
    return createMockResponse({ status: 0, statusText: '', type: 'error' })
  }
}

interface SwTestHarness {
  listeners: Map<string, (event: unknown) => void>
  cachesStore: Map<string, Map<string, MockResponse>>
  fetchMock: ReturnType<typeof vi.fn>
  skipWaiting: ReturnType<typeof vi.fn>
  claim: ReturnType<typeof vi.fn>
  dispatchFetch: (request: { url: string; method?: string; mode?: string; headers?: Headers }) => {
    responded: boolean
    responsePromise: Promise<MockResponse> | null
    waitPromises: Promise<unknown>[]
  }
}

function normalizeCacheKey(key: string | { url: string }): string {
  return typeof key === 'string' ? key : key.url
}

function loadServiceWorkerHarness(): SwTestHarness {
  const swSource = fs.readFileSync(path.resolve(process.cwd(), 'public/sw.js'), 'utf8')
  const listeners = new Map<string, (event: unknown) => void>()
  const cachesStore = new Map<string, Map<string, MockResponse>>()
  const fetchMock = vi.fn()
  const skipWaiting = vi.fn(() => Promise.resolve())
  const claim = vi.fn(() => Promise.resolve())

  const cachesMock = {
    open: vi.fn(async (name: string) => {
      let bucket = cachesStore.get(name)
      if (!bucket) {
        bucket = new Map<string, MockResponse>()
        cachesStore.set(name, bucket)
      }
      return {
        add: vi.fn(async (url: string) => {
          const res = (await fetchMock(url)) as MockResponse
          if (!res || !res.ok) {
            throw new Error(`Failed precache: ${url}`)
          }
          bucket.set(url, res)
        }),
        put: vi.fn(async (req: string | { url: string }, res: MockResponse) => {
          bucket.set(normalizeCacheKey(req), res)
        }),
      }
    }),
    keys: vi.fn(async () => Array.from(cachesStore.keys())),
    delete: vi.fn(async (name: string) => cachesStore.delete(name)),
    match: vi.fn(async (req: string | { url: string }) => {
      const key = normalizeCacheKey(req)
      for (const bucket of cachesStore.values()) {
        if (bucket.has(key)) {
          return bucket.get(key)
        }
      }
      return undefined
    }),
  }

  const sandboxSelf = {
    location: new URL('https://memija.github.io/solar-system-3d/sw.js'),
    registration: { scope: 'https://memija.github.io/solar-system-3d/' },
    clients: { claim },
    skipWaiting,
    addEventListener: (type: string, handler: (event: unknown) => void) => {
      listeners.set(type, handler)
    },
  }

  const context = vm.createContext({
    self: sandboxSelf,
    caches: cachesMock,
    fetch: fetchMock,
    URL,
    Headers,
    Response: MockResponseCtor,
  })
  vm.runInContext(swSource, context, { filename: 'public/sw.js' })

  const dispatchFetch = (reqInit: {
    url: string
    method?: string
    mode?: string
    headers?: Headers
  }) => {
    const waitPromises: Promise<unknown>[] = []
    let responsePromise: Promise<MockResponse> | null = null
    const request = {
      url: reqInit.url,
      method: reqInit.method ?? 'GET',
      mode: reqInit.mode ?? 'cors',
      headers: reqInit.headers ?? new Headers(),
    }
    const fetchHandler = listeners.get('fetch')
    fetchHandler?.({
      request,
      respondWith: (p: Promise<MockResponse>) => {
        responsePromise = Promise.resolve(p)
      },
      waitUntil: (p: Promise<unknown>) => {
        waitPromises.push(Promise.resolve(p))
      },
    })
    return {
      responded: responsePromise !== null,
      responsePromise,
      waitPromises,
    }
  }

  return { listeners, cachesStore, fetchMock, skipWaiting, claim, dispatchFetch }
}

function walkFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      walkFiles(full, out)
    } else {
      out.push(full)
    }
  }
  return out
}

describe('public/sw.js', () => {
  it('precaches resiliently on install even when one asset fails and calls skipWaiting', async () => {
    const harness = loadServiceWorkerHarness()
    harness.fetchMock.mockImplementation(async (url: string) => {
      if (url === './textures/milky_way.webp') {
        return createMockResponse({ status: 500 })
      }
      return createMockResponse({ status: 200, body: url })
    })

    const waitPromises: Promise<unknown>[] = []
    harness.listeners.get('install')?.({
      waitUntil: (p: Promise<unknown>) => waitPromises.push(p),
    })
    await Promise.all(waitPromises)

    expect(harness.skipWaiting).toHaveBeenCalledTimes(1)
    const activeCache = Array.from(harness.cachesStore.values())[0]
    expect(activeCache.has('./index.html')).toBe(true)
    expect(activeCache.has('./404.html')).toBe(true)
    expect(activeCache.has('./textures/milky_way.webp')).toBe(false)
  })

  it('evicts old caches on activate and claims clients', async () => {
    const harness = loadServiceWorkerHarness()
    harness.cachesStore.set('solar-system-v16', new Map())
    harness.cachesStore.set('solar-system', new Map())

    const waitPromises: Promise<unknown>[] = []
    harness.listeners.get('activate')?.({
      waitUntil: (p: Promise<unknown>) => waitPromises.push(p),
    })
    await Promise.all(waitPromises)

    expect(harness.cachesStore.has('solar-system-v16')).toBe(false)
    expect(harness.cachesStore.has('solar-system')).toBe(true)
    expect(harness.claim).toHaveBeenCalledTimes(1)
  })

  it('bypasses non-GET, cross-origin, sw.js, and Range requests', () => {
    const harness = loadServiceWorkerHarness()

    expect(
      harness.dispatchFetch({
        url: 'https://memija.github.io/solar-system-3d/index.html',
        method: 'POST',
      }).responded,
    ).toBe(false)
    expect(
      harness.dispatchFetch({
        url: 'https://example.com/solar-system-3d/index.html',
      }).responded,
    ).toBe(false)
    expect(
      harness.dispatchFetch({
        url: 'https://memija.github.io/solar-system-3d/sw.js',
      }).responded,
    ).toBe(false)
    expect(
      harness.dispatchFetch({
        url: 'https://memija.github.io/solar-system-3d/textures/moon.webp',
        headers: new Headers({ range: 'bytes=0-100' }),
      }).responded,
    ).toBe(false)
  })

  it('uses network-first for HTML navigations, refreshes ./index.html for root queries, and falls back offline', async () => {
    const harness = loadServiceWorkerHarness()
    const bucket = new Map<string, MockResponse>()
    bucket.set('./index.html', createMockResponse({ body: 'cached-index' }))
    bucket.set('./404.html', createMockResponse({ body: 'cached-404' }))
    harness.cachesStore.set('solar-system', bucket)

    // Online root query caches under ./index.html
    harness.fetchMock.mockResolvedValueOnce(createMockResponse({ body: 'fresh-index' }))
    const onlineRoot = harness.dispatchFetch({
      url: 'https://memija.github.io/solar-system-3d/?body=Mars',
      mode: 'navigate',
    })
    const res1 = await onlineRoot.responsePromise!
    await Promise.all(onlineRoot.waitPromises)
    expect(res1.body).toBe('fresh-index')
    expect(bucket.get('./index.html')?.body).toBe('fresh-index')

    // Online 404 is returned without overwriting cache
    harness.fetchMock.mockResolvedValueOnce(createMockResponse({ status: 404, body: 'missing' }))
    const online404 = harness.dispatchFetch({
      url: 'https://memija.github.io/solar-system-3d/unknown',
      mode: 'navigate',
    })
    const res404 = await online404.responsePromise!
    await Promise.all(online404.waitPromises)
    expect(res404.status).toBe(404)
    expect(bucket.has('https://memija.github.io/solar-system-3d/unknown')).toBe(false)

    // Offline root query resolves to ./index.html
    harness.fetchMock.mockRejectedValueOnce(new Error('offline'))
    const offlineRoot = harness.dispatchFetch({
      url: 'https://memija.github.io/solar-system-3d/?body=Saturn',
      mode: 'navigate',
    })
    expect((await offlineRoot.responsePromise!).body).toBe('fresh-index')

    // Offline unknown route resolves to ./404.html
    harness.fetchMock.mockRejectedValueOnce(new Error('offline'))
    const offlineUnknown = harness.dispatchFetch({
      url: 'https://memija.github.io/solar-system-3d/deep/lost',
      mode: 'navigate',
    })
    expect((await offlineUnknown.responsePromise!).body).toBe('cached-404')

    // Offline with empty cache returns a 503 Response (never undefined)
    harness.cachesStore.clear()
    harness.fetchMock.mockRejectedValueOnce(new Error('offline'))
    const offlineEmpty = harness.dispatchFetch({
      url: 'https://memija.github.io/solar-system-3d/',
      mode: 'navigate',
    })
    const emptyRes = await offlineEmpty.responsePromise!
    expect(emptyRes.status).toBe(503)
  })

  it('serves immutable static assets cache-first and avoids caching partial/error responses', async () => {
    const harness = loadServiceWorkerHarness()
    const imgUrl = 'https://memija.github.io/solar-system-3d/images/800px-Europa.webp'

    // Miss -> fetch 200 basic -> cached
    harness.fetchMock.mockResolvedValueOnce(
      createMockResponse({ status: 200, body: 'europa-webp' }),
    )
    const miss = harness.dispatchFetch({ url: imgUrl })
    expect((await miss.responsePromise!).body).toBe('europa-webp')
    await Promise.all(miss.waitPromises)

    // Hit -> served from cache without network call
    harness.fetchMock.mockClear()
    const hit = harness.dispatchFetch({ url: imgUrl })
    expect((await hit.responsePromise!).body).toBe('europa-webp')
    expect(harness.fetchMock).not.toHaveBeenCalled()

    // Partial 206 response is never cached
    const fontUrl = 'https://memija.github.io/solar-system-3d/assets/font.woff2'
    harness.fetchMock.mockResolvedValueOnce(createMockResponse({ status: 206, body: 'partial' }))
    const partial = harness.dispatchFetch({ url: fontUrl })
    expect((await partial.responsePromise!).status).toBe(206)
    await Promise.all(partial.waitPromises)
    expect(harness.cachesStore.get('solar-system')?.has(fontUrl)).toBe(false)

    // Offline miss returns Response.error()
    const missingUrl = 'https://memija.github.io/solar-system-3d/textures/missing.webp'
    harness.fetchMock.mockRejectedValueOnce(new Error('offline'))
    const offlineMiss = harness.dispatchFetch({ url: missingUrl })
    expect((await offlineMiss.responsePromise!).type).toBe('error')
  })

  it('uses stale-while-revalidate for mutable resources with waitUntil and safe offline fallback', async () => {
    const harness = loadServiceWorkerHarness()
    const manifestUrl = 'https://memija.github.io/solar-system-3d/manifest.webmanifest'
    const bucket = new Map<string, MockResponse>()
    bucket.set(manifestUrl, createMockResponse({ body: 'v1' }))
    harness.cachesStore.set('solar-system', bucket)

    // Stale hit returns v1 immediately and updates cache to v2 in waitUntil
    harness.fetchMock.mockResolvedValueOnce(createMockResponse({ body: 'v2' }))
    const swrHit = harness.dispatchFetch({ url: manifestUrl })
    expect((await swrHit.responsePromise!).body).toBe('v1')
    expect(swrHit.waitPromises.length).toBeGreaterThan(0)
    await Promise.all(swrHit.waitPromises)
    expect(bucket.get(manifestUrl)?.body).toBe('v2')

    // Cache miss while offline resolves to Response.error() instead of undefined
    const otherUrl = 'https://memija.github.io/solar-system-3d/robots.txt'
    harness.fetchMock.mockRejectedValueOnce(new Error('offline'))
    const swrOfflineMiss = harness.dispatchFetch({ url: otherUrl })
    expect((await swrOfflineMiss.responsePromise!).type).toBe('error')
  })
})

describe('public/ asset & metadata integrity', () => {
  const rootDir = process.cwd()
  const publicDir = path.resolve(rootDir, 'public')

  it('keeps every PRECACHE_URLS entry in public/sw.js backed by an existing file', () => {
    const swSource = fs.readFileSync(path.join(publicDir, 'sw.js'), 'utf8')
    const match = swSource.match(/const PRECACHE_URLS = \[([\s\S]*?)\]/)
    expect(match).not.toBeNull()
    const urls = [...match![1].matchAll(/'([^']+)'/g)].map((m) => m[1])
    expect(urls.length).toBeGreaterThan(0)

    for (const rel of urls) {
      if (rel === './') {
        expect(fs.existsSync(path.join(rootDir, 'index.html'))).toBe(true)
        continue
      }
      const cleanRel = rel.replace(/^\.\//, '')
      const existsInRoot = fs.existsSync(path.join(rootDir, cleanRel))
      const existsInPublic = fs.existsSync(path.join(publicDir, cleanRel))
      expect(existsInRoot || existsInPublic, `Missing precache asset: ${rel}`).toBe(true)
    }
  })

  it('has a valid manifest.webmanifest with matching icon files, dimensions, and separate purposes', () => {
    const manifest = JSON.parse(
      fs.readFileSync(path.join(publicDir, 'manifest.webmanifest'), 'utf8'),
    ) as {
      id?: string
      name: string
      short_name: string
      icons: Array<{ src: string; sizes: string; type: string; purpose?: string }>
    }

    expect(manifest.id).toBe('./')
    expect(manifest.name).toBe('Solar System Observatory')
    expect(manifest.name.length).toBeLessThanOrEqual(30)
    expect(manifest.short_name).toBe('Solar System')
    expect(manifest.short_name.length).toBeLessThanOrEqual(12)
    expect(manifest.icons.length).toBeGreaterThanOrEqual(3)

    for (const icon of manifest.icons) {
      expect(icon.purpose).not.toBe('any maskable')
      const iconPath = path.join(publicDir, icon.src)
      expect(fs.existsSync(iconPath), `Missing manifest icon: ${icon.src}`).toBe(true)
      if (icon.type === 'image/png') {
        const buf = fs.readFileSync(iconPath)
        expect(buf.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
        const width = buf.readUInt32BE(16)
        const height = buf.readUInt32BE(20)
        expect(`${width}x${height}`).toBe(icon.sizes)
      }
    }
  })

  it('keeps public/flags synced with AVAILABLE_LOCALES and public/images synced with src/data', () => {
    const diskFlags = fs.readdirSync(path.join(publicDir, 'flags')).sort()
    const expectedFlags = AVAILABLE_LOCALES.map((meta) => meta.flagFile).sort()
    expect(diskFlags).toEqual(expectedFlags)

    const dataFiles = walkFiles(path.join(rootDir, 'src/data')).filter(
      (f) => !f.endsWith('.test.ts'),
    )
    const dataCorpus = dataFiles.map((f) => fs.readFileSync(f, 'utf8')).join('\n')
    const referencedImages = new Set(
      [
        ...dataCorpus.matchAll(
          /'(images\/[^']+?\.(?:webp|gif|png|jpg))'|"(images\/[^"]+?\.(?:webp|gif|png|jpg))"/g,
        ),
      ].map((m) => m[1] ?? m[2]),
    )
    const diskImages = new Set(
      fs.readdirSync(path.join(publicDir, 'images')).map((f) => `images/${f}`),
    )

    expect([...referencedImages].filter((ref) => !diskImages.has(ref))).toEqual([])
    expect([...diskImages].filter((file) => !referencedImages.has(file))).toEqual([])
  })

  it('ensures every .webp asset in public/ has a valid RIFF/WEBP header and robots.txt is present', () => {
    const webpFiles = walkFiles(publicDir).filter((f) => f.endsWith('.webp'))
    expect(webpFiles.length).toBeGreaterThan(100)
    for (const file of webpFiles) {
      const header = fs.readFileSync(file).subarray(0, 12)
      expect(header.subarray(0, 4).toString('ascii'), `Invalid RIFF header: ${file}`).toBe('RIFF')
      expect(header.subarray(8, 12).toString('ascii'), `Invalid WEBP header: ${file}`).toBe('WEBP')
    }

    const robots = fs.readFileSync(path.join(publicDir, 'robots.txt'), 'utf8')
    expect(robots).toContain('User-agent: *')
    expect(robots).toContain('Allow: /')
  })
})
