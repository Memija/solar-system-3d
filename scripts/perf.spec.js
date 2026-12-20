import fs from 'node:fs'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  buildAndServe,
  buildOutputPayload,
  CliUsageError,
  dirSizeKB,
  gitInfo,
  main,
  parseCli,
  runBenchmarkIterations,
  runCleanups,
} from './perf.mjs'

describe('perf', () => {
  const tempDirs = []

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  describe('parseCli', () => {
    it('returns default options and reads PERF_CHANNEL / PERF_EXECUTABLE env vars', () => {
      const opts = parseCli([], { PERF_CHANNEL: 'msedge', PERF_EXECUTABLE: '/opt/edge' })
      expect(opts.help).toBe(false)
      expect(opts.runs).toBe(3)
      expect(opts.seconds).toBe(8)
      expect(opts.settle).toBe(3)
      expect(opts.timeoutMs).toBe(120000)
      expect(opts.build).toBe(true)
      expect(opts.channel).toBe('msedge')
      expect(opts.executable).toBe('/opt/edge')
    })

    it('parses explicit flags including --no-build, --vsync, --headed, --url, and --help', () => {
      expect(parseCli(['--help'], {})).toEqual({ help: true })

      const opts = parseCli(
        [
          '--runs',
          '2',
          '--seconds',
          '5',
          '--settle',
          '0',
          '--no-build',
          '--vsync',
          '--headed',
          '--url',
          'http://localhost:5173/solar-system-3d/',
          '--out',
          'custom-perf',
        ],
        {},
      )
      expect(opts.runs).toBe(2)
      expect(opts.seconds).toBe(5)
      expect(opts.settle).toBe(0)
      expect(opts.build).toBe(false)
      expect(opts.vsync).toBe(true)
      expect(opts.headed).toBe(true)
      expect(opts.url).toBe('http://localhost:5173/solar-system-3d/')
      expect(opts.outDir).toContain('custom-perf')
    })

    it('throws CliUsageError on invalid numeric bounds, malformed URLs, or unknown flags', () => {
      expect(() => parseCli(['--runs', '0'], {})).toThrow(CliUsageError)
      expect(() => parseCli(['--timeout', '2'], {})).toThrow(CliUsageError)
      expect(() => parseCli(['--url', 'not-a-url'], {})).toThrow(CliUsageError)
      expect(() => parseCli(['--url', 'ftp://example.com'], {})).toThrow(CliUsageError)
      expect(() => parseCli(['--unknown-flag'], {})).toThrow(CliUsageError)
    })
  })

  describe('dirSizeKB & gitInfo', () => {
    it('computes recursive total and filtered directory sizes in KB', async () => {
      const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'perf-dirsize-'))
      tempDirs.push(tmpDir)
      const subDir = path.join(tmpDir, 'assets')
      await fsp.mkdir(subDir)
      await fsp.writeFile(path.join(tmpDir, 'index.html'), 'a'.repeat(1024))
      await fsp.writeFile(path.join(subDir, 'app.js'), 'b'.repeat(2048))

      expect(await dirSizeKB(tmpDir)).toBe(3)
      expect(await dirSizeKB(tmpDir, (f) => f.endsWith('.js'))).toBe(2)
    })

    it('reads git commit & dirty status or returns null when git fails', () => {
      const ok = gitInfo('/repo', (cmd) =>
        Buffer.from(cmd.includes('rev-parse') ? 'deadbee\n' : ' M scripts/perf.mjs\n'),
      )
      expect(ok).toEqual({ commit: 'deadbee', dirty: true })

      const fail = gitInfo('/repo', () => {
        throw new Error('git missing')
      })
      expect(fail).toBeNull()
    })
  })

  describe('buildAndServe & runCleanups', () => {
    it('builds into a temp dir, serves via vite preview, and registers cleanups', async () => {
      vi.spyOn(console, 'log').mockImplementation(() => {})
      const closeServer = vi.fn(async () => {})
      const mockVite = {
        build: vi.fn(async ({ build }) => {
          await fsp.writeFile(path.join(build.outDir, 'index.html'), '<html/>')
          await fsp.writeFile(path.join(build.outDir, 'app.js'), 'console.log(1)')
        }),
        preview: vi.fn(async () => ({
          resolvedUrls: { local: ['http://127.0.0.1:4199/solar-system-3d/'] },
          close: closeServer,
        })),
      }
      const cleanups = []
      const res = await buildAndServe({ build: true }, cleanups, {
        vite: mockVite,
        getFreePort: async () => 4199,
      })

      expect(res.url).toBe('http://127.0.0.1:4199/solar-system-3d/')
      expect(res.buildInfo.totalKB).toBeGreaterThanOrEqual(0)
      expect(cleanups).toHaveLength(2)

      await runCleanups(cleanups)
      expect(closeServer).toHaveBeenCalledTimes(1)
    })

    it('throws actionable error when --no-build dist/index.html is missing', async () => {
      const tmpRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'perf-nobuild-'))
      tempDirs.push(tmpRoot)

      await expect(
        buildAndServe({ build: false }, [], { rootDir: tmpRoot, vite: { preview: vi.fn() } }),
      ).rejects.toThrow('--no-build was given')
    })

    it('warns instead of throwing when a cleanup callback fails', async () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
      await runCleanups([
        () => {
          throw new Error('close failure')
        },
      ])
      expect(warnSpy).toHaveBeenCalledWith('cleanup warning: close failure')
    })
  })

  describe('buildOutputPayload, runBenchmarkIterations & main', () => {
    it('executes cold and warm iterations per run and cleans up profile directories', async () => {
      const seen = []
      const results = await runBenchmarkIterations({}, { runs: 2 }, 'http://127.0.0.1:4173/', {
        measureVisit: async ({ run, visit, userDataDir }) => {
          expect(fs.existsSync(userDataDir)).toBe(true)
          seen.push(`${run}:${visit}`)
          return { run, visit, env: { glRenderer: 'MockGPU' } }
        },
        logVisitResult: vi.fn(),
      })

      expect(seen).toEqual(['1:cold', '1:warm', '2:cold', '2:warm'])
      expect(results).toHaveLength(4)
    })

    it('writes a complete benchmark JSON payload in main() for --url mode and handles --help', async () => {
      const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
      vi.spyOn(console, 'table').mockImplementation(() => {})

      expect(await main(['--help'])).toBe(0)
      expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('Usage: npm run perf'))

      const outDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'perf-out-'))
      tempDirs.push(outDir)

      const mockVisit = ({ run, visit }) => ({
        run,
        visit,
        boot: {
          sceneManagerMs: 100,
          loadedMs: 300,
          longTasks: { count: 0, totalMs: 0, maxMs: 0 },
          resources: { count: 5, transferKB: 100 },
        },
        steady: {
          fps: 120,
          p50: 8,
          p95: 10,
          p99: 11,
          longTasks: { count: 0, totalMs: 0, maxMs: 0 },
          postLoadLongTasks: { count: 0, totalMs: 0, maxMs: 0 },
        },
        renderer: { calls: 20, triangles: 5000, programs: 6, textures: 12 },
        env: { glRenderer: 'MockGPU' },
        errors: [],
      })

      const code = await main(
        ['--url', 'http://127.0.0.1:4173/solar-system-3d/', '--runs', '1', '--out', outDir],
        {
          chromium: {},
          measureVisit: mockVisit,
          logVisitResult: vi.fn(),
          git: { commit: 'abc1234', dirty: false },
        },
      )

      expect(code).toBe(0)
      const files = fs.readdirSync(outDir).filter((f) => f.endsWith('.json'))
      expect(files).toHaveLength(1)
      const saved = JSON.parse(fs.readFileSync(path.join(outDir, files[0]), 'utf8'))
      expect(saved.config.source).toBe('url')
      expect(saved.summary.cold['avg FPS']).toBe(120)

      const payload = buildOutputPayload({
        opts: { runs: 1, seconds: 8, settle: 3, vsync: false, headed: false, build: false },
        launch: { args: [], viewport: { width: 1600, height: 900 } },
        buildInfo: null,
        summary: saved.summary,
        comparison: null,
        results: [],
        git: null,
      })
      expect(payload.config.source).toBe('dist')
      expect(payload.config.browser).toBe('bundled')
    })
  })
})
