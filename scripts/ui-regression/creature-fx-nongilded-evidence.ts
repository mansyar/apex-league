/// <reference lib="dom" />
/**
 * Interim Phase 2 non-gilded creature-FX evidence capture.
 *
 * Reuses the gilded probe's cell capture/report contract with the deterministic
 * non-gilded growth-ready fixture so Phase 2 can compare gilded shimmer cells
 * against a creature that stays on the original Lambert program.
 *
 *   bun scripts/ui-regression/creature-fx-nongilded-evidence.ts [--out <dir>]
 */

import { existsSync, mkdirSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"
import { toRepoRelativePath } from "./atmosphere-evidence"
import { launchChromium } from "./browser"
import {
  buildCreatureFxEvidenceReport,
  CREATURE_FX_VIEWPORTS,
  type CreatureFxCellReport,
  captureCreatureFxCell,
  creatureFxProbeFailures,
  parseCreatureFxOutDir,
} from "./creature-fx-evidence"
import {
  creatureFxNonGildedFixtureSummary,
  creatureFxReducedMotionSeedPayload,
  generateCreatureFxNonGildedFixtureRaw,
} from "./creature-fx-fixture"
import { startBuildServer } from "./server"

const REPO_ROOT = resolve(import.meta.dir, "../..")
const DIST_INDEX = resolve(REPO_ROOT, "apps/client/dist/index.html")
const DEFAULT_OUT_DIR = resolve(
  REPO_ROOT,
  ".conductor/evidence/20261222-glsl-evolution-shimmer/phase-2/non-gilded",
)

async function main(): Promise<void> {
  if (!existsSync(DIST_INDEX)) {
    throw new Error(
      `no production build at ${DIST_INDEX}; run: bun run --filter @apex/client build`,
    )
  }
  const outDir = parseCreatureFxOutDir(Bun.argv, DEFAULT_OUT_DIR)
  mkdirSync(outDir, { recursive: true })
  const rawFixture = generateCreatureFxNonGildedFixtureRaw()
  const summary = creatureFxNonGildedFixtureSummary(rawFixture)
  const reducedFixture = creatureFxReducedMotionSeedPayload(rawFixture, "plain")
  const server = startBuildServer()
  const browser = await launchChromium()
  try {
    const cells: CreatureFxCellReport[] = []
    for (const spec of CREATURE_FX_VIEWPORTS) {
      const payload = spec.reducedMotion ? reducedFixture : rawFixture
      const cell = await captureCreatureFxCell(
        browser,
        server.url,
        spec,
        outDir,
        payload,
      )
      cells.push(cell)
      console.log(
        `captured ${spec.name}: ${cell.beats.length} beats, ` +
          `${cell.console.errors} console errors, ` +
          `${cell.failedRequests.count} failed requests`,
      )
    }
    const report = buildCreatureFxEvidenceReport(cells, summary, {
      capturedAt: new Date().toISOString(),
      approach:
        "deterministic non-gilded growth-ready save over the in-process build server; " +
        "non-gilded ranch idle, real advance-day growth evolution, and spar arena idle " +
        "at fixed viewports with WebGL, rAF frame, console, and failed-request evidence",
    })
    const jsonPath = resolve(outDir, "creature-fx-evidence.json")
    writeFileSync(jsonPath, `${JSON.stringify(report, null, 2)}\n`)
    const failures = creatureFxProbeFailures(report)
    if (failures.length > 0) {
      throw new Error(`creature-fx evidence failed: ${failures.join("; ")}`)
    }
    console.log(
      `wrote ${toRepoRelativePath(jsonPath, REPO_ROOT)} ` +
        `(${summary.speciesId}, ${summary.stage} -> ${summary.nextStage}, ` +
        `${summary.rarity.join("+") || "no rarity"})`,
    )
  } finally {
    await browser.close()
    await server.stop()
  }
}

if (import.meta.main) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error))
    process.exit(1)
  })
}
