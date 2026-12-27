/**
 * The server image pipeline's contract (FR-4, FR-6, FR-9, FR-10, NFR-1, NFR-2,
 * NFR-3, NFR-5, NFR-7, AC-4, AC-9, AC-10).
 *
 * `server-image.yml` publishes a container and notifies Coolify to deploy it,
 * both out of sight of this repository. That makes the workflow's order, its
 * main-only gate, and its secret hygiene load-bearing in a way a human reviewer
 * cannot re-check from the running system: a gate moved below the push ships an
 * unverified image, a deploy step without the main condition hits production
 * from a manual branch dispatch, and a token inlined into a `run:` body is
 * printed the first time someone turns on `set -x`.
 *
 * Like `workflow.test.ts` beside it, step bodies are read as text — no YAML
 * parser dependency is added — while step order, conditions, env, and
 * trigger/allow-list contracts parse the real YAML through `Bun.YAML`. Every
 * assertion is paired with the positive fact it depends on so a deleted
 * workflow or step cannot make the suite pass vacuously.
 */
import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"

const WORKFLOWS = join(import.meta.dir, "../../.github/workflows")

function read(name: string): string {
  return readFileSync(join(WORKFLOWS, name), "utf8")
}

type WorkflowStep = {
  name?: string
  if?: string
  env?: Record<string, string>
  run?: string
}

type TriggerWorkflow = {
  on?: {
    push?: {
      branches?: string[]
      paths?: string[]
      "paths-ignore"?: string[]
    }
    workflow_dispatch?: unknown
  }
  concurrency?: {
    group?: string
    "cancel-in-progress"?: boolean
  }
  jobs?: {
    image?: {
      steps?: WorkflowStep[]
    }
  }
}

function parseWorkflow(name: string): TriggerWorkflow {
  return Bun.YAML.parse(read(name)) as TriggerWorkflow
}

const workflow = read("server-image.yml")
const parsedWorkflow = parseWorkflow("server-image.yml")
const dockerfile = readFileSync(
  join(import.meta.dir, "../../apps/server/Dockerfile"),
  "utf8",
)
const dockerignore = readFileSync(
  join(import.meta.dir, "../../apps/server/Dockerfile.dockerignore"),
  "utf8",
)

/** `bun.lock` is JSONC (trailing commas); strict JSON.parse needs them gone. */
function parseLockfile(text: string) {
  return JSON.parse(text.replace(/,(\s*[}\]])/g, "$1"))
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

describe("the published image is gated", () => {
  test("verification runs before the build and before either push", () => {
    // AC-10 with FR-10's "runs" clause: Coolify pulls a tag and trusts it. A
    // push above the gate publishes an image the pull-request gate would have
    // rejected, and nothing downstream can tell.
    const verify = workflow.indexOf("run: bun run verify")
    const build = workflow.indexOf("docker build")
    const push = workflow.indexOf("docker push")
    expect(verify).toBeGreaterThan(-1)
    expect(build).toBeGreaterThan(-1)
    expect(push).toBeGreaterThan(-1)
    expect(verify).toBeLessThan(build)
    expect(build).toBeLessThan(push)
  })

  test("the install is frozen, so the image is the tested tree", () => {
    expect(workflow).toContain("bun install --frozen-lockfile")
    // The Dockerfile installs from the root as well: the lockfile lives there
    // and the server's dependencies are hoisted into its own `node_modules`.
    expect(dockerfile).toContain("bun install --frozen-lockfile")
    expect(dockerfile).toContain("COPY package.json bun.lock ./")
  })

  test("the image is tagged with the commit SHA", () => {
    // A moving tag would make "which code is deployed?" unanswerable, and a
    // rollback impossible. `latest` rides along for humans, never for deploys.
    // Matched as a regex: the `${{ }}` braces are literal workflow text, not a
    // template placeholder.
    expect(workflow).toContain("apex-league-server")
    expect(workflow).toContain("ghcr.io/")
    expect(workflow).toMatch(/--tag "\$IMAGE:\$\{\{ github\.sha \}\}"/)
    expect(workflow).toMatch(/docker push "\$IMAGE:\$\{\{ github\.sha \}\}"/)
  })
})

describe("the token stays out of the log", () => {
  test("no `run:` body interpolates a secret", () => {
    // NFR-3: a value that reaches the shell through `env:` is not in the
    // generated script, so `set -x` or an `echo` of the command cannot print
    // it. The positive assertions keep this from passing if the login stops
    // being wired at all.
    for (const body of runBodies(workflow)) {
      expect(body).not.toMatch(/\$\{\{\s*secrets\./)
    }
    for (const step of parsedWorkflow.jobs?.image?.steps ?? []) {
      expect(step.run ?? "").not.toMatch(/\$\{\{\s*secrets\./)
    }
    expect(workflow).toMatch(/\$\{\{\s*secrets\.GITHUB_TOKEN\s*\}\}/)
    expect(workflow).toContain("--password-stdin")
    expect(workflow).toContain("GHCR_TOKEN")
  })

  test("the workflow token may write packages", () => {
    // Without `packages: write` the push is rejected, and the failure looks
    // like a registry outage rather than a permissions mistake.
    expect(workflow).toMatch(/permissions:\s*\n\s*contents:\s*read/)
    expect(workflow).toMatch(/\n\s*packages:\s*write/)
  })
})

describe("the runtime is the one the gate was written for", () => {
  test("every workflow, this one included, pins the same Bun", () => {
    // `bun check` needs 1.4.3+ and the other three workflows pin 1.4.4. A new
    // workflow on a different version would gate an image with a runtime that
    // never type-checked anything.
    const names = ["ci.yml", "deploy.yml", "nightly.yml", "server-image.yml"]
    const pins = names.map(
      (name) => /bun-version:\s*([\d.]+)/.exec(read(name))?.[1] ?? null,
    )
    expect(pins).not.toContain(null)
    expect(new Set(pins).size).toBe(1)
  })

  test("the image is built on that same Bun, not on `latest`", () => {
    // The gate and the container must agree: a floating base image means the
    // published image was never the thing the tests ran on.
    const pinned = /bun-version:\s*([\d.]+)/.exec(workflow)?.[1] ?? null
    expect(pinned).not.toBeNull()
    const froms = dockerfile.match(/^FROM\s+\S+/gm) ?? []
    expect(froms.length).toBeGreaterThan(0)
    for (const from of froms) {
      expect(from).toBe(`FROM oven/bun:${pinned}`)
    }
    expect(dockerfile).not.toMatch(/^FROM\s+\S+:latest/m)
  })
})

describe("the container is safe to run as a service", () => {
  test("it drops to the unprivileged user", () => {
    // NFR-7. The base image's `bun` user is uid 1000; `root` would leave a
    // compromised request handler owning the volume.
    expect(dockerfile).toContain("USER bun")
    expect(dockerfile).not.toMatch(/^USER root/m)
  })

  test("it reads the database path from the environment", () => {
    // FR-10. A hardcoded path would put the database inside the image, where
    // the next deploy discards it.
    expect(dockerfile).toMatch(/ENV DATABASE_PATH=/)
    expect(dockerfile).toContain("ENV PORT=")
  })

  test("the data directory is owned by the runtime user", () => {
    // The trap this track exists to close: a named volume is seeded from the
    // image's directory, so the `chown` is what makes `openDatabase` able to
    // create the file. Without it the container dies at boot - correctly, and
    // only on the first real deploy.
    expect(dockerfile).toContain("chown bun:bun /data")
    expect(dockerfile.indexOf("chown bun:bun /data")).toBeLessThan(
      dockerfile.indexOf("USER bun"),
    )
  })
})

describe("the server image resolves its workspace imports", () => {
  // FR-6 / AC-9: the live routes import `@apex/sim`, which only resolves in the
  // container when the manifest declares it, the lockfile matches, and the
  // runtime stage carries the source. Without all three the image dies at boot
  // with `Cannot find module '@apex/sim'` - the exact production failure.
  const serverManifest = JSON.parse(
    readFileSync(
      join(import.meta.dir, "../../apps/server/package.json"),
      "utf8",
    ),
  )
  const lockfile = parseLockfile(
    readFileSync(join(import.meta.dir, "../../bun.lock"), "utf8"),
  )

  test("the server manifest declares the sim workspace dependency", () => {
    expect(serverManifest.dependencies["@apex/sim"]).toBe("workspace:*")
  })

  test("the lockfile records the sim dependency for the server workspace", () => {
    expect(lockfile.workspaces["apps/server"].dependencies["@apex/sim"]).toBe(
      "workspace:*",
    )
  })

  test("the runtime stage carries the sim source into the image", () => {
    expect(dockerfile).toContain(
      "COPY packages/sim/package.json ./packages/sim/package.json",
    )
    expect(dockerfile).toContain("COPY packages/sim/src ./packages/sim/src")
    // The Dockerfile's sidecar ignore file would otherwise drop the source
    // from the build context before the COPY could ever see it.
    expect(dockerignore).toContain("!packages/sim/src")
    expect(dockerignore).toContain("!packages/sim/src/**")
  })
})

describe("the server image reacts only to its real build inputs", () => {
  // FR-9 / AC-10 / NFR-5: the allow-list mirrors what the Dockerfile copies and
  // compiles. A new input that is not listed skips the image silently, so pin
  // the exact list and reject `paths-ignore`.
  const EXPECTED_PATHS = [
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

  test("parses with the exact push paths and no paths-ignore", () => {
    const on = parsedWorkflow.on ?? {}
    expect(Object.keys(on)).toEqual(["push", "workflow_dispatch"])
    expect(on.push?.branches).toEqual(["main"])
    expect(on.push?.paths).toEqual(EXPECTED_PATHS)
    expect(on.push?.["paths-ignore"]).toBeUndefined()
    expect(workflow).not.toMatch(/^\s*paths-ignore:/m)
  })

  test("keeps manual workflow_dispatch", () => {
    expect(parsedWorkflow.on).toHaveProperty("workflow_dispatch")
  })

  test("stays independent of the deploy workflow's trigger", () => {
    const deploy = parseWorkflow("deploy.yml")
    expect(parsedWorkflow.on?.push?.paths).not.toEqual(deploy.on?.push?.paths)
    expect(parsedWorkflow.on?.push?.paths).not.toContain(
      ".github/workflows/deploy.yml",
    )
    expect(parsedWorkflow.on?.push?.paths).not.toContain("apps/client/**")
    expect(parsedWorkflow.on?.push?.paths).not.toContain("scripts/smoke/**")
    expect(Object.keys(deploy.on ?? {})).toEqual(["push", "workflow_dispatch"])
  })

  test("runs bun run verify exactly once", () => {
    const runs = (parsedWorkflow.jobs?.image?.steps ?? [])
      .map((step) => step.run?.trim())
      .filter(Boolean)
    expect(runs.filter((run) => run === "bun run verify")).toHaveLength(1)
  })
})

describe("the verified main image notifies Coolify", () => {
  // FR-4 / NFR-2 / NFR-3 / AC-4: the webhook queues a redeployment of whatever
  // SHA tag was just pushed. Ordering it above the gate or the SHA push would
  // deploy an unverified or stale image; omitting the main condition would let
  // a branch dispatch hit production.
  const steps = parsedWorkflow.jobs?.image?.steps ?? []
  const stepNamed = (name: string) => steps.find((step) => step.name === name)
  const ORDER = [
    "Verify",
    "Build the image",
    "Push the SHA tag",
    "Push the latest tag",
    "Notify Coolify",
  ]

  test("the deploy step comes after verify, build, SHA push and latest push", () => {
    const positions = ORDER.map((name) =>
      steps.findIndex((step) => step.name === name),
    )
    expect(positions.every((position) => position >= 0)).toBe(true)
    for (let index = 1; index < positions.length; index++) {
      expect(positions[index] ?? -1).toBeGreaterThan(positions[index - 1] ?? -1)
    }
    expect(stepNamed("Verify")?.run?.trim()).toBe("bun run verify")
    expect(stepNamed("Build the image")?.run).toContain("docker build")
    expect(stepNamed("Push the SHA tag")?.run).toMatch(
      /docker push "\$IMAGE:\$\{\{ github\.sha \}\}"/,
    )
    expect(stepNamed("Push the latest tag")?.run).toContain(
      'docker push "$IMAGE:latest"',
    )
    expect(stepNamed("Notify Coolify")?.run).toContain("curl")
  })

  test("only main queues a live deploy", () => {
    const mainOnly = "github.ref == 'refs/heads/main'"
    expect(stepNamed("Notify Coolify")?.if).toBe(mainOnly)
    expect(stepNamed("Push the latest tag")?.if).toBe(mainOnly)
  })

  test("Coolify secrets reach the shell through env only", () => {
    const deploy = stepNamed("Notify Coolify")
    expect(Object.keys(deploy?.env ?? {}).sort()).toEqual([
      "COOLIFY_DEPLOY_WEBHOOK",
      "COOLIFY_TOKEN",
    ])
    expect(deploy?.env?.COOLIFY_DEPLOY_WEBHOOK).toMatch(
      /\$\{\{\s*secrets\.COOLIFY_DEPLOY_WEBHOOK\s*\}\}/,
    )
    expect(deploy?.env?.COOLIFY_TOKEN).toMatch(
      /\$\{\{\s*secrets\.COOLIFY_TOKEN\s*\}\}/,
    )
    const body = deploy?.run ?? ""
    expect(body).toContain("$COOLIFY_DEPLOY_WEBHOOK")
    expect(body).toContain('-H "Authorization: Bearer $COOLIFY_TOKEN"')
    expect(body).not.toMatch(/\$\{\{\s*secrets\./)
  })

  test("a single bounded curl fails the job on non-2xx or timeout", () => {
    // NFR-1 / NFR-2: --fail-with-body shows the Coolify error without printing
    // the request, --max-time bounds an unreachable host, -w '%{http_code}'
    // catches 3xx redirects that --fail-with-body alone treats as success, and
    // no retries plus cancel-in-progress avoid duplicate deploy queues.
    const body = stepNamed("Notify Coolify")?.run ?? ""
    expect(body).toContain(
      "curl --fail-with-body --silent --show-error --max-time 30 -X POST",
    )
    expect(body).toContain("-o \"$body\" -w '%{http_code}'")
    expect(body).toContain('case "$code" in')
    expect(body).toContain("2[0-9][0-9]) ;;")
    expect(body).toContain("::error::Coolify webhook returned HTTP $code")
    expect(body).toContain('cat "$body"')
    expect(body).toContain("status=$?")
    expect(body).toContain('exit "$status"')
    expect(body).toContain(
      '*) echo "::error::Coolify webhook returned HTTP $code" >&2; cat "$body"; exit 1 ;;',
    )
    expect(body).not.toMatch(/--retry\b/)
    expect(parsedWorkflow.concurrency?.["cancel-in-progress"]).toBe(true)
    expect(parsedWorkflow.concurrency?.group).toMatch(
      /^server-image-\$\{\{\s*github\.ref\s*\}\}$/,
    )
  })

  test("no run body overrides the force=false webhook", () => {
    // NFR-2: the force=false setting lives in the existing webhook secret.
    // Assert the executable invariant rather than matching YAML comments, so
    // a comment reword cannot break the test while a real override goes unseen.
    const deployBody = stepNamed("Notify Coolify")?.run ?? ""
    const bodies = runBodies(workflow)
    expect(bodies.length).toBeGreaterThan(0)
    expect(deployBody).not.toContain("force=true")
    for (const run of bodies) {
      expect(run).not.toContain("force=true")
      expect(run).not.toMatch(/\bCOOLIFY_DEPLOY_WEBHOOK\s*=/)
    }
  })
})
