/**
 * Browser visit measurement helpers for `scripts/perf.mjs`.
 */

import process from 'node:process'

import { round, summarizeLongTasks } from './perf-report.mjs'

export function launchOptions(opts, platform = process.platform) {
  const args = ['--enable-gpu', '--ignore-gpu-blocklist', '--window-size=1600,900']
  if (platform === 'win32') {
    args.unshift('--use-angle=d3d11')
  }
  if (!opts.vsync) {
    args.push('--disable-frame-rate-limit', '--disable-gpu-vsync')
  }
  const channel =
    opts.executable || ['bundled', 'none', ''].includes(opts.channel) ? undefined : opts.channel
  return {
    headless: !opts.headed,
    ...(channel ? { channel } : {}),
    ...(opts.executable ? { executablePath: opts.executable } : {}),
    args,
    viewport: { width: 1600, height: 900 },
    deviceScaleFactor: 1,
    hasTouch: false,
    isMobile: false,
  }
}

export function browserHint(opts, err) {
  const what = opts.executable ? `executable "${opts.executable}"` : `channel "${opts.channel}"`
  const firstLine = (err instanceof Error ? err.message : String(err)).split('\n')[0]
  return new Error(
    `Could not launch the browser (${what}).\n` +
      `  - Install Google Chrome, or pick another installed browser: --channel msedge\n` +
      `  - Or use Playwright's Chromium: npx playwright install chromium, then --channel bundled\n` +
      `  - Or point to a binary: --executable <path> (env PERF_EXECUTABLE)\n` +
      `Original error: ${firstLine}`,
  )
}

/* v8 ignore start -- executes inside Playwright's browser page context */
function forceDesktopInit() {
  try {
    Object.defineProperty(Navigator.prototype, 'maxTouchPoints', {
      get: () => 0,
      configurable: true,
    })
    delete window.ontouchstart
  } catch {
    /* ignore */
  }
}

function longTaskObserverInit() {
  window.__perfLongTasks = []
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        window.__perfLongTasks.push({ start: e.startTime, dur: e.duration })
      }
    }).observe({ type: 'longtask', buffered: true })
  } catch {
    /* longtask not supported */
  }
}

function waitForSceneReadyInPage() {
  const w = window
  if (w.sceneManager && w.__perfSceneManagerAt == null) {
    w.__perfSceneManagerAt = performance.now()
  }
  if (w.sceneManager && !document.getElementById('loading-screen')) {
    return { sceneManagerMs: w.__perfSceneManagerAt, loadedMs: performance.now() }
  }
  return false
}

function readBootDetailsInPage(loadedAt) {
  const nav = performance.getEntriesByType('navigation')[0]
  const res = performance.getEntriesByType('resource')
  const r = window.sceneManager.renderer
  const gl = r.getContext()
  const dbg = gl.getExtension('WEBGL_debug_renderer_info')
  return {
    longTasks: window.__perfLongTasks.filter((t) => t.start <= loadedAt),
    domContentLoadedMs: nav ? nav.domContentLoadedEventEnd : null,
    loadEventMs: nav ? nav.loadEventEnd : null,
    resourceCount: res.length + 1,
    transferBytes: res.reduce((a, e) => a + (e.transferSize || 0), nav ? nav.transferSize || 0 : 0),
    env: {
      glRenderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'n/a',
      pixelRatio: r.getPixelRatio(),
      canvas: [r.domElement.width, r.domElement.height],
      touchDetected: 'ontouchstart' in window || navigator.maxTouchPoints > 0,
    },
  }
}

function startFrameLoopInPage() {
  window.__perfFrames = []
  let last = performance.now()
  const loop = (t) => {
    window.__perfFrames.push(t - last)
    last = t
    window.__perfRaf = requestAnimationFrame(loop)
  }
  window.__perfRaf = requestAnimationFrame(loop)
  return performance.now()
}

function readSteadyMetricsInPage({ start, loaded }) {
  cancelAnimationFrame(window.__perfRaf)
  const elapsed = performance.now() - start
  const frames = window.__perfFrames.slice(5).sort((a, b) => a - b)
  const pct = (p) =>
    frames.length ? frames[Math.min(frames.length - 1, Math.floor(frames.length * p))] : null
  const avg = frames.length ? frames.reduce((a, b) => a + b, 0) / frames.length : null
  const info = window.sceneManager.renderer.info
  return {
    elapsedMs: elapsed,
    frames: frames.length,
    avgFrameMs: avg,
    fps: avg ? 1000 / avg : 0,
    p50: pct(0.5),
    p95: pct(0.95),
    p99: pct(0.99),
    maxFrameMs: frames.length ? frames[frames.length - 1] : null,
    steadyLongTasks: window.__perfLongTasks.filter((t) => t.start >= start),
    postLoadLongTasks: window.__perfLongTasks.filter((t) => t.start > loaded),
    renderer: {
      calls: info.render.calls,
      triangles: info.render.triangles,
      points: info.render.points,
      lines: info.render.lines,
      programs: info.programs ? info.programs.length : null,
      textures: info.memory.textures,
      geometries: info.memory.geometries,
    },
  }
}
/* v8 ignore stop */

async function collectBootMetrics(page, url, timeoutMs) {
  const wall0 = Date.now()
  await page.goto(url, { waitUntil: 'commit', timeout: timeoutMs })
  const bootHandle = await page.waitForFunction(waitForSceneReadyInPage, null, {
    polling: 16,
    timeout: timeoutMs,
  })
  const boot = await bootHandle.jsonValue()
  const wallLoadedMs = Date.now() - wall0
  const bootDetails = await page.evaluate(readBootDetailsInPage, boot.loadedMs)
  return { boot, wallLoadedMs, bootDetails }
}

async function collectSteadyMetrics(page, seconds, loadedAt) {
  const steadyStart = await page.evaluate(startFrameLoopInPage)
  await page.waitForTimeout(seconds * 1000)
  return page.evaluate(readSteadyMetricsInPage, { start: steadyStart, loaded: loadedAt })
}

export async function measureVisit({ chromium, opts, url, userDataDir, visit, run }) {
  let context
  try {
    context = await chromium.launchPersistentContext(userDataDir, launchOptions(opts))
  } catch (err) {
    throw browserHint(opts, err)
  }
  try {
    await context.addInitScript(forceDesktopInit)
    await context.addInitScript(longTaskObserverInit)
    const page = context.pages()[0] || (await context.newPage())
    const errors = []
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`.slice(0, 300)))
    page.on('console', (m) => {
      if (m.type() === 'error') {
        errors.push(`console.error: ${m.text()}`.slice(0, 300))
      }
    })

    const { boot, wallLoadedMs, bootDetails } = await collectBootMetrics(page, url, opts.timeoutMs)
    await page.waitForTimeout(opts.settle * 1000)
    const steady = await collectSteadyMetrics(page, opts.seconds, boot.loadedMs)

    return {
      run,
      visit,
      boot: {
        sceneManagerMs: round(boot.sceneManagerMs),
        loadedMs: round(boot.loadedMs),
        wallLoadedMs,
        domContentLoadedMs: round(bootDetails.domContentLoadedMs),
        loadEventMs: round(bootDetails.loadEventMs),
        longTasks: summarizeLongTasks(bootDetails.longTasks),
        resources: {
          count: bootDetails.resourceCount,
          transferKB: round(bootDetails.transferBytes / 1024, 1),
        },
      },
      steady: {
        seconds: round(steady.elapsedMs / 1000, 2),
        frames: steady.frames,
        fps: round(steady.fps, 1),
        avgFrameMs: round(steady.avgFrameMs, 2),
        p50: round(steady.p50, 2),
        p95: round(steady.p95, 2),
        p99: round(steady.p99, 2),
        maxFrameMs: round(steady.maxFrameMs, 2),
        longTasks: summarizeLongTasks(steady.steadyLongTasks),
        postLoadLongTasks: summarizeLongTasks(steady.postLoadLongTasks),
      },
      renderer: steady.renderer,
      env: bootDetails.env,
      errors,
    }
  } finally {
    await context.close().catch(() => {})
  }
}

export function logVisitResult(r, run, totalRuns, visit) {
  const errNote = r.errors.length ? `, ${r.errors.length} page error(s)` : ''
  console.log(
    `run ${run}/${totalRuns} ${visit.padEnd(4)}: loaded ${r.boot.loadedMs} ms, boot LT ${r.boot.longTasks.count}× ` +
      `(max ${r.boot.longTasks.maxMs} ms), ${r.steady.fps} fps, p95 ${r.steady.p95} ms, ` +
      `${r.renderer.calls} calls, ${r.renderer.programs} programs${errNote}`,
  )
  for (const e of r.errors.slice(0, 3)) {
    console.log(`    ${e}`)
  }
  if (run === 1 && visit === 'cold') {
    const glRenderer = r.env?.glRenderer ?? ''
    if (/swiftshader|llvmpipe|software/i.test(glRenderer)) {
      console.warn(
        `  warning: software WebGL renderer in use (${glRenderer}); numbers are not representative.`,
      )
    }
    if (r.env?.touchDetected) {
      console.warn('  warning: page detected touch support; app may have chosen mobile settings.')
    }
  }
}
