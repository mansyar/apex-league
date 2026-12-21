import { isRecord } from "../http/body"

/**
 * Pagination contract shared by the public list endpoints: `limit` defaults to
 * 100 and may not exceed 100, `offset` defaults to 0 and must be a non-negative
 * safe integer. Present-but-blank or malformed values are rejected rather than
 * silently defaulted so a client cannot ask for a page it did not mean.
 */

export const DEFAULT_LIMIT = 100
export const MAX_LIMIT = 100
export const DEFAULT_OFFSET = 0

export type PageWindow = {
  limit: number
  offset: number
}

export type PageError = {
  error: "invalid_limit" | "invalid_offset"
  field: "limit" | "offset"
}

/** A single query parameter, absent when the query has no own property for it. */
function queryValue(query: unknown, key: string): unknown {
  if (!isRecord(query)) return undefined
  return Object.hasOwn(query, key) ? query[key] : undefined
}

const DIGITS = /^\d+$/

function parseCount(raw: unknown): number | null {
  if (typeof raw !== "string" || raw.length === 0 || !DIGITS.test(raw)) {
    return null
  }
  const value = Number(raw)
  return Number.isSafeInteger(value) ? value : null
}

function parseLimit(raw: unknown): number | null {
  if (raw === undefined) return DEFAULT_LIMIT
  const value = parseCount(raw)
  if (value === null || value < 1 || value > MAX_LIMIT) return null
  return value
}

function parseOffset(raw: unknown): number | null {
  if (raw === undefined) return DEFAULT_OFFSET
  const value = parseCount(raw)
  if (value === null || value < 0) return null
  return value
}

/**
 * Parses `limit` and `offset` from a route's query object. Limit is checked
 * first so a request with both invalid names `limit` before `offset`.
 */
export function parsePageWindow(query: unknown): PageWindow | PageError {
  const limit = parseLimit(queryValue(query, "limit"))
  if (limit === null) {
    return { error: "invalid_limit", field: "limit" }
  }
  const offset = parseOffset(queryValue(query, "offset"))
  if (offset === null) {
    return { error: "invalid_offset", field: "offset" }
  }
  return { limit, offset }
}

export function isPageError(value: PageWindow | PageError): value is PageError {
  return "error" in value
}

/** The paging metadata every list response carries beside `entries`. */
export function pageMeta(
  window: PageWindow,
  entries: number,
  total: number,
): { total: number; limit: number; offset: number; hasMore: boolean } {
  return {
    total,
    limit: window.limit,
    offset: window.offset,
    hasMore: window.offset + entries < total,
  }
}
