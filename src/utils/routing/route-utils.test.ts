import { describe, expect, it } from 'vitest'

import { isKnownAppRoute, normalizeBaseUrl } from './route-utils'

describe('route-utils', () => {
  describe('normalizeBaseUrl', () => {
    it('defaults empty or undefined values to root slash', () => {
      expect(normalizeBaseUrl()).toBe('/')
      expect(normalizeBaseUrl('')).toBe('/')
      expect(normalizeBaseUrl('   ')).toBe('/')
    })

    it('adds leading and trailing slashes when missing', () => {
      expect(normalizeBaseUrl('solar-system-3d')).toBe('/solar-system-3d/')
      expect(normalizeBaseUrl('/solar-system-3d')).toBe('/solar-system-3d/')
      expect(normalizeBaseUrl('solar-system-3d/')).toBe('/solar-system-3d/')
      expect(normalizeBaseUrl('/solar-system-3d/')).toBe('/solar-system-3d/')
    })
  })

  describe('isKnownAppRoute', () => {
    it('recognizes root and index routes under root base', () => {
      expect(isKnownAppRoute('/', '/')).toBe(true)
      expect(isKnownAppRoute('', '/')).toBe(true)
      expect(isKnownAppRoute('/index.html', '/')).toBe(true)
      expect(isKnownAppRoute('/unknown', '/')).toBe(false)
    })

    it('recognizes subpath base routes and rejects unknown subpaths', () => {
      expect(isKnownAppRoute('/solar-system-3d/', '/solar-system-3d/')).toBe(true)
      expect(isKnownAppRoute('/solar-system-3d', '/solar-system-3d/')).toBe(true)
      expect(isKnownAppRoute('/solar-system-3d/index.html', '/solar-system-3d/')).toBe(true)
      expect(isKnownAppRoute('/solar-system-3d/missing-page', '/solar-system-3d/')).toBe(false)
    })

    it('treats paths outside a configured subpath base as external/known', () => {
      expect(isKnownAppRoute('/other-app/page', '/solar-system-3d/')).toBe(true)
    })
  })
})
