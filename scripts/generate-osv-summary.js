/**
 * Generates a GitHub Step Summary Markdown report from an OSV-Scanner SARIF report.
 */

import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'

import { isDirectRun } from './lib/cli-utils.mjs'

const MAX_DISPLAYED_RESULTS = 25

function escapeMarkdownCell(value) {
  return String(value)
    .replace(/[\r\n]+/g, ' ')
    .replace(/\|/g, '\\|')
    .trim()
}

function sanitizeInlineCode(value) {
  return escapeMarkdownCell(value).replace(/`/g, "'")
}

function formatZeroVulnerabilities() {
  return [
    '### ✅ All Clear — No Known Vulnerabilities Detected!\n',
    '| Metric | Status |',
    '| :--- | :--- |',
    '| **Scan Target** | `package-lock.json` |',
    '| **Config File** | `osv-scanner.toml` |',
    '| **Vulnerabilities Found** | `0` 🛡️ |',
    '| **Database** | [Google OSV Database](https://osv.dev) |\n',
    '> [!NOTE]',
    '> All open-source dependencies have been verified against known CVEs and GHSA advisories.\n',
  ].join('\n')
}

function formatVulnerabilitiesTable(results) {
  const count = results.length
  const lines = [
    `### ⚠️ Warning: ${count} Vulnerabilit${count === 1 ? 'y' : 'ies'} Detected\n`,
    '| Rule / Advisory ID | Message | Level |',
    '| :--- | :--- | :--- |',
  ]

  for (const r of results.slice(0, MAX_DISPLAYED_RESULTS)) {
    const ruleId = sanitizeInlineCode(r?.ruleId || 'N/A')
    const text = r?.message?.text ? escapeMarkdownCell(r.message.text) : '-'
    const level = escapeMarkdownCell(r?.level || 'warning')
    lines.push(`| \`${ruleId}\` | ${text} | **${level}** |`)
  }

  if (count > MAX_DISPLAYED_RESULTS) {
    lines.push(
      `\n*...and ${count - MAX_DISPLAYED_RESULTS} more. View full details in the Security tab.*`,
    )
  }

  return `${lines.join('\n')}\n`
}

function findSarifFile(sarifDir) {
  const fileNames = fs
    .readdirSync(sarifDir, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .sort()

  return (
    fileNames.find((name) => name.endsWith('.sarif')) ||
    fileNames.find((name) => name.endsWith('.json')) ||
    null
  )
}

/**
 * Builds the Markdown report body for a directory containing an OSV SARIF output file.
 *
 * @param {string} sarifDir
 * @returns {string}
 */
export function buildOsvReportBody(sarifDir) {
  if (!fs.existsSync(sarifDir)) {
    return '⚠️ No SARIF results directory found.\n'
  }

  const sarifFile = findSarifFile(sarifDir)
  if (!sarifFile) {
    return '⚠️ No SARIF file found in results.\n'
  }

  const filePath = path.join(sarifDir, sarifFile)
  const content = JSON.parse(fs.readFileSync(filePath, 'utf8'))
  const runs = Array.isArray(content?.runs) ? content.runs : []
  const results = runs.flatMap((run) => (Array.isArray(run?.results) ? run.results : []))

  return results.length === 0 ? formatZeroVulnerabilities() : formatVulnerabilitiesTable(results)
}

/**
 * Parses SARIF results and outputs formatted Markdown to $GITHUB_STEP_SUMMARY (or stdout).
 *
 * @param {string} [sarifDir='sarif-results'] - Directory containing the SARIF file
 */
export function generateOsvSummary(sarifDir = 'sarif-results') {
  const summaryFile = process.env.GITHUB_STEP_SUMMARY
  let markdown = '## 🛡️ Google OSV Supply Chain Security Report\n\n'

  try {
    markdown += buildOsvReportBody(sarifDir)
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err)
    markdown += `### ⚠️ Warning: Failed to Parse OSV SARIF Results\n\nUnable to process SARIF output: ${escapeMarkdownCell(reason)}\n`
  }

  if (summaryFile) {
    fs.appendFileSync(summaryFile, markdown, 'utf8')
  } else {
    console.log(markdown)
  }
}

if (isDirectRun(import.meta.url)) {
  const dir = process.argv[2] || 'sarif-results'
  generateOsvSummary(dir)
}
