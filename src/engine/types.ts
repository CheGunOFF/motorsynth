export type CylinderLayout =
  | 'inline'
  | 'v_crossplane'
  | 'v_flatplane'
  | 'v60'
  | 'boxer_uel'
  | 'boxer_el'
  | 'rotary'
  | 'two_stroke';

export type ExhaustType =
  | 'stock'
  | 'sport'
  | 'titanium'
  | 'muscle'
  | 'rally';

export type LimiterType = 'ignition' | 'fuel' | 'soft';

export type InductionType = 'na' | 'turbo' | 'supercharger';

export type BovStyle = 'pssh' | 'flutter';

export type MicPosition = 'chase' | 'exhaust' | 'cabin' | 'engine_bay';

export type PresetGroup = 'auto' | 'monster' | 'heavy' | 'small';

export type SoundSignature =
  | 'default'
  | 'subaru_ej'
  | 'mustang_coyote'
  | 'mustang_voodoo'
  | 'bmw_s54'
  | 'bmw_s58'
  | 'bmw_s85'
  | 'amg_m156'
  | 'amg_m177'
  | 'porsche_gt3'
  | 'gtr_rb26'
  | 'audi_rs5cyl'
  | 'ferrari_v8'
  | 'lambo_v10'
  | 'hellcat_v8';

export interface EngineConfig {
  id: string;
  name: string;
  shortName: string;
  category: string;
  presetGroup?: PresetGroup;
  soundSignature?: SoundSignature;
  description: string;
  // Core geometry
  cylinders: number; // 1 to 12 (for rotary, number of rotors: 2 or 3)
  layout: CylinderLayout;
  displacementL: number; // 0.05 to 24.0 L
  isDiesel: boolean;
  // RPM & Limiter
  idleRpm: number;
  redlineRpm: number;
  maxGaugeRpm: number;
  limiterType: LimiterType;
  limiterCutHz: number; // 8 to 38 Hz
  limiterBounceRpm: number; // 100 to 500 RPM
  flywheelInertia: number; // 0.15 (light race) to 1.0 (heavy diesel)
  // Mechanical & Combustion character
  roughness: number; // 0 to 1 (cam chop / idle lope)
  valvetrainCrispness: number; // 0 to 1 (metallic mechanical bite)
  combustionPunch: number; // 0 to 1 (low-end thump / bass pressure)
  // Exhaust acoustics
  exhaustType: ExhaustType;
  headerLength: number; // 0 to 1 (short high-pitch -> long deep)
  exhaustResonance: number; // 0 to 1 (pipe comb feedback)
  mufflerDamping: number; // 0 to 1 (0 = straight pipe, 1 = quiet muffler)
  popsAndBangs: number; // 0 to 1 (overrun crackles & backfire)
  // Intake & Forced Induction
  intakeRoar: number; // 0 to 1
  inductionType: InductionType;
  boostMaxBar: number; // 0.4 to 2.8 bar
  bovStyle: BovStyle;
  // Listening perspective
  micPosition?: MicPosition;
  // Sound Lab: Real-engine voiceprint morphing & studio tone sculpting
  secondarySignature?: SoundSignature | 'none';
  signatureBlend?: number; // 0 (100% primary) to 1 (100% secondary)
  bassGainDb?: number; // -12 to +14 dB (40-130 Hz sub-chest)
  midGrowlDb?: number; // -12 to +12 dB (220-850 Hz throat growl)
  raspGainDb?: number; // -12 to +14 dB (1.2-3.8 kHz metallic rasp/scream)
  subHarmonicBoost?: number; // 0 to 1 (extra 0.5x UEL/V8 choppy rumble)
  exhaustRip?: number; // 0 to 1 (crank-synced tearing gas rip texture)
  exhaustSaturation?: number; // 0 to 1 (tube shockwave drive/aggression)
  pitchShiftSemitones?: number; // -6 to +6 semitones formant/cavity shift
  // Engine Defects / Failure Diagnostics (0 = healthy, 1 = catastrophic failure)
  misfireSeverity?: number; // 0 to 1 (троит / пропуски зажигания)
  rodKnock?: number; // 0 to 1 (стук шатуна / проворот вкладыша)
  valvetrainTick?: number; // 0 to 1 (цокот клапанов / гидрики / цепь ГРМ)
  beltSqueal?: number; // 0 to 1 (свист ремня / умирающий ролик)
  exhaustLeak?: number; // 0 to 1 (пробит глушитель / трещина коллектора)
  bearingGrind?: number; // 0 to 1 (сухой скрежет металла / вой подшипников — скоро клин!)
  // Drivetrain & Performance
  peakTorqueNm: number;
  peakTorqueRpm: number;
  peakPowerHp: number;
  gearRatios: number[];
  finalDrive: number;
  vehicleMassKg: number;
  dragCoeff: number;
}

export type SimMode = 'dyno_manual' | 'road_accel';

export interface DynoTelemetry {
  running: boolean;
  cranking: boolean;
  rpm: number;
  targetRpm: number;
  throttle: number; // 0..1
  load: number; // 0..1
  boostBar: number; // -0.7..boostMaxBar
  gear: number; // 0 = N, 1..N
  speedKmh: number;
  powerHp: number;
  torqueNm: number;
  limiterActive: boolean;
  crankAngleDeg: number;
  exhaustTempC: number;
  zeroToHundredSec: number | null;
  accelRunActive: boolean;
  accelElapsedSec: number;
  launchControlActive: boolean;
}

export interface RoadSimSettings {
  autoShift: boolean;
  roadGradePct: number; // -10 to +20 %
  dynoBrakeLoad: number; // 0 to 1 extra load resistance
  vehicleMassKg: number;
  launchRpm: number;
}

export interface SavedPreset {
  id: string;
  name: string;
  savedAt: string;
  config: EngineConfig;
}

export type ExportMode = 'rpm_loop_pack' | 'single_loop' | 'dyno_sweep' | 'accel_run' | 'limiter_clip';

export interface ExportOptions {
  mode: ExportMode;
  sampleRate: 44100 | 48000;
  bitDepth: 16 | 24;
  loopDurationSec: number;
  singleRpm: number;
  singleLoad: number;
  includeOffThrottle: boolean;
  rpmPoints: number[];
  sweepStartRpm: number;
  sweepEndRpm: number;
  sweepDurationSec: number;
  engineTarget: 'universal' | 'unity' | 'unreal' | 'godot' | 'fmod';
}
