import { describe, expect, test } from "bun:test"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { crestGlyph, ELEMENT_HUES, elementHue } from "../element"

const UI_DIR = import.meta.dir
const CLIENT_SRC = join(UI_DIR, "..")
const read = (path: string): string => readFileSync(path, "utf8")

const tokensCss = read(join(UI_DIR, "tokens.css"))
// kit.css imports its primitive splits and keeps the chip-state rules
// inline; aggregate them in cascade order so every primitive assertion reads
// the same effective source the browser loads (without re-including tokens
// or fonts, which the palette and remote-request tests audit separately).
const kitCss = [
  "kit.css",
  "kit-foundation.css",
  "kit-controls.css",
  "kit-fields.css",
  "kit-meters.css",
]
  .map((file) => read(join(UI_DIR, file)))
  .join("\n")
const fontsCss = read(join(UI_DIR, "fonts.css"))
const baseCss = read(join(CLIENT_SRC, "base.css"))
const failurePlateTs = read(join(CLIENT_SRC, "failure-plate.ts"))
const indexHtml = read(join(CLIENT_SRC, "..", "index.html"))

/** The Espresso palette from spec FR-1 (authoritative over THEMES.md). */
const ESPRESSO_PALETTE: Record<string, string> = {
  "--espresso-surface": "#18110c",
  "--espresso-deep": "#0c0806",
  "--espresso-soft": "#2b1f15",
  "--espresso-ivory": "#f5ecdf",
  "--espresso-mist": "#cdc0ae",
  "--espresso-muted": "#a59786",
  "--espresso-gold": "#ecc488",
  "--espresso-gold-bright": "#ffdfa6",
  "--espresso-moss": "#a9b58e",
  "--espresso-ember": "#e88a64",
}

function cssFilesUnder(dir: string): string[] {
  const files: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) files.push(...cssFilesUnder(full))
    else if (entry.name.endsWith(".css")) files.push(full)
  }
  return files
}

/** Non-test TS modules under the client source, audit-scanned for aliases. */
function clientModulesUnder(dir: string): string[] {
  const files: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) files.push(...clientModulesUnder(full))
    else if (
      (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) &&
      !entry.name.endsWith(".test.ts")
    ) {
      files.push(full)
    }
  }
  return files
}

function tokenValue(css: string, name: string): string | null {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  const match = new RegExp(`${escaped}\\s*:\\s*([^;]+);`).exec(css)
  return match?.[1]?.trim() ?? null
}

describe("Espresso token layer (FR-1, NFR-6)", () => {
  test("pins every Espresso palette value at its single source", () => {
    const singleSource = read(join(UI_DIR, "tokens.css"))
    for (const [name, hex] of Object.entries(ESPRESSO_PALETTE)) {
      expect(tokenValue(singleSource, name)).toBe(hex)
    }
  })

  test("no other stylesheet redefines an Espresso theme hex", () => {
    const paletteHexes = Object.values(ESPRESSO_PALETTE)
    const others = cssFilesUnder(CLIENT_SRC).filter(
      (file) => !file.endsWith("tokens.css"),
    )
    expect(others.length).toBeGreaterThan(0)
    for (const file of others) {
      const css = read(file).toLowerCase()
      for (const hex of paletteHexes) {
        expect(css).not.toContain(hex)
      }
      expect(css).not.toMatch(/--espresso-[a-z-]+\s*:/)
    }
  })

  test("legacy broadcast-kit aliases are removed and only Espresso tokens remain", () => {
    for (const legacy of [
      "--ink",
      "--ink-dim",
      "--accent",
      "--accent-ink",
      "--accent-bright",
      "--gold",
      "--silver",
      "--legend",
      "--danger",
      "--kit-danger",
      "--kit-panel-bg",
      "--kit-panel-bg-solid",
      "--kit-keyline",
      "--kit-keyline-warm",
      "--kit-blur",
      "--kit-settle",
      "--bar-hunger",
      "--bar-energy",
      "--bar-health",
      "--bar-mood",
      "--bar-bond",
    ]) {
      expect(tokenValue(tokensCss, legacy)).toBeNull()
    }
    for (const element of [
      "fire",
      "water",
      "plant",
      "electric",
      "earth",
      "wind",
    ]) {
      expect(tokensCss).not.toContain(`--el-${element}:`)
    }
    // Condition fills stay single-sourced as Espresso-derived tokens.
    const singleSource = read(join(UI_DIR, "tokens.css"))
    for (const [name, target] of [
      ["--condition-hunger", "var(--espresso-gold)"],
      ["--condition-energy", "var(--espresso-moss)"],
      ["--condition-mood", "var(--espresso-ember)"],
    ] as const) {
      expect(tokenValue(singleSource, name)).toBe(target)
    }
    expect(tokenValue(singleSource, "--condition-health")).toContain(
      "var(--espresso-moss)",
    )
    expect(tokenValue(singleSource, "--condition-bond")).toContain(
      "var(--espresso-ember)",
    )
  })

  test("no stylesheet or client module still consumes a legacy alias", () => {
    const sources = [
      ...cssFilesUnder(CLIENT_SRC).filter(
        (file) => !file.endsWith("tokens.css"),
      ),
      ...clientModulesUnder(CLIENT_SRC),
    ]
    const legacy =
      /var\(--(?:ink|ink-dim|accent|accent-ink|accent-bright|gold|silver|legend|danger|kit-danger|kit-panel-bg|kit-panel-bg-solid|kit-keyline|kit-keyline-warm|kit-blur|kit-settle|bar-(?:hunger|energy|health|mood|bond)|el-(?:fire|water|plant|electric|earth|wind))\b/
    expect(sources.length).toBeGreaterThan(0)
    for (const file of sources) {
      expect(read(file)).not.toMatch(legacy)
    }
    for (const legacyClass of [
      "el-border-",
      "is-chamfer-",
      "is-slant",
      "is-notch",
      "is-shard",
      "kit-plate.is-chamfer",
    ]) {
      expect(kitCss).not.toContain(legacyClass)
    }
    expect(kitCss).not.toContain("skewX(")
  })

  test("superseded broadcast-kit ranch and overlay selectors are gone", () => {
    const ranchCss = [
      "ranch-topbar.css",
      "ranch-overlays.css",
      "ranch.css",
      "ranch-responsive.css",
    ]
      .map((file) => read(join(CLIENT_SRC, file)))
      .join("\n")
    for (const dead of [
      ".hud-stack",
      ".hud-ranch",
      ".creature-plate",
      ".command-dock",
      ".dock-head",
      ".score-bug",
      ".hud-lineage",
      ".creature-detail-box",
      ".handbook-box",
      ".stable-box",
      ".gift-box",
      ".settings-box",
    ]) {
      expect(ranchCss).not.toContain(dead)
    }
  })
})

describe("Locally bundled Gloock + Karla typography (FR-1, NFR-2)", () => {
  const fontDir = join(CLIENT_SRC, "assets", "fonts")

  test("ships the two approved woff2 files and no other font family", () => {
    expect(existsSync(join(fontDir, "gloock.woff2"))).toBe(true)
    expect(existsSync(join(fontDir, "karla.woff2"))).toBe(true)
    for (const name of ["gloock.woff2", "karla.woff2"]) {
      const bytes = readFileSync(join(fontDir, name))
      expect(bytes.subarray(0, 4).toString("latin1")).toBe("wOF2")
    }
    expect(readdirSync(fontDir).sort()).toEqual(["gloock.woff2", "karla.woff2"])
  })

  test("@font-face rules declare local woff2 with font-display: swap", () => {
    expect(fontsCss).toContain('font-family: "Gloock"')
    expect(fontsCss).toContain('font-family: "Karla"')
    expect(fontsCss).toContain('url("../assets/fonts/gloock.woff2")')
    expect(fontsCss).toContain('url("../assets/fonts/karla.woff2")')
    expect(
      fontsCss.match(/font-display:\s*swap\s*;/g)?.length,
    ).toBeGreaterThanOrEqual(2)
    const faceCount = fontsCss.match(/@font-face/g)?.length ?? 0
    expect(faceCount).toBe(2)
    expect(kitCss).toMatch(/@import\s+".\/fonts\.css"/)
    expect(kitCss).toMatch(/@import\s+".\/tokens\.css"/)
  })

  test("font tokens carry fallback stacks", () => {
    const display = tokenValue(tokensCss, "--font-display") ?? ""
    const body = tokenValue(tokensCss, "--font-body") ?? ""
    expect(display).toContain('"Gloock"')
    expect(display).toContain("Georgia")
    expect(display).toContain("serif")
    expect(body).toContain('"Karla"')
    expect(body).toContain('"Segoe UI"')
    expect(body).toContain("system-ui")
    expect(body).toContain("sans-serif")
  })

  test("no remote font request anywhere; index.html preloads both fonts", () => {
    for (const source of [fontsCss, kitCss, baseCss, indexHtml]) {
      expect(source).not.toMatch(/fonts\.(?:googleapis|gstatic)\.com/i)
      expect(source).not.toMatch(/url\(\s*["']?https?:/i)
      expect(source).not.toMatch(/@import\s+url\(/i)
    }
    expect(indexHtml).toContain('href="/src/assets/fonts/gloock.woff2"')
    expect(indexHtml).toContain('href="/src/assets/fonts/karla.woff2"')
    expect(indexHtml.match(/rel="preload"/g)?.length).toBe(2)
    expect(indexHtml.match(/as="font"/g)?.length).toBe(2)
  })
})

describe("Shared Espresso primitives (FR-1)", () => {
  test("panel, button, chip, tab, field, modal, slider and icon button exist", () => {
    for (const selector of [
      ".kit-plate",
      ".kit-surface",
      ".kit-panel",
      ".kit-panel-title",
      ".kit-button",
      ".kit-chip",
      ".kit-chip-state",
      ".kit-tab",
      ".kit-field",
      ".kit-field-label",
      ".kit-input",
      ".kit-slider",
      ".kit-icon-button",
      ".kit-modal",
      ".kit-modal-box",
      ".kit-modal-title",
      ".kit-cta",
    ]) {
      expect(kitCss).toContain(selector)
    }
    expect(kitCss).toContain("font-family: var(--font-display)")
    expect(kitCss).toContain("font-family: var(--font-body)")
    expect(kitCss).toContain(".kit-panel")
  })

  test("focus ring and scrollbar primitives consume Espresso tokens", () => {
    expect(kitCss).toMatch(
      /button:focus-visible[\s\S]*?outline:\s*2px solid var\(--espresso-gold\)/,
    )
    expect(kitCss).toMatch(
      /\.kit-button-danger:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--espresso-ember\)/,
    )
    expect(kitCss).toMatch(
      /::-webkit-scrollbar-thumb\s*\{[^}]*var\(--espresso-gold\)/,
    )
    expect(kitCss).toContain("scrollbar-color:")
    expect(kitCss).toContain("scrollbar-width: thin")
  })

  test("the mockup's inset hairline frame and edge vignette are not shipped", () => {
    for (const source of [kitCss, baseCss, tokensCss, indexHtml]) {
      expect(source.toLowerCase()).not.toContain("vignette")
      expect(source).not.toContain(".stage::")
    }
    for (const css of [kitCss, baseCss, tokensCss]) {
      for (const match of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        const selector = match[1] ?? ""
        const body = match[2] ?? ""
        if (!/::(?:before|after)\b/.test(selector)) continue
        const isFixedFrame =
          /position\s*:\s*fixed/.test(body) && /inset\s*:\s*0/.test(body)
        expect(isFixedFrame).toBe(false)
      }
    }
  })

  test("boot and failure plates render Espresso, not the broadcast palette", () => {
    expect(indexHtml).toContain('name="theme-color" content="#18110c"')
    expect(indexHtml).toContain("%2318110c")
    expect(indexHtml).toContain("%23ecc488")
    expect(indexHtml).toContain("var(--espresso-deep)")
    expect(indexHtml).toContain("var(--espresso-ivory)")
    expect(indexHtml).toContain("var(--font-display)")
    expect(indexHtml).toContain("var(--font-body)")
    for (const legacy of [
      "#14100c",
      "#f4ecdf",
      "#b8ad9c",
      "#ffd166",
      "#241c10",
    ]) {
      expect(indexHtml.toLowerCase()).not.toContain(legacy)
    }
    expect(baseCss).toMatch(/\.failure-plate\s*\{[^}]*var\(--espresso-deep\)/)
    expect(baseCss).toMatch(
      /\.failure-plate-card\s*\{[^}]*var\(--espresso-panel\)/,
    )
    expect(failurePlateTs).toContain("failure-plate-card")
    expect(failurePlateTs).toContain("failure-eyebrow")
    expect(baseCss).toContain("var(--font-body)")
  })
})

describe("Element-hue contract stays single-sourced (FR-8, NFR-6)", () => {
  test("element hues and crest fallbacks are unchanged", () => {
    expect(ELEMENT_HUES).toEqual({
      fire: 18,
      water: 205,
      plant: 110,
      electric: 50,
      earth: 28,
      wind: 165,
    })
    expect(crestGlyph("unknown")).toBe(crestGlyph("fire"))
    expect(elementHue("unknown")).toBe(200)
  })

  test("only ui/element.ts supplies element hues; no CSS palette duplicates them", () => {
    const legacyElementHexes = [
      "#ff6b4a",
      "#4aa8ff",
      "#66cc66",
      "#ffd166",
      "#b07a4a",
      "#7adcc4",
    ]
    for (const file of cssFilesUnder(CLIENT_SRC)) {
      const css = read(file).toLowerCase()
      for (const hex of legacyElementHexes) {
        expect(css).not.toContain(hex)
      }
    }
    expect(tokensCss).not.toMatch(/--el-/)
    // Surface cards consume the element hue through `--hue` from elementHue().
    const setup = read(join(CLIENT_SRC, "spar", "setup.ts"))
    expect(setup).toContain("elementHue(")
    expect(setup).toContain('"--hue"')
  })

  test("crests consume the element hue custom property, not theme hexes", () => {
    expect(kitCss).toMatch(
      /\.kit-crest\s*\{[^}]*background:\s*hsl\(var\(--hue\)/,
    )
    expect(kitCss).toMatch(
      /\.kit-crest\s*\{[^}]*color:\s*var\(--espresso-deep\)/,
    )
  })
})
