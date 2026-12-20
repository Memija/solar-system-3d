import { describe, expect, it, vi } from 'vitest'

import { browserHint, launchOptions, logVisitResult, measureVisit } from './perf-visit.mjs'

describe('perf-visit', () => {
  describe('launchOptions', () => {
    it('configures win32 d3d11 and uncapped GPU flags by default', () => {
      const cfg = launchOptions(
        { channel: 'chrome', vsync: false, headed: false, executable: undefined },
        'win32',
      )
      expect(cfg.headless).toBe(true)
      expect(cfg.channel).toBe('chrome')
      expect(cfg.executablePath).toBeUndefined()
      expect(cfg.args).toContain('--use-angle=d3d11')
      expect(cfg.args).toContain('--disable-frame-rate-limit')
      expect(cfg.args).toContain('--disable-gpu-vsync')
    })

    it('omits win32 angle flag on linux, respects vsync/headed, and overrides channel with executable', () => {
      const cfg = launchOptions(
        { channel: 'bundled', vsync: true, headed: true, executable: '/usr/bin/chrome' },
        'linux',
      )
      expect(cfg.headless).toBe(false)
      expect(cfg.channel).toBeUndefined()
      expect(cfg.executablePath).toBe('/usr/bin/chrome')
      expect(cfg.args).not.toContain('--use-angle=d3d11')
      expect(cfg.args).not.toContain('--disable-frame-rate-limit')
    })
  })

  describe('browserHint', () => {
    it('formats actionable guidance for executable and channel failures', () => {
      const err1 = browserHint(
        { executable: '/bad/chrome', channel: 'chrome' },
        new Error('spawn ENOENT\nextra detail'),
      )
      expect(err1.message).toContain('executable "/bad/chrome"')
      expect(err1.message).toContain('Original error: spawn ENOENT')

      const err2 = browserHint({ channel: 'msedge' }, 'missing channel')
      expect(err2.message).toContain('channel "msedge"')
      expect(err2.message).toContain('Original error: missing channel')
    })
  })

  describe('measureVisit', () => {
    it('throws browserHint when Playwright fails to launch persistent context', async () => {
      const chromium = {
        launchPersistentContext: vi.fn().mockRejectedValue(new Error('Executable does not exist')),
      }
      await expect(
        measureVisit({
          chromium,
          opts: { channel: 'chrome', timeoutMs: 5000, settle: 0, seconds: 1 },
          url: 'http://127.0.0.1:4173/',
          userDataDir: '/tmp/profile',
          visit: 'cold',
          run: 1,
        }),
      ).rejects.toThrow('Could not launch the browser')
    })

    it('collects boot, steady-state, renderer, env, and page/console errors then closes context', async () => {
      const listeners = {}
      const page = {
        on: vi.fn((event, cb) => {
          listeners[event] = cb
        }),
        goto: vi.fn(async () => {
          listeners.pageerror?.(new Error('boom'))
          listeners.console?.({ type: () => 'error', text: () => 'webgl error' })
          listeners.console?.({ type: () => 'log', text: () => 'ignored info' })
        }),
        waitForFunction: vi.fn(async () => ({
          jsonValue: async () => ({ sceneManagerMs: 120.4, loadedMs: 450.6 }),
        })),
        waitForTimeout: vi.fn(async () => {}),
        evaluate: vi
          .fn()
          .mockResolvedValueOnce({
            longTasks: [{ start: 100, dur: 65.2 }],
            domContentLoadedMs: 80.1,
            loadEventMs: 150.9,
            resourceCount: 12,
            transferBytes: 204800,
            env: {
              glRenderer: 'ANGLE (NVIDIA RTX)',
              pixelRatio: 1,
              canvas: [1600, 900],
              touchDetected: false,
            },
          })
          .mockResolvedValueOnce(1000)
          .mockResolvedValueOnce({
            elapsedMs: 2000,
            frames: 240,
            avgFrameMs: 8.33,
            fps: 120.04,
            p50: 8.1,
            p95: 10.2,
            p99: 11.4,
            maxFrameMs: 14.5,
            steadyLongTasks: [],
            postLoadLongTasks: [{ start: 600, dur: 55 }],
            renderer: {
              calls: 50,
              triangles: 15000,
              points: 200,
              lines: 100,
              programs: 9,
              textures: 18,
              geometries: 30,
            },
          }),
      }
      const context = {
        addInitScript: vi.fn(async () => {}),
        pages: vi.fn(() => []),
        newPage: vi.fn(async () => page),
        close: vi.fn(async () => {}),
      }
      const chromium = {
        launchPersistentContext: vi.fn(async () => context),
      }

      const result = await measureVisit({
        chromium,
        opts: { channel: 'chrome', timeoutMs: 5000, settle: 1, seconds: 2 },
        url: 'http://127.0.0.1:4173/',
        userDataDir: '/tmp/profile',
        visit: 'cold',
        run: 1,
      })

      expect(context.addInitScript).toHaveBeenCalledTimes(2)
      expect(context.close).toHaveBeenCalledTimes(1)
      expect(result.boot.sceneManagerMs).toBe(120)
      expect(result.boot.loadedMs).toBe(451)
      expect(result.boot.resources).toEqual({ count: 12, transferKB: 200 })
      expect(result.steady.fps).toBe(120)
      expect(result.steady.postLoadLongTasks.count).toBe(1)
      expect(result.errors).toEqual(['pageerror: boom', 'console.error: webgl error'])
    })
  })

  describe('logVisitResult', () => {
    it('logs metrics, caps displayed errors at 3, and warns on software WebGL or touch detection', () => {
      const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

      logVisitResult(
        {
          boot: { loadedMs: 500, longTasks: { count: 1, maxMs: 70 } },
          steady: { fps: 30, p95: 33.3 },
          renderer: { calls: 40, programs: 8 },
          env: { glRenderer: 'Google SwiftShader', touchDetected: true },
          errors: ['e1', 'e2', 'e3', 'e4'],
        },
        1,
        3,
        'cold',
      )

      expect(logSpy).toHaveBeenCalledTimes(4)
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('software WebGL renderer'))
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('page detected touch support'))
    })

    it('omits cold-run warnings on warm visits and handles missing env safely', () => {
      const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

      logVisitResult(
        {
          boot: { loadedMs: 200, longTasks: { count: 0, maxMs: 0 } },
          steady: { fps: 144, p95: 7.1 },
          renderer: { calls: 40, programs: 8 },
          env: null,
          errors: [],
        },
        1,
        1,
        'warm',
      )

      expect(logSpy).toHaveBeenCalledTimes(1)
      expect(warnSpy).not.toHaveBeenCalled()
    })
  })
})
