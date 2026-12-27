/**
 * @apex/voxel — deterministic creature asset generator.
 *
 * Pure TypeScript only: no DOM, no Three.js, no I/O may be imported here.
 * Pipeline: archetype template + seed → DNA → SDF parts → voxel grid →
 * per-part greedy mesh → GLB with a rigid hierarchy contract.
 */

export {
  type ArchetypeDef,
  archetypes,
  type CreatureBuild,
  type Generated,
  generate,
} from "./archetype"
export {
  AXOLOTL_GRID,
  type AxolotlBuild,
  axolotlTemplate,
  buildAxolotl,
  sampleAxolotlDna,
} from "./axolotl"
export {
  BADGER_GRID,
  type BadgerBuild,
  badgerTemplate,
  buildBadger,
  sampleBadgerDna,
} from "./badger"
export {
  BOAR_GRID,
  type BoarBuild,
  boarTemplate,
  buildBoar,
  sampleBoarDna,
} from "./boar"
export {
  BOVINE_GRID,
  type BovineBuild,
  bovineTemplate,
  buildBovine,
} from "./bovine"
export {
  buildCrab,
  CRAB_GRID,
  type CrabBuild,
  crabTemplate,
  sampleCrabDna,
} from "./crab"
export {
  buildCub,
  CUB_GRID,
  type CubBuild,
  cubTemplate,
  sampleCubDna,
} from "./cub"
export { buildDrake, DRAKE_GRID, type DrakeBuild, drakeTemplate } from "./drake"
export {
  buildFalcon,
  FALCON_GRID,
  type FalconBuild,
  falconTemplate,
  sampleFalconDna,
} from "./falcon"
export {
  buildFox,
  FOX_GRID,
  type FoxBuild,
  foxTemplate,
  sampleFoxDna,
} from "./fox"
export {
  buildFrog,
  FROG_GRID,
  type FrogBuild,
  frogTemplate,
  sampleFrogDna,
} from "./frog"
export {
  buildFrond,
  FROND_GRID,
  type FrondBuild,
  frondTemplate,
  sampleFrondDna,
} from "./frond"
export {
  type ExportInput,
  exportGlb,
  GENERATOR_VERSION,
  type GlbManifest,
  VOXEL_SIZE,
} from "./glb"
export {
  buildGolem,
  GOLEM_GRID,
  type GolemBuild,
  golemTemplate,
  sampleGolemDna,
} from "./golem"
export {
  buildHeron,
  HERON_GRID,
  type HeronBuild,
  heronTemplate,
  sampleHeronDna,
} from "./heron"
export {
  buildJerboa,
  JERBOA_GRID,
  type JerboaBuild,
  jerboaTemplate,
  sampleJerboaDna,
} from "./jerboa"
export {
  buildLynx,
  LYNX_GRID,
  type LynxBuild,
  lynxTemplate,
  sampleLynxDna,
} from "./lynx"
export { type MeshePart, meshGrid } from "./mesher"
export {
  buildMole,
  MOLE_GRID,
  type MoleBuild,
  moleTemplate,
  sampleMoleDna,
} from "./mole"
export {
  buildMoth,
  MOTH_GRID,
  type MothBuild,
  mothTemplate,
  sampleMothDna,
} from "./moth"
export {
  buildOtter,
  OTTER_GRID,
  type OtterBuild,
  otterTemplate,
  sampleOtterDna,
} from "./otter"
export {
  buildPangolin,
  PANGOLIN_GRID,
  type PangolinBuild,
  pangolinTemplate,
  samplePangolinDna,
} from "./pangolin"
export {
  buildPhoenix,
  PHOENIX_GRID,
  type PhoenixBuild,
  phoenixTemplate,
  samplePhoenixDna,
} from "./phoenix"
export {
  generateProp,
  type PropBuild,
  type PropDef,
  type PropDna,
  type PropGenerated,
  props,
} from "./props"
export {
  buildRay,
  RAY_GRID,
  type RayBuild,
  rayTemplate,
  sampleRayDna,
} from "./ray"
export {
  buildRhino,
  RHINO_GRID,
  type RhinoBuild,
  rhinoTemplate,
  sampleRhinoDna,
} from "./rhino"
export { makeRng, type Rng } from "./rng"
export { sampleDna } from "./sample"
export {
  assertDnaInBounds,
  type Dna,
  type PaletteSpec,
  type ParamRange,
  type RaritySpec,
  type StyleDef,
  type Template,
  validateTemplate,
} from "./schema"
export {
  type Sdf,
  sdBox,
  sdCapsule,
  sdSphere,
  smoothUnion,
  translate,
  union,
  type Vec3,
  vec3,
} from "./sdf"
export {
  buildSmolder,
  SMOLDER_GRID,
  type SmolderBuild,
  sampleSmolderDna,
  smolderTemplate,
} from "./smolder"
export {
  buildSprite,
  SPRITE_GRID,
  type SpriteBuild,
  sampleSpriteDna,
  spriteTemplate,
} from "./sprite"
export {
  buildStag,
  STAG_GRID,
  type StagBuild,
  sampleStagDna,
  stagTemplate,
} from "./stag"
export {
  CHAMPION_MATURITY,
  JUVENILE_MATURITY,
  matureProportions,
  parseStage,
  STAGES,
  type Stage,
} from "./stage"
export {
  buildStormHound,
  STORM_HOUND_GRID,
  type StormHoundBuild,
  sampleStormHoundDna,
  stormHoundTemplate,
} from "./storm_hound"
export {
  buildTortoise,
  sampleTortoiseDna,
  TORTOISE_GRID,
  type TortoiseBuild,
  tortoiseTemplate,
} from "./tortoise"
export { bakeVertexColors, type Palette } from "./vertex-color"
export {
  type PartField,
  type Voxel,
  type VoxeledPart,
  type VoxelGrid,
  voxelize,
} from "./voxelizer"
export {
  buildWing,
  sampleWingDna,
  WING_GRID,
  type WingBuild,
  wingTemplate,
} from "./wing"
export {
  buildWisp,
  sampleWispDna,
  WISP_GRID,
  type WispBuild,
  wispTemplate,
} from "./wisp"
