import { ENGINE_PRESETS } from './presets.ts';
import type {
  CylinderLayout,
  EngineConfig,
  ExhaustType,
  InductionType,
  LimiterType,
  SoundSignature,
} from './types.ts';

export type LabGeneratorCategory =
  | 'any'
  | 'auto'
  | 'tractor'
  | 'heavy_truck'
  | 'monster'
  | 'moto'
  | 'small_tool';

export type LabFuelFilter = 'any' | 'petrol' | 'diesel';
export type LabLayoutGroup = 'any' | 'inline' | 'v' | 'boxer' | 'rotary' | 'two_stroke';

export interface LabGeneratorConstraints {
  category?: LabGeneratorCategory;
  fuel?: LabFuelFilter;
  layoutGroup?: LabLayoutGroup;
  cylinders?: 'any' | number;
  displacementL?: number | null;
  induction?: 'any' | InductionType;
}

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
  default: 'Standard',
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

const CATEGORY_SHORT_LABELS: Record<Exclude<LabGeneratorCategory, 'any'>, string> = {
  auto: 'Car',
  tractor: 'Tractor',
  heavy_truck: 'Heavy',
  monster: 'Monster',
  moto: 'Moto',
  small_tool: 'Tool',
};

const EXHAUST_OPTIONS: ExhaustType[] = ['stock', 'sport', 'titanium', 'muscle', 'rally'];
const HEAVY_EXHAUST_OPTIONS: ExhaustType[] = ['stock', 'muscle', 'sport'];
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

export function layoutToGroup(layout: CylinderLayout): Exclude<LabLayoutGroup, 'any'> {
  if (layout === 'v_crossplane' || layout === 'v_flatplane' || layout === 'v60') return 'v';
  if (layout === 'boxer_uel' || layout === 'boxer_el') return 'boxer';
  if (layout === 'rotary') return 'rotary';
  if (layout === 'two_stroke') return 'two_stroke';
  return 'inline';
}

export function hasActiveLabConstraints(c?: LabGeneratorConstraints): boolean {
  if (!c) return false;
  return Boolean(
    (c.category && c.category !== 'any') ||
      (c.fuel && c.fuel !== 'any') ||
      (c.layoutGroup && c.layoutGroup !== 'any') ||
      (typeof c.cylinders === 'number' && Number.isFinite(c.cylinders)) ||
      (typeof c.displacementL === 'number' && Number.isFinite(c.displacementL) && c.displacementL > 0) ||
      (c.induction && c.induction !== 'any')
  );
}

export function inferCategoryFromConfig(config: EngineConfig): Exclude<LabGeneratorCategory, 'any'> {
  const id = config.id.toLowerCase();
  if (id.includes('tractor')) return 'tractor';
  if (id.includes('bulldozer') || id.includes('semi-truck') || (config.presetGroup === 'heavy' && config.displacementL >= 10)) {
    return 'heavy_truck';
  }
  if (config.presetGroup === 'heavy') return 'tractor';
  if (config.presetGroup === 'monster' || id.includes('monster')) return 'monster';
  if (id.includes('chainsaw') || id.includes('generator')) return 'small_tool';
  if (id.includes('moto') || id.includes('moped') || id.includes('harley') || id.includes('yamaha')) return 'moto';
  if (config.presetGroup === 'small') return config.displacementL <= 0.12 ? 'small_tool' : 'moto';
  return 'auto';
}

export function extractConstraintsFromConfig(config: EngineConfig): LabGeneratorConstraints {
  return {
    category: inferCategoryFromConfig(config),
    fuel: config.isDiesel ? 'diesel' : 'petrol',
    layoutGroup: layoutToGroup(config.layout),
    cylinders: config.cylinders,
    displacementL: Math.round(config.displacementL * 100) / 100,
    induction: config.inductionType,
  };
}

function matchesPresetCategory(preset: EngineConfig, category: LabGeneratorCategory): boolean {
  if (category === 'any') return true;
  return inferCategoryFromConfig(preset) === category;
}

function matchesConstraints(preset: EngineConfig, c: LabGeneratorConstraints): boolean {
  if (c.category && c.category !== 'any' && !matchesPresetCategory(preset, c.category)) return false;
  if (c.fuel === 'diesel' && !preset.isDiesel) return false;
  if (c.fuel === 'petrol' && preset.isDiesel) return false;
  if (c.layoutGroup && c.layoutGroup !== 'any' && layoutToGroup(preset.layout) !== c.layoutGroup) return false;
  if (typeof c.cylinders === 'number' && preset.cylinders !== c.cylinders) return false;
  if (c.induction && c.induction !== 'any' && preset.inductionType !== c.induction) return false;
  return true;
}

function pickConstrainedLayout(
  group: LabLayoutGroup | undefined,
  currentLayout: CylinderLayout,
  isHeavyOrDiesel: boolean,
  rng: () => number
): CylinderLayout {
  if (!group || group === 'any') return currentLayout;
  if (group === 'inline') return 'inline';
  if (group === 'v') {
    return isHeavyOrDiesel ? pick(['v_crossplane', 'v60'], rng) : pick(['v_crossplane', 'v_flatplane', 'v60'], rng);
  }
  if (group === 'boxer') return pick(['boxer_uel', 'boxer_el'], rng);
  if (group === 'rotary') return 'rotary';
  return 'two_stroke';
}

function defaultCylindersFor(
  category: LabGeneratorCategory,
  layout: CylinderLayout,
  rng: () => number
): number {
  if (layout === 'rotary') return pick([1, 2, 3, 4], rng);
  if (layout === 'two_stroke') return category === 'small_tool' ? 1 : pick([1, 2, 3], rng);
  if (category === 'tractor') {
    if (layout === 'v_crossplane' || layout === 'v_flatplane' || layout === 'v60') return pick([6, 8], rng);
    if (layout === 'boxer_uel' || layout === 'boxer_el') return pick([2, 4], rng);
    return pick([2, 3, 4, 6], rng);
  }
  if (category === 'heavy_truck') {
    if (layout === 'v_crossplane' || layout === 'v_flatplane' || layout === 'v60') return pick([8, 10, 12], rng);
    return pick([6, 8], rng);
  }
  if (category === 'monster') return pick([8, 10, 12], rng);
  if (category === 'moto') {
    if (layout === 'v_crossplane' || layout === 'v_flatplane' || layout === 'v60') return pick([2, 4], rng);
    if (layout === 'boxer_uel' || layout === 'boxer_el') return 2;
    return pick([1, 2, 3, 4], rng);
  }
  if (category === 'small_tool') return pick([1, 2], rng);
  if (layout === 'boxer_uel' || layout === 'boxer_el') return pick([4, 6], rng);
  if (layout === 'v_crossplane' || layout === 'v_flatplane') return pick([6, 8, 10], rng);
  if (layout === 'v60') return pick([6, 8, 10, 12], rng);
  return pick([3, 4, 5, 6, 8], rng);
}

function formatSpecBadge(
  category: LabGeneratorCategory,
  isDiesel: boolean,
  layout: CylinderLayout,
  cylinders: number,
  displacementL: number
): string {
  const layoutTag =
    layout === 'rotary'
      ? `${cylinders}-Rotor`
      : layout === 'two_stroke'
        ? `${cylinders}T`
        : layout === 'boxer_uel' || layout === 'boxer_el'
          ? `F${cylinders}`
          : layout === 'inline'
            ? `I${cylinders}`
            : `V${cylinders}`;
  const dispText = displacementL < 1 ? `${Math.round(displacementL * 1000)}cc` : `${displacementL.toFixed(1)}L`;
  const parts: string[] = [];
  if (category !== 'any') parts.push(CATEGORY_SHORT_LABELS[category]);
  if (isDiesel) parts.push('Diesel');
  parts.push(layoutTag, dispText);
  return parts.join(' ');
}

function applyConstraintsToConfig(
  cfg: EngineConfig,
  c: LabGeneratorConstraints,
  rng: () => number,
  mode: 'hybrid' | 'wild'
): EngineConfig {
  const category: LabGeneratorCategory = c.category ?? 'any';
  const isTractor = category === 'tractor';
  const isHeavyTruck = category === 'heavy_truck';
  const isMonster = category === 'monster';
  const isMoto = category === 'moto';
  const isSmallTool = category === 'small_tool';

  let isDiesel = cfg.isDiesel;
  if (c.fuel === 'diesel') isDiesel = true;
  else if (c.fuel === 'petrol') isDiesel = false;
  else if (isTractor || isHeavyTruck) isDiesel = true;
  else if (isMoto || isSmallTool) isDiesel = false;

  const isHeavyClass = isTractor || isHeavyTruck;
  const layout = pickConstrainedLayout(c.layoutGroup, cfg.layout, isHeavyClass || isDiesel, rng);

  // Rotary and two-stroke only force non-diesel when fuel wasn't explicitly locked to diesel.
  if ((layout === 'rotary' || layout === 'two_stroke') && c.fuel !== 'diesel' && isDiesel) {
    isDiesel = false;
  }

  let cylinders =
    typeof c.cylinders === 'number' && Number.isFinite(c.cylinders)
      ? Math.max(1, Math.min(12, Math.round(c.cylinders)))
      : defaultCylindersFor(category, layout, rng);

  // Respect the user's explicit cylinder choice even for non-standard combos.
  if (c.cylinders === undefined || c.cylinders === 'any') {
    if (isTractor || isHeavyTruck || isMonster || isMoto || isSmallTool || (c.layoutGroup && c.layoutGroup !== 'any')) {
      cylinders = defaultCylindersFor(category, layout, rng);
    }
  }

  let displacementL = cfg.displacementL;
  if (typeof c.displacementL === 'number' && Number.isFinite(c.displacementL) && c.displacementL > 0) {
    displacementL = Math.max(0.05, Math.min(24.0, Math.round(c.displacementL * 100) / 100));
  } else if (isTractor) {
    displacementL = roundStep(randRange(2.4, 9.5, rng), 0.1);
  } else if (isHeavyTruck) {
    displacementL = roundStep(randRange(9.0, 22.0, rng), 0.2);
  } else if (isMonster) {
    displacementL = roundStep(randRange(6.5, 11.5, rng), 0.1);
  } else if (isMoto) {
    displacementL = roundStep(randRange(0.15, 1.8, rng), 0.05);
  } else if (isSmallTool) {
    displacementL = roundStep(randRange(0.05, 0.45, rng), 0.02);
  } else if (isDiesel) {
    displacementL = roundStep(randRange(1.9, 6.7, rng), 0.1);
  }

  let inductionType: InductionType = cfg.inductionType;
  if (c.induction && c.induction !== 'any') {
    inductionType = c.induction;
  } else if (isHeavyTruck) {
    inductionType = 'turbo';
  } else if (isTractor) {
    inductionType = rng() < 0.55 ? 'turbo' : 'na';
  } else if (isMonster) {
    inductionType = isDiesel ? 'turbo' : rng() < 0.7 ? 'supercharger' : 'turbo';
  } else if (isSmallTool) {
    inductionType = 'na';
  } else if (isDiesel && !isMoto) {
    inductionType = rng() < 0.85 ? 'turbo' : 'na';
  }

  const boostMaxBar =
    inductionType === 'na'
      ? 0
      : roundStep(
          isHeavyTruck
            ? randRange(1.4, 2.6, rng)
            : isTractor
              ? randRange(0.8, 1.8, rng)
              : isMonster
                ? randRange(1.0, 2.2, rng)
                : isDiesel
                  ? randRange(1.1, 2.3, rng)
                  : randRange(0.65, 2.2, rng),
          0.05
        );

  let idleRpm = cfg.idleRpm;
  let redlineRpm = cfg.redlineRpm;
  let flywheelInertia = cfg.flywheelInertia;
  let roughness = cfg.roughness;
  let vehicleMassKg = cfg.vehicleMassKg;
  let finalDrive = cfg.finalDrive;
  let gearRatios = [...cfg.gearRatios];
  let presetGroup: EngineConfig['presetGroup'] = cfg.presetGroup;
  let exhaustType = cfg.exhaustType;
  let idPrefix = mode === 'hybrid' ? 'hybrid-lab' : 'wild-lab';

  if (isTractor) {
    presetGroup = 'heavy';
    idPrefix = `${idPrefix}-tractor`;
    idleRpm = Math.round(roundStep(randRange(500, 740, rng), 20));
    redlineRpm = Math.round(roundStep(randRange(isDiesel ? 1900 : 2400, isDiesel ? 2650 : 3400, rng), 50));
    flywheelInertia = roundStep(randRange(0.76, 0.94, rng), 0.02);
    roughness = roundStep(randRange(0.45, 0.82, rng), 0.02);
    vehicleMassKg = Math.round(roundStep(randRange(3800, 9600, rng), 100));
    finalDrive = roundStep(randRange(4.0, 4.9, rng), 0.05);
    gearRatios = [4.9, 3.35, 2.25, 1.5, 1.0];
    exhaustType = pick(HEAVY_EXHAUST_OPTIONS, rng);
  } else if (isHeavyTruck) {
    presetGroup = 'heavy';
    idPrefix = displacementL >= 12 ? `${idPrefix}-bulldozer` : `${idPrefix}-diesel-truck`;
    idleRpm = Math.round(roundStep(randRange(520, 680, rng), 20));
    redlineRpm = Math.round(roundStep(randRange(isDiesel ? 2000 : 2800, isDiesel ? 2550 : 3600, rng), 50));
    flywheelInertia = roundStep(randRange(0.84, 0.96, rng), 0.02);
    roughness = roundStep(randRange(0.38, 0.72, rng), 0.02);
    vehicleMassKg = Math.round(roundStep(randRange(14000, 32000, rng), 500));
    finalDrive = roundStep(randRange(3.4, 4.3, rng), 0.05);
    gearRatios = [5.1, 3.6, 2.55, 1.85, 1.35, 1.0, 0.78];
    exhaustType = pick(HEAVY_EXHAUST_OPTIONS, rng);
  } else if (isMonster) {
    presetGroup = 'monster';
    idPrefix = `${idPrefix}-monster`;
    idleRpm = Math.round(roundStep(randRange(isDiesel ? 600 : 750, isDiesel ? 780 : 1080, rng), 20));
    redlineRpm = Math.round(roundStep(randRange(isDiesel ? 2800 : 5200, isDiesel ? 4000 : 7400, rng), 100));
    flywheelInertia = roundStep(randRange(isDiesel ? 0.65 : 0.45, 0.84, rng), 0.02);
    roughness = roundStep(randRange(0.42, 0.78, rng), 0.02);
    vehicleMassKg = Math.round(roundStep(randRange(4400, 5800, rng), 100));
    finalDrive = roundStep(randRange(4.2, 5.1, rng), 0.05);
    gearRatios = [2.9, 1.85, 1.32, 1.0];
  } else if (isMoto) {
    presetGroup = 'small';
    idPrefix = `${idPrefix}-moto`;
    idleRpm = Math.round(roundStep(randRange(isDiesel ? 900 : 1150, isDiesel ? 1200 : 1700, rng), 20));
    redlineRpm = Math.round(roundStep(randRange(isDiesel ? 3200 : 7600, isDiesel ? 4600 : 13500, rng), 100));
    flywheelInertia = roundStep(randRange(0.14, 0.34, rng), 0.02);
    vehicleMassKg = Math.round(roundStep(randRange(160, 340, rng), 10));
    finalDrive = roundStep(randRange(3.6, 4.7, rng), 0.05);
    gearRatios = [2.9, 2.1, 1.65, 1.35, 1.12, 0.96];
  } else if (isSmallTool) {
    presetGroup = 'small';
    idPrefix = layout === 'two_stroke' || displacementL <= 0.14 ? `${idPrefix}-chainsaw` : `${idPrefix}-generator`;
    idleRpm = Math.round(roundStep(randRange(1400, 2600, rng), 50));
    redlineRpm = Math.round(roundStep(randRange(3600, layout === 'two_stroke' ? 12800 : 8500, rng), 100));
    flywheelInertia = roundStep(randRange(0.14, 0.36, rng), 0.02);
    vehicleMassKg = Math.round(roundStep(randRange(12, 95, rng), 5));
    gearRatios = [1.0];
  } else {
    presetGroup = 'auto';
    if (isDiesel) {
      idleRpm = Math.round(roundStep(randRange(620, 780, rng), 20));
      redlineRpm = Math.round(roundStep(randRange(3600, 4800, rng), 100));
      flywheelInertia = roundStep(randRange(0.54, 0.76, rng), 0.02);
      roughness = roundStep(randRange(0.26, 0.56, rng), 0.02);
      vehicleMassKg = Math.round(roundStep(randRange(1680, 2450, rng), 20));
      finalDrive = roundStep(randRange(2.8, 3.65, rng), 0.05);
      gearRatios = [4.1, 2.52, 1.72, 1.28, 1.0, 0.82];
    } else if (category === 'auto') {
      idleRpm = Math.round(roundStep(randRange(660, 1020, rng), 20));
      redlineRpm = Math.round(roundStep(randRange(6000, 9200, rng), 100));
      flywheelInertia = roundStep(randRange(0.22, 0.58, rng), 0.02);
      vehicleMassKg = Math.round(roundStep(randRange(1180, 1850, rng), 20));
      finalDrive = roundStep(randRange(3.2, 4.3, rng), 0.05);
      gearRatios = [3.6, 2.32, 1.68, 1.29, 1.02, 0.82];
    }
  }

  // Enforce diesel RPM/pops invariants even when category was 'any'.
  if (isDiesel && !isTractor && !isHeavyTruck && !isMonster && !isMoto) {
    idleRpm = Math.min(820, Math.max(540, idleRpm));
    redlineRpm = Math.min(4900, Math.max(2400, redlineRpm));
  }

  const maxGaugeRpm = Math.ceil((redlineRpm + (isHeavyClass ? 600 : 1000)) / 500) * 500;
  const torqueFactor = isTractor
    ? 145
    : isHeavyTruck
      ? 155
      : isDiesel
        ? inductionType === 'na'
          ? 110
          : 185
        : inductionType === 'na'
          ? 100
          : 148;
  const peakTorqueNm = Math.round(Math.max(12, Math.min(3500, displacementL * torqueFactor * randRange(0.85, 1.18, rng))));

  const popsAndBangs = isDiesel ? 0 : cfg.popsAndBangs;
  const combustionPunch = isHeavyClass || isDiesel ? roundStep(randRange(0.76, 1.0, rng), 0.02) : cfg.combustionPunch;
  const headerLength = isTractor || isHeavyTruck ? roundStep(randRange(0.65, 0.98, rng), 0.02) : cfg.headerLength;
  const mufflerDamping = isTractor || isHeavyTruck ? roundStep(randRange(0.08, 0.36, rng), 0.02) : cfg.mufflerDamping;
  const subHarmonicBoost = isDiesel || isHeavyClass ? roundStep(randRange(0.4, 0.9, rng), 0.05) : cfg.subHarmonicBoost;

  const badge = formatSpecBadge(category, isDiesel, layout, cylinders, displacementL);
  const sigPair = `${SHORT_SIG_NAMES[cfg.soundSignature ?? 'default']} × ${SHORT_SIG_NAMES[cfg.secondarySignature && cfg.secondarySignature !== 'none' ? cfg.secondarySignature : 'default']}`;

  return {
    ...cfg,
    id: `${idPrefix}-${Math.floor(rng() * 100000)}`,
    name: mode === 'hybrid' ? `Hybrid: ${badge} (${sigPair})` : `Experimental ${badge} (${sigPair})`,
    category: `${badge} · ${isDiesel ? 'Diesel' : 'Petrol'} · ${inductionType.toUpperCase()}`,
    presetGroup,
    description: `Generated ${badge} ${inductionType.toUpperCase()} engine from Sound Lab.`,
    layout,
    cylinders,
    displacementL,
    isDiesel,
    inductionType,
    boostMaxBar,
    idleRpm,
    redlineRpm,
    maxGaugeRpm,
    flywheelInertia,
    roughness,
    combustionPunch,
    exhaustType,
    headerLength,
    mufflerDamping,
    popsAndBangs,
    subHarmonicBoost,
    peakTorqueNm,
    vehicleMassKg,
    finalDrive,
    gearRatios,
    bassGainDb: isDiesel || isHeavyClass ? roundStep(randRange(0, 10, rng), 0.5) : cfg.bassGainDb,
    pitchShiftSemitones: isHeavyClass ? roundStep(randRange(-3.5, 1.0, rng), 0.5) : cfg.pitchShiftSemitones,
  };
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
 * Mode 1: "Random Hybrid" — fuses two real-world engine presets into a brand-new realistic custom engine
 * with matching geometry, induction, exhaust, and studio tone sculpting. Respects optional Lab constraints.
 */
export function generateRandomHybridEngine(
  current: EngineConfig,
  rng: () => number = Math.random,
  constraints?: LabGeneratorConstraints
): EngineConfig {
  const constrained = hasActiveLabConstraints(constraints);
  const iconicPresets = ENGINE_PRESETS.filter(
    (p) => p.soundSignature && p.soundSignature !== 'default'
  );
  const basePool = iconicPresets.length >= 2 ? iconicPresets : ENGINE_PRESETS;

  let donorPool = basePool;
  if (constrained && constraints) {
    const exactMatches = ENGINE_PRESETS.filter((p) => matchesConstraints(p, constraints));
    if (exactMatches.length >= 2) {
      donorPool = exactMatches;
    } else {
      const catOrFuelMatches = ENGINE_PRESETS.filter((p) => {
        if (constraints.category && constraints.category !== 'any' && !matchesPresetCategory(p, constraints.category)) {
          return false;
        }
        if (constraints.fuel === 'diesel' && !p.isDiesel) return false;
        if (constraints.fuel === 'petrol' && p.isDiesel) return false;
        return true;
      });
      if (catOrFuelMatches.length >= 2) {
        donorPool = catOrFuelMatches;
      } else if (exactMatches.length === 1) {
        donorPool = [exactMatches[0], ...basePool.filter((p) => p.id !== exactMatches[0].id)];
      } else {
        donorPool = ENGINE_PRESETS;
      }
    }
  }

  const donorA = pick(donorPool, rng);
  const remaining = donorPool.filter((p) => p.id !== donorA.id && p.soundSignature !== donorA.soundSignature);
  const donorB = remaining.length > 0 ? pick(remaining, rng) : pick(basePool, rng);

  const sigA: SoundSignature =
    donorA.soundSignature && donorA.soundSignature !== 'default' ? donorA.soundSignature : pick(REAL_SIGNATURES, rng);
  const sigB: SoundSignature =
    donorB.soundSignature && donorB.soundSignature !== 'default'
      ? donorB.soundSignature
      : pick(REAL_SIGNATURES.filter((s) => s !== sigA), rng);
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

  const hybrid: EngineConfig = {
    ...current,
    ...geomDonor,
    id: `hybrid-${donorA.id}-${donorB.id}`,
    name: `Hybrid: ${SHORT_SIG_NAMES[sigA]} × ${SHORT_SIG_NAMES[sigB]}`,
    category: `${geomDonor.cylinders} cyl · Blend ${Math.round((1 - blend) * 100)}/${Math.round(blend * 100)}%`,
    presetGroup: 'auto',
    description: `Custom hybrid engine fusing ${SHORT_SIG_NAMES[sigA]} and ${SHORT_SIG_NAMES[sigB]}.`,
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

  if (constrained && constraints) {
    return applyConstraintsToConfig(hybrid, constraints, rng, 'hybrid');
  }
  return hybrid;
}

/**
 * Mode 2: "Random Tone" — keeps the user's current engine block/cylinders/redline intact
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
    popsAndBangs: current.isDiesel ? 0 : roundStep(randRange(0.1, 0.92, rng), 0.02),
    intakeRoar: roundStep(randRange(0.3, 0.96, rng), 0.02),
    combustionPunch: roundStep(randRange(0.48, 1.0, rng), 0.02),
  };
}

/**
 * Mode 3: "Full Chaos" — invents a wild experimental ICE from scratch across any layout, displacement,
 * forced induction, limiter cadence, and aggressive tone sculpting (all values strictly safe & bounded).
 * Respects optional Lab constraints when provided.
 */
export function generateWildExperimentalEngine(
  current: EngineConfig,
  rng: () => number = Math.random,
  constraints?: LabGeneratorConstraints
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

  const wild: EngineConfig = {
    ...current,
    id: `custom-wild-${Math.floor(rng() * 100000)}`,
    name: `Experimental ${cylinders}-Cyl (${SHORT_SIG_NAMES[sigA]} + ${SHORT_SIG_NAMES[sigB]})`,
    category: `${displacementL.toFixed(1)}L · Experimental ICE`,
    presetGroup: isDiesel && displacementL > 8 ? 'heavy' : isSmall ? 'small' : 'auto',
    description: 'Procedural experimental engine created in Sound Lab.',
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

  if (hasActiveLabConstraints(constraints) && constraints) {
    return applyConstraintsToConfig(wild, constraints, rng, 'wild');
  }
  return wild;
}
