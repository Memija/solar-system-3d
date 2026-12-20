/**
 * Local Security Scan Runner
 * Cross-platform runner for local security audits (Trivy, OSV, Gitleaks, Zizmor, DAST, CodeQL, Socket).
 * Automatically detects native CLI binaries, Docker containers, or falls back to built-in tools.
 */

import { spawnSync } from 'node:child_process'
import process from 'node:process'

import { isDirectRun } from './lib/cli-utils.mjs'
import {
  checkCommandExists,
  checkSocketAuth,
  isDockerAvailable,
  refreshWindowsPath,
} from './security/security-env.mjs'
import { resolveRunner } from './security/security-resolvers.mjs'

export { checkCommandExists, checkSocketAuth, isDockerAvailable, refreshWindowsPath, resolveRunner }

export const SUITE_STEPS = [
  { name: 'Secrets Check', cmd: 'node scripts/check-secrets.js' },
  { name: 'Gitleaks Scan', tool: 'gitleaks' },
  { name: 'NPM Audit', cmd: 'npm audit --audit-level=critical' },
  {
    name: 'CycloneDX SBOM',
    cmd: 'npx --no-install cyclonedx-npm --ignore-npm-errors --output-file cyclonedx.sbom.json',
  },
  { name: 'Trivy Scan', tool: 'trivy' },
  { name: 'OSV Scanner', tool: 'osv' },
  { name: 'Zizmor Workflows', tool: 'zizmor' },
]

function resolveExitCode(result) {
  if (result.error || result.signal) {
    return 1
  }
  return result.status ?? 1
}

/**
 * Executes a resolved runner plan.
 *
 * @param {string} tool
 * @param {object} [plan]
 * @param {{ spawn?: typeof spawnSync }} [deps]
 * @returns {number} Exit code
 */
export function executePlan(tool, plan = resolveRunner(tool), { spawn = spawnSync } = {}) {
  console.log(`\n========================================`)
  console.log(`Running Security Scan: ${String(tool).toUpperCase()}`)
  console.log(`========================================\n`)

  if (plan.type === 'missing') {
    console.warn(`[!] ${plan.instructions}\n`)
    return 1
  }

  if (plan.type === 'fallback' && plan.message) {
    console.log(`[*] ${plan.message}\n`)
  }

  const fullCmd = plan.cmd
  console.log(`Executing: ${fullCmd}\n`)

  const result = spawn(fullCmd, {
    stdio: 'inherit',
    shell: true,
  })

  return resolveExitCode(result)
}

/**
 * Runs all configured local security scans.
 *
 * @param {object} [deps]
 * @param {typeof resolveRunner} [deps.resolve]
 * @param {typeof executePlan} [deps.execute]
 * @param {typeof spawnSync} [deps.spawn]
 * @param {Array<{ name: string, cmd?: string, tool?: string }>} [deps.steps]
 * @returns {number} Exit code (0 on success, 1 if any executed step failed)
 */
export function runAll({
  resolve = resolveRunner,
  execute = executePlan,
  spawn = spawnSync,
  steps = SUITE_STEPS,
} = {}) {
  console.log('Starting full local security scan suite...\n')

  let totalFailures = 0

  for (const step of steps) {
    console.log(`\n----------------------------------------`)
    console.log(`>> [SUITE] ${step.name}`)
    console.log(`----------------------------------------`)

    if (step.tool) {
      const plan = resolve(step.tool)
      if (plan.type === 'missing') {
        console.log(`[i] Skipped (tool not installed locally).`)
        continue
      }
      const code = execute(step.tool, plan, { spawn })
      if (code !== 0) {
        totalFailures++
      }
    } else {
      console.log(`Executing: ${step.cmd}\n`)
      const result = spawn(step.cmd, { stdio: 'inherit', shell: true })
      if (resolveExitCode(result) !== 0) {
        totalFailures++
      }
    }
  }

  console.log('\n========================================')
  if (totalFailures === 0) {
    console.log(' [SUITE] All executed security checks passed successfully!')
  } else {
    console.warn(` [SUITE] Completed with ${totalFailures} failed check(s).`)
  }
  console.log('========================================\n')

  return totalFailures === 0 ? 0 : 1
}

if (isDirectRun(import.meta.url)) {
  refreshWindowsPath()
  const tool = (process.argv[2] || 'all').toLowerCase()
  if (tool === 'all') {
    process.exit(runAll())
  } else {
    process.exit(executePlan(tool))
  }
}
