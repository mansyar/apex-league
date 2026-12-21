/**
 * Shared body guards. Every route that reads a JSON body uses these so an
 * array, null or primitive is handled the same way everywhere.
 */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

/** Whether `body` is an object that owns `key` (inherited keys do not count). */
export function hasField(body: unknown, key: string): boolean {
  return isRecord(body) && Object.hasOwn(body, key)
}

/** A body field by name, or `undefined` when the body is not an object. */
export function field(body: unknown, key: string): unknown {
  if (!isRecord(body)) return undefined
  return Object.hasOwn(body, key) ? body[key] : undefined
}
