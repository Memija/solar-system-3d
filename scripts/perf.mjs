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
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

import { getFreePort, isDirectRun, rmrf } from './lib/cli-utils.mjs'
import { printComparison, printSummary, round, summarize } from './perf/perf-report.mjs'
import { launchOptions, logVisitResult, measureVisit } from './perf/perf-visit.mjs'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

export const HELP = `Usage: npm run perf -- [options]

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

export class CliUsageError extends Error {
  constructor(message, exitCode = 2) {
    super(message)
    this.name = 'CliUsageError'
    this.exitCode = exitCode
  }
}

function parseNumericOption(parsed, name, min) {
  const value = Number(parsed[name])
  if (!Number.isFinite(value) || value < min) {
    throw new CliUsageError(`--${name} must be a number >= ${min} (got "${parsed[name]}")`)
  }
  return value
}

function validateUrlOption(rawUrl) {
  if (!rawUrl) {
    return undefined
  }
  let parsedUrl
  try {
    parsedUrl = new URL(rawUrl)
  } catch {
    throw new CliUsageError(`--url must be a valid http(s) URL (got "${rawUrl}")`)
  }
  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    throw new CliUsageError(`--url must use http:// or https:// (got "${rawUrl}")`)
  }
  return rawUrl
}

export function parseCli(args = process.argv.slice(2), env = process.env) {
  let parsed
  try {
    parsed = parseArgs({
      args,
      allowNegative: true,
      options: {
        runs: { type: 'string', default: '3' },
        seconds: { type: 'string', default: '8' },
        settle: { type: 'string', default: '3' },
        url: { type: 'string' },
        build: { type: 'boolean', default: true },
        channel: { type: 'string', default: env.PERF_CHANNEL || 'chrome' },
        executable: { type: 'string', default: env.PERF_EXECUTABLE },
        vsync: { type: 'boolean', default: false },
        headed: { type: 'boolean', default: false },
        timeout: { type: 'string', default: '120' },
        compare: { type: 'string' },
        out: { type: 'string', default: 'perf-results' },
        help: { type: 'boolean', default: false },
      },
    }).values
  } catch (err) {
    throw new CliUsageError(`${err.message}\n\n${HELP}`)
  }
  if (parsed.help) {
    return { help: true }
  }
  return {
    help: false,
    runs: Math.floor(parseNumericOption(parsed, 'runs', 1)),
    seconds: parseNumericOption(parsed, 'seconds', 1),
    settle: parseNumericOption(parsed, 'settle', 0),
    timeoutMs: parseNumericOption(parsed, 'timeout', 5) * 1000,
    url: validateUrlOption(parsed.url),
    build: parsed.build,
    channel: parsed.channel,
    executable: parsed.executable,
    vsync: parsed.vsync,
    headed: parsed.headed,
    compare: parsed.compare,
    outDir: path.resolve(projectRoot, parsed.out),
  }
}

export async function dirSizeKB(dir, filter = () => true) {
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

export function gitInfo(cwd = projectRoot, runSync = execSync) {
  try {
    const opts = { cwd, stdio: ['ignore', 'pipe', 'ignore'] }
    const commit = runSync('git rev-parse --short HEAD', opts).toString().trim()
    const dirty = runSync('git status --porcelain', opts).toString().trim().length > 0
    return { commit, dirty }
  } catch {
    return null
  }
}

export async function buildAndServe(opts, cleanups, deps = {}) {
  const vite = deps.vite ?? (await import('vite'))
  const rootDir = deps.rootDir ?? projectRoot
  const allocatePort = deps.getFreePort ?? getFreePort
  let outDir = path.join(rootDir, 'dist')
  let buildInfo = null

  if (opts.build) {
    outDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'solar-perf-dist-'))
    cleanups.push(() => rmrf(outDir))
    console.log(`Building app into ${outDir} ...`)
    const t0 = Date.now()
    await vite.build({
      root: rootDir,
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

  const port = await allocatePort()
  const server = await vite.preview({
    root: rootDir,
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

export function buildOutputPayload({ opts, launch, buildInfo, summary, comparison, results, git }) {
  const source = opts.url ? 'url' : opts.build ? 'fresh-build' : 'dist'
  return {
    timestamp: new Date().toISOString(),
    git: git !== undefined ? git : gitInfo(),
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

export async function runBenchmarkIterations(chromium, opts, url, deps = {}) {
  const measure = deps.measureVisit ?? measureVisit
  const logVisit = deps.logVisitResult ?? logVisitResult
  const results = []
  for (let run = 1; run <= opts.runs; run++) {
    const userDataDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'solar-perf-profile-'))
    try {
      for (const visit of ['cold', 'warm']) {
        const r = await measure({ chromium, opts, url, userDataDir, visit, run })
        results.push(r)
        logVisit(r, run, opts.runs, visit)
      }
    } finally {
      await rmrf(userDataDir)
    }
  }
  return results
}

export async function runCleanups(cleanups) {
  while (cleanups.length) {
    const fn = cleanups.pop()
    try {
      await fn()
    } catch (err) {
      console.warn(`cleanup warning: ${err.message}`)
    }
  }
}

function logBenchmarkConfig(opts, launch) {
  const browserLabel = opts.executable || launch.channel || 'bundled chromium'
  const modeLabel = launch.headless ? '(headless)' : '(headed)'
  const syncLabel = opts.vsync ? 'vsync on' : 'uncapped frame rate'
  console.log(
    `Browser: ${browserLabel} ${modeLabel}, ${syncLabel}; runs=${opts.runs}, steady=${opts.seconds}s, settle=${opts.settle}s\n`,
  )
}

async function writeBenchmarkResults(outDir, output) {
  await fsp.mkdir(outDir, { recursive: true })
  const outFile = path.join(outDir, `${output.timestamp.replace(/[:.]/g, '-')}.json`)
  await fsp.writeFile(outFile, JSON.stringify(output, null, 2))
  console.log(`\nGPU: ${output.env?.glRenderer ?? 'unknown'}`)
  console.log(`Full results written to ${path.relative(process.cwd(), outFile)}`)
}

export async function main(args = process.argv.slice(2), deps = {}) {
  const opts = parseCli(args, deps.env ?? process.env)
  if (opts.help) {
    console.log(HELP)
    return 0
  }

  const cleanups = deps.cleanups ?? []
  try {
    const chromium = deps.chromium ?? (await import('playwright')).chromium
    const serverInfo = opts.url
      ? { url: opts.url, buildInfo: null }
      : await buildAndServe(opts, cleanups, deps)
    if (opts.url) {
      console.log(`Benchmarking existing server at ${opts.url}`)
    }

    const launch = launchOptions(opts)
    logBenchmarkConfig(opts, launch)

    const results = await runBenchmarkIterations(chromium, opts, serverInfo.url, deps)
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
      git: deps.git,
    })
    await writeBenchmarkResults(opts.outDir, output)
    return 0
  } finally {
    await runCleanups(cleanups)
  }
}

if (isDirectRun(import.meta.url)) {
  const activeCleanups = []
  process.once('SIGINT', async () => {
    console.error('\nInterrupted, cleaning up...')
    await runCleanups(activeCleanups)
    process.exit(130)
  })

  main(process.argv.slice(2), { cleanups: activeCleanups })
    .then((code) => {
      process.exitCode = code
    })
    .catch(async (err) => {
      if (err instanceof CliUsageError) {
        console.error(err.message)
        process.exitCode = err.exitCode
      } else {
        console.error(`\nperf failed: ${err.stack || err.message}`)
        process.exitCode = 1
      }
      await runCleanups(activeCleanups)
    })
}
