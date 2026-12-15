import {
  buildExportBundle,
  buildZipArchive,
  encodeWav,
  generateDefaultRpmPoints,
} from './exporter.ts';
import { ENGINE_PRESETS } from './presets.ts';
import { EN_PRESET_COPY } from '../i18n/presetTranslations.ts';
import { decodeSoundSeed, SeedDecodeError } from './soundSeed.ts';
import type {
  BovStyle,
  CylinderLayout,
  EngineConfig,
  ExhaustType,
  ExportMode,
  ExportOptions,
  InductionType,
  LimiterType,
  MicPosition,
  RoadSimSettings,
  SoundSignature,
} from './types.ts';

export type ApiOutputFormat = 'wav' | 'zip' | 'json' | 'manifest';

export interface RenderApiInput {
  preset?: string;
  seed?: string;
  mode?: string;
  format?: string;
  rpm?: number;
  load?: number;
  throttle?: number;
  durationSec?: number;
  sampleRate?: number;
  bitDepth?: number;
  includeOffThrottle?: boolean;
  rpmPoints?: number[];
  sweepStartRpm?: number;
  sweepEndRpm?: number;
  engineTarget?: string;
  roadGradePct?: number;
  overrides?: Partial<EngineConfig>;
}

export interface BatchApiItem extends RenderApiInput {
  name?: string;
}

export interface ApiRenderResult {
  contentType: string;
  filename: string;
  body: Uint8Array | Record<string, unknown>;
  meta: {
    presetId: string;
    mode: ExportMode;
    format: ApiOutputFormat;
    clipCount: number;
    sampleRate: 22050 | 44100 | 48000;
    bitDepth: 16 | 24;
  };
}

const VALID_LAYOUTS: CylinderLayout[] = [
  'inline',
  'v_crossplane',
  'v_flatplane',
  'v60',
  'boxer_uel',
  'boxer_el',
  'rotary',
  'two_stroke',
];

const VALID_EXHAUSTS: ExhaustType[] = ['stock', 'sport', 'titanium', 'muscle', 'rally'];
const VALID_INDUCTIONS: InductionType[] = ['na', 'turbo', 'supercharger'];
const VALID_LIMITERS: LimiterType[] = ['ignition', 'fuel', 'soft'];
const VALID_MICS: MicPosition[] = ['chase', 'exhaust', 'cabin', 'engine_bay'];
const VALID_SIGNATURES: SoundSignature[] = [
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
const VALID_BOV: BovStyle[] = ['pssh', 'flutter'];
const VALID_MODES: ExportMode[] = ['single_loop', 'rpm_loop_pack', 'dyno_sweep', 'accel_run', 'limiter_clip'];
const VALID_FORMATS: ApiOutputFormat[] = ['wav', 'zip', 'json', 'manifest'];
const VALID_TARGETS: ExportOptions['engineTarget'][] = ['unity', 'unreal', 'godot', 'fmod', 'universal'];

export function sanitizeSlug(input: string, fallback = 'engine'): string {
  const cleaned = String(input || '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return cleaned || fallback;
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? val : typeof val === 'string' && val.trim() !== '' ? Number(val) : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function parseBool(val: unknown, fallback: boolean): boolean {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    const low = val.trim().toLowerCase();
    if (low === 'true' || low === '1' || low === 'yes') return true;
    if (low === 'false' || low === '0' || low === 'no') return false;
  }
  return fallback;
}

export function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * Safely merges untrusted override parameters onto a validated base EngineConfig.
 */
export function resolveEngineConfig(presetId?: string, overrides?: Partial<EngineConfig>): EngineConfig {
  const requestedId = String(presetId || 'v8-muscle').trim().toLowerCase();
  const base =
    ENGINE_PRESETS.find((p) => p.id.toLowerCase() === requestedId) ??
    ENGINE_PRESETS.find((p) => (EN_PRESET_COPY[p.id]?.name ?? p.name).toLowerCase().includes(requestedId));

  if (!base) {
    throw new ApiValidationError(
      `Unknown preset "${presetId}". Available IDs: ${ENGINE_PRESETS.map((p) => p.id).join(', ')}`,
      404
    );
  }

  if (!overrides || typeof overrides !== 'object') {
    return { ...base, gearRatios: [...base.gearRatios] };
  }

  const next: EngineConfig = { ...base, gearRatios: [...base.gearRatios] };
  if (overrides.layout && VALID_LAYOUTS.includes(overrides.layout)) next.layout = overrides.layout;
  if (overrides.exhaustType && VALID_EXHAUSTS.includes(overrides.exhaustType)) next.exhaustType = overrides.exhaustType;
  if (overrides.inductionType && VALID_INDUCTIONS.includes(overrides.inductionType)) {
    next.inductionType = overrides.inductionType;
  }
  if (overrides.limiterType && VALID_LIMITERS.includes(overrides.limiterType)) next.limiterType = overrides.limiterType;
  if (overrides.micPosition && VALID_MICS.includes(overrides.micPosition)) next.micPosition = overrides.micPosition;
  if (overrides.soundSignature && VALID_SIGNATURES.includes(overrides.soundSignature)) {
    next.soundSignature = overrides.soundSignature;
  }

  if (overrides.cylinders !== undefined) next.cylinders = Math.round(clampNum(overrides.cylinders, 1, 12, next.cylinders));
  if (overrides.displacementL !== undefined) next.displacementL = clampNum(overrides.displacementL, 0.04, 28, next.displacementL);
  if (overrides.isDiesel !== undefined) next.isDiesel = parseBool(overrides.isDiesel, next.isDiesel);
  if (overrides.idleRpm !== undefined) next.idleRpm = Math.round(clampNum(overrides.idleRpm, 350, 3500, next.idleRpm));
  if (overrides.redlineRpm !== undefined) next.redlineRpm = Math.round(clampNum(overrides.redlineRpm, 1800, 15000, next.redlineRpm));
  if (next.redlineRpm <= next.idleRpm + 500) next.redlineRpm = next.idleRpm + 800;
  next.maxGaugeRpm = Math.max(next.maxGaugeRpm, next.redlineRpm + 1000);

  if (overrides.limiterCutHz !== undefined) next.limiterCutHz = clampNum(overrides.limiterCutHz, 4, 38, next.limiterCutHz);
  if (overrides.limiterBounceRpm !== undefined) {
    next.limiterBounceRpm = Math.round(clampNum(overrides.limiterBounceRpm, 80, 900, next.limiterBounceRpm));
  }
  if (overrides.flywheelInertia !== undefined) next.flywheelInertia = clampNum(overrides.flywheelInertia, 0.1, 1.0, next.flywheelInertia);
  if (overrides.roughness !== undefined) next.roughness = clampNum(overrides.roughness, 0, 1, next.roughness);
  if (overrides.valvetrainCrispness !== undefined) {
    next.valvetrainCrispness = clampNum(overrides.valvetrainCrispness, 0, 1, next.valvetrainCrispness);
  }
  if (overrides.combustionPunch !== undefined) {
    next.combustionPunch = clampNum(overrides.combustionPunch, 0, 1, next.combustionPunch);
  }
  if (overrides.headerLength !== undefined) next.headerLength = clampNum(overrides.headerLength, 0, 1, next.headerLength);
  if (overrides.exhaustResonance !== undefined) next.exhaustResonance = clampNum(overrides.exhaustResonance, 0, 1, next.exhaustResonance);
  if (overrides.mufflerDamping !== undefined) next.mufflerDamping = clampNum(overrides.mufflerDamping, 0, 1, next.mufflerDamping);
  if (overrides.popsAndBangs !== undefined) next.popsAndBangs = clampNum(overrides.popsAndBangs, 0, 1, next.popsAndBangs);
  if (overrides.boostMaxBar !== undefined) next.boostMaxBar = clampNum(overrides.boostMaxBar, 0, 4.0, next.boostMaxBar);
  if (overrides.bovStyle && VALID_BOV.includes(overrides.bovStyle)) next.bovStyle = overrides.bovStyle;
  if (overrides.intakeRoar !== undefined) next.intakeRoar = clampNum(overrides.intakeRoar, 0, 1, next.intakeRoar);
  if (overrides.peakTorqueNm !== undefined) next.peakTorqueNm = Math.round(clampNum(overrides.peakTorqueNm, 5, 5000, next.peakTorqueNm));
  if (overrides.vehicleMassKg !== undefined) next.vehicleMassKg = Math.round(clampNum(overrides.vehicleMassKg, 8, 60000, next.vehicleMassKg));

  // Sound Lab voiceprint morphing & studio tone sculpting overrides
  if (overrides.secondarySignature === 'none') {
    next.secondarySignature = 'none';
  } else if (overrides.secondarySignature && VALID_SIGNATURES.includes(overrides.secondarySignature)) {
    next.secondarySignature = overrides.secondarySignature;
  }
  if (overrides.signatureBlend !== undefined) next.signatureBlend = clampNum(overrides.signatureBlend, 0, 1, 0);
  if (overrides.bassGainDb !== undefined) next.bassGainDb = clampNum(overrides.bassGainDb, -12, 14, 0);
  if (overrides.midGrowlDb !== undefined) next.midGrowlDb = clampNum(overrides.midGrowlDb, -12, 12, 0);
  if (overrides.raspGainDb !== undefined) next.raspGainDb = clampNum(overrides.raspGainDb, -12, 14, 0);
  if (overrides.subHarmonicBoost !== undefined) next.subHarmonicBoost = clampNum(overrides.subHarmonicBoost, 0, 1, 0.35);
  if (overrides.exhaustRip !== undefined) next.exhaustRip = clampNum(overrides.exhaustRip, 0, 1, 0.35);
  if (overrides.exhaustSaturation !== undefined) next.exhaustSaturation = clampNum(overrides.exhaustSaturation, 0, 1, 0.5);
  if (overrides.pitchShiftSemitones !== undefined) {
    next.pitchShiftSemitones = clampNum(overrides.pitchShiftSemitones, -6, 6, 0);
  }

  // Engine Defects / Failure Diagnostics overrides
  if (overrides.misfireSeverity !== undefined) next.misfireSeverity = clampNum(overrides.misfireSeverity, 0, 1, 0);
  if (overrides.rodKnock !== undefined) next.rodKnock = clampNum(overrides.rodKnock, 0, 1, 0);
  if (overrides.valvetrainTick !== undefined) next.valvetrainTick = clampNum(overrides.valvetrainTick, 0, 1, 0);
  if (overrides.beltSqueal !== undefined) next.beltSqueal = clampNum(overrides.beltSqueal, 0, 1, 0);
  if (overrides.exhaustLeak !== undefined) next.exhaustLeak = clampNum(overrides.exhaustLeak, 0, 1, 0);
  if (overrides.bearingGrind !== undefined) next.bearingGrind = clampNum(overrides.bearingGrind, 0, 1, 0);

  return next;
}

export class ApiValidationError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = 'ApiValidationError';
    this.status = status;
  }
}

/**
 * Parses flat URL query params into a normalized RenderApiInput so agents can call GET /api/render easily.
 */
export function parseRenderQueryParams(query: Record<string, unknown>): RenderApiInput {
  const overrides: Partial<EngineConfig> = {};
  const setNum = (k: keyof EngineConfig, qKey: string) => {
    if (query[qKey] !== undefined && query[qKey] !== '') {
      const n = Number(query[qKey]);
      if (Number.isFinite(n)) {
        (overrides as Record<string, unknown>)[k] = n;
      }
    }
  };
  const setStr = (k: keyof EngineConfig, qKey: string) => {
    if (typeof query[qKey] === 'string' && query[qKey].trim() !== '') {
      (overrides as Record<string, unknown>)[k] = query[qKey].trim();
    }
  };

  setStr('layout', 'layout');
  setStr('exhaustType', 'exhaustType');
  setStr('inductionType', 'inductionType');
  setStr('limiterType', 'limiterType');
  setStr('micPosition', 'micPosition');
  setStr('bovStyle', 'bovStyle');
  setNum('cylinders', 'cylinders');
  setNum('displacementL', 'displacementL');
  setNum('idleRpm', 'idleRpm');
  setNum('redlineRpm', 'redlineRpm');
  setNum('limiterCutHz', 'limiterCutHz');
  setNum('popsAndBangs', 'popsAndBangs');
  setNum('headerLength', 'headerLength');
  setNum('mufflerDamping', 'mufflerDamping');
  setNum('combustionPunch', 'combustionPunch');
  setNum('valvetrainCrispness', 'valvetrainCrispness');
  setNum('boostMaxBar', 'boostMaxBar');
  setNum('roughness', 'roughness');
  setStr('soundSignature', 'soundSignature');
  setStr('secondarySignature', 'secondarySignature');
  setNum('signatureBlend', 'signatureBlend');
  setNum('bassGainDb', 'bassGainDb');
  setNum('midGrowlDb', 'midGrowlDb');
  setNum('raspGainDb', 'raspGainDb');
  setNum('subHarmonicBoost', 'subHarmonicBoost');
  setNum('exhaustRip', 'exhaustRip');
  setNum('exhaustSaturation', 'exhaustSaturation');
  setNum('pitchShiftSemitones', 'pitchShiftSemitones');
  setNum('misfireSeverity', 'misfireSeverity');
  setNum('rodKnock', 'rodKnock');
  setNum('valvetrainTick', 'valvetrainTick');
  setNum('beltSqueal', 'beltSqueal');
  setNum('exhaustLeak', 'exhaustLeak');
  setNum('bearingGrind', 'bearingGrind');
  if (query.isDiesel !== undefined) {
    overrides.isDiesel = parseBool(query.isDiesel, false);
  }

  let rpmPoints: number[] | undefined;
  if (typeof query.rpmPoints === 'string' && query.rpmPoints.trim() !== '') {
    rpmPoints = query.rpmPoints
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n >= 300 && n <= 16000)
      .slice(0, 8);
  }

  return {
    preset: typeof query.preset === 'string' ? query.preset : undefined,
    seed: typeof query.seed === 'string' ? query.seed : undefined,
    mode: typeof query.mode === 'string' ? query.mode : undefined,
    format: typeof query.format === 'string' ? query.format : undefined,
    rpm: query.rpm !== undefined ? Number(query.rpm) : undefined,
    load: query.load !== undefined ? Number(query.load) : undefined,
    throttle: query.throttle !== undefined ? Number(query.throttle) : undefined,
    durationSec: query.durationSec !== undefined ? Number(query.durationSec) : undefined,
    sampleRate: query.sampleRate !== undefined ? Number(query.sampleRate) : undefined,
    bitDepth: query.bitDepth !== undefined ? Number(query.bitDepth) : undefined,
    includeOffThrottle: query.includeOffThrottle !== undefined ? parseBool(query.includeOffThrottle, true) : undefined,
    rpmPoints,
    sweepStartRpm: query.sweepStartRpm !== undefined ? Number(query.sweepStartRpm) : undefined,
    sweepEndRpm: query.sweepEndRpm !== undefined ? Number(query.sweepEndRpm) : undefined,
    engineTarget: typeof query.engineTarget === 'string' ? query.engineTarget : undefined,
    roadGradePct: query.roadGradePct !== undefined ? Number(query.roadGradePct) : undefined,
    overrides: Object.keys(overrides).length > 0 ? overrides : undefined,
  };
}

/**
 * Synthesizes audio cleanly for HTTP GET/POST /api/render or MCP tools.
 * Strictly bounds sampleRate, bitDepth, clip count, and duration to prevent CPU/RAM exhaustion.
 */
export function renderAudioApiRequest(input: RenderApiInput): ApiRenderResult {
  let config: EngineConfig;
  if (input.seed && String(input.seed).trim() !== '') {
    try {
      const decoded = decodeSoundSeed(String(input.seed));
      config = input.overrides ? { ...decoded.config, ...input.overrides } : decoded.config;
    } catch (err) {
      throw new ApiValidationError(
        err instanceof SeedDecodeError ? err.message : 'Invalid sound seed.',
        400
      );
    }
  } else {
    config = resolveEngineConfig(input.preset, input.overrides);
  }

  const rawMode = (input.mode || 'single_loop').trim().toLowerCase() as ExportMode;
  if (!VALID_MODES.includes(rawMode)) {
    throw new ApiValidationError(`Invalid mode "${input.mode}". Allowed: ${VALID_MODES.join(', ')}`, 400);
  }

  const defaultFormat: ApiOutputFormat = rawMode === 'rpm_loop_pack' ? 'zip' : 'wav';
  const rawFormat = (input.format || defaultFormat).trim().toLowerCase() as ApiOutputFormat;
  if (!VALID_FORMATS.includes(rawFormat)) {
    throw new ApiValidationError(`Invalid format "${input.format}". Allowed: ${VALID_FORMATS.join(', ')}`, 400);
  }

  const sampleRateNum = Number(input.sampleRate ?? 44100);
  const sampleRate: 22050 | 44100 | 48000 =
    sampleRateNum === 22050 ? 22050 : sampleRateNum === 48000 ? 48000 : 44100;
  const bitDepth: 16 | 24 = Number(input.bitDepth) === 24 ? 24 : 16;

  const engineTarget: ExportOptions['engineTarget'] = VALID_TARGETS.includes(
    (input.engineTarget || 'unity') as ExportOptions['engineTarget']
  )
    ? ((input.engineTarget || 'unity') as ExportOptions['engineTarget'])
    : 'unity';

  const defaultRpm = Math.round((config.idleRpm + config.redlineRpm) * 0.45);
  const singleRpm = Math.round(clampNum(input.rpm, config.idleRpm, config.redlineRpm - 80, defaultRpm));
  const singleLoad = clampNum(input.load, 0.05, 1.0, 0.78);

  const loopDurationSec = clampNum(input.durationSec, 0.6, 5.0, rawMode === 'rpm_loop_pack' ? 1.5 : 2.0);
  const sweepDurationSec = clampNum(input.durationSec, 1.5, 10.0, 4.5);

  const rpmPoints =
    Array.isArray(input.rpmPoints) && input.rpmPoints.length > 0
      ? input.rpmPoints
          .slice(0, 8)
          .map((r) => Math.round(clampNum(r, config.idleRpm, config.redlineRpm - 80, defaultRpm)))
      : generateDefaultRpmPoints(config);

  const includeOffThrottle = input.includeOffThrottle ?? (rawMode === 'rpm_loop_pack' ? true : false);

  const exportOptions: ExportOptions = {
    mode: rawMode,
    sampleRate: sampleRate === 22050 ? 44100 : sampleRate, // ExportOptions type is 44100|48000; overridden below if 22050
    bitDepth,
    loopDurationSec,
    singleRpm,
    singleLoad,
    includeOffThrottle,
    rpmPoints,
    sweepStartRpm: Math.round(clampNum(input.sweepStartRpm, config.idleRpm, config.redlineRpm - 300, config.idleRpm)),
    sweepEndRpm: Math.round(
      clampNum(input.sweepEndRpm, config.idleRpm + 300, config.redlineRpm - 60, config.redlineRpm - 100)
    ),
    sweepDurationSec,
    engineTarget,
  };

  // Support lightweight 22050 Hz for ultra-fast AI agent preview/prototyping
  const runtimeOptions = {
    ...exportOptions,
    sampleRate: sampleRate as 44100 | 48000,
  };

  const roadSettings: RoadSimSettings = {
    autoShift: true,
    roadGradePct: clampNum(input.roadGradePct, -15, 20, 0),
    dynoBrakeLoad: 0,
    vehicleMassKg: config.vehicleMassKg,
    launchRpm: Math.round(config.redlineRpm * 0.52),
  };

  const { clips, manifest } = buildExportBundle(config, runtimeOptions, roadSettings);
  const slug = sanitizeSlug(config.id);

  if (rawFormat === 'manifest') {
    return {
      contentType: 'application/json; charset=utf-8',
      filename: `${slug}_manifest.json`,
      body: manifest,
      meta: { presetId: config.id, mode: rawMode, format: rawFormat, clipCount: clips.length, sampleRate, bitDepth },
    };
  }

  if (rawFormat === 'wav') {
    const clip = clips[0];
    const wavBytes = encodeWav(clip.samples, clip.sampleRate, bitDepth);
    return {
      contentType: 'audio/wav',
      filename: sanitizeSlug(clip.filename.replace(/\.wav$/i, ''), slug) + '.wav',
      body: wavBytes,
      meta: { presetId: config.id, mode: rawMode, format: rawFormat, clipCount: 1, sampleRate, bitDepth },
    };
  }

  if (rawFormat === 'zip') {
    const encoder = new TextEncoder();
    const entries = clips.map((c) => ({
      name: `audio/${c.filename}`,
      data: encodeWav(c.samples, c.sampleRate, bitDepth),
    }));
    entries.push({
      name: 'engine_audio_manifest.json',
      data: encoder.encode(JSON.stringify(manifest, null, 2)),
    });
    const zipBytes = buildZipArchive(entries);
    return {
      contentType: 'application/zip',
      filename: `motorsynth_${slug}_${rawMode}.zip`,
      body: zipBytes,
      meta: { presetId: config.id, mode: rawMode, format: rawFormat, clipCount: clips.length, sampleRate, bitDepth },
    };
  }

  // format === 'json' (LLM-friendly structured payload with base64 WAV clips)
  const jsonClips = clips.map((c) => {
    const wav = encodeWav(c.samples, c.sampleRate, bitDepth);
    const base64 = bytesToBase64(wav);
    return {
      filename: c.filename,
      label: c.label,
      rpm: c.rpm ?? null,
      load: c.load ?? null,
      durationSec: Number(c.durationSec.toFixed(3)),
      sampleRate: c.sampleRate,
      bitDepth,
      byteLength: wav.byteLength,
      mimeType: 'audio/wav',
      audioBase64: base64,
      dataUri: `data:audio/wav;base64,${base64}`,
    };
  });

  return {
    contentType: 'application/json; charset=utf-8',
    filename: `motorsynth_${slug}_${rawMode}.json`,
    body: {
      ok: true,
      manifest,
      clips: jsonClips,
    },
    meta: { presetId: config.id, mode: rawMode, format: rawFormat, clipCount: clips.length, sampleRate, bitDepth },
  };
}

/**
 * Batch-renders up to 8 presets/clips in a single request into either a single ZIP or JSON payload.
 */
export function renderBatchApiRequest(
  items: BatchApiItem[],
  outputFormat: 'zip' | 'json' = 'zip'
): { contentType: string; filename: string; body: Uint8Array | Record<string, unknown>; count: number } {
  if (!Array.isArray(items) || items.length === 0) {
    throw new ApiValidationError('Field "items" must be a non-empty array (1..8 items).', 400);
  }
  if (items.length > 8) {
    throw new ApiValidationError('Maximum 8 items allowed per batch request (/api/batch).', 400);
  }

  const encoder = new TextEncoder();
  const zipEntries: { name: string; data: Uint8Array }[] = [];
  const jsonResults: Record<string, unknown>[] = [];
  const manifestSummary: Record<string, unknown>[] = [];

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const safeItem: RenderApiInput = {
      ...item,
      mode: item.mode === 'rpm_loop_pack' ? 'single_loop' : item.mode || 'single_loop',
      durationSec: clampNum(item.durationSec, 0.6, 4.0, 1.5),
      format: 'wav',
    };
    const rendered = renderAudioApiRequest(safeItem);
    const wavBytes = rendered.body as Uint8Array;
    const prefix = item.name ? sanitizeSlug(item.name) : `${String(i + 1).padStart(2, '0')}_${rendered.filename.replace(/\.wav$/i, '')}`;
    const fname = `${prefix}.wav`;

    zipEntries.push({ name: `audio/${fname}`, data: wavBytes });
    manifestSummary.push({
      file: `audio/${fname}`,
      presetId: rendered.meta.presetId,
      mode: rendered.meta.mode,
      sampleRate: rendered.meta.sampleRate,
      bitDepth: rendered.meta.bitDepth,
      byteLength: wavBytes.byteLength,
    });

    if (outputFormat === 'json') {
      const b64 = bytesToBase64(wavBytes);
      jsonResults.push({
        filename: fname,
        presetId: rendered.meta.presetId,
        mode: rendered.meta.mode,
        sampleRate: rendered.meta.sampleRate,
        bitDepth: rendered.meta.bitDepth,
        byteLength: wavBytes.byteLength,
        audioBase64: b64,
        dataUri: `data:audio/wav;base64,${b64}`,
      });
    }
  }

  if (outputFormat === 'json') {
    return {
      contentType: 'application/json; charset=utf-8',
      filename: 'motorsynth_batch.json',
      body: { ok: true, count: jsonResults.length, clips: jsonResults },
      count: jsonResults.length,
    };
  }

  zipEntries.push({
    name: 'batch_manifest.json',
    data: encoder.encode(JSON.stringify({ generator: 'MotorSynth', count: manifestSummary.length, clips: manifestSummary }, null, 2)),
  });

  return {
    contentType: 'application/zip',
    filename: 'motorsynth_batch_pack.zip',
    body: buildZipArchive(zipEntries),
    count: manifestSummary.length,
  };
}

/**
 * Generates concise plain-text /api/llms.txt for instant AI agent discovery.
 */
export function buildLlmsTxt(baseUrl: string): string {
  const origin = baseUrl.replace(/\/+$/, '');
  const presetLines = ENGINE_PRESETS.map(
    (p) =>
      `- ${p.id}: ${EN_PRESET_COPY[p.id]?.name ?? p.name} (${p.cylinders} cyl, ${p.layout}, ${p.displacementL}L, redline ${p.redlineRpm} RPM, ${p.inductionType}${p.isDiesel ? ', diesel' : ''})`
  ).join('\n');

  return `# MotorSynth — Programmatic Engine Audio Synthesis API

> MotorSynth synthesizes realistic internal combustion engine (ICE) and machinery audio (seamless RPM loops, dyno sweeps, multi-gear acceleration runs, rev limiters) in lossless WAV, game-ready ZIP packs, or JSON+Base64.

## Base URL
${origin}

## Discovery & Schemas
- OpenAPI 3.1 Spec: ${origin}/api/openapi.json
- Tool / Function Definitions (JSON Schema / MCP): ${origin}/api/tools.json
- MCP JSON-RPC 2.0 Endpoint: POST ${origin}/api/mcp
- Presets Catalog JSON: GET ${origin}/api/presets

## Quick Download Examples (Single Request)
- Seamless WAV loop (direct binary):
  GET ${origin}/api/render?preset=v8-muscle&mode=single_loop&rpm=3200&load=0.8&durationSec=2&format=wav
- Complete Unity/Unreal/Godot/FMOD RPM Loop Pack (.ZIP + manifest.json):
  GET ${origin}/api/render?preset=i6-turbo&mode=rpm_loop_pack&engineTarget=unity&format=zip
- Rev Limiter / Backfire clip as JSON + Base64 (for LLM tool outputs):
  GET ${origin}/api/render?preset=monster-blower&mode=limiter_clip&durationSec=3.5&format=json
- Custom Engine Synthesis via POST JSON:
  POST ${origin}/api/render
  Content-Type: application/json
  {"preset":"v10-f1","mode":"dyno_sweep","durationSec":4,"format":"wav","overrides":{"redlineRpm":10500,"exhaustType":"titanium","popsAndBangs":0.85}}
- Batch Synthesis (up to 8 clips in 1 ZIP or JSON):
  POST ${origin}/api/batch
  Content-Type: application/json
  {"format":"zip","items":[{"preset":"v8-muscle","mode":"single_loop","rpm":800},{"preset":"v8-muscle","mode":"limiter_clip"}]}

## Modes & Output Formats
- mode: single_loop | rpm_loop_pack | dyno_sweep | accel_run | limiter_clip
- format: wav (binary audio/wav) | zip (audio/*.wav + engine_audio_manifest.json) | json (metadata + base64 WAV) | manifest (JSON metadata only)
- sampleRate: 22050 | 44100 | 48000
- bitDepth: 16 | 24
- engineTarget: unity | unreal | godot | fmod | universal

## Available Engine & Machinery Presets (${ENGINE_PRESETS.length})
${presetLines}
`;
}

/**
 * Generates standard Function Calling / Tool Definitions (JSON Schema & MCP compatible).
 */
export function buildAiToolsSchema(baseUrl: string): Record<string, unknown> {
  const origin = baseUrl.replace(/\/+$/, '');
  const presetEnum = ENGINE_PRESETS.map((p) => p.id);

  const tools = [
    {
      name: 'list_engine_presets',
      description: `List all ${ENGINE_PRESETS.length} internal combustion engine and machinery presets (cars, monster trucks, tractors, bulldozers, chainsaw, moped, generator) with direct download URLs.`,
      http: { method: 'GET', url: `${origin}/api/presets` },
      inputSchema: {
        type: 'object',
        properties: {
          category: {
            type: 'string',
            enum: ['all', 'auto', 'monster', 'heavy', 'small'],
            description: 'Optional machinery category filter.',
          },
          search: {
            type: 'string',
            description: 'Optional substring filter by preset name or ID.',
          },
        },
      },
    },
    {
      name: 'render_engine_audio',
      description:
        'Synthesize and download realistic engine audio in WAV, game-ready ZIP pack (with manifest), or Base64 JSON format. Supports full physical parameter overrides.',
      http: { method: 'POST', url: `${origin}/api/render` },
      inputSchema: {
        type: 'object',
        required: ['preset'],
        properties: {
          preset: { type: 'string', enum: presetEnum, description: 'Base engine preset ID.' },
          mode: {
            type: 'string',
            enum: VALID_MODES,
            default: 'single_loop',
            description: 'Synthesis mode: seamless single RPM loop, multi-RPM game pack, dyno sweep, geared acceleration run, or rev limiter clip.',
          },
          format: {
            type: 'string',
            enum: VALID_FORMATS,
            default: 'wav',
            description: 'Output format: wav (binary), zip (archive + manifest), json (base64 WAV + metadata), or manifest (JSON only).',
          },
          rpm: { type: 'number', minimum: 400, maximum: 15000, description: 'Target RPM for single_loop mode.' },
          load: { type: 'number', minimum: 0.05, maximum: 1, description: 'Engine acoustic load (0.05..1.0).' },
          durationSec: { type: 'number', minimum: 0.6, maximum: 10, description: 'Clip duration in seconds.' },
          sampleRate: { type: 'number', enum: [22050, 44100, 48000], default: 44100 },
          bitDepth: { type: 'number', enum: [16, 24], default: 16 },
          engineTarget: { type: 'string', enum: VALID_TARGETS, default: 'unity' },
          overrides: {
            type: 'object',
            description: 'Optional physical parameter overrides (cylinders, layout, displacementL, redlineRpm, exhaustType, inductionType, limiterType, popsAndBangs, isDiesel, micPosition).',
          },
        },
      },
    },
    {
      name: 'render_batch_pack',
      description: 'Synthesize up to 8 different engine sounds or presets in one request and download them as a single ZIP archive or JSON bundle.',
      http: { method: 'POST', url: `${origin}/api/batch` },
      inputSchema: {
        type: 'object',
        required: ['items'],
        properties: {
          format: { type: 'string', enum: ['zip', 'json'], default: 'zip' },
          items: {
            type: 'array',
            maxItems: 8,
            items: {
              type: 'object',
              required: ['preset'],
              properties: {
                name: { type: 'string' },
                preset: { type: 'string', enum: presetEnum },
                mode: { type: 'string', enum: ['single_loop', 'dyno_sweep', 'accel_run', 'limiter_clip'] },
                rpm: { type: 'number' },
                load: { type: 'number' },
                durationSec: { type: 'number' },
              },
            },
          },
        },
      },
    },
  ];

  return {
    schemaVersion: '1.0',
    service: 'MotorSynth',
    baseUrl: origin,
    mcpEndpoint: `${origin}/api/mcp`,
    openapiUrl: `${origin}/api/openapi.json`,
    llmsTxtUrl: `${origin}/api/llms.txt`,
    // Compatible with standard JSON function-calling and MCP tool registries
    tools,
    openaiTools: tools.map((t) => ({
      type: 'function',
      function: {
        name: t.name,
        description: t.description,
        parameters: t.inputSchema,
      },
    })),
    functionDeclarations: tools.map((t) => ({
      name: t.name,
      description: t.description,
      parameters: t.inputSchema,
    })),
  };
}

/**
 * Generates OpenAPI 3.1.0 specification for automatic SDK / AI agent integration.
 */
export function buildOpenApiSpec(baseUrl: string): Record<string, unknown> {
  const origin = baseUrl.replace(/\/+$/, '');
  return {
    openapi: '3.1.0',
    info: {
      title: 'MotorSynth Engine Sound Synthesis API',
      version: '1.0.0',
      description:
        'Programmatic physical internal combustion engine (ICE) sound generator for game development and AI agents. Synthesizes seamless WAV loops, game engine ZIP packs, and Base64 JSON.',
    },
    servers: [{ url: origin }],
    paths: {
      '/api/presets': {
        get: {
          operationId: 'listPresets',
          summary: 'List all 21 engine & machinery presets with direct download URLs',
          parameters: [
            { name: 'category', in: 'query', schema: { type: 'string', enum: ['all', 'auto', 'monster', 'heavy', 'small'] } },
            { name: 'search', in: 'query', schema: { type: 'string' } },
          ],
          responses: { '200': { description: 'Preset catalog JSON' } },
        },
      },
      '/api/presets/{id}': {
        get: {
          operationId: 'getPreset',
          summary: 'Get complete EngineConfig JSON for a single preset',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'EngineConfig JSON' }, '404': { description: 'Preset not found' } },
        },
      },
      '/api/render': {
        get: {
          operationId: 'renderAudioGet',
          summary: 'Synthesize and download engine audio in a single GET request (WAV, ZIP, JSON+Base64, or manifest)',
          parameters: [
            { name: 'preset', in: 'query', schema: { type: 'string', default: 'v8-muscle' } },
            { name: 'mode', in: 'query', schema: { type: 'string', enum: VALID_MODES, default: 'single_loop' } },
            { name: 'format', in: 'query', schema: { type: 'string', enum: VALID_FORMATS, default: 'wav' } },
            { name: 'rpm', in: 'query', schema: { type: 'number' } },
            { name: 'load', in: 'query', schema: { type: 'number' } },
            { name: 'durationSec', in: 'query', schema: { type: 'number' } },
            { name: 'sampleRate', in: 'query', schema: { type: 'integer', enum: [22050, 44100, 48000] } },
            { name: 'bitDepth', in: 'query', schema: { type: 'integer', enum: [16, 24] } },
            { name: 'engineTarget', in: 'query', schema: { type: 'string', enum: VALID_TARGETS } },
          ],
          responses: {
            '200': {
              description: 'Audio WAV, ZIP archive, or JSON+Base64 payload',
              content: {
                'audio/wav': {},
                'application/zip': {},
                'application/json': {},
              },
            },
          },
        },
        post: {
          operationId: 'renderAudioPost',
          summary: 'Synthesize custom engine audio with full JSON EngineConfig overrides',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    preset: { type: 'string' },
                    mode: { type: 'string', enum: VALID_MODES },
                    format: { type: 'string', enum: VALID_FORMATS },
                    rpm: { type: 'number' },
                    load: { type: 'number' },
                    durationSec: { type: 'number' },
                    sampleRate: { type: 'integer', enum: [22050, 44100, 48000] },
                    bitDepth: { type: 'integer', enum: [16, 24] },
                    overrides: { type: 'object' },
                  },
                },
              },
            },
          },
          responses: { '200': { description: 'Audio WAV, ZIP archive, or JSON+Base64 payload' } },
        },
      },
      '/api/batch': {
        post: {
          operationId: 'renderBatch',
          summary: 'Batch-synthesize up to 8 clips into a single ZIP or JSON response',
          responses: { '200': { description: 'ZIP archive or JSON array of Base64 WAVs' } },
        },
      },
      '/api/mcp': {
        post: {
          operationId: 'mcpJsonRpc',
          summary: 'Model Context Protocol (MCP) JSON-RPC 2.0 endpoint (initialize, tools/list, tools/call)',
          responses: { '200': { description: 'JSON-RPC 2.0 response' } },
        },
      },
    },
  };
}

/**
 * Handles Model Context Protocol (MCP) JSON-RPC 2.0 requests cleanly for AI agents.
 */
export function handleMcpRpc(body: unknown, baseUrl: string): Record<string, unknown> {
  const req = (body && typeof body === 'object' ? body : {}) as {
    jsonrpc?: string;
    id?: string | number | null;
    method?: string;
    params?: Record<string, unknown>;
  };
  const id = req.id ?? null;
  const method = req.method || '';

  if (method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'motorsynth-mcp', version: '1.0.0' },
      },
    };
  }

  if (method === 'tools/list') {
    const schema = buildAiToolsSchema(baseUrl) as { tools: { name: string; description: string; inputSchema: unknown }[] };
    return {
      jsonrpc: '2.0',
      id,
      result: {
        tools: schema.tools.map((t) => ({
          name: t.name,
          description: t.description,
          inputSchema: t.inputSchema,
        })),
      },
    };
  }

  if (method === 'tools/call') {
    const toolName = String(req.params?.name || '');
    const args = (req.params?.arguments && typeof req.params.arguments === 'object'
      ? req.params.arguments
      : {}) as Record<string, unknown>;

    try {
      if (toolName === 'list_engine_presets') {
        const category = String(args.category || 'all');
        const search = String(args.search || '').trim().toLowerCase();
        const filtered = ENGINE_PRESETS.filter((p) => {
          const enName = EN_PRESET_COPY[p.id]?.name ?? p.name;
          const catOk = category === 'all' || (p.presetGroup ?? 'auto') === category;
          const qOk = !search || p.id.toLowerCase().includes(search) || enName.toLowerCase().includes(search);
          return catOk && qOk;
        }).map((p) => ({
          id: p.id,
          name: EN_PRESET_COPY[p.id]?.name ?? p.name,
          category: p.presetGroup ?? 'auto',
          cylinders: p.cylinders,
          layout: p.layout,
          displacementL: p.displacementL,
          redlineRpm: p.redlineRpm,
          inductionType: p.inductionType,
          isDiesel: p.isDiesel,
          directWavUrl: `${baseUrl.replace(/\/+$/, '')}/api/render?preset=${encodeURIComponent(p.id)}&mode=single_loop&format=wav`,
          directZipUrl: `${baseUrl.replace(/\/+$/, '')}/api/render?preset=${encodeURIComponent(p.id)}&mode=rpm_loop_pack&format=zip`,
        }));
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify({ count: filtered.length, presets: filtered }, null, 2) }],
          },
        };
      }

      if (toolName === 'render_engine_audio') {
        const requestedFormat = String(args.format || 'json');
        const rendered = renderAudioApiRequest({
          ...(args as RenderApiInput),
          format: requestedFormat === 'manifest' ? 'manifest' : 'json',
        });
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(rendered.body) }],
          },
        };
      }

      if (toolName === 'render_batch_pack') {
        const items = Array.isArray(args.items) ? (args.items as BatchApiItem[]) : [];
        const batch = renderBatchApiRequest(items, 'json');
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(batch.body) }],
          },
        };
      }

      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Unknown tool: ${toolName}` },
      };
    } catch (err) {
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32602, message: err instanceof Error ? err.message : 'Invalid tool arguments' },
      };
    }
  }

  return {
    jsonrpc: '2.0',
    id,
    error: { code: -32601, message: `Unsupported MCP method: ${method}` },
  };
}
