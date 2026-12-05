import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
} as const

function resolveSafeFile(baseDir: string, relPath: string): string | null {
  if (!relPath) {
    return null
  }
  let decoded: string
  try {
    decoded = decodeURIComponent(relPath)
  } catch {
    return null
  }
  const cleanRel = decoded.replace(/^\/+/, '')
  if (!cleanRel) {
    return null
  }
  const rootResolved = path.resolve(baseDir)
  const targetResolved = path.resolve(rootResolved, cleanRel)
  if (!targetResolved.startsWith(rootResolved + path.sep)) {
    return null
  }
  try {
    return fs.existsSync(targetResolved) && fs.statSync(targetResolved).isFile()
      ? targetResolved
      : null
  } catch {
    return null
  }
}

function isHtmlNavigation(method: string | undefined, acceptHeader: string | undefined): boolean {
  if (method !== 'GET' && method !== 'HEAD') {
    return false
  }
  return (acceptHeader ?? '').includes('text/html')
}

function isViteInternalPath(pathname: string, relPath: string): boolean {
  return (
    pathname.startsWith('/@') ||
    pathname.startsWith('/__') ||
    pathname.startsWith('/src/') ||
    pathname.startsWith('/node_modules/') ||
    relPath.startsWith('@') ||
    relPath.startsWith('__') ||
    relPath.startsWith('src/') ||
    relPath.startsWith('node_modules/')
  )
}

function notFoundFallbackPlugin(): Plugin {
  return {
    name: 'solar-system-404-fallback',
    configureServer(server) {
      const rootDir = server.config.root
      const publicDir = server.config.publicDir
      const base = server.config.base.endsWith('/') ? server.config.base : `${server.config.base}/`
      const baseNoSlash = base.length > 1 ? base.slice(0, -1) : '/'
      const notFoundTemplatePath = path.resolve(rootDir, '404.html')

      server.middlewares.use(async (req, res, next) => {
        if (!req.url || !isHtmlNavigation(req.method, req.headers.accept)) {
          return next()
        }

        const queryIdx = req.url.indexOf('?')
        const pathname = queryIdx === -1 ? req.url : req.url.slice(0, queryIdx)
        const query = queryIdx === -1 ? '' : req.url.slice(queryIdx)

        if (baseNoSlash !== '/' && pathname === baseNoSlash) {
          res.statusCode = 302
          res.setHeader('Location', `${base}${query}`)
          res.end()
          return
        }

        if (!pathname.startsWith(base)) {
          return next()
        }

        const relPath = pathname.slice(base.length)
        if (
          relPath === '' ||
          relPath === 'index.html' ||
          relPath === '404.html' ||
          isViteInternalPath(pathname, relPath) ||
          resolveSafeFile(publicDir, relPath)
        ) {
          return next()
        }

        try {
          const rawHtml = fs.readFileSync(notFoundTemplatePath, 'utf-8')
          const html = await server.transformIndexHtml(req.url, rawHtml)
          res.statusCode = 404
          res.setHeader('Content-Type', 'text/html; charset=utf-8')
          res.end(req.method === 'HEAD' ? undefined : html)
        } catch (err) {
          next(err)
        }
      })
    },
    configurePreviewServer(server) {
      const outDir = path.resolve(server.config.root, server.config.build.outDir)
      const base = server.config.base.endsWith('/') ? server.config.base : `${server.config.base}/`
      const baseNoSlash = base.length > 1 ? base.slice(0, -1) : '/'
      const builtNotFoundPath = path.join(outDir, '404.html')

      server.middlewares.use((req, res, next) => {
        if (!req.url || !isHtmlNavigation(req.method, req.headers.accept)) {
          return next()
        }

        const queryIdx = req.url.indexOf('?')
        const pathname = queryIdx === -1 ? req.url : req.url.slice(0, queryIdx)
        const query = queryIdx === -1 ? '' : req.url.slice(queryIdx)

        if (baseNoSlash !== '/' && pathname === baseNoSlash) {
          res.statusCode = 302
          res.setHeader('Location', `${base}${query}`)
          res.end()
          return
        }

        if (!pathname.startsWith(base)) {
          return next()
        }

        const relPath = pathname.slice(base.length)
        if (
          relPath === '' ||
          relPath === 'index.html' ||
          relPath === '404.html' ||
          resolveSafeFile(outDir, relPath)
        ) {
          return next()
        }

        if (!fs.existsSync(builtNotFoundPath)) {
          return next()
        }

        try {
          const html = fs.readFileSync(builtNotFoundPath, 'utf-8')
          res.statusCode = 404
          res.setHeader('Content-Type', 'text/html; charset=utf-8')
          res.end(req.method === 'HEAD' ? undefined : html)
        } catch (err) {
          next(err)
        }
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  base: '/solar-system-3d/',
  plugins: [notFoundFallbackPlugin()],
  resolve: {
    tsconfigPaths: true,
  },
  server: {
    port: 5173,
    headers: SECURITY_HEADERS,
  },
  preview: {
    port: 4173,
    strictPort: true,
    headers: SECURITY_HEADERS,
  },
  optimizeDeps: {
    entries: ['index.html'],
  },
  build: {
    target: 'baseline-widely-available',
    cssCodeSplit: true,
    chunkSizeWarningLimit: 600,
    sourcemap: false,
    rolldownOptions: {
      input: {
        main: path.resolve(__dirname, 'index.html'),
        notFound: path.resolve(__dirname, '404.html'),
      },
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'three-addons',
              test: /node_modules[\\/]three[\\/](?:examples|addons)[\\/]/,
              priority: 30,
            },
            {
              name: 'three-core',
              test: /node_modules[\\/]three[\\/]/,
              priority: 20,
            },
          ],
        },
      },
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    css: false,
    clearMocks: true,
    restoreMocks: true,
    testTimeout: 15000,
    include: ['src/**/*.{test,spec}.{ts,tsx}', 'scripts/**/*.{test,spec}.{js,mjs}'],
    reporters: ['default', 'vitest-sonar-reporter'],
    outputFile: {
      'vitest-sonar-reporter': './coverage/sonar-report.xml',
    },
    coverage: {
      provider: 'v8',
      reporter: ['text', 'text-summary', 'lcov', 'json-summary'],
      reportsDirectory: './coverage',
      thresholds: {
        lines: 80,
        statements: 80,
        functions: 80,
        branches: 70,
      },
      exclude: [
        'node_modules/**',
        'dist/**',
        'src/test/**',
        'src/types/**',
        'src/styles/**',
        '**/*.scss',
        '**/*.css',
        '**/*.test.{ts,tsx}',
        '**/*.spec.{ts,tsx}',
        'scripts/**',
        '**/*.d.ts',
      ],
    },
  },
})
