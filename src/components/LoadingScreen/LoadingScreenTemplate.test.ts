import { describe, expect, it } from 'vitest'

import { createDefaultLoadingElement } from './LoadingScreenTemplate'

describe('LoadingScreenTemplate', () => {
  it('builds the default #loading-screen shell with ARIA parity to index.html and Solar System branding', () => {
    const el = createDefaultLoadingElement()

    expect(el.id).toBe('loading-screen')
    expect(el.className).toBe('loading-screen')
    expect(el.querySelector('.status-live-dot')?.getAttribute('aria-hidden')).toBe('true')
    expect(el.querySelector('.loading-orrery')?.getAttribute('aria-hidden')).toBe('true')
    expect(el.querySelector('.loading-progress-bar-container')?.getAttribute('aria-hidden')).toBe(
      'true',
    )

    const status = el.querySelector('.loading-status-text')
    expect(status?.getAttribute('role')).toBe('status')
    expect(status?.getAttribute('aria-live')).toBe('polite')
    expect(status?.getAttribute('aria-atomic')).toBe('true')

    expect(el.querySelector('.loading-title')?.textContent).toBe('Solar System')
    expect(el.textContent).not.toContain('Solar System 3D')
  })
})
