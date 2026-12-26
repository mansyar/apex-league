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
import { TIERS, VIEWPORTS } from "../ui-regression/run"

const workflow = readFileSync(
  join(import.meta.dir, "../../.github/workflows/deploy.yml"),
  "utf8",
)
const config = readFileSync(
  join(import.meta.dir, "../../wrangler.jsonc"),
  "utf8",
)

type WorkflowStep = {
  id?: string
  name?: string
  uses?: string
  run?: string
  if?: string
  env?: Record<string, unknown>
  with?: Record<string, unknown>
}

type WorkflowJob = {
  name?: string
  if?: string
  needs?: string[]
  strategy?: { matrix?: Record<string, unknown> }
  steps?: WorkflowStep[]
}

type ParsedWorkflow = {
  on?: Record<string, unknown>
  jobs?: Record<string, WorkflowJob>
}

function parseWorkflow(source: string): ParsedWorkflow {
  return Bun.YAML.parse(source) as ParsedWorkflow
}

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

const ciYaml = parseWorkflow(ci)

const nightly = readFileSync(
  join(import.meta.dir, "../../.github/workflows/nightly.yml"),
  "utf8",
)

const nightlyYaml = parseWorkflow(nightly)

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

/** The keys directly under `on:`, in file order. */
function triggerKeys(source: string): string[] {
  const lines = source.split("\n")
  const root = lines.findIndex((line) => /^on:\s*$/.test(line))
  if (root === -1) return []
  const keys: string[] = []
  for (let index = root + 1; index < lines.length; index++) {
    const line = lines[index] ?? ""
    // A top-level key after `on:` ends the section.
    if (/^\S/.test(line)) break
    const match = /^ {2}([A-Za-z0-9_-]+):\s*$/.exec(line)
    if (match?.[1]) keys.push(match[1])
  }
  return keys
}

/** The `- item` entries of `strategy.matrix.<key>`, in file order. */
function matrixList(job: string, key: string): string[] {
  const lines = job.split("\n")
  const at = lines.findIndex((line) =>
    new RegExp(`^ {8}${key}:\\s*$`).test(line),
  )
  if (at === -1) return []
  const items: string[] = []
  for (let index = at + 1; index < lines.length; index++) {
    const item = /^ {10}- (.+?)\s*$/.exec(lines[index] ?? "")
    if (!item?.[1]) break
    items.push(item[1])
  }
  return items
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

  test("runs the pull-request matrix only on pull requests to main", () => {
    // FR-14: the browser job must exist on every PR. Dropping the PR trigger,
    // or narrowing it to another branch, would leave main's checks with no
    // UI-regression run at all.
    expect(ci).toMatch(/^ {2}pull_request:\s*\n {4}branches:\s*\[main\]$/m)
  })

  test("runs the mature tier on pushes to main and on one nightly schedule", () => {
    // A merge re-runs Verify on the merged tree (cheap, and it catches a
    // merge-commit-only break) and it runs the three mature cells, which no
    // pull request exercises. The nightly cron is that tier's safety net.
    expect(ci).toMatch(/^ {2}push:\s*\n {4}branches:\s*\[main\]$/m)
    expect(ci).toMatch(/^ {2}schedule:\s*$/m)
    const crons = ci.match(/^\s+- cron:\s*.+$/gm) ?? []
    expect(crons.length).toBe(1)
  })

  test("keeps the manual trigger and no fifth trigger", () => {
    // `workflow_dispatch` keeps a full on-demand run available. The exact key
    // list is pinned so a new trigger cannot quietly re-run the 2-hour matrix.
    expect(triggerKeys(ci)).toEqual([
      "pull_request",
      "push",
      "schedule",
      "workflow_dispatch",
    ])
  })

  test("gates every heavy step on its own job's scope decision", () => {
    // Job-aware: each job carries its own checkout, its own scope step, and
    // gates everything else on that job's output. A job that reused another
    // job's `steps.scope` would silently run everything (the context is empty),
    // so the gate is asserted per job rather than once for the whole file.
    // The aggregator has no checkout and no heavy step, so it is covered by
    // its own suite below.
    const gate = "steps.scope.outputs.code == 'true'"
    const jobs = jobsOf(ci)
    for (const name of ["verify", "ui-regression", "ui-regression-mature"]) {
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

describe("the pull-request matrix is one job per scenario shard", () => {
  // FR-1/FR-6: a pull request runs all 12 non-mature cells on parallel runners.
  // The 4-way split is measured, not arbitrary: sharding by scenario keeps the
  // slowest shard well under the 10-minute target, while a 3-way split that
  // merged starter-ranch and ranch-accordion would sit on the edge.
  const PR_SHARDS = [
    "starter-ranch",
    "ranch-accordion",
    "modal-focus",
    "spar-arena",
  ]
  const jobs = jobsOf(ci)
  const ui = jobs.get("ui-regression") ?? ""

  test("is a distinct job that does not depend on Verify", () => {
    // Same rationale as before: the browser result is independent evidence,
    // and a failing type check must not delete it from the run.
    expect(jobs.has("verify")).toBe(true)
    expect(jobs.has("ui-regression")).toBe(true)
    expect(ui).not.toMatch(/^\s+needs:/m)
  })

  test("shards the four non-mature scenarios", () => {
    expect(matrixList(ui, "scenario")).toEqual(PR_SHARDS)
    // The required branch-protection name must not be reported per shard:
    // GitHub would make it `... (1)`, `... (2)` and never satisfy it.
    expect(ui).toContain("name: UI regression (${{ matrix.scenario }})")
  })

  test("never runs on a push or the nightly schedule", () => {
    // The 12 non-mature cells are pull-request feedback. A merge or a nightly
    // run must not pay for them again; `workflow_dispatch` keeps the old
    // full on-demand run available.
    expect(ui).toContain(
      "if: github.event_name == 'pull_request' || github.event_name == 'workflow_dispatch'",
    )
  })

  test("runs the pr tier with the scenario filter", () => {
    // The intersection lives in `resolveSelection`; the job narrows the tier
    // with `UI_SCENARIO` and never reimplements the filter inline. The viewport
    // filter must stay out of this job: adding it would run one cell per shard
    // and still leave every contract green.
    expect(ui).toMatch(/^\s+run: bun run test:ui:pr$/m)
    expect(ui).toContain("UI_SCENARIO: ${{ matrix.scenario }}")
    expect(ui).not.toContain("UI_VIEWPORT")
    expect(ui).not.toContain("test:ui:mature")
  })

  test("the four shards are exactly the 12 pr-tier cells", () => {
    const sharded = PR_SHARDS.flatMap((scenario) =>
      VIEWPORTS.map((spec) => `${scenario}/${spec.name}`),
    )
    const tier = TIERS.pr.map((cell) => `${cell.scenario}/${cell.viewport}`)
    expect(new Set(sharded)).toEqual(new Set(tier))
    expect(sharded.length).toBe(12)
    expect(tier.some((cell) => cell.startsWith("mature-ranch/"))).toBe(false)
  })
})

describe("the mature matrix runs on main and nightly", () => {
  // FR-2/FR-6: the three mature cells are the only ones a pull request never
  // runs, so they get their own job, one viewport per runner, and are excluded
  // from pull requests entirely.
  const MATURE_VIEWPORTS = ["desktop", "phone-portrait", "phone-landscape"]
  const mature = jobsOf(ci).get("ui-regression-mature") ?? ""

  test("is one job per viewport and never runs on a pull request", () => {
    expect(matrixList(mature, "viewport")).toEqual(MATURE_VIEWPORTS)
    expect(mature).toContain(
      "name: UI regression mature (${{ matrix.viewport }})",
    )
    expect(mature).toContain("if: github.event_name != 'pull_request'")
  })

  test("runs the mature tier with the viewport filter", () => {
    expect(mature).toMatch(/^\s+run: bun run test:ui:mature$/m)
    expect(mature).toContain("UI_VIEWPORT: ${{ matrix.viewport }}")
    // The scenario filter would narrow each job to a single cell and leave the
    // other two viewports of that cell unrun, with every contract still green.
    expect(mature).not.toContain("UI_SCENARIO")
    expect(mature).not.toContain("test:ui:pr")
  })

  test("covers exactly the three mature cells", () => {
    const matureCells = MATURE_VIEWPORTS.map(
      (viewport) => `mature-ranch/${viewport}`,
    )
    const tier = TIERS.mature.map((cell) => `${cell.scenario}/${cell.viewport}`)
    expect(new Set(matureCells)).toEqual(new Set(tier))
  })
})

describe("the required check name is an aggregator", () => {
  // `UI regression (browser matrix)` is the branch-protection context. A bare
  // matrix job reports `... (1)`, `... (2)` and so on, which would leave the
  // required context unsatisfied forever. The exact name therefore lives on a
  // job that always reaches a conclusion. Renaming or removing it silently
  // unprotects the merge, so every part of that shape is pinned here.
  const jobs = jobsOf(ci)
  const summary = jobs.get("ui-regression-summary") ?? ""

  test("carries the branch-protection context on an always() job", () => {
    expect(summary).toContain("name: UI regression (browser matrix)")
    expect(summary).toMatch(
      /^\s+needs: \[ui-regression, ui-regression-mature\]$/m,
    )
    expect(summary).toMatch(/^\s+if: always\(\)$/m)
  })

  test("is the only job that depends on another job", () => {
    const withNeeds = [...jobs.entries()]
      .filter(([, job]) => /^\s+needs:/m.test(job))
      .map(([name]) => name)
    expect(withNeeds).toEqual(["ui-regression-summary"])
  })

  test("fails when a shard is neither successful nor skipped", () => {
    // Both browser jobs are read, because on a push or the nightly schedule the
    // pull-request job is skipped by its `if` - a check that only read that
    // result would pass while a mature shard was red. `skipped` is a pass only
    // for the job that does not belong to the event; cancelled and failed are
    // not passes.
    //
    // These pin the evaluation, not the declaration: an env var that is declared
    // but never read, a failure arm that sets `status=0`, or a final `exit 0`
    // all keep `toContain("needs.ui-regression.result")` and `exit` true while
    // turning the required check green on a red shard. Each assertion below
    // fails against that regression.
    const step = stepsOf(summary)[0] ?? ""
    expect(step).toContain("needs.ui-regression.result")
    expect(step).toContain("needs.ui-regression-mature.result")
    expect(step).toContain(
      'for pair in "pr:$PULL_REQUEST_RESULT" "mature:$MATURE_RESULT"',
    )
    expect(step).toMatch(/^\s+success\|skipped\)$/m)
    expect(step).not.toMatch(/success\|skipped\|/)
    expect(step).toMatch(/^\s+status=1$/m)
    expect(step).toContain('exit "$status"')
    expect(step).not.toMatch(/exit 0(?!"?\$)/)
  })

  test("cannot be softened with continue-on-error", () => {
    // The failure this check exists to catch is a green required context on a
    // red shard; `continue-on-error` (here or on a browser job) is the shortest
    // way to produce exactly that.
    expect(ci).not.toContain("continue-on-error")
  })

  test("never checks out or runs the harness itself", () => {
    // The aggregator is the check's name, not a second copy of the work.
    expect(summary).not.toContain("actions/checkout")
    expect(summary).not.toContain("bun run test:ui")
  })

  test("the matrix job does not claim the required name", () => {
    const ui = jobs.get("ui-regression") ?? ""
    expect(ui).not.toContain("name: UI regression (browser matrix)")
  })
})

describe("the skip rule is docs-only and job-local", () => {
  // FR-4: the saving belongs inside each job, and "nothing relevant" means a
  // diff of `conductor/**`, `docs/**` and top-level `*.md` only. A workflow,
  // script or source change must still run the matrix - an allow-list of
  // `apps/` would quietly stop testing the harness and the workflow itself.
  const DOCS_ONLY = "grep -v -e '^conductor/' -e '^docs/' -e '^[^/]*\\.md$'"
  const jobs = jobsOf(ci)
  const ui = jobs.get("ui-regression") ?? ""
  const mature = jobs.get("ui-regression-mature") ?? ""

  function scopeOf(job: string): string {
    return stepsOf(job).find((step) => step.startsWith("id: scope")) ?? ""
  }

  test("skips only paths under conductor, docs, or a top-level markdown file", () => {
    const scope = scopeOf(ui)
    expect(scope).toContain(DOCS_ONLY)
    // One grep, and it is the deny-list: an extra allow-list or a `grep -q`
    // shortcut would change what may skip.
    const greps = scope.split("\n").filter((line) => line.includes("grep"))
    expect(greps.length).toBe(1)
    expect(scope).not.toContain("grep -q")
  })

  test("keeps Verify's own gate running for a documentation change", () => {
    // FR-4: `Verify` still runs on every pull request. It is cheap, it is the
    // context every pull request is judged on, and a docs change can still
    // break a docs test or the build. Its predicate is therefore narrower than
    // the browser jobs' and is pinned, so widening it later cannot pass unseen.
    const verify = jobs.get("verify") ?? ""
    const scope = scopeOf(verify)
    // The comments in this step quote `grep -q` to explain why it is banned, so
    // the assertions look at the script lines only.
    const code = scope
      .split("\n")
      .filter((line) => !line.trim().startsWith("#"))
      .join("\n")
    expect(code).toContain("grep -v '^conductor/'")
    expect(code).not.toContain("docs/")
    expect(code).not.toContain("grep -q")
    expect(
      code.split("\n").filter((line) => line.includes("grep")).length,
    ).toBe(1)
  })

  test("the pull-request job diffs from the pull request base", () => {
    const scope = scopeOf(ui)
    expect(scope).toContain('base="${{ github.event.pull_request.base.sha }}"')
    expect(scope).not.toContain("github.event.before")
  })

  test("the mature job diffs from the push's before commit", () => {
    const scope = scopeOf(mature)
    expect(scope).toContain('base="${{ github.event.before }}"')
    expect(scope).not.toContain("github.event.pull_request.base.sha")
    // A schedule or a new branch has no usable `before`; that must run
    // everything, never skip. All zeros is how GitHub spells "no parent".
    expect(scope).toContain("0000000000000000000000000000000000000000")
  })

  test("an empty or failed diff still runs everything", () => {
    for (const [name, job] of [
      ["ui-regression", ui],
      ["ui-regression-mature", mature],
    ] as const) {
      const scope = scopeOf(job)
      expect(scope, name).toContain('echo "code=true"')
      expect(scope, name).toContain('echo "code=false"')
    }
  })
})

describe("each shard uploads its own failure evidence", () => {
  // AC-5/FR-5: a 4-way split must not collide on one artifact name, and only
  // the failing shard's evidence is uploaded.
  const jobs = jobsOf(ci)
  const ui = jobs.get("ui-regression") ?? ""
  const mature = jobs.get("ui-regression-mature") ?? ""

  function uploadOf(job: string): string {
    return (
      stepsOf(job).find((step) =>
        step.includes("actions/upload-artifact@v4"),
      ) ?? ""
    )
  }

  test("the pull-request shard names the artifact per scenario", () => {
    const upload = uploadOf(ui)
    expect(upload).toMatch(
      /^\s+name: ui-regression-failure-\$\{\{ matrix\.scenario \}\}$/m,
    )
    expect(upload).toContain(
      "if: failure() && steps.scope.outputs.code == 'true'",
    )
    expect(upload).toContain(
      ".conductor/evidence/20261130-responsive-ui-regression",
    )
    expect(upload).toContain("retention-days: 7")
  })

  test("the mature shard names the artifact per viewport", () => {
    const upload = uploadOf(mature)
    expect(upload).toMatch(
      /^\s+name: ui-regression-mature-failure-\$\{\{ matrix\.viewport \}\}$/m,
    )
    expect(upload).toContain(
      "if: failure() && steps.scope.outputs.code == 'true'",
    )
    expect(upload).toContain(
      ".conductor/evidence/20261130-responsive-ui-regression",
    )
    expect(upload).toContain("retention-days: 7")
  })
})

describe("the browser jobs keep the shared pins", () => {
  // NFR-4: no new dependencies, and both jobs must keep the pins the harness
  // and the browser install depend on.
  const browserJobs = ["ui-regression", "ui-regression-mature"] as const

  function stepsFor(name: (typeof browserJobs)[number]): WorkflowStep[] {
    return ciYaml.jobs?.[name]?.steps ?? []
  }

  test("both jobs pin Bun 1.4.4 and install the frozen lockfile", () => {
    for (const name of browserJobs) {
      const steps = stepsFor(name)
      const setup = steps.find((step) => step.uses === "oven-sh/setup-bun@v2")
      expect(setup?.with?.["bun-version"], name).toBe("1.4.4")
      expect(
        steps.filter(
          (step) => step.run?.trim() === "bun install --frozen-lockfile",
        ),
        name,
      ).toHaveLength(1)
    }
  })

  test("both jobs install Chromium through the repo Playwright package", () => {
    // FR-8: the repo already pins `playwright`; installing a global
    // `@playwright/cli` bypassed that pin and re-downloaded the browser on every
    // shard without a cache.
    for (const name of browserJobs) {
      const steps = stepsFor(name)
      const install = steps.filter((step) =>
        step.run?.includes("playwright install"),
      )
      expect(install, name).toHaveLength(1)
      expect(install[0]?.run?.trim(), name).toBe(
        "bunx playwright install --with-deps chromium",
      )
      expect(install[0]?.if, name).toBe("steps.scope.outputs.code == 'true'")
      for (const step of steps) {
        expect(step.run ?? "", name).not.toMatch(
          /bun install --global|@playwright\/cli|playwright-cli/,
        )
      }
    }
  })

  test("both jobs cache Chromium binaries keyed to the lockfile", () => {
    for (const name of browserJobs) {
      const steps = stepsFor(name)
      const cache = steps.findIndex(
        (step) =>
          step.uses === "actions/cache@v4" &&
          step.with?.path === "~/.cache/ms-playwright",
      )
      const install = steps.findIndex((step) =>
        step.run?.includes("playwright install"),
      )
      const frozen = steps.findIndex(
        (step) => step.run?.trim() === "bun install --frozen-lockfile",
      )
      expect(cache, name).toBeGreaterThan(-1)
      expect(frozen, name).toBeGreaterThan(-1)
      expect(install, name).toBeGreaterThan(frozen)
      expect(cache, name).toBeLessThan(install)
      const step = steps[cache]
      expect(step?.if, name).toBe("steps.scope.outputs.code == 'true'")
      // A Playwright version bump lands in bun.lock; hashing it invalidates the
      // browser cache instead of restoring a stale binary set.
      expect(step?.with?.key, name).toBe(
        "${{ runner.os }}-playwright-${{ hashFiles('bun.lock') }}",
      )
      expect(String(step?.with?.["restore-keys"] ?? ""), name).toContain(
        "${{ runner.os }}-playwright-",
      )
    }
  })

  test("never reaches for an admin merge or an auto-merge", () => {
    // The branch-protection bypass this project forbids, pinned as absent.
    expect(ci).not.toContain("--admin")
    expect(ci).not.toContain("--auto")
  })
})

describe("the browser matrix contract survives the local Playwright move", () => {
  // FR-8 / AC-9 / NFR-4: shard counts, tiers, artifact names, scope skips, and
  // the required aggregator name are the check contract and must not drift.
  const PR_SHARDS = [
    "starter-ranch",
    "ranch-accordion",
    "modal-focus",
    "spar-arena",
  ]
  const MATURE_VIEWPORTS = ["desktop", "phone-portrait", "phone-landscape"]
  const ui = ciYaml.jobs?.["ui-regression"]
  const mature = ciYaml.jobs?.["ui-regression-mature"]
  const summary = ciYaml.jobs?.["ui-regression-summary"]

  test("keeps four PR scenario shards and three mature viewport shards", () => {
    expect(ui?.strategy?.matrix?.scenario).toEqual(PR_SHARDS)
    expect(mature?.strategy?.matrix?.viewport).toEqual(MATURE_VIEWPORTS)
  })

  test("keeps the job and tier wiring", () => {
    expect(ui?.name).toBe("UI regression (${{ matrix.scenario }})")
    expect(mature?.name).toBe("UI regression mature (${{ matrix.viewport }})")
    expect(ui?.if).toBe(
      "github.event_name == 'pull_request' || github.event_name == 'workflow_dispatch'",
    )
    expect(mature?.if).toBe("github.event_name != 'pull_request'")
    const uiRuns = (ui?.steps ?? []).filter((step) =>
      step.run?.includes("test:ui:"),
    )
    expect(uiRuns).toHaveLength(1)
    expect(uiRuns[0]?.run?.trim()).toBe("bun run test:ui:pr")
    expect(uiRuns[0]?.env).toEqual({ UI_SCENARIO: "${{ matrix.scenario }}" })
    const matureRuns = (mature?.steps ?? []).filter((step) =>
      step.run?.includes("test:ui:"),
    )
    expect(matureRuns).toHaveLength(1)
    expect(matureRuns[0]?.run?.trim()).toBe("bun run test:ui:mature")
    expect(matureRuns[0]?.env).toEqual({
      UI_VIEWPORT: "${{ matrix.viewport }}",
    })
  })

  test("keeps per-shard failure artifacts and their scope gates", () => {
    const uiUpload = (ui?.steps ?? []).find(
      (step) => step.uses === "actions/upload-artifact@v4",
    )
    expect(uiUpload?.with?.name).toBe(
      "ui-regression-failure-${{ matrix.scenario }}",
    )
    expect(uiUpload?.if).toBe("failure() && steps.scope.outputs.code == 'true'")
    const matureUpload = (mature?.steps ?? []).find(
      (step) => step.uses === "actions/upload-artifact@v4",
    )
    expect(matureUpload?.with?.name).toBe(
      "ui-regression-mature-failure-${{ matrix.viewport }}",
    )
    expect(matureUpload?.if).toBe(
      "failure() && steps.scope.outputs.code == 'true'",
    )
  })

  test("keeps the required aggregator name and both-result semantics", () => {
    expect(summary?.name).toBe("UI regression (browser matrix)")
    expect(summary?.needs).toEqual(["ui-regression", "ui-regression-mature"])
    expect(summary?.if).toBe("always()")
  })
})

describe("the Verify job keeps its shape", () => {
  // FR-16/AC-10: the existing required check is untouched by the new job.
  const verify = jobsOf(ci).get("verify") ?? ""
  const steps = stepsOf(verify)

  test("runs the gate exactly once", () => {
    const gates = steps.filter((step) => /^\s+run: bun run verify$/m.test(step))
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

describe("the production workflows use explicit input allow-lists", () => {
  // FR-9 / AC-10 / NFR-5: Deploy and Server image must react to real inputs
  // instead of hand-maintained ignore patterns that let a new input slip past.
  // Parse the real YAML so a malformed trigger is caught, not string-matched.
  const DEPLOY_PATHS = [
    ".github/workflows/deploy.yml",
    "apps/client/**",
    "packages/sim/**",
    "packages/voxel/**",
    "scripts/smoke/**",
    "scripts/browser/**",
    "package.json",
    "bun.lock",
    "tsconfig.base.json",
    "tsconfig.json",
    "biome.json",
    "wrangler.jsonc",
  ]
  const SERVER_IMAGE_PATHS = [
    ".github/workflows/server-image.yml",
    "apps/server/Dockerfile",
    "apps/server/Dockerfile.dockerignore",
    "apps/server/src/**",
    "apps/server/migrations/**",
    "scripts/backup/db.ts",
    "apps/server/package.json",
    "apps/client/package.json",
    "packages/sim/package.json",
    "packages/sim/src/**",
    "packages/voxel/package.json",
    "package.json",
    "bun.lock",
  ]
  const serverImageSource = readFileSync(
    join(import.meta.dir, "../../.github/workflows/server-image.yml"),
    "utf8",
  )
  const parsed = {
    "deploy.yml": parseWorkflow(workflow),
    "server-image.yml": parseWorkflow(serverImageSource),
  } as const

  function pushOf(flow: ParsedWorkflow): Record<string, unknown> {
    const push = flow.on?.push
    return push && typeof push === "object" && !Array.isArray(push)
      ? (push as Record<string, unknown>)
      : {}
  }

  test.each([
    ["deploy.yml", DEPLOY_PATHS],
    ["server-image.yml", SERVER_IMAGE_PATHS],
  ] as const)(
    "%s pushes on exactly the allow-listed inputs",
    (name, expected) => {
      const flow = parsed[name]
      const push = pushOf(flow)
      expect(Object.keys(flow.on ?? {})).toEqual(["push", "workflow_dispatch"])
      expect(push.branches).toEqual(["main"])
      expect(push.paths).toEqual(expected)
      expect(push["paths-ignore"]).toBeUndefined()
      const source = name === "deploy.yml" ? workflow : serverImageSource
      expect(source).not.toMatch(/^\s*paths-ignore:/m)
    },
  )

  test.each(["deploy.yml", "server-image.yml"] as const)(
    "%s keeps manual workflow_dispatch",
    (name) => {
      // Path filters do not apply to workflow_dispatch, so a push the allow-list
      // skipped can still be deployed or published on demand.
      const flow = parsed[name]
      expect(flow.on).toHaveProperty("workflow_dispatch")
    },
  )

  test("the two allow-lists are independent and exclude each other's work", () => {
    const deployPaths = pushOf(parsed["deploy.yml"]).paths as string[]
    const imagePaths = pushOf(parsed["server-image.yml"]).paths as string[]
    expect(deployPaths).not.toEqual(imagePaths)
    expect(deployPaths).not.toContain(".github/workflows/server-image.yml")
    expect(imagePaths).not.toContain(".github/workflows/deploy.yml")
    expect(deployPaths.some((path) => path.startsWith("apps/server/"))).toBe(
      false,
    )
    expect(imagePaths.some((path) => path.startsWith("apps/server/"))).toBe(
      true,
    )
    expect(deployPaths.some((path) => path.startsWith("apps/client/"))).toBe(
      true,
    )
    expect(
      imagePaths.some(
        (path) =>
          path.startsWith("apps/client/") &&
          path !== "apps/client/package.json",
      ),
    ).toBe(false)
    expect(imagePaths).not.toContain("scripts/smoke/**")
    expect(imagePaths).not.toContain("wrangler.jsonc")
  })

  test.each([
    ["deploy.yml", "deploy"],
    ["server-image.yml", "image"],
  ] as const)("%s runs bun run verify exactly once", (name, jobId) => {
    const runs = (parsed[name].jobs?.[jobId]?.steps ?? [])
      .map((step) => step.run?.trim())
      .filter(Boolean)
    expect(runs.filter((run) => run === "bun run verify")).toHaveLength(1)
  })
})

describe("nightly keeps determinism, an explicit typecheck, and full fuzz", () => {
  // FR-9 / AC-10: fuzz no longer carries the typecheck flag, so nightly must run
  // `bun run check` explicitly alongside the determinism gate and full sweep.
  const job = nightlyYaml.jobs?.determinism
  const runs = (job?.steps ?? [])
    .map((step) => step.run?.trim())
    .filter((run): run is string => Boolean(run))

  test("runs the three independent gates once each in order", () => {
    expect(runs).toEqual([
      "bun install --frozen-lockfile",
      "bun run check",
      "bun run gate:determinism",
      "bun run test:fuzz",
    ])
  })

  test("keeps only schedule and workflow_dispatch triggers", () => {
    expect(Object.keys(nightlyYaml.on ?? {})).toEqual([
      "schedule",
      "workflow_dispatch",
    ])
  })

  test("test:fuzz is the full-sweep script, not the PR fuzz slice", () => {
    const pkg = JSON.parse(
      readFileSync(join(import.meta.dir, "../../package.json"), "utf8"),
    ) as { scripts?: Record<string, string> }
    const fuzz = pkg.scripts?.["test:fuzz"] ?? ""
    expect(fuzz).toContain("APEX_FUZZ_SWEEP=full")
    expect(fuzz).toContain("packages/voxel/src/fuzz")
    expect(runs).not.toContain("bun run verify")
  })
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

describe("the production build gates Live PvP through a repository variable", () => {
  // FR-1/FR-2/AC-1/AC-2 (20261227-live-pvp-production-launch): production Live
  // PvP is opt-in through the optional public repository variable
  // APEX_ENABLE_LIVE_PVP. Only the main-only production build maps it, only
  // through `env:`, and never as a hardcoded truthy literal. Preview builds
  // and every other step stay silent about the flag. Parsing the YAML keeps
  // comments out of the assertions, so the explanatory comment above the build
  // step can name the variable without tripping the contract.
  // Escaped dollar so this is a template literal to Biome but emits the
  // literal GitHub Actions expression `${{ vars.<name> }}`.
  const varsExpr = (name: string) => `\${{ vars.${name} }}`
  const deploySteps = parseWorkflow(workflow).jobs?.deploy?.steps ?? []
  const production = deploySteps.find(
    (step) => step.name === "Build (production)",
  )
  const preview = deploySteps.find((step) => step.name === "Build (preview)")

  test("production maps vars.APEX_ENABLE_LIVE_PVP to VITE_ENABLE_LIVE_PVP via env:", () => {
    expect(production).toBeDefined()
    expect(production?.env).toEqual({
      VITE_API_ORIGIN: varsExpr("APEX_API_ORIGIN"),
      VITE_ENABLE_LIVE_PVP: varsExpr("APEX_ENABLE_LIVE_PVP"),
    })
  })

  test("the production step carries the flag only on main", () => {
    expect(production?.if).toBe("github.ref_name == 'main'")
    expect(production?.run?.trim()).toBe("bun run build")
  })

  test("preview and every other step never mention the flag", () => {
    expect(preview).toBeDefined()
    expect(preview?.if).toBe("github.ref_name != 'main'")
    expect(preview?.env).toBeUndefined()
    const others = deploySteps.filter(
      (step) => step.name !== "Build (production)",
    )
    expect(others.length).toBe(deploySteps.length - 1)
    for (const step of others) {
      expect(JSON.stringify(step)).not.toContain("VITE_ENABLE_LIVE_PVP")
      expect(step.run ?? "").not.toContain("VITE_ENABLE_LIVE_PVP")
    }
  })

  test("the flag appears once in the parsed workflow, as the vars expression", () => {
    const serialized = JSON.stringify(parseWorkflow(workflow))
    expect(serialized.match(/VITE_ENABLE_LIVE_PVP/g)).toHaveLength(1)
    expect(serialized).toContain(
      JSON.stringify("VITE_ENABLE_LIVE_PVP") +
        ":" +
        JSON.stringify(varsExpr("APEX_ENABLE_LIVE_PVP")),
    )
    const expressions =
      workflow.match(/\$\{\{\s*vars\.APEX_ENABLE_LIVE_PVP\s*\}\}/g) ?? []
    expect(expressions).toHaveLength(1)
  })

  test("no hardcoded truthy flag literal exists", () => {
    // A literal `1`/`true`/`yes` (or any unquoted truthy token) would ship
    // Live enabled without the owner setting the repository variable.
    expect(workflow).not.toMatch(
      /VITE_ENABLE_LIVE_PVP["']?\s*[:=]\s*["']?(?:1|true|yes)\b/i,
    )
  })

  test("the flag is never referenced inside a `run:` body", () => {
    for (const body of runBodies(workflow)) {
      expect(body).not.toContain("VITE_ENABLE_LIVE_PVP")
    }
  })
})
