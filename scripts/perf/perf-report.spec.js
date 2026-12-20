import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  median,
  printComparison,
  printSummary,
  round,
  summarize,
  summarizeLongTasks,
} from './perf-report.mjs'

function mockRun(visit, loadedMs, fps, extra = {}) {
  return {
    visit,
    boot: {
      sceneManagerMs: loadedMs - 100,
      loadedMs,
      longTasks: { count: 1, totalMs: 80, maxMs: 80 },
      resources: { transferKB: 420 },
      ...extra.boot,
    },
    steady: {
      fps,
      p50: 8.3,
      p95: 12.1,
      p99: 15.2,
      longTasks: { count: 0, totalMs: 0, maxMs: 0 },
      postLoadLongTasks: { count: 0, totalMs: 0, maxMs: 0 },
      ...extra.steady,
    },
    renderer: { calls: 42, triangles: 12000, programs: 10, textures: 24, ...extra.renderer },
  }
}

describe('perf-report', () => {
  const tempDirs = []

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it('rounds finite values, normalizes -0, and returns null for invalid inputs', () => {
    expect(round(12.3456, 2)).toBe(12.35)
    expect(round(-0.0001, 2)).toBe(0)
    expect(round(null, 2)).toBeNull()
    expect(round('', 2)).toBeNull()
    expect(round(Number.NaN, 1)).toBeNull()
    expect(round(Number.POSITIVE_INFINITY, 1)).toBeNull()
    expect(round('not-a-number', 1)).toBeNull()
  })

  it('computes medians accurately for odd, even, and empty arrays', () => {
    expect(median([10, 30, 20])).toBe(20)
    expect(median([10, 20, 30, 40])).toBe(25)
    expect(median([null, Number.NaN, Number.POSITIVE_INFINITY])).toBeNull()
  })

  it('summarizes long tasks safely including invalid entries and empty lists', () => {
    expect(summarizeLongTasks([{ dur: 52.4 }, { dur: 110.2 }, { dur: -5 }, {}])).toEqual({
      count: 4,
      totalMs: 163,
      maxMs: 110,
    })
    expect(summarizeLongTasks([])).toEqual({ count: 0, totalMs: 0, maxMs: 0 })
  })

  it('aggregates cold and warm run medians and handles missing metric branches', () => {
    const result = summarize([
      mockRun('cold', 1000, 120),
      mockRun('cold', 1200, 100),
      mockRun('warm', 400, 144),
      { visit: 'warm', boot: null },
    ])

    expect(result.cold['loaded (ms)']).toBe(1100)
    expect(result.cold['avg FPS']).toBe(110)
    expect(result.warm['loaded (ms)']).toBe(400)
    expect(result.warm['avg FPS']).toBe(144)
  })

  it('prints summary table via console.table', () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
    const tableSpy = vi.spyOn(console, 'table').mockImplementation(() => {})
    const summary = summarize([mockRun('cold', 900, 120), mockRun('warm', 350, 144)])

    printSummary(summary, 3)

    expect(logSpy).toHaveBeenCalledWith('\nMedians over 3 run(s):')
    expect(tableSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        'loaded (ms)': { cold: 900, warm: 350 },
        'avg FPS': { cold: 120, warm: 144 },
      }),
    )
  })

  it('prints comparison deltas and regression markers against a baseline JSON file', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'perf-report-test-'))
    tempDirs.push(tmpDir)
    const baselineFile = path.join(tmpDir, 'baseline.json')

    const prevResults = [mockRun('cold', 1000, 120), mockRun('warm', 400, 140)]
    fs.writeFileSync(
      baselineFile,
      JSON.stringify({
        timestamp: '2026-01-01T00:00:00.000Z',
        git: { commit: 'abc1234', dirty: true },
        results: prevResults,
      }),
      'utf8',
    )

    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
    const tableSpy = vi.spyOn(console, 'table').mockImplementation(() => {})
    const currentSummary = summarize([
      mockRun('cold', 1200, 90, {
        steady: {
          fps: 90,
          p50: 8.3,
          p95: 12.1,
          p99: 15.2,
          longTasks: { count: 2, totalMs: 120, maxMs: 70 },
          postLoadLongTasks: { count: 0, totalMs: 0, maxMs: 0 },
        },
      }),
      mockRun('warm', 380, 144),
    ])

    const comparison = printComparison(currentSummary, baselineFile)

    expect(comparison).not.toBeNull()
    expect(comparison.deltas['loaded (ms)'].cold).toEqual({
      prev: 1000,
      now: 1200,
      delta: 200,
    })
    expect(comparison.deltas['avg FPS'].cold).toEqual({
      prev: 120,
      now: 90,
      delta: -30,
    })
    expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('abc1234+dirty'))
    const printedTable = tableSpy.mock.calls[0][0]
    expect(printedTable['loaded (ms)']['cold Δ%']).toBe('+20% ▲')
    expect(printedTable['avg FPS']['cold Δ%']).toBe('-25% ▲')
    expect(printedTable['steady long tasks']['cold Δ%']).toBe(' ▲')
    expect(printedTable['loaded (ms)']['warm Δ%']).toBe('-5%')
  })

  it('logs an error and returns null when comparison file cannot be read', () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(printComparison({ cold: {}, warm: {} }, 'non-existent-perf-file.json')).toBeNull()
    expect(errSpy).toHaveBeenCalledWith(expect.stringContaining('--compare: could not read'))
  })
})
