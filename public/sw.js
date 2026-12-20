const CACHE_NAME = 'solar-system'

const PRECACHE_URLS = [
  './',
  './index.html',
  './404.html',
  './manifest.webmanifest',
  './favicon-32x32.png',
  './icon-192.png',
  './textures/earth_equirectangular.webp',
  './textures/earth_roughness.webp',
  './textures/earth_lights.webp',
  './textures/milky_way.webp',
  './textures/planets/Mercury_bump.webp',
  './textures/planets/Mars_bump.webp',
]

function isCacheableResponse(response) {
  return Boolean(response && response.status === 200 && response.type === 'basic')
}

function cacheInBackground(event, cacheKey, response) {
  if (!isCacheableResponse(response)) {
    return
  }
  const clone = response.clone()
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.put(cacheKey, clone))
      .catch(() => {}),
  )
}

function getScopePathname() {
  const scopeUrl = self.registration?.scope || self.location.href
  const pathname = new URL(scopeUrl).pathname
  return pathname.endsWith('/') ? pathname : `${pathname}/`
}

function isRootNavigation(url) {
  const scopePath = getScopePathname()
  return (
    url.pathname === scopePath ||
    url.pathname === `${scopePath}index.html` ||
    `${url.pathname}/` === scopePath
  )
}

function isImmutableStaticPath(pathname) {
  return (
    pathname.includes('/assets/') ||
    pathname.includes('/textures/') ||
    pathname.includes('/images/') ||
    pathname.includes('/flags/') ||
    pathname.endsWith('.png') ||
    pathname.endsWith('.ico') ||
    pathname.endsWith('.webp') ||
    pathname.endsWith('.woff2')
  )
}

function createOfflineResponse() {
  return new Response('Offline', {
    status: 503,
    statusText: 'Service Unavailable',
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  })
}

function handleNavigationFetch(event, request, url) {
  const isRoot = isRootNavigation(url)
  const cacheKey = isRoot ? './index.html' : request

  event.respondWith(
    fetch(request)
      .then((response) => {
        cacheInBackground(event, cacheKey, response)
        return response
      })
      .catch(() =>
        caches.match(request).then((matched) => {
          if (matched) {
            return matched
          }
          return caches
            .match(isRoot ? './index.html' : './404.html')
            .then((fallback) => fallback || caches.match('./index.html'))
            .then((resolved) => resolved || createOfflineResponse())
        }),
      ),
  )
}

function handleImmutableStaticFetch(event, request) {
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) {
        return cached
      }
      return fetch(request)
        .then((response) => {
          cacheInBackground(event, request, response)
          return response
        })
        .catch(() => Response.error())
    }),
  )
}

function handleStaleWhileRevalidateFetch(event, request) {
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          cacheInBackground(event, request, response)
          return response
        })
        .catch(() => cached || Response.error())

      if (cached) {
        event.waitUntil(networkFetch)
        return cached
      }
      return networkFetch
    }),
  )
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => Promise.allSettled(PRECACHE_URLS.map((asset) => cache.add(asset))))
      .catch(() => {})
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || request.headers?.has?.('range')) {
    return
  }

  const url = new URL(request.url)
  if (url.origin !== self.location.origin || url.pathname.endsWith('/sw.js')) {
    return
  }

  // Network-first for HTML navigation, cache-first for immutable static assets,
  // stale-while-revalidate for mutable same-origin metadata
  if (request.mode === 'navigate') {
    handleNavigationFetch(event, request, url)
    return
  }

  if (isImmutableStaticPath(url.pathname)) {
    handleImmutableStaticFetch(event, request)
    return
  }

  handleStaleWhileRevalidateFetch(event, request)
})
