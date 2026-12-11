import { describe, expect, it } from 'vitest'

import { isKnownAppRoute, normalizeBaseUrl } from './route-utils'

describe('route-utils', () => {
  describe('normalizeBaseUrl', () => {
    it('defaults empty, whitespace, undefined, and relative dot values to root slash', () => {
      expect(normalizeBaseUrl()).toBe('/')
      expect(normalizeBaseUrl('')).toBe('/')
      expect(normalizeBaseUrl('   ')).toBe('/')
      expect(normalizeBaseUrl('.')).toBe('/')
      expect(normalizeBaseUrl('./')).toBe('/')
      expect(normalizeBaseUrl('///')).toBe('/')
    })

    it('adds leading and trailing slashes and collapses redundant slashes safely', () => {
      expect(normalizeBaseUrl('solar-system-3d')).toBe('/solar-system-3d/')
      expect(normalizeBaseUrl('/solar-system-3d')).toBe('/solar-system-3d/')
      expect(normalizeBaseUrl('solar-system-3d/')).toBe('/solar-system-3d/')
      expect(normalizeBaseUrl('/solar-system-3d/')).toBe('/solar-system-3d/')
      expect(normalizeBaseUrl('./solar-system-3d')).toBe('/solar-system-3d/')
      expect(normalizeBaseUrl('//solar-system-3d//')).toBe('/solar-system-3d/')
      expect(normalizeBaseUrl('//evil.example')).toBe('/evil.example/')
    })
  })

  describe('isKnownAppRoute', () => {
    it('recognizes root and index routes under root base and rejects unknown nested index.html', () => {
      expect(isKnownAppRoute('/', '/')).toBe(true)
      expect(isKnownAppRoute('', '/')).toBe(true)
      expect(isKnownAppRoute('   ', '/')).toBe(true)
      expect(isKnownAppRoute('?lang=en', '/')).toBe(true)
      expect(isKnownAppRoute('/index.html', '/')).toBe(true)
      expect(isKnownAppRoute('/index.html#mars', '/')).toBe(true)
      expect(isKnownAppRoute('/unknown', '/')).toBe(false)
      expect(isKnownAppRoute('/unknown/index.html', '/')).toBe(false)
    })

    it('recognizes subpath base routes, strips query/hash, and rejects unknown subpaths', () => {
      expect(isKnownAppRoute('/solar-system-3d/', '/solar-system-3d/')).toBe(true)
      expect(isKnownAppRoute('/solar-system-3d', '/solar-system-3d/')).toBe(true)
      expect(isKnownAppRoute('/solar-system-3d//', '/solar-system-3d/')).toBe(true)
      expect(isKnownAppRoute('/solar-system-3d/?lang=de', '/solar-system-3d/')).toBe(true)
      expect(isKnownAppRoute('/solar-system-3d/index.html', '/solar-system-3d/')).toBe(true)
      expect(isKnownAppRoute('/solar-system-3d/missing-page', '/solar-system-3d/')).toBe(false)
      expect(isKnownAppRoute('/solar-system-3d/missing/index.html', '/solar-system-3d/')).toBe(
        false,
      )
      expect(isKnownAppRoute('/solar-system-3d//missing', '/solar-system-3d/')).toBe(false)
    })

    it('treats paths outside a configured subpath base as external/known', () => {
      expect(isKnownAppRoute('/other-app/page', '/solar-system-3d/')).toBe(true)
      expect(isKnownAppRoute('/dist/index.html', '/solar-system-3d/')).toBe(true)
    })
  })
})
