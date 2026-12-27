/**
 * Roster Wave 2, Wave 5, and Wave 6 motion profiles, split out of choreo.ts to
 * keep that module inside the 16 KB client cap. The body-language identities
 * follow the same 12-knob contract as the arena's original profiles.
 */
import type { BodyProfile } from "./choreo"

export const WAVE_PROFILES: Record<string, BodyProfile> = {
  // A thornvolt darts on springy half-steps, hums with a quick idle tremor,
  // and lashes out from a tight coil into a sharp, high-commit strike.
  sprite: {
    gaitAmp: 1.3,
    gaitFreq: 1.5,
    leanPitch: 1.3,
    swayAmp: 0.025,
    swayFreq: 1.55,
    breathAmp: 0.8,
    breathFreq: 1.45,
    hurtMult: 0.8,
    staggerMult: 0.7,
    windupMult: 0.55,
    recoilMult: 1.35,
    strikeMult: 1.5,
  },
  // A siltback lumbers on a low, heavy tread with a slow deep breath; it
  // barely flinches, coils a long time, then commits the whole stone frame.
  golem: {
    gaitAmp: 1.4,
    gaitFreq: 0.65,
    leanPitch: 0.65,
    swayAmp: 0.009,
    swayFreq: 0.6,
    breathAmp: 1.35,
    breathFreq: 0.55,
    hurtMult: 0.6,
    staggerMult: 0.55,
    windupMult: 1.55,
    recoilMult: 1.1,
    strikeMult: 1.4,
  },
  // An emberwing flits on a near-weightless stride, sways on a slow hot
  // updraft, and dives from a short coil into a fast skirmishing strike.
  wing: {
    gaitAmp: 0.9,
    gaitFreq: 1.4,
    leanPitch: 1.45,
    swayAmp: 0.021,
    swayFreq: 0.95,
    breathAmp: 0.7,
    breathFreq: 1.3,
    hurtMult: 0.85,
    staggerMult: 0.75,
    windupMult: 0.65,
    recoilMult: 1.25,
    strikeMult: 1.35,
  },
  // A loam badger lumbers low and broad with a rooted idle sway; it takes a
  // blow calmly, winds up deep, and drives forward through the strike.
  badger: {
    gaitAmp: 1.15,
    gaitFreq: 0.72,
    leanPitch: 0.72,
    swayAmp: 0.013,
    swayFreq: 0.68,
    breathAmp: 1.28,
    breathFreq: 0.62,
    hurtMult: 0.72,
    staggerMult: 0.68,
    windupMult: 1.42,
    recoilMult: 1.02,
    strikeMult: 1.32,
  },
  // A surge frog bounds on bright springy hops with a buzzing idle tremor,
  // coils quickly, and snaps out into a sharp electric strike.
  frog: {
    gaitAmp: 1.45,
    gaitFreq: 1.48,
    leanPitch: 1.22,
    swayAmp: 0.026,
    swayFreq: 1.42,
    breathAmp: 0.92,
    breathFreq: 1.38,
    hurtMult: 0.88,
    staggerMult: 0.82,
    windupMult: 0.62,
    recoilMult: 1.32,
    strikeMult: 1.42,
  },
  // A flint pangolin trots steady behind its plates, leans hard into rushes,
  // absorbs flinches, and finishes with a compact high-weight slam.
  pangolin: {
    gaitAmp: 0.98,
    gaitFreq: 1.02,
    leanPitch: 1.12,
    swayAmp: 0.015,
    swayFreq: 0.88,
    breathAmp: 1.12,
    breathFreq: 0.92,
    hurtMult: 0.68,
    staggerMult: 0.62,
    windupMult: 1.18,
    recoilMult: 0.92,
    strikeMult: 1.48,
  },
  // A cinder phoenix rises on a slow, buoyant stride with a wide solar sway;
  // it absorbs a blow calmly, gathers a long flame coil, and answers with a
  // heavy falling strike.
  phoenix: {
    gaitAmp: 1.08,
    gaitFreq: 0.78,
    leanPitch: 1.05,
    swayAmp: 0.032,
    swayFreq: 0.74,
    breathAmp: 1.24,
    breathFreq: 0.68,
    hurtMult: 0.7,
    staggerMult: 0.64,
    windupMult: 1.5,
    recoilMult: 1.06,
    strikeMult: 1.44,
  },
  // A reef serpent glides low with a rolling tide sway and a deep slow breath;
  // it coils before pulling the whole current into one sweeping strike.
  serpent: {
    gaitAmp: 0.86,
    gaitFreq: 0.62,
    leanPitch: 0.84,
    swayAmp: 0.037,
    swayFreq: 0.52,
    breathAmp: 1.42,
    breathFreq: 0.52,
    hurtMult: 0.64,
    staggerMult: 0.58,
    windupMult: 1.58,
    recoilMult: 0.96,
    strikeMult: 1.38,
  },
  // A zephyr lynx steps lightly on quick cloud-footed bounds with a crisp
  // idle sway, coils short, and cuts in with a sharp angled strike.
  lynx: {
    gaitAmp: 1.38,
    gaitFreq: 1.38,
    leanPitch: 1.32,
    swayAmp: 0.018,
    swayFreq: 1.58,
    breathAmp: 0.76,
    breathFreq: 1.52,
    hurtMult: 0.92,
    staggerMult: 0.86,
    windupMult: 0.58,
    recoilMult: 1.4,
    strikeMult: 1.36,
  },
  // A bloom stag paces on tall, measured steps with a gentle petal sway; it
  // takes a hit squarely, lowers its antlers through a long windup, and drives
  // home a broad strike.
  stag: {
    gaitAmp: 1.02,
    gaitFreq: 0.7,
    leanPitch: 0.92,
    swayAmp: 0.011,
    swayFreq: 0.76,
    breathAmp: 1.18,
    breathFreq: 0.6,
    hurtMult: 0.74,
    staggerMult: 0.66,
    windupMult: 1.46,
    recoilMult: 0.88,
    strikeMult: 1.52,
  },
  // A thunder wisp flickers on a quick, weightless hop with a charged tremor;
  // it winds up in a blink and snaps out a bright, high-recoil arc.
  wisp: {
    gaitAmp: 1.52,
    gaitFreq: 1.56,
    leanPitch: 1.42,
    swayAmp: 0.029,
    swayFreq: 1.56,
    breathAmp: 0.62,
    breathFreq: 1.56,
    hurtMult: 0.96,
    staggerMult: 0.9,
    windupMult: 0.52,
    recoilMult: 1.52,
    strikeMult: 1.28,
  },
  // A basalt rhino plants four pillar legs in a low stone roll; it shrugs off
  // flinches, builds a heavy head of steam, and follows through on the charge.
  rhino: {
    gaitAmp: 0.82,
    gaitFreq: 0.58,
    leanPitch: 0.78,
    swayAmp: 0.007,
    swayFreq: 0.52,
    breathAmp: 1.5,
    breathFreq: 0.54,
    hurtMult: 0.56,
    staggerMult: 0.5,
    windupMult: 1.58,
    recoilMult: 0.84,
    strikeMult: 1.58,
  },
}
