/**
 * Execution plan resolvers for local security scanners.
 */

import process from 'node:process'

import { checkCommandExists, checkSocketAuth, isDockerAvailable } from './security-env.mjs'

function resolveTrivy({ hasCmd, hasDocker, normalizedCwd }) {
  if (hasCmd('trivy')) {
    return { type: 'cli', cmd: 'trivy fs . --severity CRITICAL,HIGH --ignore-unfixed' }
  }
  if (hasDocker()) {
    return {
      type: 'docker',
      cmd: `docker run --rm -v "${normalizedCwd}:/src" aquasec/trivy fs /src --severity CRITICAL,HIGH --ignore-unfixed`,
    }
  }
  return {
    type: 'missing',
    instructions: [
      'Trivy is not found in PATH and Docker daemon is not active.',
      'Install Trivy locally:',
      '  • Windows (winget): winget install AquaSecurity.Trivy',
      '  • macOS (Homebrew): brew install trivy',
      '  • Or start Docker Desktop to run via container.',
    ].join('\n'),
  }
}

function resolveOsv({ hasCmd, hasDocker, normalizedCwd }) {
  if (hasCmd('osv-scanner')) {
    return {
      type: 'cli',
      cmd: 'osv-scanner --lockfile=package-lock.json --config=osv-scanner.toml',
    }
  }
  if (hasDocker()) {
    return {
      type: 'docker',
      cmd: `docker run --rm -v "${normalizedCwd}:/src" ghcr.io/google/osv-scanner:latest --lockfile=/src/package-lock.json --config=/src/osv-scanner.toml`,
    }
  }
  return {
    type: 'missing',
    instructions: [
      'Google OSV-Scanner is not found in PATH and Docker daemon is not active.',
      'Install OSV-Scanner locally:',
      '  • Go: go install github.com/google/osv-scanner/v2/cmd/osv-scanner@latest',
      '  • Or download binary from: https://github.com/google/osv-scanner/releases',
      '  • Or start Docker Desktop to run via container.',
    ].join('\n'),
  }
}

function resolveGitleaks({ hasCmd, hasDocker, normalizedCwd }) {
  if (hasCmd('gitleaks')) {
    return { type: 'cli', cmd: 'gitleaks detect --source . --config .gitleaks.toml --verbose' }
  }
  if (hasDocker()) {
    return {
      type: 'docker',
      cmd: `docker run --rm -v "${normalizedCwd}:/path" zricethezav/gitleaks:latest detect --source=/path --config=/path/.gitleaks.toml --verbose`,
    }
  }
  return {
    type: 'fallback',
    cmd: 'node scripts/check-secrets.js',
    message:
      'Gitleaks CLI not found in PATH. Falling back to built-in local secret scanner (scripts/check-secrets.js)...',
  }
}

function resolveZizmor({ hasCmd }) {
  if (hasCmd('zizmor')) {
    return { type: 'cli', cmd: 'zizmor .' }
  }
  if (hasCmd('uvx')) {
    return { type: 'cli', cmd: 'uvx zizmor .' }
  }
  if (hasCmd('pipx')) {
    return { type: 'cli', cmd: 'pipx run zizmor .' }
  }
  return {
    type: 'missing',
    instructions: [
      'zizmor is not installed.',
      'Install zizmor locally:',
      '  • uv: uvx zizmor .',
      '  • Cargo: cargo install zizmor',
      '  • pipx: pipx install zizmor',
      '  • Or download binary from: https://github.com/zizmorcore/zizmor/releases',
    ].join('\n'),
  }
}

function resolveDast({ hasDocker, normalizedCwd }) {
  if (hasDocker()) {
    return {
      type: 'docker',
      cmd: `docker run --rm -v "${normalizedCwd}/.zap:/zap/wrk/:ro" -t ghcr.io/zaproxy/zaproxy:stable zap-baseline.py -t http://host.docker.internal:4173/solar-system-3d/ -c rules.tsv -I`,
    }
  }
  return {
    type: 'missing',
    instructions: [
      'Docker daemon is required to run OWASP ZAP locally.',
      'Start Docker Desktop and run `npm run preview` (port 4173), then re-run this command.',
    ].join('\n'),
  }
}

function resolveCodeql({ hasCmd }) {
  if (hasCmd('codeql')) {
    return {
      type: 'cli',
      cmd: 'codeql database create codeql-db --language=javascript-typescript && codeql database analyze codeql-db',
    }
  }
  return {
    type: 'missing',
    instructions: [
      'CodeQL CLI is not installed.',
      'To run CodeQL locally:',
      '  • Install the official "CodeQL" extension in VS Code / Cursor for interactive local queries.',
      '  • Or install CodeQL CLI: https://docs.github.com/en/code-security/codeql-cli',
    ].join('\n'),
  }
}

function resolveSocket({ hasCmd, isSocketAuth, isDemoToken }) {
  if (isSocketAuth) {
    const cmd = hasCmd('socket')
      ? 'socket scan create .'
      : 'npx -y @socketsecurity/cli scan create .'
    return { type: 'cli', cmd }
  }
  return {
    type: 'missing',
    instructions: isDemoToken
      ? [
          'Socket.dev is currently configured with the limited public demo token (SocketDemo),',
          'which does not have the "full-scans:create" permission required for repository scans.',
          'To run Socket supply chain security scans locally:',
          '  • Create a free token at https://socket.dev/dashboard (Settings -> API Keys)',
          '  • Run: npx @socketsecurity/cli login and enter your personal token, OR',
          '  • Set: $env:SOCKET_CLI_API_TOKEN = "your_token"',
          '  • Note: Supply chain protection also runs automatically in CI via .github/workflows/socket.yml.',
        ].join('\n')
      : [
          'Socket.dev API token is not configured.',
          'To run Socket supply chain security scans locally:',
          '  • Run: npx @socketsecurity/cli login (to authenticate with your Socket.dev account)',
          '  • Or set the SOCKET_CLI_API_TOKEN environment variable.',
          '  • Note: Supply chain protection also runs automatically in CI via .github/workflows/socket.yml.',
        ].join('\n'),
  }
}

export const TOOL_RESOLVERS = {
  trivy: resolveTrivy,
  osv: resolveOsv,
  gitleaks: resolveGitleaks,
  zizmor: resolveZizmor,
  dast: resolveDast,
  codeql: resolveCodeql,
  socket: resolveSocket,
}

/**
 * Resolves the execution plan for a specified security tool.
 *
 * @param {string} tool - 'trivy' | 'osv' | 'gitleaks' | 'zizmor' | 'dast' | 'codeql' | 'socket'
 * @param {object} [envChecks] - Optional dependency injection for testing
 * @returns {{ type: 'cli' | 'docker' | 'fallback' | 'missing', cmd?: string, instructions?: string, message?: string }}
 */
export function resolveRunner(tool, envChecks = {}) {
  const hasCmd = envChecks.hasCmd ?? checkCommandExists
  const hasDocker = envChecks.hasDocker ?? isDockerAvailable
  const checkSocket = envChecks.hasSocketAuth ?? checkSocketAuth
  const socketStatus = typeof checkSocket === 'function' ? checkSocket() : checkSocket
  const isSocketAuth =
    typeof socketStatus === 'boolean' ? socketStatus : Boolean(socketStatus?.authenticated)
  const isDemoToken = typeof socketStatus === 'object' && Boolean(socketStatus?.isDemoToken)
  const cwd = envChecks.cwd ?? process.cwd()
  const normalizedCwd = cwd.replace(/\\/g, '/')

  const resolver = TOOL_RESOLVERS[tool]
  if (!resolver) {
    return {
      type: 'missing',
      instructions: `Unknown security tool: "${tool}". Supported: trivy, osv, gitleaks, zizmor, dast, codeql, socket, all`,
    }
  }

  return resolver({ hasCmd, hasDocker, isSocketAuth, isDemoToken, normalizedCwd })
}
