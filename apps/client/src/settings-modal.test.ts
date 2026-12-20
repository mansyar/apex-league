/**
 * Settings modal (Phase 5): Espresso sheet structure, preference-chip wiring,
 * volume live-input vs commit, save transfer controls and the import-blocked
 * notice. A tiny DOM harness stands in for the browser.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test"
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
    expect(refs.motionChip.classList.contains("settings-seg")).toBe(true)
    expect(refs.cameraChip.classList.contains("settings-seg")).toBe(true)
    expect(refs.cameraChip.classList.contains("camera-chip")).toBe(true)
    expect(refs.soundChip.classList.contains("settings-seg")).toBe(true)
    expect(refs.soundChip.classList.contains("sound-chip")).toBe(true)
    expect(refs.resetChip.classList.contains("new-game-chip")).toBe(true)

    expect(chipWithLabel(root, "Download save")).not.toBeNull()
    expect(chipWithLabel(root, "Import save")).not.toBeNull()
    expect(byClass(root, "settings-save-meta")[0]?.textContent).toContain(
      "schema v26",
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
    expect(refs.cameraChip.getAttribute("aria-pressed")).toBe("false")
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
