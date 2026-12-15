import { ENGINE_PRESETS } from './presets.ts';
import { generateRandomHybridEngine, generateWildExperimentalEngine } from './soundRandomizer.ts';
import type {
  BovStyle,
  CylinderLayout,
  EngineConfig,
  ExhaustType,
  InductionType,
  LimiterType,
  MicPosition,
  SoundSignature,
} from './types.ts';

const SEED_PREFIX = 'MS1-';
const PAYLOAD_BYTES = 43;

const LAYOUTS: CylinderLayout[] = [
  'inline',
  'v_crossplane',
  'v_flatplane',
  'v60',
  'boxer_uel',
  'boxer_el',
  'rotary',
  'two_stroke',
];

const EXHAUSTS: ExhaustType[] = ['stock', 'sport', 'titanium', 'muscle', 'rally'];
const LIMITERS: LimiterType[] = ['ignition', 'fuel', 'soft'];
const INDUCTIONS: InductionType[] = ['na', 'turbo', 'supercharger'];
const MICS: MicPosition[] = ['chase', 'exhaust', 'cabin', 'engine_bay'];
const SIGNATURES: SoundSignature[] = [
  'default',
  'subaru_ej',
  'mustang_coyote',
  'mustang_voodoo',
  'bmw_s54',
  'bmw_s58',
  'bmw_s85',
  'amg_m156',
  'amg_m177',
  'porsche_gt3',
  'gtr_rb26',
  'audi_rs5cyl',
  'ferrari_v8',
  'lambo_v10',
  'hellcat_v8',
];

const B64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

export class SeedDecodeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SeedDecodeError';
  }
}

export interface DecodedSeedResult {
  config: EngineConfig;
  kind: 'exact' | 'generated';
  normalizedSeed: string;
}

function clampByte(v: number, min = 0, max = 255): number {
  return Math.max(min, Math.min(max, Math.round(v)));
}

function clampU16(v: number, min = 0, max = 65535): number {
  return Math.max(min, Math.min(max, Math.round(v)));
}

function computeChecksum(bytes: Uint8Array, len: number): number {
  let acc = 0x5d;
  for (let i = 0; i < len; i++) {
    acc = (acc + bytes[i] * ((i % 13) + 3) + (i * 7)) & 0xff;
  }
  return (acc ^ 0xa5) & 0xff;
}

function toBase64Url(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const has1 = i + 1 < bytes.length;
    const has2 = i + 2 < bytes.length;
    const b1 = has1 ? bytes[i + 1] : 0;
    const b2 = has2 ? bytes[i + 2] : 0;

    out += B64_ALPHABET[(b0 >> 2) & 63];
    out += B64_ALPHABET[((b0 & 3) << 4) | ((b1 >> 4) & 15)];
    if (has1) out += B64_ALPHABET[((b1 & 15) << 2) | ((b2 >> 6) & 3)];
    if (has2) out += B64_ALPHABET[b2 & 63];
  }
  return out;
}

function fromBase64Url(str: string): Uint8Array | null {
  const clean = str.trim();
  if (!clean || clean.length % 4 === 1) return null;
  const vals: number[] = [];
  for (let i = 0; i < clean.length; i++) {
    const idx = B64_ALPHABET.indexOf(clean[i]);
    if (idx < 0) return null;
    vals.push(idx);
  }
  const byteLen = Math.floor((vals.length * 3) / 4);
  const out = new Uint8Array(byteLen);
  let oi = 0;
  for (let i = 0; i < vals.length; i += 4) {
    const c0 = vals[i];
    const c1 = vals[i + 1] ?? 0;
    const c2 = vals[i + 2] ?? 0;
    const c3 = vals[i + 3] ?? 0;
    if (oi < byteLen) out[oi++] = (c0 << 2) | (c1 >> 4);
    if (oi < byteLen) out[oi++] = ((c1 & 15) << 4) | (c2 >> 2);
    if (oi < byteLen) out[oi++] = ((c2 & 3) << 6) | c3;
  }
  return out;
}

/**
 * Deterministic 32-bit FNV-1a hash + Mulberry32 PRNG for reproducible text/number seeds.
 */
export function hashSeedString(seed: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function createSeededRng(seed: string): () => number {
  let a = hashSeedString(seed) || 0x1337beef;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates a short human-readable generator seed code like "MS-7K4P-9X2M".
 */
export function generateRandomSeedCode(rng: () => number = Math.random): string {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const block = () => {
    let s = '';
    for (let i = 0; i < 4; i++) {
      s += chars[Math.floor(Math.max(0, Math.min(0.999999, rng())) * chars.length)];
    }
    return s;
  };
  return `MS-${block()}-${block()}`;
}

/**
 * Encodes the full acoustic, mechanical, Sound Lab, and defect DNA of an EngineConfig
 * into a compact, checksummed, shareable Sound Seed string ("MS1-...").
 */
export function encodeSoundSeed(config: EngineConfig): string {
  const b = new Uint8Array(PAYLOAD_BYTES);

  const presetIdx = ENGINE_PRESETS.findIndex((p) => p.id === config.id);
  const layoutIdx = Math.max(0, LAYOUTS.indexOf(config.layout));
  const exhaustIdx = Math.max(0, EXHAUSTS.indexOf(config.exhaustType));
  const limiterIdx = Math.max(0, LIMITERS.indexOf(config.limiterType));
  const indIdx = Math.max(0, INDUCTIONS.indexOf(config.inductionType));
  const micIdx = Math.max(0, MICS.indexOf(config.micPosition ?? 'chase'));
  const sigAIdx = Math.max(0, SIGNATURES.indexOf(config.soundSignature ?? 'default'));
  const secIdx =
    !config.secondarySignature || config.secondarySignature === 'none'
      ? 0
      : Math.max(0, SIGNATURES.indexOf(config.secondarySignature)) + 1;

  const dispCenti = clampU16(config.displacementL * 100, 4, 2800);
  const idleRpm = clampU16(config.idleRpm, 350, 3500);
  const redlineRpm = clampU16(config.redlineRpm, 1800, 15000);
  const bounceRpm = clampU16(config.limiterBounceRpm, 80, 900);
  const torqueNm = clampU16(config.peakTorqueNm, 4, 5000);

  b[0] = 1; // format version
  b[1] = presetIdx >= 0 && presetIdx < 250 ? presetIdx : 255;
  b[2] = (layoutIdx & 0x0f) | (config.isDiesel ? 0x80 : 0) | (config.bovStyle === 'flutter' ? 0x40 : 0);
  b[3] = (clampByte(config.cylinders, 1, 12) & 0x0f) | ((exhaustIdx & 0x0f) << 4);
  b[4] = (dispCenti >> 8) & 0xff;
  b[5] = dispCenti & 0xff;
  b[6] = (idleRpm >> 8) & 0xff;
  b[7] = idleRpm & 0xff;
  b[8] = (redlineRpm >> 8) & 0xff;
  b[9] = redlineRpm & 0xff;
  b[10] = (limiterIdx & 0x03) | ((indIdx & 0x03) << 2) | ((micIdx & 0x03) << 4);
  b[11] = clampByte(config.limiterCutHz, 4, 38);
  b[12] = (bounceRpm >> 8) & 0xff;
  b[13] = bounceRpm & 0xff;
  b[14] = clampByte(config.flywheelInertia * 100, 10, 100);
  b[15] = clampByte(config.roughness * 100, 0, 100);
  b[16] = clampByte(config.valvetrainCrispness * 100, 0, 100);
  b[17] = clampByte(config.combustionPunch * 100, 0, 100);
  b[18] = clampByte(config.headerLength * 100, 0, 100);
  b[19] = clampByte(config.exhaustResonance * 100, 0, 100);
  b[20] = clampByte(config.mufflerDamping * 100, 0, 100);
  b[21] = clampByte(config.popsAndBangs * 100, 0, 100);
  b[22] = clampByte(config.intakeRoar * 100, 0, 100);
  b[23] = clampByte(config.boostMaxBar * 50, 0, 200);
  b[24] = sigAIdx;
  b[25] = secIdx;
  b[26] = clampByte((config.signatureBlend ?? 0) * 100, 0, 100);
  b[27] = clampByte(((config.bassGainDb ?? 0) + 12) * 2, 0, 52);
  b[28] = clampByte(((config.midGrowlDb ?? 0) + 12) * 2, 0, 48);
  b[29] = clampByte(((config.raspGainDb ?? 0) + 12) * 2, 0, 52);
  b[30] = config.subHarmonicBoost === undefined ? 255 : clampByte(config.subHarmonicBoost * 100, 0, 100);
  b[31] = config.exhaustRip === undefined ? 255 : clampByte(config.exhaustRip * 100, 0, 100);
  b[32] = config.exhaustSaturation === undefined ? 255 : clampByte(config.exhaustSaturation * 100, 0, 100);
  b[33] = clampByte(((config.pitchShiftSemitones ?? 0) + 6) * 2, 0, 24);
  b[34] = clampByte((config.misfireSeverity ?? 0) * 100, 0, 100);
  b[35] = clampByte((config.rodKnock ?? 0) * 100, 0, 100);
  b[36] = clampByte((config.valvetrainTick ?? 0) * 100, 0, 100);
  b[37] = clampByte((config.beltSqueal ?? 0) * 100, 0, 100);
  b[38] = clampByte((config.exhaustLeak ?? 0) * 100, 0, 100);
  b[39] = clampByte((config.bearingGrind ?? 0) * 100, 0, 100);
  b[40] = (torqueNm >> 8) & 0xff;
  b[41] = torqueNm & 0xff;
  b[42] = computeChecksum(b, PAYLOAD_BYTES - 1);

  return `${SEED_PREFIX}${toBase64Url(b)}`;
}

/**
 * Decodes either:
 * 1) An exact packed Sound Seed ("MS1-..."), reproducing every parameter & defect accurately; OR
 * 2) Any custom text/number seed (e.g. "MS-7K4P-9X2M" or "42069"), deterministically synthesizing
 *    the exact same custom engine every time.
 */
export function decodeSoundSeed(
  seedInput: string,
  fallbackBase: EngineConfig = ENGINE_PRESETS[0]
): DecodedSeedResult {
  const trimmed = String(seedInput || '').trim();
  if (!trimmed) {
    throw new SeedDecodeError('Seed cannot be empty.');
  }

  if (trimmed.startsWith(SEED_PREFIX)) {
    const raw = fromBase64Url(trimmed.slice(SEED_PREFIX.length));
    if (!raw || raw.length !== PAYLOAD_BYTES) {
      throw new SeedDecodeError('Invalid MS1 seed length or characters.');
    }
    if (raw[0] !== 1) {
      throw new SeedDecodeError(`Unsupported seed version: ${raw[0]}`);
    }
    const expected = computeChecksum(raw, PAYLOAD_BYTES - 1);
    if (raw[42] !== expected) {
      throw new SeedDecodeError('Seed checksum mismatch (corrupted seed).');
    }

    const presetIdx = raw[1];
    const base =
      presetIdx < ENGINE_PRESETS.length ? ENGINE_PRESETS[presetIdx] : fallbackBase;

    const layout = LAYOUTS[raw[2] & 0x0f] ?? base.layout;
    const isDiesel = Boolean(raw[2] & 0x80);
    const bovStyle: BovStyle = raw[2] & 0x40 ? 'flutter' : 'pssh';
    const cylinders = Math.max(1, Math.min(12, raw[3] & 0x0f));
    const exhaustType = EXHAUSTS[(raw[3] >> 4) & 0x0f] ?? base.exhaustType;
    const displacementL = Math.max(0.04, ((raw[4] << 8) | raw[5]) / 100);
    const idleRpm = Math.max(350, (raw[6] << 8) | raw[7]);
    const redlineRpm = Math.max(idleRpm + 600, (raw[8] << 8) | raw[9]);
    const limiterType = LIMITERS[raw[10] & 0x03] ?? base.limiterType;
    const inductionType = INDUCTIONS[(raw[10] >> 2) & 0x03] ?? base.inductionType;
    const micPosition = MICS[(raw[10] >> 4) & 0x03] ?? 'chase';
    const limiterCutHz = Math.max(4, Math.min(38, raw[11]));
    const limiterBounceRpm = Math.max(80, Math.min(900, (raw[12] << 8) | raw[13]));
    const soundSignature = SIGNATURES[raw[24]] ?? 'default';
    const secondarySignature: SoundSignature | 'none' =
      raw[25] === 0 ? 'none' : (SIGNATURES[raw[25] - 1] ?? 'none');
    const peakTorqueNm = Math.max(4, (raw[40] << 8) | raw[41]);

    const config: EngineConfig = {
      ...base,
      gearRatios: [...base.gearRatios],
      id: presetIdx < ENGINE_PRESETS.length ? base.id : `seed-${hashSeedString(trimmed).toString(16)}`,
      name: presetIdx < ENGINE_PRESETS.length ? base.name : `Seed ${trimmed.slice(4, 12)}`,
      layout,
      isDiesel,
      bovStyle,
      cylinders,
      exhaustType,
      displacementL: Number(displacementL.toFixed(2)),
      idleRpm,
      redlineRpm,
      maxGaugeRpm: Math.ceil((redlineRpm + 1000) / 1000) * 1000,
      limiterType,
      inductionType,
      micPosition,
      limiterCutHz,
      limiterBounceRpm,
      flywheelInertia: Number((raw[14] / 100).toFixed(2)),
      roughness: Number((raw[15] / 100).toFixed(2)),
      valvetrainCrispness: Number((raw[16] / 100).toFixed(2)),
      combustionPunch: Number((raw[17] / 100).toFixed(2)),
      headerLength: Number((raw[18] / 100).toFixed(2)),
      exhaustResonance: Number((raw[19] / 100).toFixed(2)),
      mufflerDamping: Number((raw[20] / 100).toFixed(2)),
      popsAndBangs: Number((raw[21] / 100).toFixed(2)),
      intakeRoar: Number((raw[22] / 100).toFixed(2)),
      boostMaxBar: Number((raw[23] / 50).toFixed(2)),
      soundSignature,
      secondarySignature,
      signatureBlend: Number((raw[26] / 100).toFixed(2)),
      bassGainDb: Number((raw[27] / 2 - 12).toFixed(1)),
      midGrowlDb: Number((raw[28] / 2 - 12).toFixed(1)),
      raspGainDb: Number((raw[29] / 2 - 12).toFixed(1)),
      subHarmonicBoost: raw[30] === 255 ? undefined : Number((raw[30] / 100).toFixed(2)),
      exhaustRip: raw[31] === 255 ? undefined : Number((raw[31] / 100).toFixed(2)),
      exhaustSaturation: raw[32] === 255 ? undefined : Number((raw[32] / 100).toFixed(2)),
      pitchShiftSemitones: Number((raw[33] / 2 - 6).toFixed(1)),
      misfireSeverity: Number((raw[34] / 100).toFixed(2)),
      rodKnock: Number((raw[35] / 100).toFixed(2)),
      valvetrainTick: Number((raw[36] / 100).toFixed(2)),
      beltSqueal: Number((raw[37] / 100).toFixed(2)),
      exhaustLeak: Number((raw[38] / 100).toFixed(2)),
      bearingGrind: Number((raw[39] / 100).toFixed(2)),
      peakTorqueNm,
    };

    return {
      config,
      kind: 'exact',
      normalizedSeed: encodeSoundSeed(config),
    };
  }

  // Deterministic Generator Seed (any custom phrase, number, or MS-XXXX-XXXX code)
  const rng = createSeededRng(trimmed);
  const useWild = rng() < 0.42;
  const generated = useWild
    ? generateWildExperimentalEngine(fallbackBase, rng)
    : generateRandomHybridEngine(fallbackBase, rng);

  const shortTag = trimmed.slice(0, 18);
  const config: EngineConfig = {
    ...generated,
    id: `seed-${hashSeedString(trimmed).toString(36)}`,
    name: `Seed #${shortTag}`,
    misfireSeverity: 0,
    rodKnock: 0,
    valvetrainTick: 0,
    beltSqueal: 0,
    exhaustLeak: 0,
    bearingGrind: 0,
  };

  return {
    config,
    kind: 'generated',
    normalizedSeed: trimmed,
  };
}
