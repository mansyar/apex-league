/**
 * The page probe the UI-regression harness polls with.
 *
 * Like the smoke probe, this is loaded with `run-code --filename` because an
 * inline page-sized argument cannot survive the Windows `.cmd` shim. It keeps
 * the smoke probe's boot/draft signals and adds the layout, touch and care
 * signals the responsive matrix asserts.
 *
 * biome-ignore format: this file is evaluated as one bare expression, so the
 * formatter's defensive leading semicolon would break it.
 */
async (page) => {
  return await page.evaluate(() => {
    const one = (selector) => document.querySelector(selector)
    const all = (selector) => Array.from(document.querySelectorAll(selector))
    const canvas = one("#app canvas")
    const box = canvas ? canvas.getBoundingClientRect() : null
    const hud = one(".hud-stack")
    let hudNodes = 0
    if (hud) {
      for (const element of hud.querySelectorAll("*")) {
        const rect = element.getBoundingClientRect()
        if (rect.width > 0 && rect.height > 0) hudNodes += 1
      }
    }
    // The graduation flow reuses `starter-overlay` for its own card row, so
    // the draft picker is the one without that extra class.
    const starterOverlay = all(".starter-overlay").some(
      (element) => !element.classList.contains("graduation-overlay"),
    )
    const doc = document.documentElement
    const care = all(".command-dock .dock-row button").map((button) => {
      const rect = button.getBoundingClientRect()
      const top = document.elementFromPoint(
        rect.left + rect.width / 2,
        rect.top + rect.height / 2,
      )
      const stateNode = button.querySelector(".kit-button-state")
      const state = stateNode ? stateNode.textContent.trim() : ""
      return {
        name: (button.querySelector(".kit-button-name")?.textContent ?? "").trim(),
        state,
        ready: state.startsWith("Ready"),
        disabled: button.disabled,
        visible: rect.width > 0 && rect.height > 0,
        hitTestable: Boolean(top && (top === button || button.contains(top))),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      }
    })
    const starterCards = all(".starter-overlay button").map((button) => {
      const rect = button.getBoundingClientRect()
      const top = document.elementFromPoint(
        rect.left + rect.width / 2,
        rect.top + rect.height / 2,
      )
      return {
        name: (button.textContent ?? "").trim().slice(0, 40),
        visible: rect.width > 0 && rect.height > 0,
        hitTestable: Boolean(top && (top === button || button.contains(top))),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      }
    })
    const pips = all(".score-bug .ap-pips .ap-pip")
    return {
      title: document.title,
      bootPlate: Boolean(one("#boot-plate")),
      starterOverlay,
      canvas: box
        ? { width: Math.round(box.width), height: Math.round(box.height) }
        : null,
      hudStack: Boolean(hud),
      hudNodes,
      starter: { cards: starterCards },
      viewport: {
        width: window.innerWidth,
        height: window.innerHeight,
      },
      layout: {
        clientWidth: doc.clientWidth,
        scrollWidth: doc.scrollWidth,
        horizontalOverflow: doc.scrollWidth > doc.clientWidth + 1,
      },
      media: {
        coarsePointer: window.matchMedia("(pointer: coarse)").matches,
        noHover: window.matchMedia("(hover: none)").matches,
      },
      creature: {
        expanded:
          one(".creature-plate .collapse-toggle")?.getAttribute("aria-expanded") ??
          null,
      },
      dock: {
        expanded: one(".dock-head")?.getAttribute("aria-expanded") ?? null,
        care,
      },
      ap: {
        total: pips.length,
        filled: all(".score-bug .ap-pips .ap-pip:not(.is-empty)").length,
      },
    }
  })
}
