import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const disposeMock = vi.fn()
const constructMock = vi.fn()

vi.mock('./components/NotFoundPage', () => ({
  NotFoundPage: class MockNotFoundPage {
    constructor() {
      constructMock()
    }
    dispose = disposeMock
  },
}))

function dispatchPageHide(persisted: boolean): void {
  const event = new Event('pagehide')
  Object.defineProperty(event, 'persisted', { value: persisted })
  window.dispatchEvent(event)
}

describe('notFound entry point', () => {
  beforeEach(() => {
    vi.resetModules()
    constructMock.mockClear()
    disposeMock.mockClear()
  })

  afterEach(() => {
    dispatchPageHide(false)
    vi.restoreAllMocks()
  })

  it('mounts NotFoundPage on load and preserves it on persisted bfcache pagehide', async () => {
    await import('./notFound')

    expect(constructMock).toHaveBeenCalledTimes(1)

    dispatchPageHide(true)
    expect(disposeMock).not.toHaveBeenCalled()
  })

  it('disposes NotFoundPage once and removes pagehide listener on non-persisted pagehide', async () => {
    const removeSpy = vi.spyOn(window, 'removeEventListener')
    await import('./notFound')

    dispatchPageHide(false)
    dispatchPageHide(false)

    expect(disposeMock).toHaveBeenCalledTimes(1)
    expect(removeSpy).toHaveBeenCalledWith('pagehide', expect.any(Function))
  })
})
