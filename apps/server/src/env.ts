/**
 * Boot configuration. The database path arrives through the environment so a
 * container can point it at a persistent volume; the default is a file beside
 * the process's working directory, which is what a developer running
 * `bun run dev` in `apps/server` expects.
 */
export const DEFAULT_DATABASE_PATH = "./data/apex.sqlite"

/**
 * The environment this module reads. Passing it in rather than reaching for
 * `process.env` is what makes the boot path testable. It stays a plain string
 * map so `process.env` satisfies it without a cast.
 */
export type BootEnv = Record<string, string | undefined>

/** Open Live rooms allowed when `LIVE_MAX_ROOMS` is unset or blank. */
export const DEFAULT_LIVE_MAX_ROOMS = 100

/**
 * The configured database path, trimmed, or the local development default.
 * A blank value counts as unset: `DATABASE_PATH=` in a compose file must not
 * resolve to the working directory.
 */
export function databasePath(env: BootEnv): string {
  const configured = env.DATABASE_PATH?.trim()
  return configured ? configured : DEFAULT_DATABASE_PATH
}

/**
 * The cap on simultaneously open Live rooms. Blank counts as unset, matching
 * `databasePath`; anything but a positive integer is a boot error rather than
 * a silent fallback, because a typo that turned into "no rooms" or "unlimited"
 * would only surface under production load.
 */
export function liveMaxRooms(env: BootEnv): number {
  const configured = env.LIVE_MAX_ROOMS?.trim()
  if (!configured) return DEFAULT_LIVE_MAX_ROOMS
  if (!/^[0-9]+$/.test(configured)) {
    throw new Error(
      `LIVE_MAX_ROOMS must be a positive integer, got "${configured}"`,
    )
  }
  const value = Number(configured)
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new Error(
      `LIVE_MAX_ROOMS must be a positive integer, got "${configured}"`,
    )
  }
  return value
}
