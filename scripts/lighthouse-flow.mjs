/**
 * Lighthouse User Flow Runner for Solar System 3D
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
import { fileURLToPath } from 'node:url'

const PREVIEW_PORT = 4173
const PREVIEW_URL = `http://localhost:${PREVIEW_PORT}/solar-system-3d/`
const NOT_FOUND_URL = `http://localhost:${PREVIEW_PORT}/solar-system-3d/404.html`
const OUTPUT_DIR = path.resolve(process.cwd(), '.lighthouseci', 'flows')

export const DEFAULT_FLOW_THRESHOLDS = {
  performance: 0.5,
  accessibility: 1,
  'best-practices': 1,
  seo: 1,
}

export function parseFlowFlags(rawArgs = process.argv.slice(2)) {
  const flagSet = new Set(rawArgs)
  return {
    isQuick: flagSet.has('--quick'),
    onlyDesktop: flagSet.has('--desktop'),
    onlyMobile: flagSet.has('--mobile'),
  }
}

export function getFormFactors(flags = parseFlowFlags()) {
  if (flags.onlyDesktop && !flags.onlyMobile) {
    return ['desktop']
  }
  if (flags.onlyMobile && !flags.onlyDesktop) {
    return ['mobile']
  }
  if (flags.isQuick) {
    return ['desktop']
  }
  return ['desktop', 'mobile']
}

function checkServerReady(url, timeoutMs = 15000) {
  const start = Date.now()
  return new Promise((resolve, reject) => {
    const check = () => {
      const req = http.get(url, (res) => {
        res.resume()
        if (res.statusCode && res.statusCode < 500) {
          resolve(true)
        } else if (Date.now() - start > timeoutMs) {
          reject(new Error(`Server returned status ${res.statusCode}`))
        } else {
          setTimeout(check, 300)
        }
      })
      req.on('error', () => {
        if (Date.now() - start > timeoutMs) {
          reject(new Error(`Timed out waiting for ${url}`))
        } else {
          setTimeout(check, 300)
        }
      })
    }
    check()
  })
}

async function ensurePreviewServer() {
  try {
    await checkServerReady(PREVIEW_URL, 1000)
    return null
  } catch {
    const viteBin = path.resolve(process.cwd(), 'node_modules', 'vite', 'bin', 'vite.js')
    const child = spawn(
      process.execPath,
      [viteBin, 'preview', '--port', String(PREVIEW_PORT), '--strictPort'],
      { stdio: 'ignore' },
    )
    await checkServerReady(PREVIEW_URL, 20000)
    return child
  }
}

export function buildFlowConfig(formFactor, baseDesktopConfig = null) {
  if (formFactor === 'desktop') {
    return {
      ...(baseDesktopConfig ?? { extends: 'lighthouse:default' }),
      settings: {
        ...baseDesktopConfig?.settings,
        formFactor: 'desktop',
        onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'],
      },
    }
  }
  return {
    extends: 'lighthouse:default',
    settings: {
      formFactor: 'mobile',
      onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'],
    },
  }
}

function evaluateCategoryScore(stepName, id, cat, isSnapshot, thresholds) {
  if ((isSnapshot && id === 'performance') || typeof cat?.score !== 'number') {
    return null
  }
  const actual = Math.round(cat.score * 100)
  const minScore = thresholds[id]
  const failure =
    typeof minScore === 'number' && cat.score < minScore
      ? {
          stepName,
          category: id,
          title: cat.title || id,
          actual,
          expected: Math.round(minScore * 100),
        }
      : null
  return { actual, failure }
}

/**
 * Evaluates a single Lighthouse flow step result against quality thresholds.
 */
export function evaluateFlowStepThresholds(step, thresholds = DEFAULT_FLOW_THRESHOLDS) {
  const lhr = step ? step.lhr : undefined
  const gatherMode = lhr && lhr.gatherMode ? lhr.gatherMode : 'navigation'
  const isSnapshot = gatherMode === 'snapshot'
  const categories = lhr && lhr.categories ? lhr.categories : {}
  const stepName = step && step.name ? step.name : 'Unknown Step'
  const failures = []
  const scores = {}

  for (const [id, cat] of Object.entries(categories)) {
    const result = evaluateCategoryScore(stepName, id, cat, isSnapshot, thresholds)
    if (!result) {
      continue
    }
    scores[id] = result.actual
    if (result.failure) {
      failures.push(result.failure)
    }
  }

  return {
    stepName,
    gatherMode,
    scores,
    passed: failures.length === 0,
    failures,
  }
}

/**
 * Formats evaluated user flow summaries into a Markdown table for CI/local reporting.
 */
export function formatFlowSummaryMarkdown(flowSummaries) {
  const lines = [
    '### 🧭 Lighthouse User Flows Summary',
    '',
    '| Flow | Step | Mode | Perf | A11y | Best Practices | SEO | Status |',
    '| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: |',
  ]

  for (const flow of flowSummaries) {
    for (const step of flow.steps) {
      const perf = step.scores.performance !== undefined ? `${step.scores.performance}` : '—'
      const a11y = step.scores.accessibility !== undefined ? `${step.scores.accessibility}` : '—'
      const bp =
        step.scores['best-practices'] !== undefined ? `${step.scores['best-practices']}` : '—'
      const seo = step.scores.seo !== undefined ? `${step.scores.seo}` : '—'
      const status = step.passed ? '✅ Passed' : '❌ Failed'
      lines.push(
        `| **${flow.flowName}** | ${step.stepName} | \`${step.gatherMode}\` | ${perf} | ${a11y} | ${bp} | ${seo} | ${status} |`,
      )
    }
  }

  return `${lines.join('\n')}\n`
}

async function waitForObservatoryReady(page) {
  await page
    .waitForFunction(
      () => Boolean(window.sceneManager) && !document.getElementById('loading-screen'),
      {
        timeout: 30000,
      },
    )
    .catch(() => {})
  await new Promise((r) => setTimeout(r, 400))
}

async function saveAndLogFlowResults(flow, flowName, formFactor) {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true })
  const reportBase = path.join(OUTPUT_DIR, `flow-${formFactor}`)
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

async function runSingleFlow(browser, formFactor, isQuick = false) {
  const { desktopConfig, startFlow } = await import('lighthouse')
  const page = await browser.newPage()
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }])

  const viewport =
    formFactor === 'desktop'
      ? { width: 1350, height: 940, deviceScaleFactor: 1, isMobile: false }
      : { width: 412, height: 823, deviceScaleFactor: 2, isMobile: true }
  await page.setViewport(viewport)

  const flowName = `Solar System 3D (${formFactor})`
  const flow = await startFlow(page, {
    name: flowName,
    config: buildFlowConfig(formFactor, desktopConfig),
  })

  await flow.navigate(PREVIEW_URL, { name: '1. Observatory - Boot & Landing' })
  await waitForObservatoryReady(page)
  await flow.snapshot({ name: '2. Observatory - Interactive HUD' })

  if (!isQuick) {
    await page.evaluate(() => {
      const btn = document.getElementById('hudControlsBtn')
      if (btn instanceof HTMLElement) {
        btn.click()
      }
    })
    await new Promise((r) => setTimeout(r, 350))
    await flow.snapshot({ name: '3. Observatory - Control Center Drawer' })

    await page.goto(NOT_FOUND_URL, { waitUntil: 'domcontentloaded' })
    await new Promise((r) => setTimeout(r, 300))
    await flow.snapshot({ name: '4. Observatory - 404 Uncharted Coordinates' })
  }

  const summary = await saveAndLogFlowResults(flow, flowName, formFactor)
  await page.close()
  return summary
}

export async function main() {
  const chromeLauncher = await import('chrome-launcher')
  const { default: puppeteer } = await import('puppeteer-core')
  const flags = parseFlowFlags()
  const formFactors = getFormFactors(flags)
  console.log(
    `Starting Lighthouse User Flows [formFactors=${formFactors.join(',')}, quick=${flags.isQuick}]`,
  )

  const serverProcess = await ensurePreviewServer()
  let chrome = null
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
    const browser = await puppeteer.connect({
      browserURL: `http://127.0.0.1:${chrome.port}`,
    })
    await new Promise((r) => setTimeout(r, 400))

    for (const formFactor of formFactors) {
      const summary = await runSingleFlow(browser, formFactor, flags.isQuick)
      flowSummaries.push(summary)
    }

    await browser.disconnect()
  } finally {
    if (chrome) {
      await chrome.kill()
    }
    if (serverProcess) {
      serverProcess.kill()
    }
  }

  fs.mkdirSync(OUTPUT_DIR, { recursive: true })
  fs.writeFileSync(
    path.join(OUTPUT_DIR, 'flow-summary.json'),
    JSON.stringify(flowSummaries, null, 2),
    'utf8',
  )
  fs.writeFileSync(
    path.join(OUTPUT_DIR, 'flow-summary.md'),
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
    process.exit(1)
  }
}

const isDirectRun =
  process.argv[1] && fileURLToPath(import.meta.url).toLowerCase() === process.argv[1].toLowerCase()

if (isDirectRun) {
  main().catch((error) => {
    console.error('Lighthouse flow failed:', error)
    process.exit(1)
  })
}
