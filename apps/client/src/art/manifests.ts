/**
 * Client artifact-manifest registry for Roster Wave 6 (20261227-roster-wave-6).
 * The 18 new seed-42 GLB+manifest baselines are indexed by archetype and stage;
 * committed GLBs stay determinism baselines (the runtime voxel pipeline remains
 * procedural). Every row is pinned to its committed manifest in
 * manifests.test.ts.
 */

export interface ArtifactManifestRef {
  readonly path: string
  readonly glbHash: string
  readonly triCount: number
}

/** The six Wave 6 archetypes, in registry order. */
export const WAVE6_ARTIFACT_ARCHETYPES = [
  "phoenix",
  "serpent",
  "lynx",
  "stag",
  "wisp",
  "rhino",
] as const

/** The three artifact stages, in maturity order. */
export const ARTIFACT_STAGES = ["baby", "juvenile", "champion"] as const

export const WAVE6_ARTIFACT_MANIFESTS: Readonly<
  Record<string, ArtifactManifestRef>
> = Object.freeze({
  "phoenix:baby": Object.freeze({
    path: "artifacts/phoenix-42.glb",
    glbHash: "88d2f4b60b12bcb3751bd2998dc02948010c202292a757cf4908f1b860a2ec12",
    triCount: 1964,
  }),
  "phoenix:juvenile": Object.freeze({
    path: "artifacts/phoenix-42-juvenile.glb",
    glbHash: "335e26a164077b13f612e93529c0719464918ec802be4794851aec2b0a64cf15",
    triCount: 1972,
  }),
  "phoenix:champion": Object.freeze({
    path: "artifacts/phoenix-42-champion.glb",
    glbHash: "14562e6938f69525c0c148bc058ab85ba48c71eb2a6b03b66b8233dcdfd14e6e",
    triCount: 2114,
  }),
  "serpent:baby": Object.freeze({
    path: "artifacts/serpent-42.glb",
    glbHash: "9c47c1b8bae04897d350670ffede0788228390d260452730763275ff93b0fbcc",
    triCount: 1496,
  }),
  "serpent:juvenile": Object.freeze({
    path: "artifacts/serpent-42-juvenile.glb",
    glbHash: "78569ce4c4eb8336fadff3473a9269bd89cb1a75597faeeb074a9f9d1c95b91b",
    triCount: 1524,
  }),
  "serpent:champion": Object.freeze({
    path: "artifacts/serpent-42-champion.glb",
    glbHash: "f68b9596d96d864b33a6f9fa09d102bd9ba621e16753f10959c7b1620309e0ac",
    triCount: 1598,
  }),
  "lynx:baby": Object.freeze({
    path: "artifacts/lynx-42.glb",
    glbHash: "07fd22f075f9f9257e70f81bf6376ae2fac05d5d5a48505b38da0d9b049a2a00",
    triCount: 1946,
  }),
  "lynx:juvenile": Object.freeze({
    path: "artifacts/lynx-42-juvenile.glb",
    glbHash: "4c56d36193e9d7123fc3b505d6a9878ad993279c845ab18327ca17476f8b957c",
    triCount: 1924,
  }),
  "lynx:champion": Object.freeze({
    path: "artifacts/lynx-42-champion.glb",
    glbHash: "adac629a3ad6ee42b48df00e4b382a27985c4c570410657eb0e3367b9b3bc173",
    triCount: 2056,
  }),
  "stag:baby": Object.freeze({
    path: "artifacts/stag-42.glb",
    glbHash: "7100ad51ed96a0cfae636b025e7fc8a3c56286c28a9e15135917cd4697799de7",
    triCount: 2062,
  }),
  "stag:juvenile": Object.freeze({
    path: "artifacts/stag-42-juvenile.glb",
    glbHash: "70af58b83227c66fe3953932eb8a235b49d60b392fbfa68f2b723d3780249347",
    triCount: 2078,
  }),
  "stag:champion": Object.freeze({
    path: "artifacts/stag-42-champion.glb",
    glbHash: "6010602c776715ab07a1893f98ba173e4e89a34e344462d3fc82864449c6e5b7",
    triCount: 2220,
  }),
  "wisp:baby": Object.freeze({
    path: "artifacts/wisp-42.glb",
    glbHash: "e74593da9487d917b54cc30fb517152d533d2e21c6d240ec68b50487fd81621e",
    triCount: 1704,
  }),
  "wisp:juvenile": Object.freeze({
    path: "artifacts/wisp-42-juvenile.glb",
    glbHash: "14da6ddce4d1eba76e064edaab430fd996e350096cb3292c4381b6332c4f9d38",
    triCount: 1770,
  }),
  "wisp:champion": Object.freeze({
    path: "artifacts/wisp-42-champion.glb",
    glbHash: "2cae13ba7e70a0b9ab4f1c4bddacc8993b3eabb8b1a2be96009a600193c7ca29",
    triCount: 1834,
  }),
  "rhino:baby": Object.freeze({
    path: "artifacts/rhino-42.glb",
    glbHash: "860147be30ac5d29aa3b0e918daff1d4c3c06f6d2f6d90eff4b240e7cabb4f14",
    triCount: 1888,
  }),
  "rhino:juvenile": Object.freeze({
    path: "artifacts/rhino-42-juvenile.glb",
    glbHash: "6418dcc584f8237071918670c2ef38c664c46fd015b7ff072082a0acddafbcf4",
    triCount: 2022,
  }),
  "rhino:champion": Object.freeze({
    path: "artifacts/rhino-42-champion.glb",
    glbHash: "f0778f6430422073da348c220ff0067c2a514c7ac7336e37d7178bbeb5a41a8f",
    triCount: 2074,
  }),
})

/** Look up one committed seed-42 artifact baseline, or undefined when unknown. */
export function artifactManifestFor(
  archetype: string,
  stage: string,
): ArtifactManifestRef | undefined {
  return WAVE6_ARTIFACT_MANIFESTS[`${archetype}:${stage}`]
}
