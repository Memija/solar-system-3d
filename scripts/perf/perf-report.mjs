/**
 * Reporting and aggregation utilities for `scripts/perf.mjs`.
 */

import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'

export function round(v, d = 0) {
  if (v == null || v === '') {
    return null
  }
  const n = Number(v)
  if (!Number.isFinite(n)) {
    return null
  }
  const rounded = Number(n.toFixed(d))
  return Object.is(rounded, -0) ? 0 : rounded
}

export function median(values) {
  const v = values.filter((x) => typeof x === 'number' && Number.isFinite(x)).sort((a, b) => a - b)
  if (!v.length) {
    return null
  }
  const mid = Math.floor(v.length / 2)
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2
}

export function summarizeLongTasks(tasks) {
  let total = 0
  let max = 0
  for (const task of tasks) {
    const dur = Number(task?.dur)
    if (!Number.isFinite(dur) || dur < 0) {
      continue
    }
    total += dur
    if (dur > max) {
      max = dur
    }
  }
  return {
    count: tasks.length,
    totalMs: round(total),
    maxMs: round(max),
  }
}

// [label, getter, lowerIsBetter]
export const METRICS = [
  ['sceneManager (ms)', (r) => r.boot.sceneManagerMs, true],
  ['loaded (ms)', (r) => r.boot.loadedMs, true],
  ['boot long tasks', (r) => r.boot.longTasks.count, true],
  ['boot LT total (ms)', (r) => r.boot.longTasks.totalMs, true],
  ['boot LT max (ms)', (r) => r.boot.longTasks.maxMs, true],
  ['transfer (KB)', (r) => r.boot.resources.transferKB, true],
  ['avg FPS', (r) => r.steady.fps, false],
  ['frame p50 (ms)', (r) => r.steady.p50, true],
  ['frame p95 (ms)', (r) => r.steady.p95, true],
  ['frame p99 (ms)', (r) => r.steady.p99, true],
  ['steady long tasks', (r) => r.steady.longTasks.count, true],
  ['steady LT total (ms)', (r) => r.steady.longTasks.totalMs, true],
  ['post-load long tasks', (r) => r.steady.postLoadLongTasks.count, true],
  ['draw calls', (r) => r.renderer.calls, true],
  ['triangles', (r) => r.renderer.triangles, true],
  ['programs', (r) => r.renderer.programs, true],
  ['textures', (r) => r.renderer.textures, true],
]

export function summarize(results) {
  const summary = {}
  for (const visit of ['cold', 'warm']) {
    const rows = results.filter((r) => r.visit === visit)
    summary[visit] = {}
    for (const [label, get] of METRICS) {
      const m = median(
        rows.map((r) => {
          try {
            return get(r)
          } catch {
            return null
          }
        }),
      )
      summary[visit][label] = m == null ? null : round(m, 2)
    }
  }
  return summary
}

export function printSummary(summary, runs) {
  console.log(`\nMedians over ${runs} run(s):`)
  const table = {}
  for (const [label] of METRICS) {
    table[label] = {
      cold: summary.cold?.[label] ?? null,
      warm: summary.warm?.[label] ?? null,
    }
  }
  console.table(table)
}

function fmtDelta(a, b) {
  return a == null || b == null ? '' : `${b - a >= 0 ? '+' : ''}${round(b - a, 2)}`
}

function fmtPct(a, b) {
  return a == null || b == null || a === 0
    ? ''
    : `${b - a >= 0 ? '+' : ''}${round(((b - a) / a) * 100, 1)}%`
}

function isRegression(a, b, lowerIsBetter) {
  if (a == null || b == null) {
    return false
  }
  const relChange = Math.abs(b - a) / Math.max(Math.abs(a), 1e-9)
  return relChange > 0.05 && (lowerIsBetter ? b > a : b < a)
}

function buildComparisonRow(prevSummary, summary, label, lowerIsBetter) {
  const row = {}
  const delta = {}
  for (const visit of ['cold', 'warm']) {
    const a = prevSummary[visit]?.[label] ?? null
    const b = summary[visit]?.[label] ?? null
    row[`${visit} prev`] = a
    row[`${visit} now`] = b
    row[`${visit} Δ`] = fmtDelta(a, b)
    row[`${visit} Δ%`] = fmtPct(a, b) + (isRegression(a, b, lowerIsBetter) ? ' ▲' : '')
    delta[visit] = { prev: a, now: b, delta: a == null || b == null ? null : round(b - a, 2) }
  }
  return { row, delta }
}

export function printComparison(summary, comparePath) {
  const file = path.resolve(process.cwd(), comparePath)
  let prev
  try {
    prev = JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (err) {
    console.error(`\n--compare: could not read ${file}: ${err.message}`)
    return null
  }
  const prevSummary = prev.summary || summarize(prev.results || [])
  const table = {}
  const deltas = {}
  for (const [label, , lowerIsBetter] of METRICS) {
    const { row, delta } = buildComparisonRow(prevSummary, summary, label, lowerIsBetter)
    table[label] = row
    deltas[label] = delta
  }
  const gitTag = prev.git ? `, ${prev.git.commit}${prev.git.dirty ? '+dirty' : ''}` : ''
  console.log(
    `\nComparison vs ${path.relative(process.cwd(), file)} (${prev.timestamp ?? 'unknown time'}${gitTag}); ▲ = >5% worse:`,
  )
  console.table(table)
  return { file, deltas }
}
