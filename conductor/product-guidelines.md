# Product Guidelines — Apex League

## Brand Identity
- **Name**: Apex League. The game IS the league — the player is a trainer/agent
  competing in it.
- **One-line pitch**: "Raise the champion. Win the league."
- **Feel**: Saturday-morning sports broadcast meets cozy creature ranch. The
  ranch is warm and personal; the championship is bright, loud, and formal.

## Voice & Tone
- **Announcer energy in battle/tournament contexts**: short, punchy, present
  tense. "KAINO lands the Flame Charge!" — never walls of text mid-battle.
- **Warm coach voice in ranch contexts**: encouraging, never punishing. Care
  mistakes get gentle narration ("Rolo seems sluggish today…"), not blame.
- **No legalese, no grimdark.** Retirement is framed as "graduation" — a
  proud send-off, never death.
- **Copy rules**: ≤2 sentences per tooltip; stat names always visible
  (HP/ATK/DEF/SPD); numbers over jargon; creature names are proper nouns,
  capitalized everywhere.

## Visual Language
- **World**: chunky voxel creatures in clean, low-detail 3D arenas; stadium
  dressing (rank badges, crowd silhouettes, sponsor-free branding slots).
- **Palette**: saturated team colors per element type; neutral arena floors so
  creature silhouettes read instantly.
- **Creature surface ramp (2026-10-19, `creature_readability_20261018`)**: a
  creature's colour is decided by its archetype palette, never by ad-hoc RGB in
  a builder — semantic classes (coat, underside, dorsal, face, eye) map to a
  per-voxel class id, so a belly reads as a belly and a dapple as a dapple.
  Ambient occlusion is the *only* darkening pass (four levels, 0.72 floor,
  folded into the vertex colour); no material adds a second shadow term. Eyes
  are dark by design — a near-black bead plus a faint warm catchlight — so they
  read at silhouette scale without lighting tricks. Painted features (mouth,
  nostrils, brow) are colour, never carved geometry: they must cost triangles
  only when they must *move* (a lid is a pivot plus scale, not a socket mesh).
- **Type colors are a contract**: each of the 6 elements has one fixed hue used
  identically in badges, move icons, and particle effects (single-sourced in
  `apps/client/src/ui/element.ts`): Fire = 18° (draconic), Plant = 110°
  (bovine), Water = 205° (axolotl), Electric = 50°, Earth = 28°, Wind = 165°;
  crest glyphs for all 6 exist ahead of the remaining archetypes.
- **Elemental FX language (2026-12-21, `20261221-glsl-elemental-fx`)**:
  battle shots, impact bursts/rings, charge orbs, and floor decals are
  procedural GLSL, with no bitmap textures or sampled assets. Every effect
  reads its element hue/tint from the single-sourced element palette (unknown
  or neutral elements use the neutral fallback mode) and presents as a
  luminous Fresnel core, flowing ribbon trail, expanding impact ring, or
  procedural floor decal that stays legible against the neutral arena floor
  without masking creature silhouettes. Reduced motion keeps those visuals
  visible but freezes shader time and suppresses new bursts, decals, and
  charge orbs; hit-stop and hidden-tab pause hold every shader clock without
  snapping.
- **Broadcast arena visual language (2026-12-21,
  `20261221-glsl-arena-pass`)**: the competition set is a rebuilt procedural
  broadcast bowl with ranch warmth: a neutral slate court with cream markings
  and trim, warm gold barrier/fascia trim and fixture banks, cool slate stands
  and readable mid-tone crowd capsules, plus texture-free shader haze (shell,
  light cones, dust motes). The arena grade stays cinematic but guarded:
  subtle teal/amber split-tone, low contrast/saturation lift, soft vignette
  and fine grain - never enough to muddy the neutral floor, fighter
  silhouettes, elemental FX, or floor decals. No sponsor branding, textures,
  bitmap assets, or dependencies; canonical element hues and glyphs remain
  single-sourced in `apps/client/src/ui/element.ts`. Reduced motion freezes
  ambient crowd sway/bob, haze drift and motes, suppresses venue
  pulses/flaring while keeping the static bowl, haze and grade visible, and
  keeps arena swaps instant; hidden-tab pause/resume holds the shared clock
  without a snap. Arena motion adds no camera shake or flash beyond the
  existing reduced-motion-gated presentation.
- **Creature FX language (2026-12-22,
  `20261222-glsl-evolution-shimmer`)**: creature cosmetics are procedural
  GLSL injected into the existing Lambert material seam, with no textures,
  standalone assets, or dependencies. Only the rare `gilded` look carries the
  shimmer (glint/sheen plus dissolve edge); non-gilded creatures keep the
  stock program except for the growth-evolution dissolve/reconstruct seam.
  The ranch growth ceremony dissolves the outgoing creature through its glow,
  swaps at the settle peak, and reconstructs the new form over 0.6s; the
  graduation send-off reuses the ceremony with no dissolve. Both arena sides
  gild gilded fighters, preserving branch tint, hit-flash base restoration,
  vertex colors, shadows, and fog; previews and gallery hosts never attach
  FX. Shader time is shared with the atmosphere clock and freezes with
  reduced motion or hidden-tab pause; reduced motion also swaps
  instantly, shows only the static sheen, and adds no camera shake or flash.
  All modules stay within the 16 KB cap and frame timings are diagnostic
  evidence only, never a CI gate.
- **Spectator arena camera (2026-12-23, `20261222-arena-spectator-view`;
  amended 2026-12-30, `20261230-dense-battle-hitstop-camera`)**:
  new players start in Spectator, a wide establishing shot of the full arena
  with viewport-aspect compensation and no entry beat, tracking, or cuts. Under
  full motion, neutral combat holds the wide base shot while big hits layer
  restrained containment-safe camera shake (`0.65×`) and KOs ease in a subtle
  containment-safe slow-zoom (`≤12%`). Reduced motion keeps the fixed Spectator
  framing with zero shake, zoom, or flash. It must keep both fighters, their
  silhouettes, elemental FX, floor markings, and decals readable on desktop and
  at the 393px phone bar.
  Settings always renders the "Arena camera" control when opened (never gated
  to an arena-only context), shows the current mode as visible text and names
  the current and next mode in its accessible label
  (Spectator -> Cinematic -> Broadcast -> Spectator), never relies on colour
  or `aria-pressed` alone, applies the chosen mode immediately to the live
  arena, and persists it across reloads and ranch<->arena transitions (save
  v27). Cinematic and Broadcast remain available, and existing saves keep their
  chosen mode; reduced motion keeps the fixed Spectator framing and adds no
  camera shake or flash. Frame timings are diagnostic evidence only, never a CI
  gate.
- **Arena visibility & battle HUD contract (2026-12-29,
  `20261229-arena-visibility-camera-hud-fix`)**: battle HUD overlays stay
  transparent (no full-screen dark scrim or `backdrop-filter`), so the neutral
  court, crowd, and fighter silhouettes remain unobscured. Bloom stays subtle
  (threshold `0.88`, strength `0.26`), and all combat FX scale from rendered
  body size (`MM_TO_WORLD = 0.0008`, flash shell ≤`0.42`, burst peak ≤`0.45`
  world units, telegraph wedges clipped inside the court) without ever washing
  out >30% of the viewport. Spectator keeps both fighters ≥75 px on desktop and
  ≥55 px on phone with the upper stands visible; Broadcast and Cinematic glide
  smoothly, and clinch separation always uses rendered body radii.
  On mobile battle screens (Spar and Cup), no HUD panel may overlap another
  interactive panel or the fighters' action area, every touch target is ≥44 px,
  and all HUD text is ≥11 px. Announcer callouts stay short (no movement
  filler within 1.2 s of an impact) and wrap within two lines; the VS
  rangefinder tracks distance bidirectionally. Pause, hidden-tab, and hit-stop
  hold atmosphere, arena, and creature-FX shader clocks without snapping, and
  reduced motion suppresses new flashes and bursts.
- **UI**: flat panels over the 3D scene; big touchable targets; rank/ladder
  visuals echo a field-guide scorebook as much as a sports league.
- **UI amendment (2026-12-20, `20261220-espresso-trailkeeper-ui` — Espresso
  Trailkeeper; supersedes the 2026-10-12 Broadcast HUD Overhaul amendment)**:
  all player-facing surfaces use the Espresso visual system from one token
  source (`apps/client/src/ui/tokens.css`) and shared primitives
  (`apps/client/src/ui/kit.ts` + `ui/kit.css`). Palette: warm Espresso
  surfaces (`#18110c` base, `#0c0806` deep, `#2b1f15` soft) with parchment
  ivory/mist text, lantern-gold accents, moss and ember signals. Typography:
  Gloock display headings and Karla body copy, bundled locally as woff2 with
  `font-display: swap` and system fallback stacks — no remote font requests.
  The ranch wears the Trailkeeper top bar (identity, day/AP sun-path meter,
  Book/Stable/Gear rail) and the bottom Compass Ribbon (partner plate, care
  actions, tonight's training, Advance Day); overlays use a shared sheet
  frame. The mockup's inset hairline frame and edge vignette never ship, and
  no theme hexes live outside `tokens.css`. Motion stays restrained and honours
  both the in-game reduced-motion setting and `prefers-reduced-motion`.
  Element hues/glyphs stay single-sourced in `apps/client/src/ui/element.ts`;
  all 6 element crests exist as glyphs ahead of their archetypes.
- **Creature variation (decided 2026-10-09)**: "Wild" — same-species
  individuals may look strongly different (aggressive proportion jitter
  ±20-30%, multiple signature-part style swaps, rare near-bound mutant
  builds from seeds). Species identity is carried by the archetype
  contract (topology, rig, type hue), which is never seed-touchable.
  Seeds can also roll **rare cosmetic tiers** (e.g. 1-in-N gilded/albino
  markings) as a collection hook; rarity is cosmetic only and never
  affects stats.

## UX Principles
1. **Never block on the clock.** Accelerated days tick while playing, but the
   player can always pause/plan — no real-time penalties.
2. **Preparation is the fun — make it legible.** Every pre-battle decision
   (training, moves, loadout) shows a plain-language preview of its effect.
3. **Respect the watch.** Auto-battles must be *entertaining to watch*:
   readable animations, dramatic pacing, no skip-by-default (offer fast-forward).
4. **Discovered, not hidden.** Partially-hidden evolution thresholds always
   provide direction (hints), never dead ends.
5. **Death-free stakes.** Failure states are setbacks (rank, form, condition),
   not loss of the creature.
6. **Session-friendly.** A meaningful play session is 5-15 minutes; the game
   autosaves constantly and resumes in ≤5 seconds.
7. **Desktop-first, keyboard+mouse primary**; every screen reachable in ≤2
   clicks from the ranch.
8. **The mobile bar — fully playable at 393px in both orientations.** The
   design posture stays desktop-first; mobile is an adaptation of the same
   screens, not a redesign. A screen passes the bar at 393×852 and 852×393
   when: there is no horizontal page scroll; no panel occludes an
   interactive element or the scene's action area; all text is at readable
   size; and the browser console stays clean.

## Accessibility & Inclusion
- Color is never the only carrier of meaning (type icons + color).
- Readable default font sizes; no essential info conveyed by tiny text.
- Reduced-motion setting disables camera shake and flash effects.
- The Arena camera control names its current and next mode in visible and
  accessible text; camera mode is never conveyed by colour or
  `aria-pressed` alone.
- All gameplay achievable without precise timing (no dexterity gates).

## Content Boundaries
- Original IP only — no Pokémon/Digimon names, designs, or likenesses.
- Cartoon-safe violence: battles are sporty contests, no gore/blood.
