/**
 * Lighthouse User Flow Runner for Solar System
 *
 * Audits key observatory states (Observatory Landing -> Interactive HUD -> Control Center -> 404 Page)
 * across form factors (desktop, mobile), enforces quality thresholds, and generates HTML, JSON,
 * and Markdown summary reports.
 *
 * Supported flags:
 *   --quick    Run quick verification (desktop core screens)
 *   --desktop  Audit desktop form factor only
 *   --mobile   Audit mobile form factor only
 */

import { spawn } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import process from 'node:process'

import { isDirectRun } from './lib/cli-utils.mjs'
import {
  buildFlowConfig,
  DEFAULT_FLOW_THRESHOLDS,
  evaluateFlowStepThresholds,
  formatFlowSummaryMarkdown,
  getFormFactors,
  parseFlowFlags,
} from './lighthouse/flow-evaluator.mjs'

export {
  buildFlowConfig,
  DEFAULT_FLOW_THRESHOLDS,
  evaluateFlowStepThresholds,
  formatFlowSummaryMarkdown,
  getFormFactors,
  parseFlowFlags,
}

const PREVIEW_PORT = 4173
const PREVIEW_URL = `http://localhost:${PREVIEW_PORT}/solar-system-3d/`
const NOT_FOUND_URL = `http://localhost:${PREVIEW_PORT}/solar-system-3d/404.html`
const DEFAULT_OUTPUT_DIR = path.resolve(process.cwd(), '.lighthouseci', 'flows')

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export function checkServerReady(
  url,
  timeoutMs = 15000,
  { httpGet = http.get, retryMs = 300 } = {},
) {
  const start = Date.now()
  return new Promise((resolve, reject) => {
    const check = () => {
      const req = httpGet(url, (res) => {
        res.resume()
        if (res.statusCode && res.statusCode < 500) {
          resolve(true)
        } else if (Date.now() - start > timeoutMs) {
          reject(new Error(`Server returned status ${res.statusCode}`))
        } else {
          setTimeout(check, retryMs)
        }
      })
      req.setTimeout?.(Math.min(2000, timeoutMs), () => req.destroy(new Error('Request timeout')))
      req.on('error', () => {
        if (Date.now() - start > timeoutMs) {
          reject(new Error(`Timed out waiting for ${url}`))
        } else {
          setTimeout(check, retryMs)
        }
      })
    }
    check()
  })
}

export async function ensurePreviewServer({
  previewUrl = PREVIEW_URL,
  cwd = process.cwd(),
  checkReady = checkServerReady,
  spawnProcess = spawn,
  existsSync = fs.existsSync,
} = {}) {
  try {
    await checkReady(previewUrl, 1000)
    return null
  } catch {
    const distIndex = path.resolve(cwd, 'dist', 'index.html')
    if (!existsSync(distIndex)) {
      throw new Error(
        `Missing production build at ${distIndex}. Run "npm run build" before Lighthouse flows.`,
      )
    }
    const viteBin = path.resolve(cwd, 'node_modules', 'vite', 'bin', 'vite.js')
    const child = spawnProcess(
      process.execPath,
      [viteBin, 'preview', '--port', String(PREVIEW_PORT), '--strictPort'],
      { stdio: 'ignore' },
    )
    try {
      await checkReady(previewUrl, 20000)
      return child
    } catch (err) {
      child.kill()
      throw err
    }
  }
}

/* v8 ignore start -- executes inside Puppeteer browser page context */
function isObservatoryReadyInPage() {
  return Boolean(window.sceneManager) && !document.getElementById('loading-screen')
}

function openControlCenterInPage() {
  const btn = document.getElementById('hudControlsBtn')
  if (btn instanceof HTMLElement) {
    btn.click()
  }
}
/* v8 ignore stop */

async function waitForObservatoryReady(page, settleMs = 400) {
  await page.waitForFunction(isObservatoryReadyInPage, { timeout: 30000 }).catch(() => {})
  if (settleMs > 0) {
    await delay(settleMs)
  }
}

export async function saveAndLogFlowResults(
  flow,
  flowName,
  formFactor,
  outputDir = DEFAULT_OUTPUT_DIR,
) {
  fs.mkdirSync(outputDir, { recursive: true })
  const reportBase = path.join(outputDir, `flow-${formFactor}`)
  const htmlReport = await flow.generateReport()
  const flowResult = await flow.createFlowResult()

  fs.writeFileSync(`${reportBase}.html`, htmlReport, 'utf8')
  fs.writeFileSync(`${reportBase}.json`, JSON.stringify(flowResult, null, 2), 'utf8')

  const evaluatedSteps = flowResult.steps.map((step) => evaluateFlowStepThresholds(step))
  console.log(`\n=== ${flowName} ===`)
  for (const stepEval of evaluatedSteps) {
    const scores = Object.entries(stepEval.scores)
      .map(([k, v]) => `${k}: ${v}`)
      .join(' | ')
    console.log(`  ${stepEval.passed ? '✓' : '✗'} ${stepEval.stepName} -> ${scores}`)
  }
  console.log(`  Saved report: ${reportBase}.html`)

  return {
    flowName,
    formFactor,
    steps: evaluatedSteps,
    failures: evaluatedSteps.flatMap((s) => s.failures),
  }
}

export async function runSingleFlow(browser, formFactor, isQuick = false, deps = {}) {
  const lighthouseMod = deps.lighthouse ?? (await import('lighthouse'))
  const { desktopConfig, startFlow } = lighthouseMod
  const settleMs = deps.settleMs ?? 350
  const outputDir = deps.outputDir ?? DEFAULT_OUTPUT_DIR

  const page = await browser.newPage()
  try {
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }])

    const viewport =
      formFactor === 'desktop'
        ? { width: 1350, height: 940, deviceScaleFactor: 1, isMobile: false }
        : { width: 412, height: 823, deviceScaleFactor: 2, isMobile: true }
    await page.setViewport(viewport)

    const flowName = `Solar System (${formFactor})`
    const flow = await startFlow(page, {
      name: flowName,
      config: buildFlowConfig(formFactor, desktopConfig),
    })

    await flow.navigate(PREVIEW_URL, { name: '1. Observatory - Boot & Landing' })
    await waitForObservatoryReady(page, settleMs)
    await flow.snapshot({ name: '2. Observatory - Interactive HUD' })

    if (!isQuick) {
      await page.evaluate(openControlCenterInPage)
      if (settleMs > 0) {
        await delay(settleMs)
      }
      await flow.snapshot({ name: '3. Observatory - Control Center Drawer' })

      await page.goto(NOT_FOUND_URL, { waitUntil: 'domcontentloaded' })
      if (settleMs > 0) {
        await delay(settleMs)
      }
      await flow.snapshot({ name: '4. Observatory - 404 Uncharted Coordinates' })
    }

    return await saveAndLogFlowResults(flow, flowName, formFactor, outputDir)
  } finally {
    await page.close()
  }
}

function writeSummaryAndReportFailures(outputDir, flowSummaries) {
  fs.mkdirSync(outputDir, { recursive: true })
  fs.writeFileSync(
    path.join(outputDir, 'flow-summary.json'),
    JSON.stringify(flowSummaries, null, 2),
    'utf8',
  )
  fs.writeFileSync(
    path.join(outputDir, 'flow-summary.md'),
    formatFlowSummaryMarkdown(flowSummaries),
    'utf8',
  )

  const allFailures = flowSummaries.flatMap((f) => f.failures)
  if (allFailures.length > 0) {
    console.error('\nLighthouse User Flow threshold violations detected:')
    for (const failure of allFailures) {
      console.error(
        `  - [${failure.stepName}] ${failure.title}: ${failure.actual} (expected >= ${failure.expected})`,
      )
    }
    return 1
  }
  return 0
}

export async function main(rawArgs = process.argv.slice(2), deps = {}) {
  const chromeLauncher = deps.chromeLauncher ?? (await import('chrome-launcher'))
  const puppeteer = deps.puppeteer ?? (await import('puppeteer-core')).default
  const outputDir = deps.outputDir ?? DEFAULT_OUTPUT_DIR
  const settleMs = deps.settleMs ?? 400
  const ensureServer = deps.ensurePreviewServer ?? ensurePreviewServer
  const executeFlow = deps.runSingleFlow ?? runSingleFlow

  const flags = parseFlowFlags(rawArgs)
  const formFactors = getFormFactors(flags)
  console.log(
    `Starting Lighthouse User Flows [formFactors=${formFactors.join(',')}, quick=${flags.isQuick}]`,
  )

  const serverProcess = await ensureServer()
  let chrome = null
  let browser = null
  const flowSummaries = []

  try {
    chrome = await chromeLauncher.launch({
      chromeFlags: [
        '--headless=new',
        '--no-sandbox',
        '--disable-dev-shm-usage',
        '--enable-gpu',
        '--ignore-gpu-blocklist',
        '--enable-unsafe-swiftshader',
      ],
    })
    browser = await puppeteer.connect({
      browserURL: `http://127.0.0.1:${chrome.port}`,
    })
    if (settleMs > 0) {
      await delay(settleMs)
    }

    for (const formFactor of formFactors) {
      const summary = await executeFlow(browser, formFactor, flags.isQuick, {
        ...deps,
        outputDir,
        settleMs: deps.settleMs,
      })
      flowSummaries.push(summary)
    }
  } finally {
    await browser?.disconnect()
    await chrome?.kill()
    serverProcess?.kill()
  }

  return writeSummaryAndReportFailures(outputDir, flowSummaries)
}

if (isDirectRun(import.meta.url)) {
  main()
    .then((code) => {
      process.exit(code)
    })
    .catch((error) => {
      console.error('Lighthouse flow failed:', error)
      process.exit(1)
    })
}
