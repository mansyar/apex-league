import * as THREE from "three"
import type { CameraIntent } from "../director"
import {
  type ActionFramingPose,
  establishingFraming,
  safeSpectatorKoZoom,
  spectatorFraming,
  type TrackedFraming,
  trackedActionFraming,
  trackedFrameContainsPair,
} from "../scene-logic/framing"
import { createOrbitInput } from "./input"
import {
  ACTION_FRAMING,
  ARENA_FRAMING,
  ARENA_SHAKE_DECAY,
  BASE_FOV,
  MAX_ARENA_SHAKE,
  SPECTATOR_KO_ZOOM_EASE,
  SPECTATOR_SHAKE_SCALE,
} from "./presets"
import { createCameraShake } from "./shake"
import type { ArenaStyle, CameraMode, OrbitCameraRig } from "./types"

/**
 * Camera rig: ranch orbit, arena handover, creature track, cinematic cuts.
 * Input/shake/framing/presets live in their own modules. Arena has a tracked
 * ACTION shot (also used under reduced motion) and a 0.75 s wide ESTABLISHING
 * entry beat. Every arena action frame installs pose and lens together: the
 * tight FOV must never be paired with an eased wide pose, or a fighter at the
 * frame edge is cropped.
 */

/** Fallback height (tallest authored body); live casts feed Box3 heights. */
const FALLBACK_BODY_HEIGHT = 1

/** Authored rest lane (OPENING_GAP_MM * MM_TO_WORLD) until live feed. */
const REST_X = 1.6

/** Frame-rate-independent easing rates (higher = snappier). */
const BROADCAST_EASE = 12
const CINEMATIC_EASE = 10

/** Director angle bounds keep eased swings inside the containment solve. */
const MAX_AZIMUTH_DELTA = 0.45
const MAX_ELEVATION_DELTA = 0.14
const MAX_RADIUS_MULT = 1.35

export function createOrbitCamera(
  camera: THREE.PerspectiveCamera,
  canvas: HTMLElement,
): OrbitCameraRig {
  let cameraMode: CameraMode = "ranch"
  let arenaStyle: ArenaStyle = "broadcast"
  let directorIntent: CameraIntent | null = null
  // Arena entry is a fixed-duration wide beat, then a cut to tracked action.
  let establishingStart: number | null = null
  let establishingDone = false
  let intentAt = 0
  let savedOrbit = { azimuth: 0, elevation: 0, radius: 0 }
  const target = new THREE.Vector3(0, 0.8, 0)
  const orbit = { azimuth: 0.567, elevation: 0.326, radius: 6.9 }
  const focusA = { x: -REST_X, z: 0 }
  const focusB = { x: REST_X, z: 0 }
  let heightA = FALLBACK_BODY_HEIGHT
  let heightB = FALLBACK_BODY_HEIGHT
  // Live ground-plane half-widths; zero keeps hand-built intents legacy.
  let bodyRadiusA = 0
  let bodyRadiusB = 0
  // Bounded arena punch, applied after the glide so it never random-walks.
  let arenaShakeAmp = 0
  // Subtle eased zoom fraction for full-motion spectator KO beats.
  let koZoom = 0
  // Reusable scratch vectors (no per-frame allocations).
  const focusPoint = new THREE.Vector3()
  const directorDesired = new THREE.Vector3()
  const directorLook = new THREE.Vector3()

  const clamp = (v: number, lo: number, hi: number): number =>
    Math.min(hi, Math.max(lo, v))

  let viewportAspect = canvas.clientWidth / (canvas.clientHeight || 1)
  const viewAspect = (): number =>
    canvas.clientWidth > 0
      ? canvas.clientWidth / (canvas.clientHeight || 1)
      : viewportAspect

  const setFov = (fov: number): void => {
    if (camera.fov === fov) return
    camera.fov = fov
    camera.updateProjectionMatrix()
  }

  const applyOrbit = (): void => {
    camera.position.set(
      target.x +
        orbit.radius * Math.cos(orbit.elevation) * Math.sin(orbit.azimuth),
      target.y + orbit.radius * Math.sin(orbit.elevation),
      target.z +
        orbit.radius * Math.cos(orbit.elevation) * Math.cos(orbit.azimuth),
    )
    camera.lookAt(target)
  }
  applyOrbit()

  const input = createOrbitInput({
    canvas,
    mode: () => cameraMode,
    orbit,
    applyOrbit,
  })
  const shake = createCameraShake({ camera })

  /**
   * Tracked action pose; director swings steer angles/look, then attenuate
   * until the animated pair envelopes stay inside the frustum.
   */
  const actionFrame = (
    azimuthDelta = 0,
    elevationDelta = 0,
    look?: { x: number; y: number; z: number },
    radiusMult = 1,
  ): TrackedFraming => {
    const az = clamp(azimuthDelta, -MAX_AZIMUTH_DELTA, MAX_AZIMUTH_DELTA)
    const el = clamp(elevationDelta, -MAX_ELEVATION_DELTA, MAX_ELEVATION_DELTA)
    const mult = clamp(radiusMult, 1, MAX_RADIUS_MULT)
    const aspect = viewAspect()
    for (let scale = 1; scale > 0.01; scale *= 0.5) {
      const pose: ActionFramingPose = {
        azimuth: ACTION_FRAMING.azimuth,
        elevation: ACTION_FRAMING.elevation + el * scale,
        // High dramatic looks are clamped to the rendered bodies' midpoint.
        targetY: look
          ? Math.min(look.y, ACTION_FRAMING.targetY)
          : ACTION_FRAMING.targetY,
        fov: BASE_FOV,
        margin: ACTION_FRAMING.margin,
        minRadius: ACTION_FRAMING.minRadius * (1 + (mult - 1) * scale),
        maxRadius: ACTION_FRAMING.maxRadius * (1 + (mult - 1) * scale),
        azimuthDelta: az * scale,
      }
      const aim = look
        ? {
            x:
              (focusA.x + focusB.x) / 2 +
              (look.x - (focusA.x + focusB.x) / 2) * scale,
            z:
              (focusA.z + focusB.z) / 2 +
              (look.z - (focusA.z + focusB.z) / 2) * scale,
          }
        : undefined
      const frame = trackedActionFraming(
        aspect,
        focusA,
        focusB,
        pose,
        heightA,
        heightB,
        aim,
        bodyRadiusA,
        bodyRadiusB,
      )
      if (
        frame.fov >= 15 &&
        frame.fov <= BASE_FOV &&
        trackedFrameContainsPair(
          frame,
          aspect,
          focusA,
          focusB,
          heightA,
          heightB,
          bodyRadiusA,
          bodyRadiusB,
        )
      ) {
        return frame
      }
    }
    // Fallback: base containment-safe pose.
    const base = trackedActionFraming(
      aspect,
      focusA,
      focusB,
      {
        azimuth: ACTION_FRAMING.azimuth,
        elevation: ACTION_FRAMING.elevation,
        targetY: ACTION_FRAMING.targetY,
        fov: BASE_FOV,
        margin: ACTION_FRAMING.margin,
        minRadius: ACTION_FRAMING.minRadius,
        maxRadius: ACTION_FRAMING.maxRadius,
      },
      heightA,
      heightB,
      undefined,
      bodyRadiusA,
      bodyRadiusB,
    )
    return base
  }

  const desiredPosition = (frame: TrackedFraming, out: THREE.Vector3): void => {
    out.set(
      frame.targetX +
        frame.radius * Math.cos(frame.elevation) * Math.sin(frame.azimuth),
      frame.targetY + frame.radius * Math.sin(frame.elevation),
      frame.targetZ +
        frame.radius * Math.cos(frame.elevation) * Math.cos(frame.azimuth),
    )
  }

  /**
   * Move toward a resolved orbit pose. When `guard` is set (action glides),
   * snap to the containment-safe pose if an intermediate lerp would crop a
   * live fighter — e.g. after a discrete separation-candidate jump.
   */
  const glide = (
    frame: TrackedFraming,
    k: number,
    cut: boolean,
    guard = false,
  ): void => {
    directorLook.set(frame.targetX, frame.targetY, frame.targetZ)
    desiredPosition(frame, directorDesired)
    if (cut) {
      camera.position.copy(directorDesired)
      target.copy(directorLook)
    } else {
      // Frame-rate-independent film glide.
      camera.position.lerp(directorDesired, k)
      target.lerp(directorLook, k)
      if (guard) {
        const delta = camera.position.clone().sub(target)
        const contained = trackedFrameContainsPair(
          {
            ...frame,
            targetX: target.x,
            targetY: target.y,
            targetZ: target.z,
            azimuth: Math.atan2(delta.x, delta.z),
            elevation: Math.asin(delta.y / Math.max(delta.length(), 1e-6)),
            radius: delta.length(),
          },
          viewAspect(),
          focusA,
          focusB,
          heightA,
          heightB,
          bodyRadiusA,
          bodyRadiusB,
        )
        if (!contained) {
          camera.position.copy(directorDesired)
          target.copy(directorLook)
        }
      }
    }
    setFov(frame.fov)
    camera.lookAt(target)
  }

  /** Bounded, decaying punch offset layered on the resolved arena pose. */
  const applyShake = (
    t: number,
    dt: number,
    enabled: boolean,
    scale = 1,
  ): void => {
    if (!enabled || arenaShakeAmp <= 0.001) {
      arenaShakeAmp = 0
      return
    }
    arenaShakeAmp *= Math.exp(-ARENA_SHAKE_DECAY * dt)
    if (arenaShakeAmp <= 0.001) {
      arenaShakeAmp = 0
      return
    }
    const amp = arenaShakeAmp * scale
    camera.position.x += Math.sin(t * 26) * amp
    camera.position.y += Math.cos(t * 33.8) * amp * 0.6
  }

  /** The wide venue shot: every painted corner, stable and shake-free. */
  const applyEstablishing = (): void => {
    const wide = establishingFraming(viewAspect())
    orbit.azimuth = ARENA_FRAMING.azimuth
    orbit.elevation = ARENA_FRAMING.elevation
    orbit.radius = wide.radius
    target.set(0, ARENA_FRAMING.targetY, 0)
    setFov(wide.fov)
    applyOrbit()
  }

  /** Spectator holds the wide venue shot (subtle zoom allowed on KO). */
  const applySpectator = (zoom = 0): void => {
    const wide = spectatorFraming(viewAspect())
    orbit.azimuth = wide.azimuth
    orbit.elevation = wide.elevation
    orbit.radius = wide.radius * (1 - zoom)
    target.set(wide.targetX, wide.targetY, wide.targetZ)
    setFov(wide.fov)
    applyOrbit()
  }

  const setMode = (mode: CameraMode): void => {
    if (cameraMode === mode) return
    cameraMode = mode
    arenaShakeAmp = 0
    koZoom = 0
    // Re-frame outright; drop stale shake and any armed drag gesture.
    shake.clear()
    input.clearGesture()
    if (mode === "arena") {
      savedOrbit = { ...orbit }
      establishingStart = null
      if (arenaStyle === "spectator") {
        // Spectator has no entry beat: the fixed wide pose is already final.
        establishingDone = true
        applySpectator()
      } else {
        // Wide establishing beat; the rig's clock is supplied by updateArena.
        applyEstablishing()
        establishingDone = false
      }
    } else {
      establishingDone = true
      Object.assign(orbit, savedOrbit)
      // Reset full aim; a director may have left it tracking a fighter.
      target.set(0, 0.8, 0)
      setFov(BASE_FOV)
      applyOrbit()
    }
  }

  const setArenaStyle = (style: ArenaStyle): void => {
    if (style === arenaStyle) return
    arenaStyle = style
    if (style === "spectator") {
      // Drop any live director shot and cut straight to the fixed wide pose.
      directorIntent = null
      koZoom = 0
      if (cameraMode === "arena") {
        establishingStart = null
        establishingDone = true
        arenaShakeAmp = 0
        shake.reset()
        applySpectator()
      }
      return
    }
    // Style switch after the entry beat is a composition change: cut to a
    // measured pose. During the beat the wide shot stays undisturbed.
    if (cameraMode === "arena" && establishingDone) {
      arenaShakeAmp = 0
      koZoom = 0
      glide(actionFrame(), 1, true)
    }
    if (style === "broadcast") directorIntent = null
  }

  const applyDirectorIntent = (intent: CameraIntent): void => {
    directorIntent = intent
    intentAt = performance.now()
    // The intent is also the live pair feed; five-field literals keep rest.
    if (intent.focusA && intent.focusB) {
      focusA.x = intent.focusA.x
      focusA.z = intent.focusA.z
      focusB.x = intent.focusB.x
      focusB.z = intent.focusB.z
    }
    // Live heights; omitted values keep the authored-height fallback.
    const ha = intent.heightA
    const hb = intent.heightB
    if (ha !== undefined && Number.isFinite(ha) && ha > 0) heightA = ha
    if (hb !== undefined && Number.isFinite(hb) && hb > 0) heightB = hb
    const ra = intent.bodyRadiusA
    const rb = intent.bodyRadiusB
    if (ra !== undefined && Number.isFinite(ra) && ra > 0) bodyRadiusA = ra
    if (rb !== undefined && Number.isFinite(rb) && rb > 0) bodyRadiusB = rb
  }

  const track = (away: boolean, x: number, z: number, dt: number): void => {
    focusPoint.set(away ? x : 0, 0.8, away ? z : 0)
    target.lerp(focusPoint, 1 - Math.exp(-2.5 * dt))
    applyOrbit()
  }

  const updateArena = (t: number, dt: number, reducedMotion: boolean): void => {
    if (cameraMode !== "arena") {
      shake.update(t, dt, cameraMode)
      return
    }
    // Legacy shake writes to a stale pre-glide anchor; suppress it and use
    // the bounded post-glide offset below instead.
    shake.reset()
    // Frame-rate-independent damping; a coarse 0.5 s step must still settle
    // onto the containment-safe pose instead of lingering mid-glide.
    const dtSafe = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 1) : 1 / 60
    if (arenaStyle === "spectator") {
      establishingStart = null
      establishingDone = true
      if (reducedMotion) {
        arenaShakeAmp = 0
        koZoom = 0
        applySpectator()
        return
      }
      directorIntent =
        directorIntent !== null && performance.now() - intentAt < 400
          ? directorIntent
          : null
      const goal = safeSpectatorKoZoom(
        directorIntent?.koProgress,
        viewAspect(),
        focusA,
        focusB,
        heightA,
        heightB,
        bodyRadiusA,
        bodyRadiusB,
      )
      koZoom +=
        (goal - koZoom) * (1 - Math.exp(-SPECTATOR_KO_ZOOM_EASE * dtSafe))
      if (goal === 0 && koZoom < 0.0005) koZoom = 0
      applySpectator(koZoom)
      applyShake(t, dtSafe, true, SPECTATOR_SHAKE_SCALE)
      return
    }
    if (reducedMotion) {
      establishingStart = null
      establishingDone = true
      arenaShakeAmp = 0
      glide(actionFrame(), 1, true)
      return
    }
    if (!establishingDone) {
      if (establishingStart === null) establishingStart = t
      if (t - establishingStart < 0.75) {
        arenaShakeAmp = 0
        applyEstablishing()
        return
      }
      establishingDone = true
    }
    directorIntent =
      directorIntent !== null && performance.now() - intentAt < 400
        ? directorIntent
        : null
    if (arenaStyle === "cinematic" && directorIntent) {
      const intent = directorIntent
      // Eased director grammar: bounded azimuth swing (including the KO
      // orbit sweep), elevation lift, victim look and wide-beat radius.
      const frame = actionFrame(
        intent.azimuthDelta,
        intent.elevationDelta,
        intent.look,
        intent.radiusMult,
      )
      const cut = intent.cut
      if (cut) arenaShakeAmp = 0
      glide(frame, cut ? 1 : 1 - Math.exp(-CINEMATIC_EASE * dtSafe), cut, true)
      applyShake(t, dtSafe, !cut)
      return
    }
    // Broadcast: steady elevated eye-point tracking, smoothly damped.
    glide(actionFrame(), 1 - Math.exp(-BROADCAST_EASE * dtSafe), false, true)
    applyShake(t, dtSafe, true)
  }

  return {
    mode: () => cameraMode,
    setMode,
    setArenaStyle,
    applyDirectorIntent,
    shake(strength) {
      // Bounded cosmetic punch layered after the glide (never crops a body).
      if (Number.isFinite(strength) && strength > 0 && cameraMode === "arena") {
        arenaShakeAmp = Math.min(
          MAX_ARENA_SHAKE,
          Math.max(arenaShakeAmp, strength),
        )
      }
      shake.shake(strength)
    },
    resetShake() {
      arenaShakeAmp = 0
      shake.reset()
    },
    track,
    updateArena,
    /** Resize cuts to a containment-safe action pose (pose + lens together);
     * the next update re-applies any fresh director intent. */
    resize(width: number, height: number): void {
      viewportAspect = width / (height || 1)
      if (cameraMode === "arena") {
        if (arenaStyle === "spectator") {
          establishingStart = null
          establishingDone = true
          arenaShakeAmp = 0
          koZoom = 0
          applySpectator()
        } else {
          establishingDone = true
          arenaShakeAmp = 0
          glide(actionFrame(), 1, true)
        }
      } else {
        setFov(BASE_FOV)
      }
    },
    dispose() {
      input.dispose()
    },
  }
}
