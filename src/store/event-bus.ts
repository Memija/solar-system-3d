import type {
  EventHandler,
  SelectCelestialBodyPayload,
  SolarSystemEventMap,
  SolarSystemEventType,
} from '../types'

export type { EventHandler, SelectCelestialBodyPayload, SolarSystemEventMap, SolarSystemEventType }

/**
 * Strongly-typed event emitter bus for Solar System 3D.
 * Provides type-safe pub/sub communication with automatic unsubscribe callbacks,
 * maintaining full backwards compatibility with window CustomEvents.
 */
export class EventBus {
  private static readonly listeners = new Map<SolarSystemEventType, Set<EventHandler<unknown>>>()

  /**
   * Subscribe to a typed event.
   * @returns An unsubscribe callback for simple lifecycle management in dispose()
   */
  static on<K extends SolarSystemEventType>(
    event: K,
    handler: EventHandler<SolarSystemEventMap[K]>,
  ): () => void {
    let handlers = this.listeners.get(event)
    if (!handlers) {
      handlers = new Set()
      this.listeners.set(event, handlers)
    }
    handlers.add(handler as EventHandler<unknown>)

    return () => this.off(event, handler)
  }

  /**
   * Unsubscribe a handler from an event.
   */
  static off<K extends SolarSystemEventType>(
    event: K,
    handler: EventHandler<SolarSystemEventMap[K]>,
  ): void {
    const handlers = this.listeners.get(event)
    if (!handlers) {
      return
    }
    handlers.delete(handler as EventHandler<unknown>)
    if (handlers.size === 0) {
      this.listeners.delete(event)
    }
  }

  /**
   * Emit a typed event to all registered subscribers.
   * Also dispatches a CustomEvent on window for backward compatibility.
   */
  static emit<K extends SolarSystemEventType>(event: K, payload: SolarSystemEventMap[K]): void {
    const handlers = this.listeners.get(event)
    if (handlers) {
      for (const handler of Array.from(handlers)) {
        try {
          ;(handler as EventHandler<SolarSystemEventMap[K]>)(payload)
        } catch (err) {
          console.error(`[EventBus] Error in handler for event "${event}":`, err)
        }
      }
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(event, { detail: payload }))
    }
  }

  /**
   * Clear all registered listeners. Useful in tests and application teardown.
   */
  static clear(): void {
    this.listeners.clear()
  }
}
