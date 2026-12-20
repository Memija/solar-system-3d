/**
 * Pure CLI parsing, Lighthouse config building, threshold evaluation, and Markdown formatting
 * helpers for `scripts/lighthouse-flow.mjs`.
 */

import process from 'node:process'

export const DEFAULT_FLOW_THRESHOLDS = {
  performance: 0.5,
  accessibility: 1,
  'best-practices': 1,
  seo: 1,
}

const CORE_CATEGORIES = ['performance', 'accessibility', 'best-practices', 'seo']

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

export function buildFlowConfig(formFactor, baseDesktopConfig = null) {
  if (formFactor === 'desktop') {
    return {
      ...(baseDesktopConfig ?? { extends: 'lighthouse:default' }),
      settings: {
        ...baseDesktopConfig?.settings,
        formFactor: 'desktop',
        onlyCategories: [...CORE_CATEGORIES],
      },
    }
  }
  return {
    extends: 'lighthouse:default',
    settings: {
      formFactor: 'mobile',
      onlyCategories: [...CORE_CATEGORIES],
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

function escapeCell(value) {
  return String(value).replace(/\|/g, '\\|')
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
        `| **${escapeCell(flow.flowName)}** | ${escapeCell(step.stepName)} | \`${step.gatherMode}\` | ${perf} | ${a11y} | ${bp} | ${seo} | ${status} |`,
      )
    }
  }

  return `${lines.join('\n')}\n`
}
