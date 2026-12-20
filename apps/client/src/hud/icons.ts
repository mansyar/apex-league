/**
 * Espresso shell chrome glyphs — the Trailkeeper top bar, Compass Ribbon and
 * whisper/toast controls. Care, condition and crest glyphs stay in `ui/icons.ts`
 * and `ui/element.ts`; these are the shell's own controls, stroked in the
 * current text colour so Espresso tokens drive every state.
 */

const stroked = (body: string, width = 1.7): string =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`

export const shellIcons = {
  /** The identity sigil and the Advance Day mark: the sun on its arc. */
  sun: stroked(
    '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.3M12 19.2v2.3M2.5 12h2.3M19.2 12h2.3M5.2 5.2l1.6 1.6M17.2 17.2l1.6 1.6M18.8 5.2l-1.6 1.6M6.8 17.2l-1.6 1.6"/>',
  ),
  book: stroked(
    '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15.5H6.5A2.5 2.5 0 0 0 4 21V5.5z"/><path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H20"/>',
  ),
  stable: stroked(
    '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v10h13V10"/><path d="M10 20v-5.5h4V20"/>',
  ),
  gear: stroked(
    '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.4M12 18.8v2.4M4.9 4.9l1.7 1.7M17.4 17.4l1.7 1.7M2.8 12h2.4M18.8 12h2.4M19.1 4.9l-1.7 1.7M6.6 17.4l-1.7 1.7"/>',
  ),
  more: stroked(
    '<circle cx="5" cy="12" r="1.15" fill="currentColor"/><circle cx="12" cy="12" r="1.15" fill="currentColor"/><circle cx="19" cy="12" r="1.15" fill="currentColor"/>',
  ),
} as const
