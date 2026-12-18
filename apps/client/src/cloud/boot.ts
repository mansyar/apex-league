/**
 * Boot-time cloud gate (FR-1, NFR-2, NFR-3, AC-1).
 *
 * A corrupt local save opens the blocking recovery dialog, and nothing else
 * may touch the save or the network until the player explicitly resets and
 * reloads. The gate sits at construction: a corrupt boot returns no cloud
 * object, so there is no adapter to write through, no sync to pull or adopt,
 * and no cloud panel or boards wired against a request. Once reset clears the
 * bad bytes and reloads, boot is clean and the normal cloud path resumes.
 */
import type { SaveAdapter } from "@apex/sim"
import { timeoutSignal } from "./api"
import { type CloudSave, createCloudSave } from "./cloud-save"

/** The parts of sim's boot payload this gate inspects (sim keeps it private). */
export type BootLike =
  | { corrupt: true }
  | { state: unknown; session: unknown }
  | null

/** True only when retained bytes exist and could not be opened (AC-1). */
export function isCorruptBoot(boot: BootLike): boolean {
  return boot !== null && "corrupt" in boot
}

/** Construct the cloud seam only on a non-corrupt boot. */
export function bootCloud(opts: {
  boot: BootLike
  create: () => CloudSave | null
}): CloudSave | null {
  return isCorruptBoot(opts.boot) ? null : opts.create()
}

/** Browser wiring for the composition root: the real cloud behind the gate. */
export function bootBrowserCloud(opts: {
  boot: BootLike
  local: SaveAdapter
  origin: string | undefined
}): CloudSave | null {
  return bootCloud({
    boot: opts.boot,
    create: () =>
      createCloudSave({
        origin: opts.origin,
        local: opts.local,
        now: () => Date.now(),
        schedule: (fn, ms) => window.setTimeout(fn, ms),
        cancel: (handle) => window.clearTimeout(handle as number),
        fetch: (input, init) => fetch(input, init),
        signal: timeoutSignal,
      }),
  })
}
