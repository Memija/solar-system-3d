import { describe, expect, it } from 'vitest'

import {
  buildFlowConfig,
  evaluateFlowStepThresholds,
  formatFlowSummaryMarkdown,
  getFormFactors,
  parseFlowFlags,
} from './lighthouse-flow.mjs'

describe('lighthouse-flow', () => {
  describe('parseFlowFlags', () => {
    it('should parse CLI flags accurately', () => {
      const flags = parseFlowFlags(['--desktop', '--quick'])
      expect(flags).toEqual({
        isQuick: true,
        onlyDesktop: true,
        onlyMobile: false,
      })
    })
  })

  describe('getFormFactors', () => {
    it('should return both desktop and mobile by default', () => {
      expect(getFormFactors(parseFlowFlags([]))).toEqual(['desktop', 'mobile'])
    })

    it('should return desktop only when --desktop or --quick is passed', () => {
      expect(getFormFactors(parseFlowFlags(['--desktop']))).toEqual(['desktop'])
      expect(getFormFactors(parseFlowFlags(['--quick']))).toEqual(['desktop'])
    })

    it('should return mobile only when --mobile is passed', () => {
      expect(getFormFactors(parseFlowFlags(['--mobile']))).toEqual(['mobile'])
    })
  })

  describe('buildFlowConfig', () => {
    it('should return desktop config with 4 core categories for desktop', () => {
      const cfg = buildFlowConfig('desktop')
      expect(cfg.settings.onlyCategories).toEqual([
        'performance',
        'accessibility',
        'best-practices',
        'seo',
      ])
    })

    it('should return mobile config with 4 core categories for mobile', () => {
      const cfg = buildFlowConfig('mobile')
      expect(cfg.extends).toBe('lighthouse:default')
      expect(cfg.settings.formFactor).toBe('mobile')
      expect(cfg.settings.onlyCategories).toEqual([
        'performance',
        'accessibility',
        'best-practices',
        'seo',
      ])
    })
  })

  describe('evaluateFlowStepThresholds', () => {
    it('should pass when all navigation step categories meet or exceed thresholds', () => {
      const result = evaluateFlowStepThresholds({
        name: '1. Observatory - Boot & Landing',
        lhr: {
          gatherMode: 'navigation',
          categories: {
            performance: { title: 'Performance', score: 0.94 },
            accessibility: { title: 'Accessibility', score: 1 },
            'best-practices': { title: 'Best Practices', score: 1 },
            seo: { title: 'SEO', score: 1 },
          },
        },
      })
      expect(result.passed).toBe(true)
      expect(result.failures).toEqual([])
      expect(result.scores).toEqual({
        performance: 94,
        accessibility: 100,
        'best-practices': 100,
        seo: 100,
      })
    })

    it('should ignore performance category on snapshot steps and report failures on other categories', () => {
      const result = evaluateFlowStepThresholds({
        name: '2. Observatory - Interactive HUD',
        lhr: {
          gatherMode: 'snapshot',
          categories: {
            performance: { title: 'Performance', score: null },
            accessibility: { title: 'Accessibility', score: 0.85 },
            'best-practices': { title: 'Best Practices', score: 1 },
            seo: { title: 'SEO', score: 1 },
          },
        },
      })
      expect(result.passed).toBe(false)
      expect(result.scores.performance).toBeUndefined()
      expect(result.failures).toEqual([
        {
          stepName: '2. Observatory - Interactive HUD',
          category: 'accessibility',
          title: 'Accessibility',
          actual: 85,
          expected: 100,
        },
      ])
    })
  })

  describe('formatFlowSummaryMarkdown', () => {
    it('should format flow summaries into a Markdown table', () => {
      const md = formatFlowSummaryMarkdown([
        {
          flowName: 'Solar System 3D (desktop)',
          steps: [
            {
              stepName: '1. Observatory - Boot & Landing',
              gatherMode: 'navigation',
              scores: { performance: 95, accessibility: 100, 'best-practices': 100, seo: 100 },
              passed: true,
            },
          ],
        },
      ])
      expect(md).toContain('### 🧭 Lighthouse User Flows Summary')
      expect(md).toContain(
        '| **Solar System 3D (desktop)** | 1. Observatory - Boot & Landing | `navigation` | 95 | 100 | 100 | 100 | ✅ Passed |',
      )
    })
  })
})
