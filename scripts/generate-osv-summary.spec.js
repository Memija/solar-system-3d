import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { buildOsvReportBody, generateOsvSummary } from './generate-osv-summary.js'

describe('generate-osv-summary', () => {
  let tempRoot
  let testDir
  let summaryFile

  beforeEach(() => {
    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'osv-summary-test-'))
    testDir = path.join(tempRoot, 'sarif-results')
    summaryFile = path.join(tempRoot, 'summary.md')
    fs.mkdirSync(testDir, { recursive: true })
    process.env.GITHUB_STEP_SUMMARY = summaryFile
  })

  afterEach(() => {
    if (tempRoot && fs.existsSync(tempRoot)) {
      fs.rmSync(tempRoot, { recursive: true, force: true })
    }
    delete process.env.GITHUB_STEP_SUMMARY
  })

  it('should generate an all-clear summary when 0 vulnerabilities are present', () => {
    const mockSarif = {
      runs: [{ results: [] }],
    }
    fs.writeFileSync(path.join(testDir, 'results.sarif'), JSON.stringify(mockSarif))

    generateOsvSummary(testDir)

    const summary = fs.readFileSync(summaryFile, 'utf8')
    expect(summary).toContain('Google OSV Supply Chain Security Report')
    expect(summary).toContain('All Clear — No Known Vulnerabilities Detected!')
    expect(summary).toContain('`0` 🛡️')
  })

  it('should aggregate multi-run vulnerabilities, escape Markdown cells, and truncate past 25', () => {
    const extraResults = Array.from({ length: 26 }, (_, i) => ({
      ruleId: `GHSA-${i}`,
      message: { text: `Issue ${i} | line1\nline2` },
      level: 'warning',
    }))
    const mockSarif = {
      runs: [
        {
          results: [
            {
              ruleId: 'GHSA-`1234`',
              message: { text: 'Critical | flaw in mock package' },
              level: 'error',
            },
          ],
        },
        {
          results: extraResults,
        },
      ],
    }
    fs.writeFileSync(path.join(testDir, 'results.sarif'), JSON.stringify(mockSarif))

    generateOsvSummary(testDir)

    const summary = fs.readFileSync(summaryFile, 'utf8')
    expect(summary).toContain('Warning: 27 Vulnerabilities Detected')
    expect(summary).toContain("`GHSA-'1234'`")
    expect(summary).toContain('Critical \\| flaw in mock package')
    expect(summary).toContain('**error**')
    expect(summary).toContain('...and 2 more.')
  })

  it('should use singular Vulnerability wording and defaults when fields are absent', () => {
    fs.writeFileSync(
      path.join(testDir, 'results.json'),
      JSON.stringify({ runs: [{ results: [{}] }] }),
    )
    const body = buildOsvReportBody(testDir)
    expect(body).toContain('Warning: 1 Vulnerability Detected')
    expect(body).toContain('| `N/A` | - | **warning** |')
  })

  it('should handle missing directory or directory without SARIF/JSON files', () => {
    expect(buildOsvReportBody(path.join(tempRoot, 'missing-dir'))).toContain(
      'No SARIF results directory found',
    )

    fs.mkdirSync(path.join(testDir, 'nested-subdir'))
    fs.writeFileSync(path.join(testDir, 'README.txt'), 'ignore me')
    expect(buildOsvReportBody(testDir)).toContain('No SARIF file found in results')
  })

  it('should report a parse warning instead of false-green on corrupt SARIF JSON', () => {
    fs.writeFileSync(path.join(testDir, 'broken.sarif'), '{not-valid-json')

    generateOsvSummary(testDir)

    const summary = fs.readFileSync(summaryFile, 'utf8')
    expect(summary).toContain('Failed to Parse OSV SARIF Results')
    expect(summary).not.toContain('All Clear')
  })

  it('should print to stdout when GITHUB_STEP_SUMMARY is not set', () => {
    delete process.env.GITHUB_STEP_SUMMARY
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
    fs.writeFileSync(path.join(testDir, 'results.sarif'), JSON.stringify({ runs: [] }))

    generateOsvSummary(testDir)

    expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('All Clear'))
  })
})
