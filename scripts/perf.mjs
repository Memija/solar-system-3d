#!/usr/bin/env node
/**
 * Repeatable startup + steady-state performance benchmark for the Solar System app.
 *
 *   npm run perf                          # build to a temp dir, 3 runs, 8 s steady state
 *   npm run perf -- --runs 5 --seconds 10
 *   npm run perf -- --no-build            # reuse the existing ./dist
 *   npm run perf -- --url http://localhost:5173/solar-system-3d/
 *   npm run perf -- --compare perf-results/<previous>.json
 */

import { execSync } from 'node:child_process'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

import { printComparison, printSummary, round, summarize } from './perf-report.mjs'
import { launchOptions, logVisitResult, measureVisit } from './perf-visit.mjs'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const HELP = `Usage: npm run perf -- [options]

Options:
  --runs <n>           Number of cold+warm iterations (default 3)
  --seconds <n>        Steady-state measurement window per visit in seconds (default 8)
  --settle <n>         Seconds to wait after load before measuring steady state (default 3)
  --url <url>          Benchmark an already running server instead of building/serving
  --no-build           Serve the existing ./dist instead of building into a temp dir
  --channel <name>     Browser channel: chrome (default), msedge, chrome-beta, or "bundled"
  --executable <path>  Explicit browser executable (overrides --channel). Env: PERF_EXECUTABLE
  --vsync              Keep vsync / frame-rate limit (default: uncapped, measures throughput)
  --headed             Show the browser window
  --timeout <s>        Max seconds to wait for the app to finish loading (default 120)
  --compare <file>     Print deltas against a previous perf-results JSON file
  --out <dir>          Output directory for JSON results (default perf-results)
  --help               Show this help
`

function parseCli() {
  let parsed
  try {
    parsed = parseArgs({
      allowNegative: true,
      options: {
        runs: { type: 'string', default: '3' },
        seconds: { type: 'string', default: '8' },
        settle: { type: 'string', default: '3' },
        url: { type: 'string' },
        build: { type: 'boolean', default: true },
        channel: { type: 'string', default: process.env.PERF_CHANNEL || 'chrome' },
        executable: { type: 'string', default: process.env.PERF_EXECUTABLE },
        vsync: { type: 'boolean', default: false },
        headed: { type: 'boolean', default: false },
        timeout: { type: 'string', default: '120' },
        compare: { type: 'string' },
        out: { type: 'string', default: 'perf-results' },
        help: { type: 'boolean', default: false },
      },
    }).values
  } catch (err) {
    console.error(`${err.message}\n\n${HELP}`)
    process.exit(2)
  }
  if (parsed.help) {
    console.log(HELP)
    process.exit(0)
  }
  const num = (name, min) => {
    const v = Number(parsed[name])
    if (!Number.isFinite(v) || v < min) {
      console.error(`--${name} must be a number >= ${min} (got "${parsed[name]}")`)
      process.exit(2)
    }
    return v
  }
  return {
    runs: Math.floor(num('runs', 1)),
    seconds: num('seconds', 1),
    settle: num('settle', 0),
    timeoutMs: num('timeout', 5) * 1000,
    url: parsed.url,
    build: parsed.build,
    channel: parsed.channel,
    executable: parsed.executable,
    vsync: parsed.vsync,
    headed: parsed.headed,
    compare: parsed.compare,
    outDir: path.resolve(projectRoot, parsed.out),
  }
}

const cleanups = []

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer()
    srv.unref()
    srv.on('error', reject)
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address()
      srv.close(() => resolve(port))
    })
  })
}

async function rmrf(dir) {
  await fsp
    .rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 })
    .catch((e) => {
      console.warn(`warning: could not remove ${dir}: ${e.message}`)
    })
}

async function dirSizeKB(dir, filter = () => true) {
  let total = 0
  for (const entry of await fsp.readdir(dir, { withFileTypes: true, recursive: true })) {
    if (!entry.isFile()) {
      continue
    }
    const full = path.join(entry.parentPath ?? entry.path, entry.name)
    if (filter(full)) {
      total += (await fsp.stat(full)).size
    }
  }
  return round(total / 1024, 1)
}

function gitInfo() {
  try {
    const opts = { cwd: projectRoot, stdio: ['ignore', 'pipe', 'ignore'] }
    const commit = execSync('git rev-parse --short HEAD', opts).toString().trim()
    const dirty = execSync('git status --porcelain', opts).toString().trim().length > 0
    return { commit, dirty }
  } catch {
    return null
  }
}

async function buildAndServe(opts) {
  const vite = await import('vite')
  let outDir = path.join(projectRoot, 'dist')
  let buildInfo = null

  if (opts.build) {
    outDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'solar-perf-dist-'))
    cleanups.push(() => rmrf(outDir))
    console.log(`Building app into ${outDir} ...`)
    const t0 = Date.now()
    await vite.build({
      root: projectRoot,
      logLevel: 'warn',
      build: { outDir, emptyOutDir: true },
    })
    buildInfo = {
      ms: Date.now() - t0,
      totalKB: await dirSizeKB(outDir),
      jsKB: await dirSizeKB(outDir, (f) => f.endsWith('.js')),
    }
    console.log(
      `Build finished in ${buildInfo.ms} ms (${buildInfo.totalKB} KB, JS ${buildInfo.jsKB} KB)`,
    )
  } else if (!fs.existsSync(path.join(outDir, 'index.html'))) {
    throw new Error(
      `--no-build was given but ${outDir}${path.sep}index.html does not exist. Run "npm run build" first.`,
    )
  }

  const port = await getFreePort()
  const server = await vite.preview({
    root: projectRoot,
    logLevel: 'warn',
    build: { outDir },
    preview: { host: '127.0.0.1', port, strictPort: true, open: false },
  })
  cleanups.push(() => server.close())
  const url = server.resolvedUrls?.local?.[0]
  if (!url) {
    throw new Error('vite preview did not report a local URL')
  }
  console.log(`Serving ${opts.build ? 'fresh build' : './dist'} at ${url}`)
  return { url, buildInfo }
}

function buildOutputPayload({ opts, launch, buildInfo, summary, comparison, results }) {
  const source = opts.url ? 'url' : opts.build ? 'fresh-build' : 'dist'
  return {
    timestamp: new Date().toISOString(),
    git: gitInfo(),
    url: opts.url ?? null,
    config: {
      runs: opts.runs,
      seconds: opts.seconds,
      settle: opts.settle,
      vsync: opts.vsync,
      headless: !opts.headed,
      browser: opts.executable || launch.channel || 'bundled',
      args: launch.args,
      viewport: launch.viewport,
      source,
      platform: `${process.platform}-${process.arch}`,
      node: process.version,
    },
    env: results[0]?.env ?? null,
    build: buildInfo,
    summary,
    comparison,
    results,
  }
}

async function runBenchmarkIterations(chromium, opts, url) {
  const results = []
  for (let run = 1; run <= opts.runs; run++) {
    const userDataDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'solar-perf-profile-'))
    try {
      for (const visit of ['cold', 'warm']) {
        const r = await measureVisit({ chromium, opts, url, userDataDir, visit, run })
        results.push(r)
        logVisitResult(r, run, opts.runs, visit)
      }
    } finally {
      await rmrf(userDataDir)
    }
  }
  return results
}

async function main() {
  const opts = parseCli()
  const { chromium } = await import('playwright')
  const serverInfo = opts.url ? { url: opts.url, buildInfo: null } : await buildAndServe(opts)
  if (opts.url) {
    console.log(`Benchmarking existing server at ${opts.url}`)
  }

  const launch = launchOptions(opts)
  const browserLabel = opts.executable || launch.channel || 'bundled chromium'
  const modeLabel = launch.headless ? '(headless)' : '(headed)'
  const syncLabel = opts.vsync ? 'vsync on' : 'uncapped frame rate'
  console.log(
    `Browser: ${browserLabel} ${modeLabel}, ${syncLabel}; runs=${opts.runs}, steady=${opts.seconds}s, settle=${opts.settle}s\n`,
  )

  const results = await runBenchmarkIterations(chromium, opts, serverInfo.url)
  const summary = summarize(results)
  printSummary(summary, opts.runs)
  const comparison = opts.compare ? printComparison(summary, opts.compare) : null

  const output = buildOutputPayload({
    opts,
    launch,
    buildInfo: serverInfo.buildInfo,
    summary,
    comparison,
    results,
  })
  await fsp.mkdir(opts.outDir, { recursive: true })
  const outFile = path.join(opts.outDir, `${output.timestamp.replace(/[:.]/g, '-')}.json`)
  await fsp.writeFile(outFile, JSON.stringify(output, null, 2))
  console.log(`\nGPU: ${output.env?.glRenderer}`)
  console.log(`Full results written to ${path.relative(process.cwd(), outFile)}`)
}

async function runCleanups() {
  while (cleanups.length) {
    const fn = cleanups.pop()
    try {
      await fn()
    } catch (err) {
      console.warn(`cleanup warning: ${err.message}`)
    }
  }
}

process.once('SIGINT', async () => {
  console.error('\nInterrupted, cleaning up...')
  await runCleanups()
  process.exit(130)
})

const isDirectRun =
  process.argv[1] && fileURLToPath(import.meta.url).toLowerCase() === process.argv[1].toLowerCase()

if (isDirectRun) {
  main()
    .then(runCleanups)
    .catch(async (err) => {
      console.error(`\nperf failed: ${err.stack || err.message}`)
      await runCleanups()
      process.exitCode = 1
    })
}
