import { ENGINE_PRESETS, SOUND_SIGNATURE_LABELS } from './presets';
import type {
  CylinderLayout,
  EngineConfig,
  ExhaustType,
  InductionType,
  LimiterType,
  SoundSignature,
} from './types';

const REAL_SIGNATURES: SoundSignature[] = [
  'subaru_ej',
  'mustang_coyote',
  'mustang_voodoo',
  'amg_m156',
  'amg_m177',
  'bmw_s54',
  'bmw_s58',
  'bmw_s85',
  'porsche_gt3',
  'gtr_rb26',
  'audi_rs5cyl',
  'ferrari_v8',
  'lambo_v10',
  'hellcat_v8',
];

const SHORT_SIG_NAMES: Record<SoundSignature, string> = {
  default: 'Базовый',
  subaru_ej: 'Subaru EJ257',
  mustang_coyote: 'Mustang 5.0',
  mustang_voodoo: 'Shelby Voodoo',
  amg_m156: 'AMG M156',
  amg_m177: 'AMG M177',
  bmw_s54: 'BMW M3 S54',
  bmw_s58: 'BMW M4 S58',
  bmw_s85: 'BMW V10 S85',
  porsche_gt3: 'Porsche GT3',
  gtr_rb26: 'GT-R RB26',
  audi_rs5cyl: 'Audi RS I5',
  ferrari_v8: 'Ferrari V8',
  lambo_v10: 'Lambo V10',
  hellcat_v8: 'Hellcat V8',
};

const EXHAUST_OPTIONS: ExhaustType[] = ['stock', 'sport', 'titanium', 'muscle', 'rally'];
const INDUCTION_OPTIONS: InductionType[] = ['na', 'turbo', 'supercharger'];
const LIMITER_OPTIONS: LimiterType[] = ['ignition', 'fuel', 'soft'];
const WILD_LAYOUTS: CylinderLayout[] = [
  'inline',
  'v_crossplane',
  'v_flatplane',
  'v60',
  'boxer_uel',
  'boxer_el',
  'rotary',
  'two_stroke',
];

function pick<T>(arr: readonly T[], rng: () => number): T {
  const idx = Math.floor(Math.max(0, Math.min(0.999999, rng())) * arr.length);
  return arr[idx];
}

function randRange(min: number, max: number, rng: () => number): number {
  return min + Math.max(0, Math.min(1, rng())) * (max - min);
}

function roundStep(val: number, step: number): number {
  return Math.round(val / step) * step;
}

export const RESET_SOUND_LAB_PATCH: Partial<EngineConfig> = {
  secondarySignature: 'none',
  signatureBlend: 0,
  bassGainDb: 0,
  midGrowlDb: 0,
  raspGainDb: 0,
  subHarmonicBoost: undefined,
  exhaustRip: undefined,
  exhaustSaturation: 0.5,
  pitchShiftSemitones: 0,
};

/**
 * Mode 1: "Случайный гибрид" — fuses two real-world iconic engine presets into a brand-new realistic custom engine
 * with matching geometry, induction, exhaust, and studio tone sculpting.
 */
export function generateRandomHybridEngine(
  current: EngineConfig,
  rng: () => number = Math.random
): EngineConfig {
  const iconicPresets = ENGINE_PRESETS.filter(
    (p) => p.soundSignature && p.soundSignature !== 'default'
  );
  const pool = iconicPresets.length >= 2 ? iconicPresets : ENGINE_PRESETS;
  const donorA = pick(pool, rng);
  const remaining = pool.filter((p) => p.id !== donorA.id && p.soundSignature !== donorA.soundSignature);
  const donorB = remaining.length > 0 ? pick(remaining, rng) : pick(pool, rng);

  const sigA: SoundSignature = donorA.soundSignature ?? pick(REAL_SIGNATURES, rng);
  const sigB: SoundSignature = donorB.soundSignature ?? pick(REAL_SIGNATURES, rng);
  const blend = roundStep(randRange(0.25, 0.75, rng), 0.05);

  const useADrive = rng() < 0.55;
  const geomDonor = useADrive ? donorA : donorB;
  const toneDonor = useADrive ? donorB : donorA;

  const dispL = roundStep(
    Math.max(0.6, Math.min(10.0, (donorA.displacementL * (1 - blend) + donorB.displacementL * blend) * randRange(0.9, 1.12, rng))),
    0.1
  );
  const idleRpm = Math.round(
    roundStep(donorA.idleRpm * (1 - blend) + donorB.idleRpm * blend, 20)
  );
  const redlineRpm = Math.max(
    idleRpm + 2400,
    Math.round(roundStep(donorA.redlineRpm * (1 - blend) + donorB.redlineRpm * blend, 100))
  );
  const maxGaugeRpm = Math.ceil((redlineRpm + 1000) / 1000) * 1000;

  const inductionType: InductionType = rng() < 0.5 ? donorA.inductionType : donorB.inductionType;
  const boostMaxBar =
    inductionType === 'na'
      ? 0
      : roundStep(Math.max(0.7, Math.min(2.4, Math.max(donorA.boostMaxBar, donorB.boostMaxBar) * randRange(0.85, 1.1, rng))), 0.05);

  return {
    ...current,
    ...geomDonor,
    id: `hybrid-${donorA.id}-${donorB.id}`,
    name: `Гибрид: ${SHORT_SIG_NAMES[sigA]} × ${SHORT_SIG_NAMES[sigB]}`,
    category: `${geomDonor.cylinders} цил. · Смесь ${Math.round((1 - blend) * 100)}/${Math.round(blend * 100)}%`,
    presetGroup: 'auto',
    description: `Уникальный гибрид на базе ${SOUND_SIGNATURE_LABELS[sigA]} и ${SOUND_SIGNATURE_LABELS[sigB]}.`,
    displacementL: dispL,
    idleRpm,
    redlineRpm,
    maxGaugeRpm,
    soundSignature: sigA,
    secondarySignature: sigB,
    signatureBlend: blend,
    exhaustType: rng() < 0.55 ? toneDonor.exhaustType : pick(EXHAUST_OPTIONS, rng),
    headerLength: roundStep(randRange(0.28, 0.92, rng), 0.02),
    exhaustResonance: roundStep(randRange(0.35, 0.86, rng), 0.02),
    mufflerDamping: roundStep(randRange(0.06, 0.42, rng), 0.02),
    popsAndBangs: roundStep(randRange(0.2, 0.88, rng), 0.02),
    intakeRoar: roundStep(randRange(0.45, 0.95, rng), 0.02),
    combustionPunch: roundStep(randRange(0.62, 0.98, rng), 0.02),
    inductionType,
    boostMaxBar,
    bovStyle: rng() < 0.5 ? 'flutter' : 'pssh',
    bassGainDb: roundStep(randRange(-3, 8, rng), 0.5),
    midGrowlDb: roundStep(randRange(-3, 6, rng), 0.5),
    raspGainDb: roundStep(randRange(-3, 7, rng), 0.5),
    subHarmonicBoost: roundStep(randRange(0.15, 0.75, rng), 0.05),
    exhaustRip: roundStep(randRange(0.2, 0.78, rng), 0.05),
    exhaustSaturation: roundStep(randRange(0.35, 0.82, rng), 0.05),
    pitchShiftSemitones: roundStep(randRange(-2.5, 2.5, rng), 0.5),
    gearRatios: [...geomDonor.gearRatios],
  };
}

/**
 * Mode 2: "Рандом тембра" — keeps the user's current engine block/cylinders/redline intact
 * and creatively randomizes voiceprint blend, bass/mid/rasp EQ, rip, saturation, pitch, and exhaust tuning.
 */
export function randomizeSoundTone(
  current: EngineConfig,
  rng: () => number = Math.random
): Partial<EngineConfig> {
  const otherSigs = REAL_SIGNATURES.filter((s) => s !== current.soundSignature);
  const secSig = pick(otherSigs, rng);
  return {
    secondarySignature: secSig,
    signatureBlend: roundStep(randRange(0.2, 0.72, rng), 0.05),
    bassGainDb: roundStep(randRange(-5, 10, rng), 0.5),
    midGrowlDb: roundStep(randRange(-5, 8, rng), 0.5),
    raspGainDb: roundStep(randRange(-6, 9, rng), 0.5),
    subHarmonicBoost: roundStep(randRange(0.1, 0.85, rng), 0.05),
    exhaustRip: roundStep(randRange(0.12, 0.88, rng), 0.05),
    exhaustSaturation: roundStep(randRange(0.25, 0.9, rng), 0.05),
    pitchShiftSemitones: roundStep(randRange(-3.5, 3.5, rng), 0.5),
    exhaustType: pick(EXHAUST_OPTIONS, rng),
    headerLength: roundStep(randRange(0.2, 0.96, rng), 0.02),
    exhaustResonance: roundStep(randRange(0.25, 0.9, rng), 0.02),
    mufflerDamping: roundStep(randRange(0.04, 0.55, rng), 0.02),
    popsAndBangs: roundStep(randRange(0.1, 0.92, rng), 0.02),
    intakeRoar: roundStep(randRange(0.3, 0.96, rng), 0.02),
    combustionPunch: roundStep(randRange(0.48, 1.0, rng), 0.02),
  };
}

/**
 * Mode 3: "Полный хаос" — invents a wild experimental ICE from scratch across any layout, displacement,
 * forced induction, limiter cadence, and aggressive tone sculpting (all values strictly safe & bounded).
 */
export function generateWildExperimentalEngine(
  current: EngineConfig,
  rng: () => number = Math.random
): EngineConfig {
  const layout = pick(WILD_LAYOUTS, rng);
  let cylinders = 6;
  if (layout === 'rotary') cylinders = pick([1, 2, 3, 4], rng);
  else if (layout === 'two_stroke') cylinders = pick([1, 2, 3], rng);
  else if (layout === 'boxer_uel' || layout === 'boxer_el') cylinders = pick([4, 6], rng);
  else if (layout === 'v_crossplane' || layout === 'v_flatplane') cylinders = pick([6, 8, 10], rng);
  else if (layout === 'v60') cylinders = pick([6, 8, 10, 12], rng);
  else cylinders = pick([1, 2, 3, 4, 5, 6, 8], rng);

  const isSmall = layout === 'two_stroke' || cylinders === 1;
  const isDiesel = !isSmall && layout !== 'rotary' && rng() < 0.22;
  const displacementL = isSmall
    ? roundStep(randRange(0.15, 0.9, rng), 0.05)
    : isDiesel
      ? roundStep(randRange(3.0, 16.0, rng), 0.2)
      : roundStep(randRange(1.2, 8.4, rng), 0.1);

  const idleRpm = isDiesel
    ? Math.round(roundStep(randRange(520, 760, rng), 20))
    : isSmall
      ? Math.round(roundStep(randRange(1400, 2400, rng), 50))
      : Math.round(roundStep(randRange(680, 1150, rng), 20));

  const redlineRpm = isDiesel
    ? Math.round(roundStep(randRange(2600, 4600, rng), 100))
    : isSmall
      ? Math.round(roundStep(randRange(8000, 12500, rng), 100))
      : Math.round(roundStep(randRange(5800, 11000, rng), 100));

  const sigA = pick(REAL_SIGNATURES, rng);
  const sigB = pick(REAL_SIGNATURES.filter((s) => s !== sigA), rng);
  const inductionType = isSmall ? 'na' : pick(INDUCTION_OPTIONS, rng);
  const limiterType = pick(LIMITER_OPTIONS, rng);

  const peakTorqueNm = Math.round(
    Math.max(25, Math.min(2400, displacementL * (isDiesel ? 165 : inductionType === 'na' ? 95 : 145)))
  );

  return {
    ...current,
    id: `custom-wild-${Math.floor(rng() * 100000)}`,
    name: `Эксперимент ${cylinders}-цил. (${SHORT_SIG_NAMES[sigA]} + ${SHORT_SIG_NAMES[sigB]})`,
    category: `${displacementL.toFixed(1)}L · Экспериментальный ДВС`,
    presetGroup: isDiesel && displacementL > 8 ? 'heavy' : isSmall ? 'small' : 'auto',
    description: 'Случайный экспериментальный мотор из Звуковой Лаборатории.',
    cylinders,
    layout,
    soundSignature: sigA,
    secondarySignature: sigB,
    signatureBlend: roundStep(randRange(0.25, 0.8, rng), 0.05),
    displacementL,
    isDiesel,
    idleRpm,
    redlineRpm,
    maxGaugeRpm: Math.ceil((redlineRpm + 1000) / 1000) * 1000,
    limiterType,
    limiterCutHz: Math.round(randRange(10, 28, rng)),
    limiterBounceRpm: Math.round(roundStep(randRange(160, 420, rng), 10)),
    flywheelInertia: roundStep(randRange(0.18, isDiesel ? 0.88 : 0.62, rng), 0.02),
    roughness: roundStep(randRange(0.15, 0.85, rng), 0.02),
    valvetrainCrispness: roundStep(randRange(0.25, 0.92, rng), 0.02),
    combustionPunch: roundStep(randRange(0.55, 1.0, rng), 0.02),
    exhaustType: pick(EXHAUST_OPTIONS, rng),
    headerLength: roundStep(randRange(0.18, 0.98, rng), 0.02),
    exhaustResonance: roundStep(randRange(0.25, 0.92, rng), 0.02),
    mufflerDamping: roundStep(randRange(0.02, 0.45, rng), 0.02),
    popsAndBangs: isDiesel ? 0 : roundStep(randRange(0.15, 0.95, rng), 0.02),
    intakeRoar: roundStep(randRange(0.35, 0.98, rng), 0.02),
    inductionType,
    boostMaxBar: inductionType === 'na' ? 0 : roundStep(randRange(0.7, 2.5, rng), 0.05),
    bovStyle: rng() < 0.5 ? 'flutter' : 'pssh',
    peakTorqueNm,
    vehicleMassKg: isSmall ? 220 : isDiesel && displacementL > 8 ? 14000 : 1480,
    finalDrive: isDiesel ? 3.4 : 3.9,
    gearRatios: isSmall ? [3.2, 2.1, 1.45, 1.05] : [3.65, 2.38, 1.72, 1.32, 1.04, 0.84],
    bassGainDb: roundStep(randRange(-6, 12, rng), 0.5),
    midGrowlDb: roundStep(randRange(-6, 10, rng), 0.5),
    raspGainDb: roundStep(randRange(-6, 12, rng), 0.5),
    subHarmonicBoost: roundStep(randRange(0.05, 0.95, rng), 0.05),
    exhaustRip: roundStep(randRange(0.1, 0.95, rng), 0.05),
    exhaustSaturation: roundStep(randRange(0.2, 0.95, rng), 0.05),
    pitchShiftSemitones: roundStep(randRange(-5.0, 5.0, rng), 0.5),
  };
}
