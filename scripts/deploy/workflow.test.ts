/**
 * The deploy workflow's contract: the release-funnel gate (a red build must
 * never reach the site) plus the prod API-origin wiring
 * (20261027-prod-api-wiring FR-1..FR-3, AC-1..AC-3).
 *
 * `.github/workflows/deploy.yml` ships every push to `main`, and its gate is
 * the product of this track: a red build must never reach the site. These
 * assertions read the workflow source and pin the properties that keep that
 * true — step order, secret hygiene, the one place the upload target is
 * written, and the runtime the pinned `wrangler` needs. Unlike the phase-2
 * harnesses under the gitignored `.conductor/evidence/`, this file is
 * committed, so a later edit that inlines a secret or moves `Deploy` above
 * `Verify` fails a required check instead of shipping behind a green badge.
 */
import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"

const workflow = readFileSync(
  join(import.meta.dir, "../../.github/workflows/deploy.yml"),
  "utf8",
)
const config = readFileSync(
  join(import.meta.dir, "../../wrangler.jsonc"),
  "utf8",
)

/** Every `run:` body, in step order, without needing a YAML parser. */
function runBodies(source: string): string[] {
  const lines = source.split("\n")
  const bodies: string[] = []
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index] ?? ""
    const match = /^(\s*)run:\s*(.*)$/.exec(line)
    if (!match) continue
    const indent = match[1]?.length ?? 0
    const inline = (match[2] ?? "").trim()
    if (inline !== "" && !inline.startsWith("|") && !inline.startsWith(">")) {
      bodies.push(inline)
      continue
    }
    const body: string[] = []
    for (let next = index + 1; next < lines.length; next++) {
      const candidate = lines[next] ?? ""
      const lead = candidate.length - candidate.trimStart().length
      if (candidate.trim() !== "" && lead <= indent) break
      body.push(candidate)
    }
    bodies.push(body.join("\n"))
    index += body.length
  }
  return bodies
}

describe("the upload is gated", () => {
  test("verification comes before the deploy step", () => {
    // AC-2: the gate protects production only while the verification step sits
    // above the upload. Reordering the two would publish a build the
    // pull-request gate would have rejected.
    const verify = workflow.indexOf("- name: Verify")
    const deploy = workflow.indexOf("- name: Deploy to Cloudflare Pages")
    expect(verify).toBeGreaterThan(-1)
    expect(deploy).toBeGreaterThan(-1)
    expect(verify).toBeLessThan(deploy)
  })

  test("the deploy step carries `if: success()`", () => {
    // The explicit condition is the gate written out in the source: the upload
    // runs only when every earlier step succeeded. `always()`, `failure()`, or
    // a `continue-on-error` on the gate would publish red builds.
    const start = workflow.indexOf("- name: Deploy to Cloudflare Pages")
    const nextStep = workflow.indexOf("\n      - ", start)
    const step = workflow.slice(start, nextStep === -1 ? undefined : nextStep)
    expect(step).toContain("if: success()")
    // The comment above names `continue-on-error` as the other route a red
    // build takes to production, so it is asserted rather than only described:
    // a `continue-on-error: true` on the gate step would let a failed
    // verification reach the upload with every assertion here still green.
    expect(workflow).not.toContain("continue-on-error")
  })

  test("the smoke check runs below the upload", () => {
    // AC-3/AC-5: the smoke check is the only step that proves the *deployed*
    // build works, and it can only do that after the upload. Deleting it, or
    // moving it above `Deploy`, would leave the funnel with no post-deploy
    // evidence while every other assertion here stayed green.
    const upload = workflow.indexOf("- name: Deploy to Cloudflare Pages")
    const smoke = workflow.indexOf("- name: Smoke check the deployed build")
    expect(smoke).toBeGreaterThan(-1)
    expect(upload).toBeLessThan(smoke)
  })

  test("no secret is interpolated inside a `run:` body", () => {
    // NFR-3: the values reach the shell through `env:` only, so nothing can
    // echo them into the Actions log — not even under `set -x`. The two
    // presence checks below keep this test from passing vacuously if the
    // secrets stop being wired at all.
    for (const body of runBodies(workflow)) {
      expect(body).not.toMatch(/\$\{\{\s*secrets\./)
    }
    expect(workflow).toMatch(/\$\{\{\s*secrets\.CLOUDFLARE_API_TOKEN/)
    expect(workflow).toMatch(/\$\{\{\s*secrets\.CLOUDFLARE_ACCOUNT_ID/)
  })

  test("installs with --frozen-lockfile", () => {
    // A lockfile that drifts during a release run installs versions nobody
    // tested; the pinned install is what makes the deploy reproducible.
    expect(workflow).toContain("bun install --frozen-lockfile")
  })

  test("only the canonical repository deploys", () => {
    // A fork's push carries no secrets and must not attempt an upload against
    // the canonical Pages project.
    expect(workflow).toContain(
      "if: github.repository == 'mansyar/apex-league' && github.event.repository.fork == false",
    )
  })
})

describe("the job can run the pinned wrangler", () => {
  test("Node 22 is provisioned before the first wrangler call", () => {
    // wrangler's bin is `#!/usr/bin/env node` and hard-refuses anything below
    // Node 22 (`MIN_NODE_VERSION` in `node_modules/wrangler/bin/wrangler.js`),
    // while the runner image's default node is 20. Without this step every
    // wrangler call — the project check first, then the upload — dies before it
    // reaches the API, and only on the first live push.
    const setup = workflow.indexOf("actions/setup-node@v4")
    const version = workflow.indexOf("node-version: 22")
    // Only a real invocation counts — the step comments name wrangler too, and
    // a comment is not a call. `bun run deploy` is a wrangler call as well
    // (`package.json` maps it to `bunx wrangler pages deploy`) and appears
    // inline as `run: bun run deploy`, so the pattern has to allow the `run:`
    // prefix; a bare line-start anchor would miss the upload entirely. The
    // first match is the version echo, which is itself a wrangler call and so
    // is covered by the same ordering check as the project and upload calls
    // below it.
    const invoke =
      /^[ \t]*(?:run:[ \t]*)?(?:bunx wrangler|bun run deploy)/m.exec(workflow)
    const firstWrangler = invoke?.index ?? -1
    expect(setup).toBeGreaterThan(-1)
    expect(version).toBeGreaterThan(-1)
    expect(firstWrangler).toBeGreaterThan(-1)
    expect(setup).toBeLessThan(firstWrangler)
    expect(version).toBeLessThan(firstWrangler)
  })

  test("echoes the wrangler version once the dependencies are installed", () => {
    // Converts a bad runtime into a failure in seconds rather than one at the
    // upload step, after the whole gate has already run.
    expect(workflow).toContain("bunx wrangler --version")
    expect(workflow.indexOf("bun install --frozen-lockfile")).toBeLessThan(
      workflow.indexOf("bunx wrangler --version"),
    )
  })
})

const ci = readFileSync(
  join(import.meta.dir, "../../.github/workflows/ci.yml"),
  "utf8",
)

/**
 * The `jobs:` block split into one source per job, so an assertion can target
 * `verify` and `ui-regression` independently. Text-based like the fences above:
 * no YAML parser is introduced for two jobs.
 */
function jobsOf(source: string): Map<string, string> {
  const lines = source.split("\n")
  const root = lines.findIndex((line) => /^jobs:\s*$/.test(line))
  if (root === -1) return new Map()
  const starts: Array<{ key: string; at: number }> = []
  for (let index = root + 1; index < lines.length; index++) {
    const line = lines[index] ?? ""
    // A top-level key after `jobs:` ends the section.
    if (/^\S/.test(line)) break
    const match = /^ {2}([A-Za-z0-9_-]+):\s*$/.exec(line)
    if (match?.[1]) starts.push({ key: match[1], at: index })
  }
  const jobs = new Map<string, string>()
  starts.forEach((start, at) => {
    const end = starts[at + 1]?.at ?? lines.length
    jobs.set(start.key, lines.slice(start.at, end).join("\n"))
  })
  return jobs
}

/** One `- name:`/`- id:` step per entry, in order, with the list marker removed. */
function stepsOf(job: string): string[] {
  const lines = job.split("\n")
  const starts: number[] = []
  for (let index = 0; index < lines.length; index++) {
    if (/^ {6}- /.test(lines[index] ?? "")) starts.push(index)
  }
  return starts.map((start, at) =>
    lines
      .slice(start, starts[at + 1] ?? lines.length)
      .join("\n")
      .replace(/^ {6}- /, ""),
  )
}

describe("the CI gate always reports", () => {
  // `conductor/**` in a `paths-ignore` filter makes GitHub create no run at all
  // for a conductor-only PR, so the required check never exists and the PR can
  // only merge by an admin bypass this project forbids. The saving belongs
  // inside the job, not in the trigger: the `scope` step decides, and every
  // heavy step is gated on it. These assertions are the regression fence,
  // because the failure mode - no run at all - is invisible from a green badge.

  test("never filters the pull request trigger by path", () => {
    // The key, not the word: the header comment explains the filter by name.
    expect(/^\s+paths-ignore:/m.test(ci)).toBe(false)
  })

  test("has no duplicate push trigger", () => {
    // Every merge re-ran the same gate on a tree the pull request had already
    // verified. `nightly.yml` covers determinism and fuzz on main.
    expect(/^\s{2}push:/m.test(ci)).toBe(false)
  })

  test("triggers on pull requests to main and on demand", () => {
    // FR-14: the browser job must exist on every PR. Dropping the PR trigger,
    // or narrowing it to another branch, would leave main's checks with no
    // UI-regression run at all.
    expect(ci).toMatch(/^ {2}pull_request:\s*\n {4}branches:\s*\[main\]$/m)
    expect(/^ {2}workflow_dispatch:\s*$/m.test(ci)).toBe(true)
  })

  test("gates every heavy step on its own job's scope decision", () => {
    // Job-aware: each job carries its own checkout, its own scope step, and
    // gates everything else on that job's output. A job that reused another
    // job's `steps.scope` would silently run everything (the context is empty),
    // so the gate is asserted per job rather than once for the whole file.
    const gate = "steps.scope.outputs.code == 'true'"
    const jobs = jobsOf(ci)
    for (const name of ["verify", "ui-regression"]) {
      const job = jobs.get(name)
      expect(job, `no ${name} job`).toBeDefined()
      const steps = stepsOf(job ?? "")
      expect(steps.length, `${name} has too few steps`).toBeGreaterThanOrEqual(
        6,
      )
      const unconditional = steps.filter(
        (step) =>
          step.startsWith("name: Check out") || step.startsWith("id: scope"),
      )
      expect(unconditional.length, `${name} unconditional steps`).toBe(2)
      for (const step of steps) {
        if (unconditional.includes(step)) {
          expect(step).not.toContain(gate)
        } else {
          expect(step).toContain(gate)
        }
      }
    }
  })
})

describe("the ui-regression job is a separate check", () => {
  // FR-14/FR-15: the browser matrix is its own job. It is deliberately not
  // `needs: verify`: making it depend on the fast gate would delete the check
  // from the run whenever Verify fails, and the browser result is independent
  // evidence, not a consequence of the type/test gate.
  const jobs = jobsOf(ci)
  const ui = jobs.get("ui-regression") ?? ""

  test("is a distinct job that does not depend on Verify", () => {
    expect(jobs.has("verify")).toBe(true)
    expect(jobs.has("ui-regression")).toBe(true)
    expect(ui).not.toMatch(/^\s+needs:/m)
  })

  test("pins Bun 1.4.4 and installs the frozen lockfile", () => {
    // `bun check` requires 1.4.3+; the harness also needs the same install
    // graph Verify used, so the pin and the frozen install are both contract.
    expect(ui).toContain("oven-sh/setup-bun@v2")
    expect(ui).toMatch(/bun-version:\s*1\.4\.4/)
    expect(ui).toContain("bun install --frozen-lockfile")
  })

  test("installs the scoped browser package and its Chromium", () => {
    // The command is `playwright-cli`; the package is `@playwright/cli`. The
    // unscoped name is an unrelated 2020 prototype whose pinned version does
    // not exist, so the browser would never install.
    expect(ui).toContain("bun install --global @playwright/cli@0.1.22")
    expect(ui).not.toMatch(/bun install --global playwright-cli@/)
    expect(ui).toContain("playwright-cli install-browser chromium --with-deps")
  })

  test("runs the committed harness", () => {
    // One command owns build + serve + matrix; the job must call it rather
    // than reimplement any of it inline.
    expect(ui).toMatch(/^\s+run: bun run test:ui$/m)
  })

  test("skips heavy work only for a conductor-only diff", () => {
    // FR-15: the skip is a job-local decision. `grep -q` would exit on the
    // first match and let `printf` die of SIGPIPE, which under `pipefail` reads
    // as "no match" - a code PR silently skipping the browser matrix. The
    // drain-the-pipe `grep -v` form is the only accepted one.
    const scope = stepsOf(ui).find((step) => step.startsWith("id: scope"))
    expect(scope).toBeDefined()
    expect(scope).toContain("grep -v '^conductor/'")
    expect(scope).not.toContain("grep -q")
    expect(scope).toContain('echo "code=false"')
    expect(scope).toContain('echo "code=true"')
  })

  test("uploads failure reports and screenshots", () => {
    // AC-9/FR-13: a failing matrix must leave the report and the per-cell
    // screenshots behind, under a bounded, stable name.
    const upload = stepsOf(ui).find((step) =>
      step.includes("actions/upload-artifact@v4"),
    )
    expect(upload).toBeDefined()
    expect(upload).toContain("if: failure()")
    expect(upload).toContain(
      ".conductor/evidence/20261130-responsive-ui-regression",
    )
    expect(upload).toMatch(/^\s+name: ui-regression-failure$/m)
  })
})

describe("the Verify job keeps its shape", () => {
  // FR-16/AC-10: the existing required check is untouched by the new job.
  const verify = jobsOf(ci).get("verify") ?? ""
  const steps = stepsOf(verify)

  test("runs the gate exactly once", () => {
    const gates = steps.filter((step) =>
      /^\s+run: bun run verify$/m.test(step),
    )
    expect(gates.length).toBe(1)
  })

  test("runs its scope step before the gate", () => {
    const scope = steps.findIndex((step) => step.startsWith("id: scope"))
    const gate = steps.findIndex((step) =>
      /^\s+run: bun run verify$/m.test(step),
    )
    expect(scope).toBeGreaterThan(-1)
    expect(gate).toBeGreaterThan(-1)
    expect(scope).toBeLessThan(gate)
  })

  test("keeps its name and its telemetry gate", () => {
    expect(verify).toContain(
      "name: Verify (types, tests, biome, voxel determinism)",
    )
    expect(verify).toMatch(/^\s+run: bun run telemetry$/m)
  })
})

describe("the main-push filters pin the non-build paths", () => {
  // FR-4 / NFR-1 / AC-4: Deploy and Server image are not required checks, so a
  // `paths-ignore` filter here means no run at all for a doc-only push — the
  // outcome this track wants. Pin the exact six patterns so a later edit cannot
  // widen the list to a build input (silently skipping a real build) or drop a
  // pattern (resurrecting the doc-push cost). Text-based like the contracts
  // above, so no YAML parser is introduced.
  const IGNORED = [
    "conductor/**",
    "docs/**",
    ".opencode/**",
    "README.md",
    "AGENTS.md",
    "*.png",
  ]

  /** Patterns under `paths-ignore:`, in file order, with quotes stripped. */
  function ignoredPatterns(source: string): string[] {
    const lines = source.split("\n")
    const key = lines.findIndex((line) => /^\s*paths-ignore:\s*$/.test(line))
    if (key === -1) return []
    const keyLine = lines[key] ?? ""
    const keyIndent = keyLine.length - keyLine.trimStart().length
    const patterns: string[] = []
    for (let index = key + 1; index < lines.length; index++) {
      const line = lines[index] ?? ""
      const trimmed = line.trim()
      if (trimmed === "") continue
      const indent = line.length - line.trimStart().length
      if (indent <= keyIndent) break
      const item = /^-\s+(.+?)\s*$/.exec(trimmed)
      if (item?.[1]) patterns.push(item[1].replace(/^['"]|['"]$/g, ""))
    }
    return patterns
  }

  for (const name of ["deploy.yml", "server-image.yml"]) {
    const source = readFileSync(
      join(import.meta.dir, "../../.github/workflows", name),
      "utf8",
    )

    test(`${name} ignores exactly the six non-build paths, in order`, () => {
      // Quotes are syntax (`*.png` is a YAML alias indicator when unquoted),
      // so compare the pattern values after stripping an optional surrounding
      // quote. Array equality also pins the shipped order and rejects a missing
      // or extra entry.
      expect(ignoredPatterns(source)).toEqual(IGNORED)
    })

    test(`${name} has no paths: allow-list`, () => {
      // An allow-list inverts the filter: a code path omitted by mistake would
      // stop triggering the workflow altogether. `paths-ignore:` is the only
      // path key allowed; `paths:` (with no trailing `-ignore`) must be absent.
      expect(/^\s*paths:/m.test(source)).toBe(false)
    })

    test(`${name} keeps its manual trigger`, () => {
      // Path filters do not apply to workflow_dispatch, so a doc-only change can
      // still be deployed or published on demand. Removing it removes the only
      // escape hatch for a push the filter skipped.
      expect(/^\s{2}workflow_dispatch:\s*$/m.test(source)).toBe(true)
    })
  }
})

describe("the runtime can actually typecheck", () => {
  // `bun check` is the type checker the three workspace `check` scripts call
  // (`"check": "bun check"` in each package.json), and it is what
  // `bun run verify` reports as the `types` layer. It landed in Bun 1.4.3.
  // On 1.4.2 the command does not exist: the script fails to spawn, prints
  // `E2BIG: /usr/bin/bash: Argument list too long`, and *then exits 0*, so
  // `bun run verify` passed without checking a single type. That is how every
  // CI run between 1.4.2's release and this fix reported "Verify (types, ...)"
  // green while no typecheck ever ran.
  const MIN_BUN = [1, 4, 3] as const

  const workflows = ["ci.yml", "deploy.yml", "nightly.yml"].map((name) => ({
    name,
    source: readFileSync(
      join(import.meta.dir, "../../.github/workflows", name),
      "utf8",
    ),
  }))

  test("every workflow pins a Bun that has `bun check`", () => {
    for (const { name, source } of workflows) {
      const match = /bun-version:\s*(\d+)\.(\d+)\.(\d+)/.exec(source)
      expect(match, `${name} pins no bun-version`).not.toBeNull()
      const parts = [Number(match?.[1]), Number(match?.[2]), Number(match?.[3])]
      // Compared part by part rather than lexically, so 1.10.0 sorts above
      // 1.4.3 once Bun reaches double digits.
      for (let index = 0; index < MIN_BUN.length; index++) {
        const pinned = parts[index] ?? 0
        const floor = MIN_BUN[index] ?? 0
        if (pinned !== floor) {
          expect(
            pinned,
            `${name} pins bun ${parts.join(".")}, which cannot run \`bun check\``,
          ).toBeGreaterThan(floor)
          break
        }
      }
    }
  })

  test("all three workflows pin the same Bun", () => {
    // `ci.yml` gates pull requests and `deploy.yml` gates production; a
    // divergence means one of them type-checks and the other does not.
    const pins = workflows.map(
      ({ source }) => /bun-version:\s*([\d.]+)/.exec(source)?.[1] ?? null,
    )
    expect(new Set(pins).size).toBe(1)
  })
})

describe("the smoke check's browser install uses the real package", () => {
  test("installs the scoped @playwright/cli, never the unscoped name", () => {
    // The `playwright-cli` command is only the *bin*. The npm package that
    // provides it is `@playwright/cli`; the unscoped `playwright-cli` is an
    // unrelated 2020 prototype (0.0.0 - 0.262.0). Installing that name at the
    // pinned version fails with `No version matching "0.1.22" found`, so the
    // browser never installs and the smoke step — the only check that proves
    // the deployed build works — is skipped behind a red step.
    expect(workflow).toContain("bun install --global @playwright/cli@")
    expect(workflow).not.toMatch(/bun install --global playwright-cli@/)
  })
})

describe("the deploy target is written in one place", () => {
  test("the upload directory is apps/client/dist", () => {
    // Pages publishes exactly this directory. A rename here would upload
    // a stale or empty tree while every other check stayed green.
    expect(config).toContain('"pages_build_output_dir": "apps/client/dist"')
  })

  test("the workflow reads the Pages project name from wrangler.jsonc", () => {
    // FR-1: the upload and the smoke check must agree on the target, so the
    // name is read out of the config rather than repeated in the workflow.
    // `wrangler.jsonc` alone does not pin that: this workflow's own comments
    // carry the filename, so a hardcoded project name would still satisfy a
    // plain `toContain`. These two name the real extraction and the hardcoding
    // that would replace it — the second cannot be satisfied by a comment.
    expect(workflow).toMatch(/sed -n .*wrangler\.jsonc/)
    expect(workflow).not.toContain('project="apex-league"')
  })
})

describe("the production build injects the API origin", () => {
  /** One `- name:` block per step, in order, without needing a YAML parser. */
  function stepBlocks(source: string): string[] {
    const lines = source.split("\n")
    const starts: number[] = []
    for (let index = 0; index < lines.length; index++) {
      if (/^ {6}- name: /.test(lines[index] ?? "")) starts.push(index)
    }
    return starts.map((start, at) =>
      lines.slice(start, starts[at + 1] ?? lines.length).join("\n"),
    )
  }

  const steps = stepBlocks(workflow)
  // Steps that wire the origin into the build environment (an `env:` mapping,
  // not a passing mention in a comment).
  const originSteps = steps.filter((step) => step.includes("VITE_API_ORIGIN:"))

  test("the production build exports VITE_API_ORIGIN from vars.APEX_API_ORIGIN", () => {
    // FR-1/AC-1: the prod bundle talks to the live API only while the build
    // step injects the public variable as VITE_API_ORIGIN. A rename on either
    // side would silently ship an offline-only bundle behind a green badge.
    expect(originSteps.length).toBe(1)
    for (const step of originSteps) {
      expect(step).toMatch(/\$\{\{\s*vars\.APEX_API_ORIGIN/)
      // FR-2's other half: the step that carries the origin runs on main
      // only, so a preview build can never inherit prod data access.
      expect(step).toContain("github.ref_name == 'main'")
    }
  })

  test("a missing APEX_API_ORIGIN fails the prod run before the upload", () => {
    // FR-3/AC-3: without the variable the prod build would compile
    // offline-only and look green, so the guard fails the job fast — before
    // the build, long before the upload — and names the variable plus where
    // to set it.
    const guard = steps.find((step) =>
      step.includes("Check API origin variable"),
    )
    expect(guard).toBeDefined()
    expect(guard).toContain("github.ref_name == 'main'")
    expect(guard).toContain("APEX_API_ORIGIN")
    expect(guard).toContain("Variables")
    expect(guard).toContain("exit 1")
    const guardIndex = workflow.indexOf("- name: Check API origin variable")
    const buildIndex = workflow.indexOf("- name: Build")
    const uploadIndex = workflow.indexOf("- name: Deploy to Cloudflare Pages")
    expect(guardIndex).toBeGreaterThan(-1)
    expect(guardIndex).toBeLessThan(buildIndex)
    expect(buildIndex).toBeLessThan(uploadIndex)
  })

  test("preview builds carry no VITE_API_ORIGIN", () => {
    // FR-2/AC-2: a manual run off main must never touch prod data, so its
    // build step compiles without the origin and `cloudOrigin()` stays null.
    const preview = steps.find((step) => step.includes("Build (preview)"))
    expect(preview).toBeDefined()
    expect(preview).not.toContain("VITE_API_ORIGIN")
    expect(preview).toContain("github.ref_name != 'main'")
  })

  test("no variable is interpolated inside a `run:` body", () => {
    // NFR-1's hygiene extended from secrets to vars: values reach the shell
    // through `env:` only, so a future `set -x` cannot echo the origin into
    // the Actions log. (`github.ref_name` in the upload's `--branch` flag is
    // the branch name, not a configured value, and is allowed.)
    for (const body of runBodies(workflow)) {
      expect(body).not.toMatch(/\$\{\{\s*vars\./)
    }
    expect(workflow).toMatch(/\$\{\{\s*vars\.APEX_API_ORIGIN/)
  })
})
