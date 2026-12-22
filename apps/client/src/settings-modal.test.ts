/**
 * Settings modal (Phase 5): Espresso sheet structure, preference-chip wiring,
 * volume live-input vs commit, save transfer controls and the import-blocked
 * notice. A tiny DOM harness stands in for the browser.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import {
  type ArenaCameraMode,
  createInitialState,
  nextArenaCamera,
} from "@apex/sim"
import { capturePrefChips } from "./hud/settings"
import { buildSettingsModal } from "./settings-modal"

type Listener = (event: Record<string, unknown>) => void

class FakeElement {
  tagName: string
  children: FakeElement[] = []
  parent: FakeElement | null = null
  className = ""
  textContent: string | null = null
  innerHTML = ""
  value = ""
  type = ""
  title = ""
  hidden = false
  disabled = false
  attributes: Record<string, string> = {}
  listeners: Record<string, Listener[]> = {}
  classList: {
    add: (...tokens: string[]) => void
    remove: (...tokens: string[]) => void
    toggle: (token: string, force?: boolean) => boolean
    contains: (token: string) => boolean
  }

  constructor(tag = "div") {
    this.tagName = tag.toUpperCase()
    const names = (): string[] =>
      this.className.split(" ").filter((part) => part.length > 0)
    this.classList = {
      add: (...tokens: string[]): void => {
        const seen = new Set(names())
        for (const token of tokens) seen.add(token)
        this.className = [...seen].join(" ")
      },
      remove: (...tokens: string[]): void => {
        const gone = new Set(tokens)
        this.className = names()
          .filter((name) => !gone.has(name))
          .join(" ")
      },
      toggle: (token: string, force?: boolean): boolean => {
        const next = force ?? !names().includes(token)
        if (next) this.classList.add(token)
        else this.classList.remove(token)
        return next
      },
      contains: (token: string): boolean => names().includes(token),
    }
  }

  setAttribute(name: string, value: string): void {
    this.attributes[name] = value
  }

  getAttribute(name: string): string | null {
    return this.attributes[name] ?? null
  }

  hasAttribute(name: string): boolean {
    return name in this.attributes
  }

  removeAttribute(name: string): void {
    delete this.attributes[name]
  }

  addEventListener(kind: string, listener: Listener): void {
    const known = this.listeners[kind] ?? []
    known.push(listener)
    this.listeners[kind] = known
  }

  removeEventListener(kind: string, listener: Listener): void {
    this.listeners[kind] = (this.listeners[kind] ?? []).filter(
      (known) => known !== listener,
    )
  }

  append(...nodes: FakeElement[]): void {
    for (const node of nodes) {
      node.parent = this
      this.children.push(node)
    }
  }

  get parentElement(): FakeElement | null {
    return this.parent
  }

  focus(): void {
    const doc = globalThis.document as unknown as {
      activeElement: FakeElement | null
    }
    doc.activeElement = this
  }

  click(): void {
    this.fire("click")
  }

  querySelector(selector: string): FakeElement | null {
    if (!selector.startsWith(".")) return null
    const wanted = selector.slice(1)
    const walk = (node: FakeElement): FakeElement | null => {
      for (const child of node.children) {
        if (child.classList.contains(wanted)) return child
        const nested = walk(child)
        if (nested) return nested
      }
      return null
    }
    return walk(this)
  }

  fire(kind: string, event: Record<string, unknown> = {}): void {
    for (const listener of this.listeners[kind] ?? []) {
      listener({
        stopPropagation: () => {},
        preventDefault: () => {},
        target: this,
        ...event,
      })
    }
  }
}

const realDocument = globalThis.document
const realHTMLElement = globalThis.HTMLElement
let body: FakeElement

beforeAll(() => {
  body = new FakeElement("body")
  globalThis.document = {
    activeElement: null,
    body,
    createElement: (tag: string) => new FakeElement(tag),
  } as unknown as Document
  globalThis.HTMLElement = FakeElement as unknown as typeof HTMLElement
})

afterAll(() => {
  globalThis.document = realDocument
  globalThis.HTMLElement = realHTMLElement
})

function allIn(root: FakeElement, predicate: (node: FakeElement) => boolean) {
  const found: FakeElement[] = []
  const walk = (node: FakeElement): void => {
    if (predicate(node)) found.push(node)
    for (const child of node.children) walk(child)
  }
  for (const child of root.children) walk(child)
  return found
}

function byClass(root: FakeElement, className: string): FakeElement[] {
  return allIn(root, (node) => node.classList.contains(className))
}

function byTag(root: FakeElement, tagName: string): FakeElement[] {
  return allIn(root, (node) => node.tagName === tagName)
}

function chipWithLabel(root: FakeElement, label: string): FakeElement | null {
  const chips = byClass(root, "kit-chip")
  return (
    chips.find((chip) =>
      allIn(chip, (node) => node.classList.contains("kit-chip-label")).some(
        (node) => node.textContent === label,
      ),
    ) ?? null
  )
}

describe("settings modal Espresso sheet", () => {
  test("renders the sheet frame, setting rows, save tools and new game", () => {
    const refs = buildSettingsModal()
    const root = refs.root as unknown as FakeElement
    expect(root.className).toContain("kit-modal")
    expect(root.getAttribute("role")).toBe("dialog")
    expect(root.getAttribute("aria-modal")).toBe("true")
    expect(root.getAttribute("aria-label")).toBe("Settings")
    expect(root.classList.contains("is-hidden")).toBe(true)

    expect(byClass(root, "settings-box")).toHaveLength(1)
    expect(byClass(root, "settings-head")).toHaveLength(1)
    expect(byClass(root, "sheet-kicker")[0]?.textContent).toBe("Ranch")
    expect(byClass(root, "sheet-sub")[0]?.textContent).toBe(
      "Motion, camera, sound, and save tools for this device.",
    )
    expect(byClass(root, "setting-row")).toHaveLength(5)
    const cameraRow = byClass(root, "settings-camera-row")[0]
    expect(cameraRow).not.toBeNull()
    expect(
      byClass(cameraRow as FakeElement, "setting-copy")[0]?.children[0]
        ?.textContent,
    ).toBe("Arena camera")
    expect(refs.motionChip.classList.contains("settings-seg")).toBe(true)
    expect(refs.cameraChip.classList.contains("settings-seg")).toBe(true)
    expect(refs.cameraChip.classList.contains("camera-chip")).toBe(true)
    expect(refs.soundChip.classList.contains("settings-seg")).toBe(true)
    expect(refs.soundChip.classList.contains("sound-chip")).toBe(true)
    expect(refs.resetChip.classList.contains("new-game-chip")).toBe(true)

    expect(chipWithLabel(root, "Download save")).not.toBeNull()
    expect(chipWithLabel(root, "Import save")).not.toBeNull()
    expect(byClass(root, "settings-save-meta")[0]?.textContent).toContain(
      "schema v27",
    )
    expect(byClass(root, "settings-newgame")).toHaveLength(1)
    expect(byClass(root, "settings-notice")[0]?.getAttribute("role")).toBe(
      "status",
    )
    expect(byClass(root, "sheet-foot")).toHaveLength(1)
  })

  test("opens on the motion chip and wires preferences, reset and volumes", () => {
    const calls: string[] = []
    const volumes: Array<[string, number, boolean]> = []
    const refs = buildSettingsModal({
      onToggleReducedMotion: () => calls.push("motion"),
      onToggleArenaCamera: () => calls.push("camera"),
      onToggleMuted: () => calls.push("sound"),
      onNewGame: () => calls.push("new-game"),
      onDownloadSave: () => calls.push("download"),
      onVolume: (bus, value, commit) => volumes.push([bus, value, commit]),
    })
    const root = refs.root as unknown as FakeElement
    refs.open()
    expect(root.classList.contains("is-hidden")).toBe(false)
    const doc = globalThis.document as unknown as {
      activeElement: FakeElement | null
    }
    expect(doc.activeElement).toBe(refs.motionChip as unknown as FakeElement)

    refs.motionChip.click()
    refs.cameraChip.click()
    refs.soundChip.click()
    expect(calls).toEqual(["motion", "camera", "sound"])

    capturePrefChips(
      {
        motionChip: refs.motionChip,
        cameraChip: refs.cameraChip,
        soundChip: refs.soundChip,
      },
      { reducedMotion: true, arenaCamera: "broadcast", muted: true },
    )
    expect(refs.motionChip.getAttribute("aria-pressed")).toBe("true")
    expect(refs.cameraChip.hasAttribute("aria-pressed")).toBe(false)
    expect(refs.cameraChip.getAttribute("aria-label")).toBe(
      "Arena camera: Broadcast. Next: Spectator.",
    )
    expect(refs.soundChip.getAttribute("aria-pressed")).toBe("true")

    const sliders = byTag(root, "INPUT").filter(
      (input) => input.type === "range",
    )
    expect(sliders).toHaveLength(2)
    const music = sliders[0] as FakeElement
    music.value = "40"
    music.fire("input")
    music.fire("change")
    expect(volumes).toEqual([
      ["music", 0.4, false],
      ["music", 0.4, true],
    ])
    refs.setVolumes({ music: 0.25, sfx: 0.5 })
    expect(sliders[0]?.value).toBe("25")
    expect(sliders[1]?.value).toBe("50")
    expect(byTag(root, "OUTPUT")[0]?.textContent).toBe("25%")
    expect(byTag(root, "OUTPUT")[1]?.textContent).toBe("50%")

    const download = chipWithLabel(root, "Download save")
    download?.fire("click")
    expect(calls).toContain("download")

    refs.resetChip.click()
    expect(calls).toContain("new-game")
    expect(root.classList.contains("is-hidden")).toBe(true)
  })

  test("blocking import disables its chip and explains why", () => {
    const refs = buildSettingsModal({ isImportBlocked: () => true })
    const root = refs.root as unknown as FakeElement
    refs.open()
    const importChip = chipWithLabel(root, "Import save") as FakeElement
    expect(importChip.disabled).toBe(true)
    expect(importChip.getAttribute("aria-disabled")).toBe("true")
    importChip.fire("click")
    const notice = byClass(root, "settings-notice")[0] as FakeElement
    expect(notice.hidden).toBe(false)
    expect(notice.textContent).toBe("Finish or forfeit the cup first.")
    expect(notice.classList.contains("is-warn")).toBe(true)

    refs.setImportBlocked(false)
    expect(importChip.disabled).toBe(false)
    expect(importChip.getAttribute("aria-disabled")).toBe("false")
  })
})

describe("settings arena camera control (FR-4, AC-3, AC-4, NFR-3)", () => {
  const visibleLabel = (chip: FakeElement): string | undefined =>
    allIn(chip, (node) => node.classList.contains("kit-chip-label"))[0]
      ?.textContent ?? undefined

  test("fresh saves show the spectator camera and the next cycle step", () => {
    const refs = buildSettingsModal()
    const root = refs.root as unknown as FakeElement
    const camera = refs.cameraChip as unknown as FakeElement
    expect(root.classList.contains("app-in-arena")).toBe(false)
    expect(byClass(root, "settings-camera-row")).toHaveLength(1)
    expect(camera.tagName).toBe("BUTTON")
    expect(camera.type).toBe("button")
    expect(camera.disabled).toBe(false)
    expect(visibleLabel(camera)).toBe("Arena camera: Spectator")
    expect(camera.getAttribute("aria-label")).toBe(
      "Arena camera: Spectator. Next: Cinematic.",
    )
    expect(camera.hasAttribute("aria-pressed")).toBe(false)
    expect(createInitialState().settings.arenaCamera).toBe("spectator")
  })

  test("all three cycle transitions update the visible and accessible name", () => {
    let mode: ArenaCameraMode = "spectator"
    const seen: ArenaCameraMode[] = []
    const refs = buildSettingsModal({
      onToggleArenaCamera: () => {
        mode = nextArenaCamera(mode)
        seen.push(mode)
        capturePrefChips(
          {
            motionChip: refs.motionChip,
            cameraChip: refs.cameraChip,
            soundChip: refs.soundChip,
          },
          { reducedMotion: false, arenaCamera: mode, muted: false },
        )
      },
    })
    const camera = refs.cameraChip as unknown as FakeElement
    const expected: Array<[ArenaCameraMode, string, string]> = [
      [
        "cinematic",
        "Arena camera: Cinematic",
        "Arena camera: Cinematic. Next: Broadcast.",
      ],
      [
        "broadcast",
        "Arena camera: Broadcast",
        "Arena camera: Broadcast. Next: Spectator.",
      ],
      [
        "spectator",
        "Arena camera: Spectator",
        "Arena camera: Spectator. Next: Cinematic.",
      ],
    ]
    for (const [next, label, aria] of expected) {
      camera.click()
      expect(seen.at(-1)).toBe(next)
      expect(visibleLabel(camera)).toBe(label)
      expect(camera.getAttribute("aria-label")).toBe(aria)
      // WCAG 2.5.3: the accessible name contains the visible label.
      expect(camera.getAttribute("aria-label")).toContain(label)
      // Current mode is conveyed by text, not colour/pressed state alone.
      expect(camera.hasAttribute("aria-pressed")).toBe(false)
    }
    expect(seen).toEqual(["cinematic", "broadcast", "spectator"])
  })
})

describe("settings arena camera CSS is always visible and phone-safe (393px)", () => {
  const base = readFileSync(join(import.meta.dir, "base.css"), "utf8")
  const spar = readFileSync(join(import.meta.dir, "spar.css"), "utf8")
  const sparScreen = readFileSync(join(import.meta.dir, "spar.ts"), "utf8")
  const cupArena = readFileSync(join(import.meta.dir, "cup/arena.ts"), "utf8")
  const cupEntry = readFileSync(join(import.meta.dir, "cup/entry.ts"), "utf8")
  const arenaRail = readFileSync(
    join(import.meta.dir, "ui/arena-rail.ts"),
    "utf8",
  )

  test("neither the camera row nor the chip is restricted to the arena", () => {
    expect(base).not.toContain(".settings-camera-row {\n  display: none;")
    expect(base).not.toContain(".app-in-arena .settings-camera-row")
    expect(spar).not.toContain(".camera-chip {\n  display: none;")
    expect(spar).not.toContain(".app-in-arena .camera-chip")
    expect(spar).toContain(".camera-chip {\n  display: inline-flex;")
  })

  test("arena keeps the Settings rail opener visible and hit-testable", () => {
    // The arena hide-list must not hide the rail that holds Settings (AC-4/FR-4).
    const hideList = spar.match(
      /\.app-in-arena \.spar-button,[\s\S]*?display: none;\s*\}/,
    )
    expect(hideList).not.toBeNull()
    expect(hideList?.[0]).not.toMatch(/\.app-in-arena \.hud-rail\b/)
    const rail = spar.match(/\.app-in-arena \.hud-rail \{([^}]*)\}/)
    expect(rail).not.toBeNull()
    expect(rail?.[1]).toMatch(/display:\s*flex/)
    expect(rail?.[1]).toContain("pointer-events: auto")
    expect(rail?.[1]).toMatch(/top:\s*var\(--kit-safe-top\)/)
    expect(rail?.[1]).toMatch(/left:\s*var\(--kit-safe-left\)/)
    expect(rail?.[1]).toMatch(/z-index:\s*var\(--z-modal\)/)
    expect(spar).toMatch(
      /\.app-in-arena \.hud-rail > :not\(\.settings-chip\) \{\s*display: none;/,
    )
    const chip = spar.match(
      /\.app-in-arena \.hud-rail > \.settings-chip \{([^}]*)\}/,
    )
    expect(chip).not.toBeNull()
    expect(chip?.[1]).toMatch(/display:\s*grid/)
    expect(chip?.[1]).toContain("box-sizing: border-box")
    expect(chip?.[1]).toContain("width: 44px")
    expect(chip?.[1]).toContain("height: 44px")
    expect(chip?.[1]).toContain("pointer-events: auto")
    expect(spar).not.toMatch(
      /\.app-in-arena \.hud-rail\s*\{[^}]*display:\s*none/,
    )
  })

  test("arena overlay docks the HUD rail inside the open dialog", () => {
    // The overlay stays fully modal (all #app siblings inert), and the rail
    // is moved onto the dialog surface for the bout so Settings stays
    // clickable without weakening background isolation (modal-focus/AC-4).
    expect(sparScreen).toContain("background: modalBackground(overlay),")
    expect(sparScreen).not.toMatch(
      /modalBackground\(overlay\)\.filter\([\s\S]*hud-rail/,
    )
    // Spar reuses the shared arena-rail helpers instead of inline closures.
    expect(sparScreen).toContain('from "./ui/arena-rail"')
    expect(sparScreen).not.toMatch(/const dockArenaRail = \(\)/)
    expect(sparScreen).not.toMatch(/const restoreArenaRail = \(\)/)
    expect(sparScreen).toMatch(
      /const path = session\.begin\(fightNow, verdict, castingFor\(owned, setup\)\)\s*dockArenaRail\(overlay\)/,
    )
    expect(sparScreen).toMatch(
      /stopBattle\(\)\s*pendingGhost = null\s*battleHud\.hide\(\)\s*restoreArenaRail\(overlay\)/,
    )
  })

  test("cup arena docks the HUD rail for battle and restores on every exit", () => {
    // The shared helper moves the rail onto the dialog surface and clears the
    // inherited inert/aria-hidden state, then restores it after the overlay.
    expect(arenaRail).toMatch(
      /export function dockArenaRail\(overlay: HTMLElement\): void \{[\s\S]*?document\.querySelector<HTMLElement>\("\.hud-rail"\)[\s\S]*?overlay\.appendChild\(rail\)[\s\S]*?rail\.inert = false[\s\S]*?rail\.removeAttribute\("aria-hidden"\)/,
    )
    expect(arenaRail).toMatch(
      /export function restoreArenaRail\([\s\S]*?":scope > \.hud-rail"[\s\S]*?overlay\.after\(rail\)[\s\S]*?keepIsolated[\s\S]*?rail\.inert = true[\s\S]*?rail\.setAttribute\("aria-hidden", "true"\)[\s\S]*?rail\.inert = false[\s\S]*?rail\.removeAttribute\("aria-hidden"\)/,
    )
    // Cup battle start docks the rail after entering arena mode; the stamp-hold
    // finish and free close both restore it, and the overlay stays fully modal.
    expect(cupArena).toContain('from "../ui/arena-rail"')
    expect(cupArena).toMatch(
      /overlay\.classList\.add\("cup-battling"\)\s*dockArenaRail\(shared\.overlay\)/,
    )
    expect(cupArena).toMatch(
      /onFinish:[\s\S]*?restoreArenaRail\(overlay, \{ keepIsolated: true \}\)\s*handlers\.onArenaExit\(\)/,
    )
    expect(cupEntry).toContain('from "../ui/arena-rail"')
    expect(cupEntry).toMatch(
      /const closeFree = \(\): void => \{[\s\S]*?restoreArenaRail\(overlay\)\s*closeModal\(overlay, \{ returnFocus: false \}\)/,
    )
    expect(cupEntry).toContain("background: modalBackground(overlay),")
    expect(cupEntry).not.toMatch(
      /modalBackground\(overlay\)\.filter\([\s\S]*hud-rail/,
    )
  })

  test("phone rows wrap and long camera labels may shrink instead of overflowing", () => {
    expect(base).toMatch(
      /@media \(max-width: 767\.98px\) \{[\s\S]*\.setting-row \{\s*flex-wrap: wrap;/,
    )
    const seg = base.match(
      /\.settings-box \.kit-chip\.settings-seg \{([^}]*)\}/,
    )
    expect(seg?.[1]).toContain("max-width: 100%")
    expect(seg?.[1]).toContain("white-space: normal")
    // 393px viewport: sheet is 100vw - 24px (369px), body padding 30px,
    // panel padding 24px -> 315px content; a wrapping chip fits that track.
    const contentWidth = 393 - 24 - (16 + 14) - 12 * 2
    expect(contentWidth).toBe(315)
    const labelWidth = "Arena camera: Broadcast".length * 7
    expect(labelWidth).toBeLessThan(contentWidth)
  })
})
