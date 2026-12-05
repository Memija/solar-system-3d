const CACHE_NAME = 'solar-system-v14'

self.addEventListener('install', (event) => {
  self.skipWaiting()
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        cache
          .addAll([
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
          ])
          .catch(() => {}),
      ),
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
  if (request.method !== 'GET') {
    return
  }
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) {
    return
  }

  // Network-first for HTML navigation, stale-while-revalidate for hashed assets & media
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const clone = response.clone()
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone))
          }
          return response
        })
        .catch(() =>
          caches.match(request).then((res) => {
            if (res) {
              return res
            }
            const scopePath = new URL(self.registration.scope).pathname
            const isRootNav =
              url.pathname === scopePath ||
              url.pathname === `${scopePath}index.html` ||
              `${url.pathname}/` === scopePath
            return caches
              .match(isRootNav ? './index.html' : './404.html')
              .then((fallback) => fallback || caches.match('./index.html'))
          }),
        ),
    )
    return
  }

  // Cache-first without background revalidation for immutable content-hashed bundles
  // and static textures/icons (eliminates redundant warm-boot fetch + CacheStorage writes)
  const pathname = url.pathname
  const isImmutableStatic =
    pathname.includes('/assets/') ||
    pathname.includes('/textures/') ||
    pathname.includes('/flags/') ||
    pathname.endsWith('.png') ||
    pathname.endsWith('.ico')

  if (isImmutableStatic) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) {
          return cached
        }
        return fetch(request).then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone()
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone))
          }
          return response
        })
      }),
    )
    return
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone()
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone))
          }
          return response
        })
        .catch(() => cached)
      return cached || networkFetch
    }),
  )
})
