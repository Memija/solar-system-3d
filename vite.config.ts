import { createHash } from 'node:crypto'
import fsp from 'node:fs/promises'
import type { IncomingMessage, OutgoingHttpHeaders, ServerResponse } from 'node:http'
import path from 'node:path'
import process from 'node:process'
import type { Connect, Plugin, ResolvedConfig } from 'vite'
import { minify, preprocessCSS, transformWithOxc } from 'vite'
import { defineConfig } from 'vitest/config'

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
} as const

interface NotFoundMiddlewareOptions {
  middlewares: Connect.Server
  rawBase: string
  templatePath: string
  headers: OutgoingHttpHeaders | undefined
  transformHtml?: (rawHtml: string, originalUrl: string) => Promise<string>
}

function normalizeBase(rawBase: string): { base: string; baseNoSlash: string } {
  const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`
  const baseNoSlash = base.length > 1 ? base.slice(0, -1) : '/'
  return { base, baseNoSlash }
}

function splitUrl(url: string): { pathname: string; query: string } {
  const queryIdx = url.indexOf('?')
  return queryIdx === -1
    ? { pathname: url, query: '' }
    : { pathname: url.slice(0, queryIdx), query: url.slice(queryIdx) }
}

function isGetOrHead(method: string | undefined): boolean {
  return method === 'GET' || method === 'HEAD'
}

function isHtmlNavigation(req: IncomingMessage): boolean {
  return isGetOrHead(req.method) && (req.headers.accept ?? '').includes('text/html')
}

function applyHeaders(res: ServerResponse, headers: OutgoingHttpHeaders | undefined): void {
  if (!headers) {
    return
  }
  for (const [name, value] of Object.entries(headers)) {
    if (value !== undefined) {
      res.setHeader(name, value)
    }
  }
}

function isNodeErrorWithCode(err: unknown, code: string): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: unknown }).code === code
  )
}

function registerNotFoundMiddlewares({
  middlewares,
  rawBase,
  templatePath,
  headers,
  transformHtml,
}: NotFoundMiddlewareOptions): () => void {
  const { base, baseNoSlash } = normalizeBase(rawBase)
  const knownHtmlRoutes = new Set([base, `${base}index.html`, `${base}404.html`])

  if (baseNoSlash !== '/') {
    middlewares.use((req, res, next) => {
      if (!req.url || !isGetOrHead(req.method)) {
        next()
        return
      }
      const { pathname, query } = splitUrl(req.url)
      if (pathname === baseNoSlash) {
        applyHeaders(res, headers)
        res.statusCode = 302
        res.setHeader('Location', `${base}${query}`)
        res.end()
        return
      }
      next()
    })
  }

  return () => {
    middlewares.use(async (req, res, next) => {
      if (res.writableEnded || !req.url || !isHtmlNavigation(req)) {
        next()
        return
      }

      const originalUrl = req.originalUrl ?? req.url
      const { pathname } = splitUrl(originalUrl)
      if (!pathname.startsWith(base) || knownHtmlRoutes.has(pathname)) {
        next()
        return
      }

      try {
        const rawHtml = await fsp.readFile(templatePath, 'utf-8')
        const html = transformHtml ? await transformHtml(rawHtml, originalUrl) : rawHtml
        applyHeaders(res, headers)
        res.statusCode = 404
        res.setHeader('Content-Type', 'text/html; charset=utf-8')
        res.end(req.method === 'HEAD' ? undefined : html)
      } catch (err) {
        if (isNodeErrorWithCode(err, 'ENOENT')) {
          next()
          return
        }
        next(err)
      }
    })
  }
}

function notFoundFallbackPlugin(): Plugin {
  return {
    name: 'solar-system-404-fallback',
    apply: 'serve',
    configureServer(server) {
      const templatePath = path.resolve(server.config.root, '404.html')
      return registerNotFoundMiddlewares({
        middlewares: server.middlewares,
        rawBase: server.config.base,
        templatePath,
        headers: server.config.server.headers,
        transformHtml: (rawHtml, originalUrl) =>
          server.transformIndexHtml('/404.html', rawHtml, originalUrl),
      })
    },
    configurePreviewServer(server) {
      const outDir = path.resolve(server.config.root, server.config.build.outDir)
      const templatePath = path.join(outDir, '404.html')
      return registerNotFoundMiddlewares({
        middlewares: server.middlewares,
        rawBase: server.config.base,
        templatePath,
        headers: server.config.preview.headers,
      })
    },
  }
}

async function compileInlineBootScript(
  filePath: string,
  fnName: string,
  callArgs = '',
): Promise<string> {
  const rawTs = await fsp.readFile(filePath, 'utf-8')
  const transformed = await transformWithOxc(rawTs, filePath, {
    lang: 'ts',
    target: 'es2020',
  })
  const exportPattern = new RegExp(`\\bexport\\s+(?=function\\s+${fnName}\\b)`)
  if (!exportPattern.test(transformed.code)) {
    throw new Error(`Expected exported ${fnName}() in ${filePath}`)
  }

  const iifeSource = `(() => {\n${transformed.code.replace(exportPattern, '')}\n${fnName}(${callArgs})\n})()`
  const minified = await minify(`${fnName}.js`, iifeSource, { module: false })
  if (minified.errors.length > 0) {
    throw new Error(`Failed to minify ${fnName}: ${minified.errors[0].message}`)
  }
  return minified.code
}

function prePaintBootPlugin(): Plugin {
  let resolvedConfig: ResolvedConfig | null = null
  let loadingScssPath = ''
  let bootScriptPath = ''
  let notFoundScriptPath = ''
  let watchedFiles = new Set<string>()
  let cachedIndexAssets: { css: string; js: string } | null = null
  let cachedNotFoundJs: string | null = null

  const loadIndexAssets = async (): Promise<{ css: string; js: string }> => {
    if (cachedIndexAssets) {
      return cachedIndexAssets
    }
    if (!resolvedConfig) {
      throw new Error('prePaintBootPlugin requires resolved Vite config before transforming HTML')
    }

    const [rawScss, js] = await Promise.all([
      fsp.readFile(loadingScssPath, 'utf-8'),
      compileInlineBootScript(bootScriptPath, 'initPrePaintBoot'),
    ])

    const cssResult = await preprocessCSS(rawScss, loadingScssPath, resolvedConfig)
    const nextWatched = new Set([loadingScssPath, bootScriptPath, notFoundScriptPath])
    if (cssResult.deps) {
      for (const dep of cssResult.deps) {
        nextWatched.add(path.resolve(dep))
      }
    }
    watchedFiles = nextWatched

    cachedIndexAssets = { css: cssResult.code, js }
    return cachedIndexAssets
  }

  const loadNotFoundScript = async (): Promise<string> => {
    if (cachedNotFoundJs) {
      return cachedNotFoundJs
    }
    if (!resolvedConfig) {
      throw new Error('prePaintBootPlugin requires resolved Vite config before transforming HTML')
    }

    cachedNotFoundJs = await compileInlineBootScript(
      notFoundScriptPath,
      'initNotFoundPrePaint',
      JSON.stringify(resolvedConfig.base),
    )
    return cachedNotFoundJs
  }

  return {
    name: 'solar-system-pre-paint-boot',
    configResolved(config) {
      resolvedConfig = config
      loadingScssPath = path.resolve(config.root, 'src/styles/_loading.scss')
      bootScriptPath = path.resolve(config.root, 'src/utils/ui/pre-paint-boot.ts')
      notFoundScriptPath = path.resolve(config.root, 'src/utils/ui/not-found-pre-paint.ts')
      watchedFiles = new Set([loadingScssPath, bootScriptPath, notFoundScriptPath])
      cachedIndexAssets = null
      cachedNotFoundJs = null
    },
    handleHotUpdate({ file, server }) {
      if (watchedFiles.has(path.resolve(file))) {
        cachedIndexAssets = null
        cachedNotFoundJs = null
        server.ws.send({ type: 'full-reload' })
      }
    },
    transformIndexHtml: {
      order: 'pre',
      async handler(html, ctx) {
        const htmlFile = path.posix.basename(ctx.path.replaceAll('\\', '/'))
        if (htmlFile === 'index.html') {
          const { css, js } = await loadIndexAssets()
          return {
            html,
            tags: [
              {
                tag: 'style',
                attrs: { id: 'critical-loading-css' },
                children: css,
                injectTo: 'head',
              },
              {
                tag: 'script',
                children: js,
                injectTo: 'body',
              },
            ],
          }
        }
        if (htmlFile === '404.html') {
          const js = await loadNotFoundScript()
          return {
            html,
            tags: [
              {
                tag: 'script',
                children: js,
                injectTo: 'body',
              },
            ],
          }
        }
        return html
      },
    },
  }
}

async function collectDistFiles(dir: string, out: string[] = []): Promise<string[]> {
  const entries = await fsp.readdir(dir, { withFileTypes: true })
  entries.sort((a, b) => a.name.localeCompare(b.name))
  for (const entry of entries) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      await collectDistFiles(full, out)
    } else if (entry.isFile()) {
      out.push(full)
    }
  }
  return out
}

function serviceWorkerCacheVersionPlugin(): Plugin {
  let outDir = ''
  return {
    name: 'solar-system-sw-cache-version',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir)
    },
    async closeBundle() {
      const swPath = path.join(outDir, 'sw.js')
      let swSource: string
      try {
        swSource = await fsp.readFile(swPath, 'utf-8')
      } catch (err) {
        if (isNodeErrorWithCode(err, 'ENOENT')) {
          return
        }
        throw err
      }

      const pattern = /const CACHE_NAME = 'solar-system'/
      if (!pattern.test(swSource)) {
        throw new Error(`Expected "const CACHE_NAME = 'solar-system'" in ${swPath}`)
      }

      const hash = createHash('sha256')
      const files = await collectDistFiles(outDir)
      for (const file of files) {
        hash.update(path.relative(outDir, file).replaceAll('\\', '/'))
        hash.update('\0')
        hash.update(await fsp.readFile(file))
        hash.update('\0')
      }
      const versionHash = hash.digest('hex').slice(0, 8)
      const stamped = swSource.replace(pattern, `const CACHE_NAME = 'solar-system-${versionHash}'`)
      await fsp.writeFile(swPath, stamped, 'utf-8')
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  base: '/solar-system-3d/',
  appType: 'mpa',
  plugins: [prePaintBootPlugin(), notFoundFallbackPlugin(), serviceWorkerCacheVersionPlugin()],
  resolve: {
    tsconfigPaths: true,
  },
  server: {
    port: 5173,
    headers: SECURITY_HEADERS,
    warmup: {
      clientFiles: ['./index.html', './src/main.ts'],
    },
  },
  preview: {
    port: 4173,
    strictPort: true,
    headers: SECURITY_HEADERS,
  },
  optimizeDeps: {
    entries: ['index.html', '404.html'],
  },
  worker: {
    format: 'es',
  },
  build: {
    target: 'baseline-widely-available',
    cssCodeSplit: true,
    chunkSizeWarningLimit: 600,
    sourcemap: false,
    rolldownOptions: {
      input: {
        main: path.resolve(import.meta.dirname, 'index.html'),
        notFound: path.resolve(import.meta.dirname, '404.html'),
      },
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'three-core',
              test: /node_modules[\\/]three[\\/](?:build|src)[\\/]/,
              priority: 30,
            },
            {
              name: 'three-addons',
              test: /node_modules[\\/]three[\\/](?:examples|addons)[\\/]/,
              priority: 20,
            },
          ],
        },
      },
    },
  },
  test: {
    pool: 'threads',
    globals: true,
    css: false,
    clearMocks: true,
    restoreMocks: true,
    testTimeout: 15000,
    reporters: process.env.GITHUB_ACTIONS
      ? ['default', 'github-actions', 'vitest-sonar-reporter']
      : ['default', 'vitest-sonar-reporter'],
    outputFile: {
      'vitest-sonar-reporter': './coverage/sonar-report.xml',
    },
    projects: [
      {
        extends: true,
        test: {
          name: 'app',
          environment: 'jsdom',
          setupFiles: './src/test/setup.ts',
          include: ['src/**/*.{test,spec}.{ts,tsx}'],
        },
      },
      {
        extends: true,
        test: {
          name: 'scripts',
          environment: 'node',
          include: ['scripts/**/*.{test,spec}.{js,mjs}'],
        },
      },
    ],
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
