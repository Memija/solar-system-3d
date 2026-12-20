import { describe, expect, it } from 'vitest'

import {
  buildFlowConfig,
  DEFAULT_FLOW_THRESHOLDS,
  evaluateFlowStepThresholds,
  formatFlowSummaryMarkdown,
  getFormFactors,
  parseFlowFlags,
} from './flow-evaluator.mjs'

describe('flow-evaluator', () => {
  it('parses CLI flags and resolves form factors including combined flags', () => {
    expect(parseFlowFlags(['--desktop', '--mobile'])).toEqual({
      isQuick: false,
      onlyDesktop: true,
      onlyMobile: true,
    })
    expect(getFormFactors(parseFlowFlags(['--desktop', '--mobile']))).toEqual(['desktop', 'mobile'])
    expect(getFormFactors(parseFlowFlags(['--quick', '--mobile']))).toEqual(['mobile'])
  })

  it('merges custom baseDesktopConfig settings cleanly', () => {
    const cfg = buildFlowConfig('desktop', {
      extends: 'lighthouse:default',
      settings: { screenEmulation: { width: 1350, height: 940 } },
    })
    expect(cfg.settings.formFactor).toBe('desktop')
    expect(cfg.settings.screenEmulation).toEqual({ width: 1350, height: 940 })
    expect(cfg.settings.onlyCategories).toEqual([
      'performance',
      'accessibility',
      'best-practices',
      'seo',
    ])
  })

  it('handles missing step fields, non-numeric scores, and custom thresholds', () => {
    const empty = evaluateFlowStepThresholds(null)
    expect(empty).toEqual({
      stepName: 'Unknown Step',
      gatherMode: 'navigation',
      scores: {},
      passed: true,
      failures: [],
    })

    const result = evaluateFlowStepThresholds(
      {
        name: 'Custom Step',
        lhr: {
          gatherMode: 'navigation',
          categories: {
            performance: { score: 0.7 },
            accessibility: { score: null },
          },
        },
      },
      { ...DEFAULT_FLOW_THRESHOLDS, performance: 0.8 },
    )
    expect(result.passed).toBe(false)
    expect(result.failures).toEqual([
      {
        stepName: 'Custom Step',
        category: 'performance',
        title: 'performance',
        actual: 70,
        expected: 80,
      },
    ])
  })

  it('formats missing category scores as em-dashes, marks failures, and escapes pipe characters', () => {
    const md = formatFlowSummaryMarkdown([
      {
        flowName: 'Solar System | Mobile',
        steps: [
          {
            stepName: 'HUD | Snapshot',
            gatherMode: 'snapshot',
            scores: { accessibility: 90 },
            passed: false,
          },
        ],
      },
    ])

    expect(md).toContain(
      '| **Solar System \\| Mobile** | HUD \\| Snapshot | `snapshot` | — | 90 | — | — | ❌ Failed |',
    )
  })
})
