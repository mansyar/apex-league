/**
 * Cloud sync status and sign-in result types (FR-8, AC-4, AC-5).
 *
 * Kept apart from the coordinator so the coordinator, the panel copy, and
 * the upload path share one vocabulary without importing each other.
 */
import type { ApiFailure } from "./api"

/** What the quiet status line says. Information, never an alarm (FR-8). */
export type CloudStatus =
  | { kind: "signed-out" }
  | { kind: "syncing" }
  | { kind: "synced"; at: number }
  /** Local changes waiting for their debounce window. */
  | { kind: "pending" }
  /** The cloud copy is newer than this device's. */
  | { kind: "ahead" }
  | { kind: "offline" }
  /** The cloud refused these credentials; sign in again. */
  | { kind: "locked" }
  /** The cloud copy cannot be read by this build (corrupt or from the future). */
  | { kind: "unreadable" }
  /** A cloud request failed for a reason other than reachability or credentials. */
  | { kind: "error" }

/** Why signing in did not happen, in the terms the surface coaches with. */
export type SignInFailure =
  | "offline"
  | "wrong-passphrase"
  | "unknown-trainer"
  | "no-passphrase"
  | "invalid"
  | "rejected"

export type SignInResult = { ok: true } | { ok: false; reason: SignInFailure }

/** The quiet status a failed request settles to. */
export function statusForFailure(failure: { reason: ApiFailure }): CloudStatus {
  if (failure.reason === "offline") return { kind: "offline" }
  if (failure.reason === "unauthorized") return { kind: "locked" }
  if (failure.reason === "not-found") return { kind: "ahead" }
  return { kind: "error" }
}
