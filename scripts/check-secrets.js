/**
 * Local Pre-Commit Secret Shield
 * Scans git staged changes for accidentally committed credentials and API keys.
 * Fast, cross-platform, zero dependencies.
 */

import { execSync } from 'node:child_process'
import process from 'node:process'

import { isDirectRun } from './lib/cli-utils.mjs'

const GIT_DIFF_MAX_BUFFER = 50 * 1024 * 1024

const SECRET_PATTERNS = [
  {
    name: 'Google / Firebase API Key',
    regex: /AIza[0-9A-Za-z-_]{35}/,
  },
  {
    name: 'Private Key Block',
    regex: /-----BEGIN (?:[A-Z0-9_-]+ )?PRIVATE KEY(?: BLOCK)?-----/,
  },
  {
    name: 'Firebase Service Account JSON',
    regex: /"type":\s*"service_account"/,
  },
  {
    name: 'GitHub Token',
    regex: /(?:gh[pousr]_[0-9a-zA-Z]{36,255}|github_pat_[0-9a-zA-Z_]{82})/,
  },
  {
    name: 'Google OAuth Access Token',
    regex: /ya29\.[0-9A-Za-z-_]{20,}/,
  },
  {
    name: 'NPM Access Token',
    regex: /npm_[0-9a-zA-Z]{32,36}/,
  },
  {
    name: 'JSON Web Token (JWT)',
    regex: /eyJ[A-Za-z0-9-_=]{10,}\.eyJ[A-Za-z0-9-_=]{10,}\.[A-Za-z0-9-_.+/=]{10,}/,
  },
  {
    name: 'Slack Webhook URL',
    regex: /https:\/\/hooks\.slack\.com\/services\/T[0-9A-Za-z_]+\/B[0-9A-Za-z_]+\/[0-9A-Za-z_]+/,
  },
  {
    name: 'Discord Webhook URL',
    regex: /https:\/\/discord(?:app)?\.com\/api\/webhooks\/[0-9]+\/[0-9A-Za-z-_]+/,
  },
  {
    name: 'AWS Access Key ID',
    regex: /(?:A3T[A-Z0-9]|AKIA|AGPA|AIDA|AROA|AIPA|ANPA|ANVA|ASIA)[A-Z0-9]{16}/,
  },
]

const ALLOWLIST_FILES = ['.gitleaks.toml', 'scripts/check-secrets.js']

const ALLOWLIST_VALUES = [
  'YOUR_API_KEY',
  'YOUR_PROJECT_ID',
  'YOUR_APP_ID',
  'YOUR_RECAPTCHA_V3_SITE_KEY',
]

function parseDiffTargetPath(headerLine) {
  const rawPath = headerLine.substring(4).trim()
  if (rawPath === '/dev/null') {
    return ''
  }
  const unquoted = rawPath.startsWith('"') && rawPath.endsWith('"') ? rawPath.slice(1, -1) : rawPath
  return unquoted.startsWith('b/') ? unquoted.substring(2) : unquoted
}

function redactSecret(raw) {
  return raw.length > 8 ? `${raw.substring(0, 4)}...${raw.substring(raw.length - 4)}` : '****'
}

/**
 * Parses git diff output and checks added lines for secret patterns.
 *
 * @param {string} diffText
 * @returns {Array<{ file: string, line: string, redactedLine: string, patternName: string, snippet: string }>}
 */
export function scanDiff(diffText) {
  const violations = []
  let currentFile = ''

  const lines = diffText.split(/\r?\n/)
  for (const line of lines) {
    if (line.startsWith('+++ ')) {
      currentFile = parseDiffTargetPath(line)
      continue
    }

    if (!line.startsWith('+') || line.startsWith('+++')) {
      continue
    }

    const normalizedFile = currentFile.replace(/\\/g, '/').replace(/^\.\//, '')
    if (ALLOWLIST_FILES.includes(normalizedFile)) {
      continue
    }

    const addedContent = line.substring(1)
    if (ALLOWLIST_VALUES.some((val) => addedContent.includes(val))) {
      continue
    }

    const trimmedLine = addedContent.trim()
    for (const pattern of SECRET_PATTERNS) {
      const match = addedContent.match(pattern.regex)
      if (match) {
        const raw = match[0]
        const redacted = redactSecret(raw)
        violations.push({
          file: currentFile,
          line: trimmedLine,
          redactedLine: trimmedLine.replaceAll(raw, redacted),
          patternName: pattern.name,
          snippet: redacted,
        })
      }
    }
  }

  return violations
}

function readStagedDiff() {
  return execSync('git diff --cached --unified=0 --diff-filter=ACMR', {
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'ignore'],
    maxBuffer: GIT_DIFF_MAX_BUFFER,
  })
}

function logViolations(violations) {
  console.error('\n' + '='.repeat(70))
  console.error(' [PRE-COMMIT SHIELD] BLOCKED: Potential Secret(s) Detected in Staged Files!')
  console.error('='.repeat(70))
  for (const v of violations) {
    console.error(`\n  File:    ${v.file}`)
    console.error(`  Threat:  ${v.patternName}`)
    console.error(`  Match:   ${v.snippet}`)
    console.error(`  Content: ${v.redactedLine.substring(0, 80)}`)
  }
  console.error('\n' + '-'.repeat(70))
  console.error(' To fix this:')
  console.error(' 1. Remove the credential/token from the staged file.')
  console.error(' 2. Use environment variables or add the file to .gitignore.')
  console.error(
    ' 3. If this is a harmless template/mock, add it to ALLOWLIST_FILES in check-secrets.js.',
  )
  console.error('='.repeat(70) + '\n')
}

/**
 * Scans staged git changes and returns a process exit code (0 = clean, 1 = blocked).
 *
 * @param {{ getDiff?: () => string }} [deps]
 * @returns {number}
 */
export function runSecretShield({ getDiff = readStagedDiff } = {}) {
  let diff = ''
  try {
    diff = getDiff()
  } catch (err) {
    if (err && typeof err === 'object' && err.code === 'ENOBUFS') {
      console.error('[PRE-COMMIT SHIELD] Staged diff exceeded maximum scan buffer; aborting.')
      return 1
    }
    return 0
  }

  if (!diff || diff.trim().length === 0) {
    return 0
  }

  const violations = scanDiff(diff)
  if (violations.length > 0) {
    logViolations(violations)
    return 1
  }

  return 0
}

if (isDirectRun(import.meta.url)) {
  process.exit(runSecretShield())
}

export { ALLOWLIST_FILES, ALLOWLIST_VALUES, SECRET_PATTERNS }
