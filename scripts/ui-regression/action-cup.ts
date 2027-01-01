/// <reference lib="dom" />
import type { ActionOutcome } from "./action-outcome"
import type { BoxLike, PageLike } from "./browser"

export async function playCup(page: PageLike): Promise<ActionOutcome> {
  let occlusion: string | null = null
  type Effect = "open" | "closed" | "battle" | "coach" | "coach-done"
  // On a loaded runner Playwright can time out while the click it just
  // dispatched is still being acknowledged, even though the app already
  // performed the transition (opening the overlay replaces the click target
  // under the cursor). Verify the intended UI effect before treating a click
  // exception as a failed click.
  const effect = async (kind: Effect): Promise<boolean> =>
    await page.evaluate((k) => {
      const overlay = document.querySelector(".cup-overlay")
      const visible = Boolean(
        overlay &&
          !overlay.classList.contains("is-hidden") &&
          getComputedStyle(overlay).display !== "none",
      )
      const shown = (selector: string) => {
        const node = document.querySelector(selector)
        return Boolean(node && !node.classList.contains("is-hidden"))
      }
      if (k === "open") return visible
      if (k === "closed") return !visible
      if (k === "battle") return visible && shown(".cup-battle-chips")
      if (k === "coach") return visible && shown(".cup-screen-coach")
      return visible && !shown(".cup-screen-coach")
    }, kind)
  const clickLabelInCup = async (
    selector: string,
    label: string,
    settled?: Effect,
  ): Promise<boolean> => {
    // A cup screen renders before its CTA is laid out, so waiting for the
    // selector alone races the animation; wait until a labelled node really has
    // a box before touching it.
    const ready = await page
      .waitForFunction(
        (args) => {
          const nodes = Array.from(document.querySelectorAll(args.selector))
          return nodes.some((node) => {
            const box = node.getBoundingClientRect()
            if (box.width <= 0 || box.height <= 0) return false
            const style = getComputedStyle(node)
            if (style.visibility === "hidden" || style.display === "none")
              return false
            return (node.textContent ?? "")
              .trim()
              .toLowerCase()
              .includes(args.label)
          })
        },
        { selector, label: label.toLowerCase() },
        { timeout: 10000 },
      )
      .then(() => true)
      .catch(() => false)
    if (!ready) {
      const seen = await page.evaluate((target) => {
        return Array.from(document.querySelectorAll(target))
          .map((node) => {
            const box = node.getBoundingClientRect()
            const text = (node.textContent ?? "").trim().slice(0, 24)
            return `${Math.round(box.width)}x${Math.round(box.height)} "${text}"`
          })
          .slice(0, 4)
          .join(" | ")
      }, selector)
      occlusion = `the ${label} control never became visible (${seen || "no node"})`
      return false
    }
    // A cup screen re-renders between the visibility check and the click, and a
    // loaded runner can do it repeatedly, so retry against a deadline instead of
    // counting frames: only a control that never settles is a failure.
    const deadline = Date.now() + 30000
    let lastClickError: string | null = null
    let first = true
    while (Date.now() < deadline) {
      if (!first) {
        await page.evaluate(
          () => new Promise((done) => requestAnimationFrame(() => done(null))),
        )
      }
      first = false
      let retry = false
      const nodes = page.locator(selector)
      const count = await nodes.count()
      for (let index = 0; index < count; index += 1) {
        const node = nodes.nth(index)
        if (!(await node.isVisible())) continue
        const text = (await node.innerText()).trim().toLowerCase()
        if (!text.includes(label.toLowerCase())) continue
        try {
          await node.click({ timeout: 5000 })
          return true
        } catch (error) {
          lastClickError =
            error instanceof Error ? error.message : String(error)
          if (settled && (await effect(settled))) return true
          // No forced click: if the control is covered, say what covers it —
          // unless the cover is the previous cup screen still dismissing, in
          // which case wait for it to stop intercepting and try again.
          // Bounded: a re-rendered control can leave the scoped selector
          // momentarily matching nothing, and the default 30 s locator wait
          // would burn the whole settle deadline (and throw past the
          // diagnostic above). A timed-out box just means retry afresh.
          let box: BoxLike | null = null
          try {
            box = await node.boundingBox({ timeout: 3000 })
          } catch {
            box = null
          }
          if (!box) {
            retry = true
            break
          }
          const point = {
            x: box.x + box.width / 2,
            y: box.y + box.height / 2,
          }
          const hit = await page.evaluate(
            (args) => {
              const target = Array.from(
                document.querySelectorAll(args.selector),
              ).find((candidate) =>
                (candidate.textContent ?? "")
                  .trim()
                  .toLowerCase()
                  .includes(args.label),
              )
              const node = document.elementFromPoint(args.point.x, args.point.y)
              if (!node)
                return {
                  name: "nothing",
                  inCup: false,
                  targetInCup: false,
                  hitInsideTarget: false,
                }
              const name = String(node.getAttribute("class") ?? "").split(
                " ",
              )[0]
              return {
                name: `${node.tagName.toLowerCase()}${name ? `.${name}` : ""}`,
                inCup: Boolean(node.closest(".cup-overlay")),
                targetInCup: Boolean(target?.closest(".cup-overlay")),
                hitInsideTarget: Boolean(
                  target && (node === target || target.contains(node)),
                ),
              }
            },
            { selector, label: label.toLowerCase(), point },
          )
          if (!hit.targetInCup && hit.inCup) {
            // The target itself is outside the overlay (e.g. the ranch
            // `.cup-button`) while a dismissing cup overlay still covers
            // it: wait for the overlay to stop intercepting, then retry.
            await page
              .waitForFunction(
                (at) => {
                  const node = document.elementFromPoint(at.x, at.y)
                  return !node?.closest(".cup-overlay")
                },
                point,
                { timeout: 5000 },
              )
              .then(() => true)
              .catch(() => false)
            retry = true
            break
          }
          if (hit.targetInCup) {
            // The target lives inside the overlay, so waiting for the hit
            // point to leave `.cup-overlay` could never succeed. Instead
            // wait briefly for the point to land on the target itself (it
            // may already, if the click failed on stability under load) or
            // for a covering sibling screen to stop intercepting, then
            // retry against the same deadline.
            await page
              .waitForFunction(
                (args) => {
                  const target = Array.from(
                    document.querySelectorAll(args.selector),
                  ).find((candidate) =>
                    (candidate.textContent ?? "")
                      .trim()
                      .toLowerCase()
                      .includes(args.label),
                  )
                  const node = document.elementFromPoint(
                    args.point.x,
                    args.point.y,
                  )
                  return Boolean(
                    target &&
                      node &&
                      (node === target || target.contains(node)),
                  )
                },
                { selector, label: label.toLowerCase(), point },
                { timeout: 2000 },
              )
              .then(() => true)
              .catch(() => false)
            retry = true
            break
          }
          occlusion = `the ${label} control was occluded by ${hit.name}`
          return false
        }
      }
      if (retry) continue
    }
    occlusion = lastClickError
      ? `the ${label} control never settled for a click (last click error: ${lastClickError})`
      : `the ${label} control never settled for a click`
    return false
  }
  const failed = (state: string, message: string): ActionOutcome => ({
    played: false,
    screen: state,
    failed: occlusion ?? message,
  })
  const screen = async () =>
    await page.evaluate(() => {
      const shown = (selector: string) => {
        const node = document.querySelector(selector)
        return Boolean(node && !node.classList.contains("is-hidden"))
      }
      if (!shown(".cup-overlay")) return "ranch"
      if (shown(".cup-screen-results")) return "results"
      if (shown(".cup-screen-coach")) return "coach"
      if (shown(".cup-screen-bracket")) return "bracket"
      return "overlay"
    })
  const overlayOpen = await page
    .locator(".cup-overlay:not(.is-hidden)")
    .isVisible()
  if (!overlayOpen) {
    // The Compass Ribbon stays visible in the Espresso shell; nothing to fold
    // before clicking Enter Cup.
  }
  if (
    !overlayOpen &&
    !(await clickLabelInCup(".cup-button", "enter cup", "open"))
  ) {
    return failed("ranch", "the cup chip could not be clicked")
  }
  await page.waitForFunction(
    () => {
      const overlay = document.querySelector(".cup-overlay")
      return Boolean(overlay && !overlay.classList.contains("is-hidden"))
    },
    null,
    { timeout: 15000 },
  )
  const state = await screen()
  if (state === "results") {
    await clickLabelInCup(
      ".cup-screen-results:not(.is-hidden) .cup-cta-go",
      "back to the ranch",
      "closed",
    )
    await page.waitForFunction(
      () => {
        const node = document.querySelector(".cup-overlay")
        return (
          !node ||
          node.classList.contains("is-hidden") ||
          getComputedStyle(node).display === "none"
        )
      },
      null,
      { timeout: 15000 },
    )
    return { played: true, screen: "done", failed: null }
  }
  if (state === "bracket") {
    if (
      !(await clickLabelInCup(
        ".cup-screen-bracket:not(.is-hidden) .cup-cta-go",
        "step into the arena",
        "coach",
      ))
    ) {
      if (await clickLabelInCup(".cup-cta-go", "back to the ranch", "closed")) {
        await page.waitForFunction(
          () => {
            const node = document.querySelector(".cup-overlay")
            return (
              !node ||
              node.classList.contains("is-hidden") ||
              getComputedStyle(node).display === "none"
            )
          },
          null,
          { timeout: 15000 },
        )
        return { played: true, screen: "done", failed: null }
      }
      return failed(state, "the visible bracket CTA could not be clicked")
    }
    await page.waitForFunction(
      () => {
        const shown = (selector: string) => {
          const node = document.querySelector(selector)
          return Boolean(node && !node.classList.contains("is-hidden"))
        }
        return shown(".cup-screen-coach") || shown(".cup-screen-results")
      },
      null,
      { timeout: 15000 },
    )
    return { played: true, screen: await screen(), failed: null }
  }
  if (state === "coach") {
    if (
      !(await clickLabelInCup(
        ".cup-screen-coach:not(.is-hidden) .cup-cta-go",
        "step into the arena",
        "battle",
      ))
    ) {
      return failed(state, "the visible coach CTA could not be clicked")
    }
    const speed = page.locator(".cup-battle-chips:not(.is-hidden) .cup-speed")
    await page
      .waitForFunction(
        () => {
          const node = document.querySelector(
            ".cup-battle-chips:not(.is-hidden) .cup-speed",
          )
          return Boolean(node && node.getBoundingClientRect().width > 0)
        },
        null,
        { timeout: 10_000 },
      )
      .catch(() => null)
    let speedMissed = false
    // The pill can re-render between reads, so every read is bounded and a
    // vanished pill reads as "no pill" rather than a 30 s locator timeout.
    const pressed = async () => {
      if ((await speed.count()) === 0) return null
      try {
        return await speed.first().getAttribute("aria-pressed", {
          timeout: 2000,
        })
      } catch {
        return null
      }
    }
    if ((await speed.count()) > 0 && (await speed.isVisible())) {
      // The pill is a two-way toggle and publishes its state: aria-pressed
      // true means the run is already fast ("Normal speed" is the way back).
      // Counting taps would flip parity, so converge against a deadline: a
      // click that threw while the app still acknowledged it is settled by
      // the next aria-pressed read, not by a second blind tap. Fast speed is
      // what keeps a bout inside the wait on a slow software-WebGL runner.
      const deadline = Date.now() + 20_000
      while (Date.now() < deadline) {
        const state = await pressed()
        if (state === "true" || state === null) break
        try {
          await speed.first().click({ timeout: 5000 })
          continue
        } catch {
          // Under a loaded software-WebGL runner Playwright's actionability
          // wait can time out before dispatching at all. Check parity first —
          // a tap that landed before the error is already settled — then tap
          // the pill through the DOM when the hit point really is the pill.
        }
        const after = await pressed()
        if (after === "true" || after === null) break
        await speed
          .first()
          .evaluate((el) => {
            const box = el.getBoundingClientRect()
            const hit = document.elementFromPoint(
              box.x + box.width / 2,
              box.y + box.height / 2,
            )
            if (!hit || !(hit === el || el.contains(hit))) return false
            ;(el as HTMLElement).click()
            return true
          })
          .catch(() => false)
      }
      if ((await pressed()) !== "true") speedMissed = true
    }
    await page.waitForFunction(
      () => {
        const shown = (selector: string) => {
          const node = document.querySelector(selector)
          return Boolean(node && !node.classList.contains("is-hidden"))
        }
        return shown(".cup-screen-bracket") || shown(".cup-screen-results")
      },
      null,
      { timeout: 120_000 },
    )
    return { played: true, screen: await screen(), failed: null, speedMissed }
  }
  return { played: false, screen: state, failed: "no cup CTA was visible" }
}
