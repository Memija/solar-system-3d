import { describe, expect, it } from 'vitest'

import { resolveRunner, TOOL_RESOLVERS } from './security-resolvers.mjs'

describe('security-resolvers', () => {
  it('registers resolvers for every supported security tool', () => {
    expect(Object.keys(TOOL_RESOLVERS).sort()).toEqual([
      'codeql',
      'dast',
      'gitleaks',
      'osv',
      'socket',
      'trivy',
      'zizmor',
    ])
  })

  it('normalizes Windows backslashes for Docker volume mounts', () => {
    const plan = resolveRunner('gitleaks', {
      hasCmd: () => false,
      hasDocker: () => true,
      cwd: 'C:\\workspace\\solar-system-3d',
    })
    expect(plan.type).toBe('docker')
    expect(plan.cmd).toContain('"C:/workspace/solar-system-3d:/path"')
  })

  it('supports pipx fallback for zizmor', () => {
    const plan = resolveRunner('zizmor', {
      hasCmd: (cmd) => cmd === 'pipx',
    })
    expect(plan).toEqual({ type: 'cli', cmd: 'pipx run zizmor .' })
  })

  it('accepts direct boolean socket status values as well as functions', () => {
    const plan = resolveRunner('socket', {
      hasSocketAuth: true,
      hasCmd: (cmd) => cmd === 'socket',
    })
    expect(plan).toEqual({ type: 'cli', cmd: 'socket scan create .' })
  })

  it('returns missing instructions for unknown security tools', () => {
    const plan = resolveRunner('unknown-scanner', {
      hasCmd: () => false,
      hasDocker: () => false,
      hasSocketAuth: false,
    })
    expect(plan.type).toBe('missing')
    expect(plan.instructions).toContain('Unknown security tool: "unknown-scanner"')
  })
})
