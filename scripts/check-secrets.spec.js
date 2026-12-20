import { describe, expect, it, vi } from 'vitest'

import { runSecretShield, scanDiff } from './check-secrets.js'

describe('check-secrets', () => {
  it('should return no violations for benign diffs', () => {
    const cleanDiff = `
diff --git a/src/test.ts b/src/test.ts
--- a/src/test.ts
+++ b/src/test.ts
@@ -1,3 +1,3 @@
 const a = 1;
+const greeting = 'Hello World';
-const old = 2;
`
    const violations = scanDiff(cleanDiff)
    expect(violations).toHaveLength(0)
  })

  it('should detect Google / Firebase API keys on added lines and provide redactedLine', () => {
    const key = ['AIza', 'SyA1B2C3D4E5F6G7H8I9J0K1L2M3N4O5P6Q'].join('')
    const diff = [
      'diff --git a/src/bad.ts b/src/bad.ts',
      '--- a/src/bad.ts',
      '+++ b/src/bad.ts',
      '@@ -1,2 +1,3 @@',
      `+const key = '${key}';`,
    ].join('\r\n')
    const violations = scanDiff(diff)
    expect(violations).toHaveLength(1)
    expect(violations[0].patternName).toBe('Google / Firebase API Key')
    expect(violations[0].file).toBe('src/bad.ts')
    expect(violations[0].snippet).toBe('AIza...5P6Q')
    expect(violations[0].redactedLine).toBe("const key = 'AIza...5P6Q';")
    expect(violations[0].redactedLine).not.toContain(key)
  })

  it('should detect GitHub tokens (PAT, fine-grained, OAuth, etc.)', () => {
    const patPrefix = 'gh' + 'p_'
    const oauthPrefix = 'gh' + 'o_'
    const fineGrainedPrefix = 'github_' + 'pat_'
    const diff = `
+++ b/src/token.ts
+const pat = "${patPrefix}1234567890abcdefghijklmnopqrstuvwxyz";
+const oauth = "${oauthPrefix}1234567890abcdefghijklmnopqrstuvwxyz";
+const fineGrained = "${fineGrainedPrefix}11AAAAAAA0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ123456789012";
`

    const violations = scanDiff(diff)
    expect(violations).toHaveLength(3)
    expect(violations.every((v) => v.patternName === 'GitHub Token')).toBe(true)
  })

  it('should detect various Private Key blocks (RSA, Encrypted, PGP)', () => {
    const pemHeader = (label) => ['-----BEGIN ', label, '-----'].join('')
    const diff = `
+++ b/secrets/key.pem
+${pemHeader('RSA PRIVATE KEY')}
+${pemHeader('ENCRYPTED PRIVATE KEY')}
+${pemHeader('PGP PRIVATE KEY BLOCK')}
`
    const violations = scanDiff(diff)
    expect(violations).toHaveLength(3)
    expect(violations.every((v) => v.patternName === 'Private Key Block')).toBe(true)
  })

  it('should detect Firebase Service Account JSON', () => {
    const accountType = ['service', 'account'].join('_')
    const diff = `
+++ b/config/credentials.json
+{
+  "type": "${accountType}",
+  "project_id": "demo-project"
+}
`
    const violations = scanDiff(diff)
    expect(violations).toHaveLength(1)
    expect(violations[0].patternName).toBe('Firebase Service Account JSON')
  })

  it('should detect Slack Webhook URLs', () => {
    const slackUrl = [
      'https://hooks.slack.com',
      'services',
      'T00000000',
      'B00000000',
      'XXXXXXXXXXXXXXXXXXXXXXXX',
    ].join('/')
    const diff = `
+++ b/src/notify.ts
+const webhook = '${slackUrl}';
`
    const violations = scanDiff(diff)
    expect(violations).toHaveLength(1)
    expect(violations[0].patternName).toBe('Slack Webhook URL')
  })

  it('should detect Discord Webhook URLs (discord.com and discordapp.com)', () => {
    const discordUrl = [
      'https://discord.com',
      'api/webhooks',
      '123456789012345678',
      'fake_webhook_token_1234567890',
    ].join('/')
    const legacyDiscordUrl = [
      'https://discordapp.com',
      'api/webhooks',
      '123456789012345678',
      'fake_webhook_token_1234567890',
    ].join('/')
    const diff = `
+++ b/src/notify.ts
+const webhookA = '${discordUrl}';
+const webhookB = '${legacyDiscordUrl}';
`
    const violations = scanDiff(diff)
    expect(violations).toHaveLength(2)
    expect(violations.every((v) => v.patternName === 'Discord Webhook URL')).toBe(true)
  })

  it('should detect AWS Access Key IDs', () => {
    const longTermKey = ['AKIA', 'IOSFODNN7EXAMPLE'].join('')
    const sessionKey = ['ASIA', '1234567890ABCDEF'].join('')
    const diff = `
+++ b/src/aws.ts
+const accessKeyId = '${longTermKey}';
+const tempKeyId = '${sessionKey}';
`
    const violations = scanDiff(diff)
    expect(violations).toHaveLength(2)
    expect(violations.every((v) => v.patternName === 'AWS Access Key ID')).toBe(true)
  })

  it('should detect Google OAuth Access Tokens', () => {
    const token = ['ya29', '.a0ARrdaM8123456789012345678901234567890'].join('')
    const diff = `
+++ b/src/auth.ts
+const token = '${token}';
`
    const violations = scanDiff(diff)
    expect(violations).toHaveLength(1)
    expect(violations[0].patternName).toBe('Google OAuth Access Token')
  })

  it('should detect NPM Access Tokens', () => {
    const npmToken = ['npm', '_1234567890abcdefghijklmnopqrstuv'].join('')
    const diff = `
+++ b/src/npm.ts
+const npmToken = '${npmToken}';
`
    const violations = scanDiff(diff)
    expect(violations).toHaveLength(1)
    expect(violations[0].patternName).toBe('NPM Access Token')
  })

  it('should detect JSON Web Tokens (JWT)', () => {
    const jwt = [
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9',
      'eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIn0',
      'SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c',
    ].join('.')
    const diff = `
+++ b/src/jwt.ts
+const jwt = '${jwt}';
`
    const violations = scanDiff(diff)
    expect(violations).toHaveLength(1)
    expect(violations[0].patternName).toBe('JSON Web Token (JWT)')
  })

  it('should ignore secrets on deleted lines (-)', () => {
    const removedKey = ['AIza', 'SyA1B2C3D4E5F6G7H8I9J0K1L2M3N4O5P6Q'].join('')
    const diff = `
+++ b/src/cleanup.ts
-const removedKey = '${removedKey}';
+const newKey = process.env.API_KEY;
`
    const violations = scanDiff(diff)
    expect(violations).toHaveLength(0)
  })

  it('should parse quoted diff paths and reset currentFile on /dev/null', () => {
    const key = ['AIza', 'SyA1B2C3D4E5F6G7H8I9J0K1L2M3N4O5P6Q'].join('')
    const diff = `
+++ "b/src/my secrets.ts"
+const apiKey = '${key}';
+++ /dev/null
-const gone = '${key}';
`
    const violations = scanDiff(diff)
    expect(violations).toHaveLength(1)
    expect(violations[0].file).toBe('src/my secrets.ts')
  })

  it('should skip exact allowlisted files only', () => {
    const key = ['AIza', 'SyA1B2C3D4E5F6G7H8I9J0K1L2M3N4O5P6Q'].join('')
    const allowlistedDiff = `
+++ b/scripts/check-secrets.js
+apiKey: '${key}',
`
    expect(scanDiff(allowlistedDiff)).toHaveLength(0)

    const nestedLookalikeDiff = `
+++ b/src/scripts/check-secrets.js
+apiKey: '${key}',
+++ b/nested/.gitleaks.toml
+apiKey: '${key}',
+++ b/scripts/check-secrets.spec.js
+apiKey: '${key}',
`
    const violations = scanDiff(nestedLookalikeDiff)
    expect(violations).toHaveLength(3)
    expect(violations.map((v) => v.file)).toEqual([
      'src/scripts/check-secrets.js',
      'nested/.gitleaks.toml',
      'scripts/check-secrets.spec.js',
    ])
  })

  it('should skip allowlisted values like placeholder keys', () => {
    const diff = `
+++ b/src/config.ts
+const apiKey = 'YOUR_API_KEY';
`
    const violations = scanDiff(diff)
    expect(violations).toHaveLength(0)
  })

  describe('runSecretShield', () => {
    it('returns 0 when staged diff is empty, clean, or outside a git repo', () => {
      expect(runSecretShield({ getDiff: () => '' })).toBe(0)
      expect(runSecretShield({ getDiff: () => '+++ b/src/a.ts\n+const ok = 1;\n' })).toBe(0)
      expect(
        runSecretShield({
          getDiff: () => {
            throw new Error('not a git repository')
          },
        }),
      ).toBe(0)
    })

    it('blocks with exit code 1 when git diff exceeds buffer (ENOBUFS)', () => {
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
      const code = runSecretShield({
        getDiff: () => {
          const err = new Error('maxBuffer exceeded')
          err.code = 'ENOBUFS'
          throw err
        },
      })
      expect(code).toBe(1)
      expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('maximum scan buffer'))
    })

    it('blocks with exit code 1 and prints only redacted secret content to stderr', () => {
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
      const key = ['AIza', 'SyA1B2C3D4E5F6G7H8I9J0K1L2M3N4O5P6Q'].join('')
      const code = runSecretShield({
        getDiff: () => `+++ b/src/leak.ts\n+const k = '${key}';\n`,
      })

      expect(code).toBe(1)
      const output = errorSpy.mock.calls.map((args) => args.join(' ')).join('\n')
      expect(output).toContain('BLOCKED: Potential Secret(s) Detected')
      expect(output).toContain('AIza...5P6Q')
      expect(output).not.toContain(key)
    })
  })
})
