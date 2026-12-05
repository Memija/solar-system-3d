import { describe, expect, it } from 'vitest'

import { median, round, summarize, summarizeLongTasks } from './perf-report.mjs'

describe('perf-report', () => {
  it('rounds numeric values and preserves null/NaN as null', () => {
    expect(round(12.3456, 2)).toBe(12.35)
    expect(round(null, 2)).toBeNull()
    expect(round(Number.NaN, 1)).toBeNull()
  })

  it('computes medians accurately for odd, even, and empty arrays', () => {
    expect(median([10, 30, 20])).toBe(20)
    expect(median([10, 20, 30, 40])).toBe(25)
    expect(median([null, Number.NaN])).toBeNull()
  })

  it('summarizes long tasks count, total, and max duration', () => {
    expect(summarizeLongTasks([{ dur: 52.4 }, { dur: 110.2 }])).toEqual({
      count: 2,
      totalMs: 163,
      maxMs: 110,
    })
    expect(summarizeLongTasks([])).toEqual({ count: 0, totalMs: 0, maxMs: 0 })
  })

  it('aggregates cold and warm run medians across metrics', () => {
    const mockRun = (visit, loadedMs, fps) => ({
      visit,
      boot: {
        sceneManagerMs: loadedMs - 100,
        loadedMs,
        longTasks: { count: 1, totalMs: 80, maxMs: 80 },
        resources: { transferKB: 420 },
      },
      steady: {
        fps,
        p50: 8.3,
        p95: 12.1,
        p99: 15.2,
        longTasks: { count: 0, totalMs: 0, maxMs: 0 },
        postLoadLongTasks: { count: 0, totalMs: 0, maxMs: 0 },
      },
      renderer: { calls: 42, triangles: 12000, programs: 10, textures: 24 },
    })

    const result = summarize([
      mockRun('cold', 1000, 120),
      mockRun('cold', 1200, 100),
      mockRun('warm', 400, 144),
    ])

    expect(result.cold['loaded (ms)']).toBe(1100)
    expect(result.cold['avg FPS']).toBe(110)
    expect(result.warm['loaded (ms)']).toBe(400)
    expect(result.warm['avg FPS']).toBe(144)
  })
})
