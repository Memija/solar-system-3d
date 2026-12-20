import { EventEmitter } from 'node:events'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  buildFlowConfig,
  checkServerReady,
  ensurePreviewServer,
  evaluateFlowStepThresholds,
  formatFlowSummaryMarkdown,
  getFormFactors,
  main,
  parseFlowFlags,
  runSingleFlow,
  saveAndLogFlowResults,
} from './lighthouse-flow.mjs'

describe('lighthouse-flow', () => {
  const tempDirs = []

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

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
          flowName: 'Solar System (desktop)',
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
        '| **Solar System (desktop)** | 1. Observatory - Boot & Landing | `navigation` | 95 | 100 | 100 | 100 | ✅ Passed |',
      )
    })
  })

  describe('checkServerReady & ensurePreviewServer', () => {
    it('resolves when HTTP returns < 500 and rejects on 500 or connection timeout', async () => {
      const okHttpGet = (_url, cb) => {
        const req = new EventEmitter()
        queueMicrotask(() => cb({ statusCode: 200, resume: vi.fn() }))
        return req
      }
      await expect(
        checkServerReady('http://localhost:4173/', 50, { httpGet: okHttpGet, retryMs: 5 }),
      ).resolves.toBe(true)

      const errHttpGet = (_url, cb) => {
        const req = new EventEmitter()
        queueMicrotask(() => cb({ statusCode: 503, resume: vi.fn() }))
        return req
      }
      await expect(
        checkServerReady('http://localhost:4173/', 10, { httpGet: errHttpGet, retryMs: 5 }),
      ).rejects.toThrow('Server returned status 503')

      const netErrHttpGet = () => {
        const req = new EventEmitter()
        queueMicrotask(() => req.emit('error', new Error('ECONNREFUSED')))
        return req
      }
      await expect(
        checkServerReady('http://localhost:4173/', 10, { httpGet: netErrHttpGet, retryMs: 5 }),
      ).rejects.toThrow('Timed out waiting for')
    })

    it('reuses running server, rejects when dist is missing, and kills child if startup fails', async () => {
      const alreadyRunning = await ensurePreviewServer({
        checkReady: vi.fn().mockResolvedValueOnce(true),
      })
      expect(alreadyRunning).toBeNull()

      await expect(
        ensurePreviewServer({
          checkReady: vi.fn().mockRejectedValueOnce(new Error('down')),
          existsSync: () => false,
        }),
      ).rejects.toThrow('Missing production build')

      const child = { kill: vi.fn() }
      const spawnProcess = vi.fn(() => child)
      const checkReady = vi
        .fn()
        .mockRejectedValueOnce(new Error('down'))
        .mockResolvedValueOnce(true)
      const started = await ensurePreviewServer({
        checkReady,
        existsSync: () => true,
        spawnProcess,
      })
      expect(started).toBe(child)
      expect(child.kill).not.toHaveBeenCalled()

      const failedChild = { kill: vi.fn() }
      await expect(
        ensurePreviewServer({
          checkReady: vi.fn().mockRejectedValue(new Error('timeout')),
          existsSync: () => true,
          spawnProcess: () => failedChild,
        }),
      ).rejects.toThrow('timeout')
      expect(failedChild.kill).toHaveBeenCalledTimes(1)
    })
  })

  describe('saveAndLogFlowResults, runSingleFlow & main', () => {
    it('writes HTML and JSON reports and runs full & quick flows while closing pages', async () => {
      vi.spyOn(console, 'log').mockImplementation(() => {})
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lh-flow-test-'))
      tempDirs.push(tmpDir)

      const mockFlow = {
        navigate: vi.fn(async () => {}),
        snapshot: vi.fn(async () => {}),
        generateReport: vi.fn(async () => '<html>report</html>'),
        createFlowResult: vi.fn(async () => ({
          steps: [
            {
              name: '1. Observatory - Boot & Landing',
              lhr: {
                gatherMode: 'navigation',
                categories: {
                  performance: { title: 'Performance', score: 0.9 },
                  accessibility: { title: 'Accessibility', score: 1 },
                  'best-practices': { title: 'Best Practices', score: 1 },
                  seo: { title: 'SEO', score: 1 },
                },
              },
            },
          ],
        })),
      }
      const mockPage = {
        emulateMediaFeatures: vi.fn(async () => {}),
        setViewport: vi.fn(async () => {}),
        waitForFunction: vi.fn(async () => {}),
        evaluate: vi.fn(async () => {}),
        goto: vi.fn(async () => {}),
        close: vi.fn(async () => {}),
      }
      const browser = { newPage: vi.fn(async () => mockPage) }

      const summary = await runSingleFlow(browser, 'mobile', false, {
        lighthouse: { desktopConfig: {}, startFlow: vi.fn(async () => mockFlow) },
        outputDir: tmpDir,
        settleMs: 0,
      })

      expect(summary.failures).toEqual([])
      expect(mockFlow.snapshot).toHaveBeenCalledTimes(3)
      expect(mockPage.close).toHaveBeenCalledTimes(1)
      expect(fs.existsSync(path.join(tmpDir, 'flow-mobile.html'))).toBe(true)
      expect(fs.existsSync(path.join(tmpDir, 'flow-mobile.json'))).toBe(true)

      const directSummary = await saveAndLogFlowResults(mockFlow, 'Direct', 'desktop', tmpDir)
      expect(directSummary.formFactor).toBe('desktop')
    })

    it('writes flow-summary artifacts in main(), disconnects/kills resources, and returns exit code', async () => {
      vi.spyOn(console, 'log').mockImplementation(() => {})
      const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lh-main-test-'))
      tempDirs.push(tmpDir)

      const disconnect = vi.fn(async () => {})
      const killChrome = vi.fn(async () => {})
      const killServer = vi.fn()

      const passCode = await main(['--quick'], {
        outputDir: tmpDir,
        settleMs: 0,
        ensurePreviewServer: vi.fn(async () => ({ kill: killServer })),
        chromeLauncher: { launch: vi.fn(async () => ({ port: 9222, kill: killChrome })) },
        puppeteer: { connect: vi.fn(async () => ({ disconnect })) },
        runSingleFlow: vi.fn(async () => ({
          flowName: 'Solar System (desktop)',
          formFactor: 'desktop',
          steps: [
            {
              stepName: '1. Observatory - Boot & Landing',
              gatherMode: 'navigation',
              scores: { performance: 95, accessibility: 100, 'best-practices': 100, seo: 100 },
              passed: true,
            },
          ],
          failures: [],
        })),
      })

      expect(passCode).toBe(0)
      expect(disconnect).toHaveBeenCalledTimes(1)
      expect(killChrome).toHaveBeenCalledTimes(1)
      expect(killServer).toHaveBeenCalledTimes(1)
      expect(fs.existsSync(path.join(tmpDir, 'flow-summary.json'))).toBe(true)
      expect(fs.existsSync(path.join(tmpDir, 'flow-summary.md'))).toBe(true)

      const failCode = await main(['--desktop'], {
        outputDir: tmpDir,
        settleMs: 0,
        ensurePreviewServer: vi.fn(async () => null),
        chromeLauncher: { launch: vi.fn(async () => ({ port: 9222, kill: vi.fn() })) },
        puppeteer: { connect: vi.fn(async () => ({ disconnect: vi.fn() })) },
        runSingleFlow: vi.fn(async () => ({
          flowName: 'Solar System (desktop)',
          formFactor: 'desktop',
          steps: [],
          failures: [{ stepName: 'HUD', title: 'Accessibility', actual: 80, expected: 100 }],
        })),
      })

      expect(failCode).toBe(1)
      expect(errSpy).toHaveBeenCalledWith(expect.stringContaining('Accessibility: 80'))
    })
  })
})
