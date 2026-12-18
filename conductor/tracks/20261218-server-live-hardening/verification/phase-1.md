# Phase 1 verification — Protected trainer identity changes require current passphrase

## Scope

- `apps/server/src/identity/routes.ts`: `PUT /trainers/:id` now requires a valid
  `currentPassphrase` whenever the stored trainer has a passphrase and the
  request either renames it or replaces its passphrase. Passphrase-less
  trainers keep the unauthenticated flow; a supplied `currentPassphrase` is
  ignored for them. Error shape unchanged:
  `{ error: "wrong_current_passphrase", field: "currentPassphrase" }` on 401.
- `apps/server/src/identity/routes.test.ts`:
  - protected rename without / with wrong `currentPassphrase` -> 401, field-only
    body, stored name unchanged;
  - protected rename with correct `currentPassphrase` -> 200;
  - combined rename + passphrase replacement gated once; denied leaves both
    name and passphrase untouched, success applies both;
  - passphrase-less rename and first passphrase set succeed and ignore a bogus
    `currentPassphrase`;
  - NFR-3 no-echo test extended with a protected rename attempt carrying the
    sentinel as `currentPassphrase`;
  - existing `claim` uniform `{ ok: false }` and reclaim tests unchanged and
    passing.

## Commands

| Command | Result |
| --- | --- |
| `bun install --frozen-lockfile` | dependencies installed (none were present in worktree) |
| `bun test apps/server/src/identity/routes.test.ts` | 29 pass, 0 fail, 97 expect() calls |
| `bun run check` | no type errors in 1,826 files across 6 projects |
| `bun run lint` | no errors in touched files (15 pre-existing warnings in `apps/client/src/battleUI.test.ts` and `scripts/deploy/workflow.test.ts`) |

## Manual review

- Protected trainer: rename with no `currentPassphrase` -> 401, stored name
  unchanged; wrong `currentPassphrase` -> 401, stored name unchanged; correct
  `currentPassphrase` -> 200 with trimmed name.
- Validation ordering: `nothing_to_update`, `invalid_name`, `invalid_passphrase`
  400s remain ahead of the auth gate; no mutation runs before the gate.
- Passphrase-less trainer: rename and passphrase set still succeed without
  `currentPassphrase`; supplied bogus `currentPassphrase` is never validated.
- `claim` still returns uniform `{ ok: false }` 401 for wrong/missing passphrase
  and unknown trainer; `trust.ts` untouched; no wire/schema changes.
