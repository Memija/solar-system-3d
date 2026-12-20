import { describe, expect, it, vi } from 'vitest'

import { executePlan, resolveRunner, runAll } from './run-security-scan.js'

describe('run-security-scan', () => {
  describe('resolveRunner - Trivy', () => {
    it('should choose CLI when trivy is installed', () => {
      const plan = resolveRunner('trivy', {
        hasCmd: (cmd) => cmd === 'trivy',
        hasDocker: () => false,
      })
      expect(plan.type).toBe('cli')
      expect(plan.cmd).toContain('trivy fs .')
    })

    it('should choose Docker when trivy is missing but Docker is available', () => {
      const plan = resolveRunner('trivy', {
        hasCmd: () => false,
        hasDocker: () => true,
        cwd: '/mock/repo',
      })
      expect(plan.type).toBe('docker')
      expect(plan.cmd).toContain('aquasec/trivy fs /src')
    })

    it('should report missing when neither CLI nor Docker is available', () => {
      const plan = resolveRunner('trivy', {
        hasCmd: () => false,
        hasDocker: () => false,
      })
      expect(plan.type).toBe('missing')
      expect(plan.instructions).toContain('winget install AquaSecurity.Trivy')
    })
  })

  describe('resolveRunner - OSV Scanner', () => {
    it('should choose CLI when osv-scanner is installed', () => {
      const plan = resolveRunner('osv', {
        hasCmd: (cmd) => cmd === 'osv-scanner',
        hasDocker: () => false,
      })
      expect(plan.type).toBe('cli')
      expect(plan.cmd).toContain(
        'osv-scanner --lockfile=package-lock.json --config=osv-scanner.toml',
      )
    })

    it('should choose Docker when osv-scanner is missing but Docker is available', () => {
      const plan = resolveRunner('osv', {
        hasCmd: () => false,
        hasDocker: () => true,
        cwd: '/mock/repo',
      })
      expect(plan.type).toBe('docker')
      expect(plan.cmd).toContain('ghcr.io/google/osv-scanner:latest')
    })

    it('should report missing when neither is available', () => {
      const plan = resolveRunner('osv', {
        hasCmd: () => false,
        hasDocker: () => false,
      })
      expect(plan.type).toBe('missing')
    })
  })

  describe('resolveRunner - Gitleaks', () => {
    it('should choose CLI when gitleaks is installed', () => {
      const plan = resolveRunner('gitleaks', {
        hasCmd: (cmd) => cmd === 'gitleaks',
        hasDocker: () => false,
      })
      expect(plan.type).toBe('cli')
      expect(plan.cmd).toContain('gitleaks detect')
    })

    it('should fallback to check-secrets.js when gitleaks and Docker are missing', () => {
      const plan = resolveRunner('gitleaks', {
        hasCmd: () => false,
        hasDocker: () => false,
      })
      expect(plan.type).toBe('fallback')
      expect(plan.cmd).toBe('node scripts/check-secrets.js')
    })
  })

  describe('resolveRunner - Zizmor', () => {
    it('should choose native zizmor if available', () => {
      const plan = resolveRunner('zizmor', {
        hasCmd: (cmd) => cmd === 'zizmor',
      })
      expect(plan.type).toBe('cli')
      expect(plan.cmd).toBe('zizmor .')
    })

    it('should choose uvx if zizmor is not present but uvx is', () => {
      const plan = resolveRunner('zizmor', {
        hasCmd: (cmd) => cmd === 'uvx',
      })
      expect(plan.type).toBe('cli')
      expect(plan.cmd).toBe('uvx zizmor .')
    })

    it('should report missing when no runner is found', () => {
      const plan = resolveRunner('zizmor', {
        hasCmd: () => false,
      })
      expect(plan.type).toBe('missing')
      expect(plan.instructions).toContain('cargo install zizmor')
    })
  })

  describe('resolveRunner - DAST & CodeQL', () => {
    it('should require Docker for local DAST', () => {
      const missingPlan = resolveRunner('dast', { hasDocker: () => false })
      expect(missingPlan.type).toBe('missing')

      const dockerPlan = resolveRunner('dast', { hasDocker: () => true, cwd: '/mock/repo' })
      expect(dockerPlan.type).toBe('docker')
      expect(dockerPlan.cmd).toContain('ghcr.io/zaproxy/zaproxy:stable')
      expect(dockerPlan.cmd).toContain('zap-baseline.py')
      expect(dockerPlan.cmd).toContain('/solar-system-3d/')
      expect(dockerPlan.cmd).toContain('-c rules.tsv')
    })

    it('should check CodeQL CLI', () => {
      const cliPlan = resolveRunner('codeql', { hasCmd: (c) => c === 'codeql' })
      expect(cliPlan.type).toBe('cli')

      const missingPlan = resolveRunner('codeql', { hasCmd: () => false })
      expect(missingPlan.type).toBe('missing')
    })
  })

  describe('resolveRunner - Socket', () => {
    it('should choose CLI when socket auth is present and socket binary exists', () => {
      const plan = resolveRunner('socket', {
        hasSocketAuth: () => true,
        hasCmd: (cmd) => cmd === 'socket',
      })
      expect(plan.type).toBe('cli')
      expect(plan.cmd).toBe('socket scan create .')
    })

    it('should fallback to npx when socket auth is present but socket binary is missing', () => {
      const plan = resolveRunner('socket', {
        hasSocketAuth: () => true,
        hasCmd: () => false,
      })
      expect(plan.type).toBe('cli')
      expect(plan.cmd).toBe('npx -y @socketsecurity/cli scan create .')
    })

    it('should report missing with setup instructions when socket auth is not configured', () => {
      const plan = resolveRunner('socket', {
        hasSocketAuth: () => false,
      })
      expect(plan.type).toBe('missing')
      expect(plan.instructions).toContain('Socket.dev API token is not configured')
      expect(plan.instructions).toContain('SOCKET_CLI_API_TOKEN')
    })

    it('should report specific guidance when public demo token is detected', () => {
      const plan = resolveRunner('socket', {
        hasSocketAuth: () => ({ authenticated: false, isDemoToken: true }),
      })
      expect(plan.type).toBe('missing')
      expect(plan.instructions).toContain('SocketDemo')
      expect(plan.instructions).toContain('full-scans:create')
    })
  })

  describe('executePlan', () => {
    it('warns and returns 1 for missing tool plans', () => {
      const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
      const spawn = vi.fn()

      const code = executePlan(
        'trivy',
        { type: 'missing', instructions: 'Install trivy' },
        { spawn },
      )
      expect(code).toBe(1)
      expect(spawn).not.toHaveBeenCalled()
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('Install trivy'))
      expect(logSpy).toHaveBeenCalled()
    })

    it('executes fallback and CLI plans and treats spawn errors/signals as exit 1', () => {
      vi.spyOn(console, 'log').mockImplementation(() => {})

      const okSpawn = vi.fn(() => ({ status: 0 }))
      expect(
        executePlan(
          'gitleaks',
          { type: 'fallback', cmd: 'node scripts/check-secrets.js', message: 'Fallback active' },
          { spawn: okSpawn },
        ),
      ).toBe(0)
      expect(okSpawn).toHaveBeenCalledWith('node scripts/check-secrets.js', {
        stdio: 'inherit',
        shell: true,
      })

      const errSpawn = vi.fn(() => ({ status: null, error: new Error('ENOENT') }))
      expect(executePlan('trivy', { type: 'cli', cmd: 'trivy fs .' }, { spawn: errSpawn })).toBe(1)

      const sigSpawn = vi.fn(() => ({ status: null, signal: 'SIGTERM' }))
      expect(executePlan('trivy', { type: 'cli', cmd: 'trivy fs .' }, { spawn: sigSpawn })).toBe(1)
    })
  })

  describe('runAll', () => {
    it('skips missing tools, executes present commands, and aggregates failures accurately', () => {
      vi.spyOn(console, 'log').mockImplementation(() => {})
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

      const steps = [
        { name: 'Direct Pass', cmd: 'echo ok' },
        { name: 'Missing Tool', tool: 'trivy' },
        { name: 'Present Tool', tool: 'gitleaks' },
      ]

      const passCode = runAll({
        steps,
        resolve: (tool) =>
          tool === 'trivy'
            ? { type: 'missing', instructions: 'missing' }
            : { type: 'cli', cmd: 'gitleaks detect' },
        execute: () => 0,
        spawn: () => ({ status: 0 }),
      })
      expect(passCode).toBe(0)
      expect(warnSpy).not.toHaveBeenCalled()

      const failCode = runAll({
        steps,
        resolve: () => ({ type: 'cli', cmd: 'tool' }),
        execute: () => 2,
        spawn: () => ({ status: null, error: new Error('spawn failed') }),
      })
      expect(failCode).toBe(1)
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('3 failed check(s)'))
    })
  })
})
