import test from 'node:test';
import assert from 'node:assert/strict';
import { EngineDspCore, getCycleDegrees, getFiringSchedule } from './dspCore.js';
import type { EngineConfig } from './types';
import { ENGINE_PRESETS } from './presets';
import {
  calculateEngineTorqueNm,
  calculatePowerHp,
  createInitialPhysicsState,
  stepEnginePhysics,
} from './physics';
import {
  buildExportBundle,
  buildZipArchive,
  encodeWav,
  generateDefaultRpmPoints,
  renderSeamlessRpmLoop,
} from './exporter';
import {
  ApiValidationError,
  buildAiToolsSchema,
  buildLlmsTxt,
  buildOpenApiSpec,
  handleMcpRpc,
  parseRenderQueryParams,
  renderAudioApiRequest,
  renderBatchApiRequest,
  sanitizeSlug,
} from './apiService';
import {
  computeSpeedMotionMetrics,
  computeVisualSpeedKmh,
  getVehicleSilhouette,
} from './vehicleProfile';
import {
  extractConstraintsFromConfig,
  generateRandomHybridEngine,
  generateWildExperimentalEngine,
  randomizeSoundTone,
  RESET_SOUND_LAB_PATCH,
} from './soundRandomizer';
import {
  computeEngineHealth,
  DEFECT_PRESETS,
  getMisfiringScheduleIndices,
  HEALTHY_DEFECTS_PATCH,
  randomizeEngineDefects,
} from './defects';
import {
  decodeSoundSeed,
  encodeSoundSeed,
  generateRandomSeedCode,
  SeedDecodeError,
} from './soundSeed';
import {
  DEFAULT_LANG,
  EN_PRESET_COPY,
  getPresetLocalized,
  SUPPORTED_LANGUAGES,
  TRANSLATIONS,
} from '../i18n';

test('firing schedules match real ICE geometry across layouts', () => {
  // V8 Cross-Plane: 8 cylinders over 720 deg, uneven bank pattern
  const v8Cross = getFiringSchedule(8, 'v_crossplane');
  assert.equal(v8Cross.length, 8);
  assert.equal(getCycleDegrees('v_crossplane'), 720);
  assert.deepEqual(
    v8Cross.map((e) => e.cylinder),
    [1, 8, 4, 3, 6, 5, 7, 2]
  );

  // Boxer-4 UEL: bank 1 has acoustic runner delay > 2ms for signature rumble
  const boxer = getFiringSchedule(4, 'boxer_uel');
  assert.equal(boxer.length, 4);
  const bank1Events = boxer.filter((e) => e.bank === 1);
  assert.equal(bank1Events.length, 2);
  assert.ok(bank1Events[0].headerDelayMs > 2.5);

  // 2-stroke & Rotary use 360-degree cycle
  assert.equal(getCycleDegrees('two_stroke'), 360);
  assert.equal(getCycleDegrees('rotary'), 360);
  assert.equal(getFiringSchedule(2, 'rotary').length, 2);
});

test('DSP synthesizer generates finite, crisp, non-clipping audio for all ICE & machinery presets', () => {
  const sr = 22050;
  for (const preset of ENGINE_PRESETS) {
    const core = new EngineDspCore(sr, preset);
    core.setState({
      running: true,
      cranking: false,
      rpm: Math.min(preset.redlineRpm - 400, preset.idleRpm + 2200),
      throttle: 0.8,
      load: 0.75,
      boostBar: preset.boostMaxBar * 0.6,
      masterGain: 0.85,
    });

    let sumSq = 0;
    let peak = 0;
    const count = 4096;
    for (let i = 0; i < count; i++) {
      const s = core.processSample();
      assert.ok(Number.isFinite(s), `NaN/Inf in preset ${preset.id}`);
      const a = Math.abs(s);
      if (a > peak) peak = a;
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / count);
    assert.ok(rms > 0.03, `Preset ${preset.id} too quiet (rms=${rms})`);
    assert.ok(peak <= 1.05, `Preset ${preset.id} clips excessively (peak=${peak})`);
  }
});

test('DSP load sensitivity, starter cranking, and rev limiter ignition cut work accurately', () => {
  const sr = 44100;
  const v8 = ENGINE_PRESETS[0];

  // Starter cranking produces audible output before running
  const starterCore = new EngineDspCore(sr, v8);
  starterCore.setState({ running: false, cranking: true, rpm: 240, masterGain: 0.9 });
  let starterEnergy = 0;
  for (let i = 0; i < 4000; i++) {
    const s = starterCore.processSample();
    starterEnergy += s * s;
  }
  assert.ok(Math.sqrt(starterEnergy / 4000) > 0.02, 'Starter cranking should be audible');

  // Heavy load increases RMS energy vs idle
  const idleCore = new EngineDspCore(sr, v8);
  idleCore.setState({ running: true, rpm: v8.idleRpm, throttle: 0.02, load: 0.1, masterGain: 0.85 });
  const loadCore = new EngineDspCore(sr, v8);
  loadCore.setState({ running: true, rpm: 4500, throttle: 1.0, load: 0.95, masterGain: 0.85 });

  for (let i = 0; i < 6000; i++) {
    idleCore.processSample();
    loadCore.processSample();
  }
  let idleSq = 0;
  let loadSq = 0;
  for (let i = 0; i < 6000; i++) {
    const a = idleCore.processSample();
    const b = loadCore.processSample();
    idleSq += a * a;
    loadSq += b * b;
  }
  assert.ok(loadSq > idleSq * 1.4, 'Heavy load + high RPM must produce stronger energy than idle');

  // Ignition rev limiter toggles spark cut above redline
  const limCore = new EngineDspCore(sr, v8);
  limCore.setState({ running: true, rpm: v8.redlineRpm + 80, throttle: 1.0, load: 0.8, masterGain: 0.85 });
  let cutSamples = 0;
  let fireSamples = 0;
  for (let i = 0; i < 12000; i++) {
    limCore.processSample();
    if (limCore.limiterCutting) cutSamples++;
    else fireSamples++;
  }
  assert.ok(cutSamples > 1000 && fireSamples > 1000, 'Ignition limiter should rhythmically cut and fire');
});

test('drivetrain physics models load, road grade uphill slowdown, and automatic gear shifts', () => {
  const i6 = ENGINE_PRESETS.find((p) => p.id === 'i6-turbo')!;
  const baseRoad = {
    autoShift: true,
    roadGradePct: 0,
    dynoBrakeLoad: 0,
    vehicleMassKg: i6.vehicleMassKg,
    launchRpm: 4200,
  };

  // Run 4 seconds on flat road vs +14% uphill climb
  let flat = { ...createInitialPhysicsState(i6), running: true, rpm: i6.idleRpm, gear: 1, accelRunActive: true };
  let uphill = { ...createInitialPhysicsState(i6), running: true, rpm: i6.idleRpm, gear: 1, accelRunActive: true };

  for (let step = 0; step < 240; step++) {
    flat = stepEnginePhysics(flat, i6, 'road_accel', baseRoad, 1 / 60);
    uphill = stepEnginePhysics(uphill, i6, 'road_accel', { ...baseRoad, roadGradePct: 14 }, 1 / 60);
  }

  assert.ok(flat.speedMs * 3.6 > 80, `Expected strong flat acceleration, got ${flat.speedMs * 3.6} km/h`);
  assert.ok(flat.speedMs > uphill.speedMs * 1.12, 'Uphill grade must noticeably slow acceleration');
  assert.ok(flat.zeroToHundredSec !== null && uphill.zeroToHundredSec !== null);
  assert.ok(flat.zeroToHundredSec! < uphill.zeroToHundredSec!, 'Flat 0-100 must be faster than uphill 0-100');
  assert.ok(flat.gear >= 2, `Expected auto-shift into 2nd+ gear, still in gear ${flat.gear}`);
  assert.ok(calculatePowerHp(calculateEngineTorqueNm(i6, 6000, 1, 1.5), 6000) > 250);
});

test('WAV encoder, seamless loop renderer, and ZIP packager produce valid binary formats', () => {
  const boxer = ENGINE_PRESETS.find((p) => p.id === 'boxer-4')!;
  const sr = 44100;
  const loop = renderSeamlessRpmLoop(boxer, 3200, 0.8, 0.85, 1.0, sr);
  assert.ok(loop.length >= sr * 0.8);

  // Encode 16-bit WAV
  const wav16 = encodeWav(loop, sr, 16);
  const view = new DataView(wav16.buffer);
  const riff = String.fromCharCode(wav16[0], wav16[1], wav16[2], wav16[3]);
  const wave = String.fromCharCode(wav16[8], wav16[9], wav16[10], wav16[11]);
  assert.equal(riff, 'RIFF');
  assert.equal(wave, 'WAVE');
  assert.equal(view.getUint32(24, true), sr);
  assert.equal(view.getUint16(34, true), 16);
  assert.equal(wav16.length, 44 + loop.length * 2);

  // Encode 24-bit WAV
  const wav24 = encodeWav(loop.subarray(0, 1000), sr, 24);
  assert.equal(wav24.length, 44 + 1000 * 3);

  // Export bundle + ZIP container check
  const rpmPoints = generateDefaultRpmPoints(boxer).slice(0, 2);
  const { clips, manifest } = buildExportBundle(
    boxer,
    {
      mode: 'rpm_loop_pack',
      sampleRate: 44100,
      bitDepth: 16,
      loopDurationSec: 0.8,
      singleRpm: 3000,
      singleLoad: 0.8,
      includeOffThrottle: false,
      rpmPoints,
      sweepStartRpm: boxer.idleRpm,
      sweepEndRpm: boxer.redlineRpm - 100,
      sweepDurationSec: 3,
      engineTarget: 'unity',
    },
    { autoShift: true, roadGradePct: 0, dynoBrakeLoad: 0, vehicleMassKg: boxer.vehicleMassKg, launchRpm: 3800 }
  );
  assert.equal(clips.length, 2);
  assert.ok(Array.isArray(manifest.clips));

  const zip = buildZipArchive([
    { name: 'audio/test.wav', data: wav16.subarray(0, 200) },
    { name: 'engine_audio_manifest.json', data: new TextEncoder().encode(JSON.stringify(manifest)) },
  ]);
  const zipView = new DataView(zip.buffer);
  assert.equal(zipView.getUint32(0, true), 0x04034b50, 'ZIP must start with PK\\x03\\x04');
  assert.equal(zipView.getUint32(zip.length - 22, true), 0x06054b50, 'ZIP must end with EOCD signature');
});

test('v2 realism DSP produces stereo bank imaging, crisp transient punch, and distinct mic perspectives', () => {
  const sr = 44100;
  const v8 = ENGINE_PRESETS[0];

  // 1. Stereo L/R bank separation on Cross-Plane V8
  const stereoCore = new EngineDspCore(sr, { ...v8, micPosition: 'exhaust' });
  stereoCore.setState({ running: true, rpm: 2800, throttle: 0.85, load: 0.8, boostBar: 0.6, masterGain: 0.9 });
  const pair = [0, 0];
  for (let i = 0; i < 4000; i++) stereoCore.processStereo(pair);

  let diffSq = 0;
  let sumSq = 0;
  let peak = 0;
  const n = 8192;
  for (let i = 0; i < n; i++) {
    stereoCore.processStereo(pair);
    const diff = pair[0] - pair[1];
    diffSq += diff * diff;
    const mono = (pair[0] + pair[1]) * 0.5;
    sumSq += mono * mono;
    if (Math.abs(mono) > peak) peak = Math.abs(mono);
  }
  const rms = Math.sqrt(sumSq / n);
  const crestFactor = peak / Math.max(1e-6, rms);
  assert.ok(Math.sqrt(diffSq / n) > 0.015, 'Dual-bank V8 must produce real stereo width');
  assert.ok(crestFactor > 1.75, `Combustion pulses should have punchy dynamic crest factor (got ${crestFactor.toFixed(2)})`);

  // 2. Mic perspective spectral difference: rear exhaust has significantly more high-frequency derivative energy than cabin
  const measureHfRatio = (mic: 'exhaust' | 'cabin') => {
    const core = new EngineDspCore(sr, { ...v8, micPosition: mic });
    core.setState({ running: true, rpm: 4200, throttle: 0.9, load: 0.85, boostBar: 0.7, masterGain: 0.9 });
    for (let i = 0; i < 4000; i++) core.processSample();
    let totalSq = 0;
    let deltaSq = 0;
    let prev = core.processSample();
    for (let i = 0; i < 8000; i++) {
      const cur = core.processSample();
      totalSq += cur * cur;
      const d = cur - prev;
      deltaSq += d * d;
      prev = cur;
    }
    return Math.sqrt(deltaSq / Math.max(1e-9, totalSq));
  };

  const exhaustBrightness = measureHfRatio('exhaust');
  const cabinBrightness = measureHfRatio('cabin');
  assert.ok(
    exhaustBrightness > cabinBrightness * 1.25,
    `Rear exhaust (${exhaustBrightness.toFixed(3)}) must be brighter than interior cabin (${cabinBrightness.toFixed(3)})`
  );
});

test('v3 audio quality: zero DC offset, pitched firing harmonics, balanced turbo, and crisp rev limiter', () => {
  const sr = 44100;

  // 1. Zero DC offset on multi-cylinder layouts at idle & WOT
  for (const id of ['v8-muscle', 'v12-hyper', 'boxer-4']) {
    const preset = ENGINE_PRESETS.find((p) => p.id === id)!;
    for (const [rpm, thr, load] of [
      [preset.idleRpm, 0.02, 0.15],
      [Math.min(preset.redlineRpm - 400, 4800), 1.0, 0.9],
    ] as const) {
      const core = new EngineDspCore(sr, preset);
      core.setState({ running: true, rpm, throttle: thr, load, boostBar: preset.boostMaxBar * thr, masterGain: 0.9 });
      for (let i = 0; i < 6000; i++) core.processSample();
      let sum = 0;
      const n = 8192;
      for (let i = 0; i < n; i++) sum += core.processSample();
      const mean = Math.abs(sum / n);
      assert.ok(mean < 0.03, `${id} at ${rpm} RPM has excessive DC offset (mean=${mean.toFixed(4)})`);
    }
  }

  // 2. Pitched firing fundamental + harmonics dominate over >5kHz broadband noise
  const v8 = ENGINE_PRESETS.find((p) => p.id === 'v8-muscle')!;
  const pitchCore = new EngineDspCore(sr, v8);
  const testRpm = 3000; // V8 firing freq = (3000/60) * 4 = 200 Hz
  pitchCore.setState({ running: true, rpm: testRpm, throttle: 0.9, load: 0.85, boostBar: 0, masterGain: 0.9 });
  for (let i = 0; i < 8000; i++) pitchCore.processSample();
  const bufLen = 4096;
  const buf = new Float32Array(bufLen);
  for (let i = 0; i < bufLen; i++) buf[i] = pitchCore.processSample();

  const dftMag = (freqHz: number) => {
    let re = 0;
    let im = 0;
    const w = (2 * Math.PI * freqHz) / sr;
    for (let i = 0; i < bufLen; i++) {
      const win = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (bufLen - 1));
      const x = buf[i] * win;
      re += x * Math.cos(w * i);
      im -= x * Math.sin(w * i);
    }
    return Math.hypot(re, im) / bufLen;
  };

  const harmonicEnergy = dftMag(200) + dftMag(400) + dftMag(600) + dftMag(100);
  const hfNoiseEnergy = dftMag(5500) + dftMag(6800) + dftMag(8200) + dftMag(9500);
  assert.ok(
    harmonicEnergy > hfNoiseEnergy * 3.0,
    `Engine firing harmonics (${harmonicEnergy.toFixed(4)}) should strongly dominate HF noise (${hfNoiseEnergy.toFixed(4)})`
  );

  // 3. Turbo mix balance: turbo spool + air must never drown out the I6 exhaust
  const i6Turbo = ENGINE_PRESETS.find((p) => p.id === 'i6-turbo')!;
  const measureRms = (cfg: typeof i6Turbo) => {
    const core = new EngineDspCore(sr, cfg);
    core.setState({ running: true, rpm: 6200, throttle: 1.0, load: 0.9, boostBar: cfg.boostMaxBar, masterGain: 0.9 });
    for (let i = 0; i < 6000; i++) core.processSample();
    let sq = 0;
    const n = 8192;
    for (let i = 0; i < n; i++) {
      const s = core.processSample();
      sq += s * s;
    }
    return Math.sqrt(sq / n);
  };
  const rmsTurbo = measureRms(i6Turbo);
  const rmsNa = measureRms({ ...i6Turbo, inductionType: 'na', boostMaxBar: 0 });
  assert.ok(
    rmsTurbo < rmsNa * 1.3,
    `Turbo RMS (${rmsTurbo.toFixed(3)}) must stay tastefully balanced with NA exhaust (${rmsNa.toFixed(3)})`
  );

  // 4. Crisp rhythmic ignition rev limiter: clear ON/OFF amplitude troughs without clipping
  const limCore = new EngineDspCore(sr, v8);
  limCore.setState({
    running: true,
    rpm: v8.redlineRpm - 10,
    throttle: 1.0,
    load: 0.85,
    limiterActive: true,
    masterGain: 0.9,
  });
  for (let i = 0; i < 4000; i++) limCore.processSample();

  const winSamples = Math.round(0.015 * sr); // 15ms windows
  let minWinRms = Infinity;
  let maxWinRms = 0;
  let limPeak = 0;
  for (let w = 0; w < 24; w++) {
    let sq = 0;
    for (let i = 0; i < winSamples; i++) {
      const s = limCore.processSample();
      sq += s * s;
      if (Math.abs(s) > limPeak) limPeak = Math.abs(s);
    }
    const wRms = Math.sqrt(sq / winSamples);
    if (wRms < minWinRms) minWinRms = wRms;
    if (wRms > maxWinRms) maxWinRms = wRms;
  }
  assert.ok(limPeak <= 0.98, `Rev limiter must not clip (peak=${limPeak.toFixed(3)})`);
  assert.ok(
    minWinRms < maxWinRms * 0.55,
    `Ignition limiter must produce crisp ON/OFF troughs (min=${minWinRms.toFixed(3)}, max=${maxWinRms.toFixed(3)})`
  );

  // 5. Physics limiter latching: ignition stays engaged cleanly while flooring throttle, fuel bounces cleanly
  let ignPhys = { ...createInitialPhysicsState(v8), running: true, rpm: v8.redlineRpm - 300, throttle: 1.0, gear: 0 };
  const dummyRoad = { autoShift: false, roadGradePct: 0, dynoBrakeLoad: 0, vehicleMassKg: v8.vehicleMassKg, launchRpm: 3500 };
  let activeFrames = 0;
  for (let i = 0; i < 90; i++) {
    ignPhys = stepEnginePhysics(ignPhys, v8, 'dyno_manual', dummyRoad, 1 / 60);
    if (i > 15 && ignPhys.limiterActive) activeFrames++;
  }
  assert.ok(activeFrames >= 65, `Ignition limiter should stay cleanly latched while WOT (got ${activeFrames}/74 frames)`);

  const fuelCfg = { ...v8, limiterType: 'fuel' as const, limiterBounceRpm: 320 };
  let fuelPhys = { ...createInitialPhysicsState(fuelCfg), running: true, rpm: fuelCfg.redlineRpm - 100, throttle: 1.0, gear: 0 };
  let minFuelRpm = Infinity;
  let maxFuelRpm = 0;
  for (let i = 0; i < 120; i++) {
    fuelPhys = stepEnginePhysics(fuelPhys, fuelCfg, 'dyno_manual', dummyRoad, 1 / 60);
    if (i > 10) {
      if (fuelPhys.rpm < minFuelRpm) minFuelRpm = fuelPhys.rpm;
      if (fuelPhys.rpm > maxFuelRpm) maxFuelRpm = fuelPhys.rpm;
    }
  }
  assert.ok(
    maxFuelRpm - minFuelRpm > 200,
    `Fuel-cut limiter should bounce cleanly (span=${(maxFuelRpm - minFuelRpm).toFixed(0)} RPM)`
  );

  // 6. Extreme displacement contrast: 62cc 2T Chainsaw must have markedly brighter spectrum than 24L V12 Bulldozer
  const chainsaw = ENGINE_PRESETS.find((p) => p.id === 'chainsaw-2t')!;
  const dozer = ENGINE_PRESETS.find((p) => p.id === 'bulldozer-v12')!;
  const measureBrightness = (cfg: typeof chainsaw, rpm: number) => {
    const c = new EngineDspCore(sr, cfg);
    c.setState({ running: true, rpm, throttle: 0.9, load: 0.75, boostBar: cfg.boostMaxBar * 0.7, masterGain: 0.9 });
    for (let i = 0; i < 6000; i++) c.processSample();
    let sq = 0;
    let dSq = 0;
    let prev = c.processSample();
    for (let i = 0; i < 8000; i++) {
      const cur = c.processSample();
      sq += cur * cur;
      const d = cur - prev;
      dSq += d * d;
      prev = cur;
    }
    return Math.sqrt(dSq / Math.max(1e-9, sq));
  };
  const sawBright = measureBrightness(chainsaw, 11500);
  const dozerBright = measureBrightness(dozer, 1600);
  assert.ok(
    sawBright > dozerBright * 1.4,
    `Chainsaw (${sawBright.toFixed(3)}) must sound distinctly higher/brighter than 24L Bulldozer (${dozerBright.toFixed(3)})`
  );
});

test('rev limiter never gets stuck muted on fuel-cut or turbo engines and exhaust always dominates turbo', () => {
  const sr = 22050;
  const targetIds = [
    'v6-gt',
    'diesel-v8',
    'monster-diesel',
    'bulldozer-heavy',
    'bulldozer-v12',
    'tractor-classic',
    'i6-turbo',
    'boxer-4',
    'i5-rally',
    'rotary-13b',
  ];

  for (const id of targetIds) {
    const preset = ENGINE_PRESETS.find((p) => p.id === id)!;
    const dummyRoad = {
      autoShift: false,
      roadGradePct: 0,
      dynoBrakeLoad: 0,
      vehicleMassKg: preset.vehicleMassKg,
      launchRpm: 3000,
    };

    const runLimiterSim = (cfg: typeof preset) => {
      const core = new EngineDspCore(sr, cfg);
      let phys = {
        ...createInitialPhysicsState(cfg),
        running: true,
        rpm: cfg.redlineRpm - 120,
        throttle: 1.0,
        manualLoad: 0.35,
        gear: 0,
      };
      core.setState({ running: true, rpm: phys.rpm, throttle: 1.0, load: 0.35, masterGain: 0.9 });

      const stepSamples = Math.round(sr / 60);
      let fireSamples = 0;
      let totalSamples = 0;
      let sq = 0;

      for (let frame = 0; frame < 110; frame++) {
        phys = stepEnginePhysics(phys, cfg, 'dyno_manual', dummyRoad, 1 / 60);
        core.setState({
          rpm: phys.rpm,
          throttle: 1.0,
          load: 0.35,
          boostBar: phys.boostBar,
          limiterActive: phys.limiterActive,
        });
        for (let i = 0; i < stepSamples; i++) {
          const s = core.processSample();
          // Measure steady-state rev limiter region after initial 25 frames
          if (frame >= 25) {
            totalSamples++;
            if (!core.limiterCutting) fireSamples++;
            sq += s * s;
          }
        }
      }

      return {
        fireRatio: fireSamples / Math.max(1, totalSamples),
        rms: Math.sqrt(sq / Math.max(1, totalSamples)),
      };
    };

    const withInduction = runLimiterSim(preset);
    assert.ok(
      withInduction.fireRatio >= 0.45 && withInduction.fireRatio <= 0.85,
      `${id} rev limiter stuck or unbalanced (fireRatio=${withInduction.fireRatio.toFixed(2)})`
    );
    assert.ok(
      withInduction.rms > 0.14,
      `${id} rev limiter too quiet / muted (rms=${withInduction.rms.toFixed(3)})`
    );

    if (preset.inductionType === 'turbo') {
      const naSim = runLimiterSim({ ...preset, inductionType: 'na', boostMaxBar: 0 });
      assert.ok(
        withInduction.rms < naSim.rms * 1.25,
        `${id} turbo dominates rev limiter (turboRms=${withInduction.rms.toFixed(3)} vs naRms=${naSim.rms.toFixed(3)})`
      );
    }
  }
});

test('side-profile vehicle classifier and road speed metrics scale cleanly across all machinery types', () => {
  const byId = (id: string) => ENGINE_PRESETS.find((p) => p.id === id)!;
  assert.equal(getVehicleSilhouette(byId('v8-muscle')), 'muscle');
  assert.equal(getVehicleSilhouette(byId('v10-f1')), 'supercar');
  assert.equal(getVehicleSilhouette(byId('monster-blower')), 'monster');
  assert.equal(getVehicleSilhouette(byId('tractor-classic')), 'tractor');
  assert.equal(getVehicleSilhouette(byId('bulldozer-heavy')), 'bulldozer');
  assert.equal(getVehicleSilhouette(byId('chainsaw-2t')), 'chainsaw');
  assert.equal(getVehicleSilhouette(byId('generator-4t')), 'generator');
  assert.equal(getVehicleSilhouette(byId('moped-50cc')), 'moto');

  // Neutral / dyno_manual bench revving must stay stationary (0 km/h) even at 5000 RPM full throttle
  const v8 = byId('v8-muscle');
  assert.equal(
    computeVisualSpeedKmh(v8, { running: true, rpm: v8.idleRpm, speedKmh: 0, throttle: 0, gear: 0 }, 'dyno_manual'),
    0
  );
  assert.equal(
    computeVisualSpeedKmh(v8, { running: true, rpm: 5000, speedKmh: 0, throttle: 1, gear: 0 }, 'dyno_manual'),
    0
  );

  // Physics in road_accel on Neutral (gear 0) must not accelerate from standstill
  let neutralPhys = { ...createInitialPhysicsState(v8), running: true, rpm: v8.idleRpm, throttle: 1, gear: 0, speedMs: 0 };
  const flatRoad = { autoShift: false, roadGradePct: 0, dynoBrakeLoad: 0, vehicleMassKg: v8.vehicleMassKg, launchRpm: 3500 };
  for (let i = 0; i < 90; i++) {
    neutralPhys = stepEnginePhysics(neutralPhys, v8, 'road_accel', flatRoad, 1 / 60);
  }
  assert.equal(neutralPhys.speedMs, 0, 'Neutral gear must never accelerate the vehicle from standstill');
  assert.equal(
    computeVisualSpeedKmh(
      v8,
      { running: true, rpm: neutralPhys.rpm, speedKmh: neutralPhys.speedMs * 3.6, throttle: 1, gear: 0 },
      'road_accel'
    ),
    0
  );

  // Road accel in gear uses exact physics speedKmh
  assert.equal(
    computeVisualSpeedKmh(v8, { running: true, rpm: 4000, speedKmh: 142.5, throttle: 1, gear: 3 }, 'road_accel'),
    142.5
  );

  // Stationary tools remain at 0 road speed
  assert.equal(
    computeVisualSpeedKmh(
      byId('chainsaw-2t'),
      { running: true, rpm: 12000, speedKmh: 0, throttle: 1, gear: 1 },
      'road_accel'
    ),
    0
  );

  // Higher speed increases stripe stretch, pixel velocity, and wind lines
  const slow = computeSpeedMotionMetrics(30);
  const fast = computeSpeedMotionMetrics(220);
  assert.ok(fast.pixelsPerSecond > slow.pixelsPerSecond * 6);
  assert.ok(fast.stripeStretch > slow.stripeStretch);
  assert.equal(slow.windLineAlpha, 0);
  assert.ok(fast.windLineAlpha > 0.25);
});

test('AI synthesis API produces valid WAV, ZIP, Base64 JSON, batch packs, schemas, and MCP JSON-RPC', () => {
  // 1. Direct binary WAV synthesis via query-parsed input
  const parsed = parseRenderQueryParams({
    preset: 'v8-muscle',
    mode: 'single_loop',
    rpm: '3200',
    load: '0.8',
    durationSec: '0.8',
    sampleRate: '22050',
    format: 'wav',
  });
  const wavRes = renderAudioApiRequest(parsed);
  assert.equal(wavRes.contentType, 'audio/wav');
  assert.ok(wavRes.body instanceof Uint8Array);
  assert.equal(String.fromCharCode(...wavRes.body.slice(0, 4)), 'RIFF');
  assert.equal(String.fromCharCode(...wavRes.body.slice(8, 12)), 'WAVE');

  // 2. JSON + Base64 response for LLM agents
  const jsonRes = renderAudioApiRequest({
    preset: 'monster-blower',
    mode: 'single_loop',
    rpm: 2800,
    durationSec: 0.7,
    sampleRate: 22050,
    format: 'json',
    overrides: { redlineRpm: 8000, exhaustType: 'muscle', mufflerDamping: 0.05 },
  });
  assert.equal(jsonRes.contentType, 'application/json; charset=utf-8');
  const jsonBody = jsonRes.body as { ok: boolean; clips: { audioBase64: string; dataUri: string }[] };
  assert.equal(jsonBody.ok, true);
  assert.equal(jsonBody.clips.length, 1);
  assert.ok(jsonBody.clips[0].dataUri.startsWith('data:audio/wav;base64,'));
  const decodedWav = Buffer.from(jsonBody.clips[0].audioBase64, 'base64');
  assert.equal(decodedWav.subarray(0, 4).toString('ascii'), 'RIFF');

  // 3. Batch render to ZIP archive
  const batchZip = renderBatchApiRequest(
    [
      { name: 'idle_v8', preset: 'v8-muscle', mode: 'single_loop', rpm: 750, durationSec: 0.6, sampleRate: 22050 },
      { name: 'saw_high', preset: 'chainsaw-2t', mode: 'single_loop', rpm: 10500, durationSec: 0.6, sampleRate: 22050 },
    ],
    'zip'
  );
  assert.equal(batchZip.contentType, 'application/zip');
  assert.ok(batchZip.body instanceof Uint8Array);
  assert.equal(batchZip.body[0], 0x50); // 'P'
  assert.equal(batchZip.body[1], 0x4b); // 'K'

  // 4. Input validation & filename sanitization safeguards
  assert.throws(() => renderAudioApiRequest({ preset: 'nonexistent-engine' }), ApiValidationError);
  assert.throws(() => renderAudioApiRequest({ preset: 'v8-muscle', format: 'exe' }), ApiValidationError);
  assert.throws(() => renderBatchApiRequest([], 'zip'), ApiValidationError);
  assert.equal(sanitizeSlug('../../etc/passwd;rm -rf'), 'etc_passwd_rm_-rf');

  // 5. Discovery specs (llms.txt, OpenAPI 3.1, AI Tools JSON) & MCP JSON-RPC 2.0
  const llms = buildLlmsTxt('https://example.test');
  assert.ok(llms.includes('/api/render'));
  assert.ok(llms.includes('chainsaw-2t'));
  const openapi = buildOpenApiSpec('https://example.test') as { openapi: string; paths: Record<string, unknown> };
  assert.equal(openapi.openapi, '3.1.0');
  assert.ok(openapi.paths['/api/render']);
  const tools = buildAiToolsSchema('https://example.test') as { functionDeclarations: unknown[]; openaiTools: unknown[] };
  assert.equal(tools.functionDeclarations.length, 3);
  assert.equal(tools.openaiTools.length, 3);

  const mcpInit = handleMcpRpc({ jsonrpc: '2.0', id: 1, method: 'initialize' }, 'https://example.test') as {
    result: { serverInfo: { name: string } };
  };
  assert.equal(mcpInit.result.serverInfo.name, 'motorsynth-mcp');

  const mcpList = handleMcpRpc({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, 'https://example.test') as {
    result: { tools: { name: string }[] };
  };
  assert.ok(mcpList.result.tools.some((t) => t.name === 'render_engine_audio'));

  const mcpCall = handleMcpRpc(
    {
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: { name: 'list_engine_presets', arguments: { category: 'monster' } },
    },
    'https://example.test'
  ) as { result: { content: { text: string }[] } };
  const mcpPresets = JSON.parse(mcpCall.result.content[0].text) as { count: number };
  assert.equal(mcpPresets.count, 2);
});

test('real-world iconic motor presets have authentic firing orders and distinct acoustic voiceprints', () => {
  const sr = 44100;
  const byId = (id: string) => {
    const p = ENGINE_PRESETS.find((x) => x.id === id);
    assert.ok(p, `Missing iconic preset ${id}`);
    return p;
  };

  const subaru = byId('subaru-wrx-sti');
  const mustang = byId('mustang-gt-50');
  const amg = byId('amg-c63-m156');
  const bmwS54 = byId('bmw-m3-e46');
  const bmwV10 = byId('bmw-m5-e60');
  const gt3 = byId('porsche-911-gt3');
  byId('bmw-m4-s58');
  byId('amg-e63-m177');
  byId('mustang-gt350');
  byId('gtr-r34-rb26');
  byId('hellcat-v8');
  byId('audi-rs3-i5');

  // 1. Authentic firing orders & bank geometry
  assert.deepEqual(
    getFiringSchedule(8, 'v_crossplane', 'mustang_coyote').map((e) => e.cylinder),
    [1, 5, 4, 8, 6, 3, 7, 2]
  );
  assert.deepEqual(
    getFiringSchedule(8, 'v_crossplane', 'amg_m156').map((e) => e.cylinder),
    [1, 5, 4, 2, 6, 3, 7, 8]
  );
  const s54Sched = getFiringSchedule(6, 'inline', 'bmw_s54');
  assert.deepEqual(
    s54Sched.map((e) => e.cylinder),
    [1, 5, 3, 6, 2, 4]
  );
  assert.equal(s54Sched.filter((e) => e.bank === 0).length, 3);
  assert.equal(s54Sched.filter((e) => e.bank === 1).length, 3);

  const v10Sched = getFiringSchedule(10, 'v60', 'bmw_s85');
  assert.equal(v10Sched[1].angleDeg - v10Sched[0].angleDeg, 54);
  assert.equal(v10Sched[2].angleDeg - v10Sched[1].angleDeg, 90);

  const ejSched = getFiringSchedule(4, 'boxer_uel', 'subaru_ej');
  assert.ok(ejSched[2].headerDelayMs >= 4.5, 'Subaru Bank-1 UEL crossover delay must exceed 4.5ms');

  // Helper: render steady-state buffer and measure DFT band energy
  const captureBuf = (cfg: typeof subaru, rpm: number, thr = 0.9, load = 0.85) => {
    const core = new EngineDspCore(sr, cfg);
    core.setState({ running: true, rpm, throttle: thr, load, boostBar: cfg.boostMaxBar * 0.7, masterGain: 0.9 });
    for (let i = 0; i < 8000; i++) core.processSample();
    const len = 4096;
    const buf = new Float32Array(len);
    for (let i = 0; i < len; i++) buf[i] = core.processSample();
    return buf;
  };

  const bandEnergy = (buf: Float32Array, freqs: number[]) => {
    let sum = 0;
    const n = buf.length;
    for (const f of freqs) {
      let re = 0;
      let im = 0;
      const w = (2 * Math.PI * f) / sr;
      for (let i = 0; i < n; i++) {
        const win = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
        const x = buf[i] * win;
        re += x * Math.cos(w * i);
        im -= x * Math.sin(w * i);
      }
      sum += Math.hypot(re, im) / n;
    }
    return sum;
  };

  // 2. Subaru EJ257 UEL Boxer has markedly stronger 0.5x sub-order rumble (40 Hz @ 2400 RPM) than equal-length I4
  const subaruBuf = captureBuf(subaru, 2400);
  const equalI4Buf = captureBuf({ ...byId('i4-sport'), soundSignature: 'default' }, 2400);
  const subaruUelSub = bandEnergy(subaruBuf, [38, 40, 42, 80]);
  const equalI4Sub = bandEnergy(equalI4Buf, [38, 40, 42, 80]);
  assert.ok(
    subaruUelSub > equalI4Sub * 1.35,
    `Subaru EJ257 UEL low-order rumble (${subaruUelSub.toFixed(4)}) must exceed equal-length I4 (${equalI4Sub.toFixed(4)})`
  );

  // 3. BMW M3 E46 (S54) exhibits signature 1.2–2.0 kHz metallic rasp vs muffled stock I6
  const s54Buf = captureBuf(bmwS54, 5800);
  const stockI6Buf = captureBuf(
    { ...bmwS54, soundSignature: 'default', exhaustType: 'stock', mufflerDamping: 0.65 },
    5800
  );
  const s54Rasp = bandEnergy(s54Buf, [1250, 1450, 1650, 1850]);
  const stockRasp = bandEnergy(stockI6Buf, [1250, 1450, 1650, 1850]);
  assert.ok(
    s54Rasp > stockRasp * 1.8,
    `BMW S54 metallic rasp (${s54Rasp.toFixed(4)}) must strongly exceed stock I6 (${stockRasp.toFixed(4)})`
  );

  // 4. Mercedes-AMG C63 (M156) delivers deeper low-end thunder than Porsche 911 GT3, while GT3 screams brighter at 8200 RPM
  const amgBuf = captureBuf(amg, 3600);
  const gt3Buf = captureBuf(gt3, 8200);
  const amgBass = bandEnergy(amgBuf, [75, 95, 120, 150]);
  const gt3Bass = bandEnergy(gt3Buf, [75, 95, 120, 150]);
  assert.ok(amgBass > gt3Bass * 1.4, `AMG M156 bass thunder (${amgBass.toFixed(4)}) should exceed GT3 (${gt3Bass.toFixed(4)})`);

  const amgHigh = bandEnergy(amgBuf, [2400, 3000, 3600]);
  const gt3High = bandEnergy(gt3Buf, [2400, 3000, 3600]);
  assert.ok(gt3High > amgHigh * 1.4, `Porsche GT3 8200 RPM top-end (${gt3High.toFixed(4)}) should scream brighter than AMG (${amgHigh.toFixed(4)})`);

  // 5. Vehicle silhouettes & API synthesis for new iconic cars
  assert.equal(getVehicleSilhouette(mustang), 'muscle');
  assert.equal(getVehicleSilhouette(amg), 'muscle');
  assert.equal(getVehicleSilhouette(subaru), 'sport_coupe');
  assert.equal(getVehicleSilhouette(gt3), 'supercar');
  assert.equal(getVehicleSilhouette(bmwV10), 'supercar');

  const apiWav = renderAudioApiRequest({
    preset: 'subaru-wrx-sti',
    mode: 'single_loop',
    rpm: 3000,
    durationSec: 0.7,
    sampleRate: 22050,
    format: 'wav',
  });
  assert.equal(apiWav.contentType, 'audio/wav');
  assert.ok(apiWav.body instanceof Uint8Array && apiWav.body.length > 20000);
});

test('realistic starter motor physics/DSP, Sound Lab bass/rasp/morphing EQ, and smart randomizers work cleanly', () => {
  const sr = 44100;
  const subaru = ENGINE_PRESETS.find((p) => p.id === 'subaru-wrx-sti')!;
  const tractor = ENGINE_PRESETS.find((p) => p.id === 'tractor-classic')!;
  const chainsaw = ENGINE_PRESETS.find((p) => p.id === 'chainsaw-2t')!;
  const dummyRoad = { autoShift: false, roadGradePct: 0, dynoBrakeLoad: 0, vehicleMassKg: 1500, launchRpm: 3500 };

  // 1. Starter physics: heavy diesel cranks longer than small 2T pull-start and exhibits compression RPM ripple
  const simCrankDuration = (cfg: typeof subaru) => {
    let st = { ...createInitialPhysicsState(cfg), cranking: true, running: false, rpm: 140, crankTimerSec: 0 };
    let ticks = 0;
    let minCrankRpm = Infinity;
    let maxCrankRpm = 0;
    while (st.cranking && ticks < 200) {
      st = stepEnginePhysics(st, cfg, 'dyno_manual', dummyRoad, 1 / 60);
      ticks++;
      if (st.cranking && ticks > 6 && ticks < 25) {
        if (st.rpm < minCrankRpm) minCrankRpm = st.rpm;
        if (st.rpm > maxCrankRpm) maxCrankRpm = st.rpm;
      }
    }
    return { sec: ticks / 60, started: st.running, ripple: maxCrankRpm - minCrankRpm, flareRpm: st.rpm };
  };

  const dieselCrank = simCrankDuration(tractor);
  const sawCrank = simCrankDuration(chainsaw);
  const subaruCrank = simCrankDuration(subaru);
  assert.ok(dieselCrank.started && sawCrank.started && subaruCrank.started, 'All engine classes must catch cleanly');
  assert.ok(
    dieselCrank.sec > sawCrank.sec + 0.5,
    `Heavy diesel crank (${dieselCrank.sec.toFixed(2)}s) should take longer than 2T pull-start (${sawCrank.sec.toFixed(2)}s)`
  );
  assert.ok(subaruCrank.ripple > 20, `Cranking should show compression-stroke RPM ripple (got ${subaruCrank.ripple.toFixed(1)})`);
  assert.ok(subaruCrank.flareRpm > subaru.idleRpm, 'Startup catch should flare above idle RPM');

  // 2. Starter DSP: solenoid transient, compression modulation, bendix spin-down tail, and class spectral contrast
  const starterCore = new EngineDspCore(sr, subaru);
  starterCore.setState({ running: false, cranking: true, rpm: 240, masterGain: 0.9 });
  let solenoidPeak = 0;
  for (let i = 0; i < Math.round(0.03 * sr); i++) {
    const a = Math.abs(starterCore.processSample());
    if (a > solenoidPeak) solenoidPeak = a;
  }
  assert.ok(solenoidPeak > 0.12, `Starter solenoid click should produce a clear transient (peak=${solenoidPeak.toFixed(3)})`);

  // Measure compression-stroke modulation over 350ms of cranking
  const winLen = Math.round(0.018 * sr);
  let minWin = Infinity;
  let maxWin = 0;
  for (let w = 0; w < 22; w++) {
    let sq = 0;
    for (let i = 0; i < winLen; i++) {
      const s = starterCore.processSample();
      sq += s * s;
    }
    const r = Math.sqrt(sq / winLen);
    if (r < minWin) minWin = r;
    if (r > maxWin) maxWin = r;
  }
  assert.ok(
    maxWin > minWin * 1.25,
    `Starter cranking should audibly pulse on compression strokes (min=${minWin.toFixed(3)}, max=${maxWin.toFixed(3)})`
  );

  // Stop cranking without running -> bendix freewheel release tail must ring out briefly then settle to zero
  starterCore.setState({ running: false, cranking: false, rpm: 0, masterGain: 0.9 });
  let tailSq = 0;
  for (let i = 0; i < Math.round(0.08 * sr); i++) {
    const s = starterCore.processSample();
    tailSq += s * s;
  }
  assert.ok(Math.sqrt(tailSq / Math.round(0.08 * sr)) > 0.01, 'Bendix release tail should spin down audibly');

  // Heavy diesel starter vs sporty gear-reduction starter brightness contrast
  const measureStarterBright = (cfg: typeof subaru, rpm: number) => {
    const c = new EngineDspCore(sr, cfg);
    c.setState({ running: false, cranking: true, rpm, masterGain: 0.9 });
    for (let i = 0; i < 4000; i++) c.processSample();
    let sq = 0;
    let dSq = 0;
    let prev = c.processSample();
    for (let i = 0; i < 8000; i++) {
      const cur = c.processSample();
      sq += cur * cur;
      const d = cur - prev;
      dSq += d * d;
      prev = cur;
    }
    return Math.sqrt(dSq / Math.max(1e-9, sq));
  };
  assert.ok(
    measureStarterBright(subaru, 240) > measureStarterBright(tractor, 165) * 1.15,
    'Modern sport gear-reduction starter should whine brighter than slow heavy diesel starter'
  );

  // 3. Sound Lab 3-Band EQ, Voiceprint Morphing & Pitch Shift verification
  const captureBand = (cfg: typeof subaru, freqs: number[]) => {
    const c = new EngineDspCore(sr, cfg);
    c.setState({ running: true, rpm: 3600, throttle: 0.85, load: 0.8, boostBar: 0.6, masterGain: 0.9 });
    for (let i = 0; i < 7000; i++) c.processSample();
    const len = 4096;
    const buf = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      const s = c.processSample();
      assert.ok(Number.isFinite(s), 'Sound Lab output must stay finite');
      buf[i] = s;
    }
    let energy = 0;
    for (const f of freqs) {
      let re = 0;
      let im = 0;
      const w = (2 * Math.PI * f) / sr;
      for (let i = 0; i < len; i++) {
        const win = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (len - 1));
        const x = buf[i] * win;
        re += x * Math.cos(w * i);
        im -= x * Math.sin(w * i);
      }
      energy += Math.hypot(re, im) / len;
    }
    return energy;
  };

  const bassBoosted = captureBand({ ...subaru, bassGainDb: 12 }, [60, 80, 100, 120]);
  const bassCut = captureBand({ ...subaru, bassGainDb: -10 }, [60, 80, 100, 120]);
  assert.ok(
    bassBoosted > bassCut * 1.6,
    `Bass +12dB (${bassBoosted.toFixed(4)}) must dramatically boost low end over -10dB (${bassCut.toFixed(4)})`
  );

  const raspBoosted = captureBand({ ...subaru, raspGainDb: 12 }, [1800, 2100, 2400]);
  const raspCut = captureBand({ ...subaru, raspGainDb: -10 }, [1800, 2100, 2400]);
  assert.ok(
    raspBoosted > raspCut * 1.6,
    `Rasp +12dB (${raspBoosted.toFixed(4)}) must dramatically boost top metallic rasp over -10dB (${raspCut.toFixed(4)})`
  );

  const morphedEnergy = captureBand(
    {
      ...subaru,
      secondarySignature: 'amg_m156',
      signatureBlend: 0.5,
      subHarmonicBoost: 0.85,
      exhaustRip: 0.8,
      exhaustSaturation: 0.85,
      pitchShiftSemitones: -4,
    },
    [80, 160, 420, 1200]
  );
  assert.ok(morphedEnergy > 0.005, 'Morphed & pitch-shifted Sound Lab engine must synthesize cleanly');

  // 4. Smart Randomizers produce bounded, finite, audible engine configs across deterministic seeds
  const makeRng = (seed: number) => {
    let s = seed >>> 0;
    return () => {
      s = (Math.imul(1664525, s) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  };

  for (const seed of [101, 202, 303, 404]) {
    const rng = makeRng(seed);
    const hybrid = generateRandomHybridEngine(subaru, rng);
    assert.ok(hybrid.name.startsWith('Hybrid:'));
    assert.ok(hybrid.secondarySignature && hybrid.secondarySignature !== 'none');
    assert.ok((hybrid.signatureBlend ?? 0) >= 0.25 && (hybrid.signatureBlend ?? 0) <= 0.75);

    const tonePatch = randomizeSoundTone(subaru, rng);
    assert.ok(tonePatch.bassGainDb !== undefined && tonePatch.bassGainDb >= -5 && tonePatch.bassGainDb <= 10);

    const wild = generateWildExperimentalEngine(subaru, rng);
    assert.ok(wild.cylinders >= 1 && wild.cylinders <= 12);
    assert.ok(wild.redlineRpm > wild.idleRpm + 800);

    for (const candidate of [hybrid, { ...subaru, ...tonePatch }, wild]) {
      const c = new EngineDspCore(22050, candidate);
      c.setState({
        running: true,
        rpm: Math.min(candidate.redlineRpm - 300, candidate.idleRpm + 1800),
        throttle: 0.85,
        load: 0.8,
        boostBar: candidate.boostMaxBar * 0.5,
        masterGain: 0.85,
      });
      let sq = 0;
      let peak = 0;
      for (let i = 0; i < 2048; i++) {
        const s = c.processSample();
        assert.ok(Number.isFinite(s), `Randomizer seed ${seed} produced NaN/Inf`);
        sq += s * s;
        if (Math.abs(s) > peak) peak = Math.abs(s);
      }
      assert.ok(Math.sqrt(sq / 2048) > 0.02, `Randomizer seed ${seed} produced silent engine`);
      assert.ok(peak <= 1.05, `Randomizer seed ${seed} clipped excessively (${peak})`);
    }
  }

  assert.equal(RESET_SOUND_LAB_PATCH.bassGainDb, 0);
  assert.equal(RESET_SOUND_LAB_PATCH.secondarySignature, 'none');
});

test('engine defects: health diagnostics, physics degradation, distinct fault acoustics, and random breakdown', () => {
  const sr = 44100;
  const subaru = ENGINE_PRESETS.find((p) => p.id === 'subaru-wrx-sti')!;
  const stockSedan = {
    ...ENGINE_PRESETS.find((p) => p.id === 'i4-sport')!,
    exhaustType: 'stock' as const,
    mufflerDamping: 0.78,
  };
  const presetById = (id: string) => DEFECT_PRESETS.find((d) => d.id === id)!;

  // 1. Health diagnostics & alert badges
  const healthy = computeEngineHealth({ ...subaru, ...HEALTHY_DEFECTS_PATCH });
  assert.equal(healthy.score, 100);
  assert.equal(healthy.status, 'ok');
  assert.equal(healthy.alertBadge, null);

  const misfireHealth = computeEngineHealth({ ...subaru, ...presetById('misfire_coil').patch });
  assert.equal(misfireHealth.status, 'warn');
  assert.equal(misfireHealth.alertBadge, 'MISFIRE');
  assert.ok(misfireHealth.score < 90 && misfireHealth.score > 45);

  const rodHealth = computeEngineHealth({ ...subaru, ...presetById('spun_bearing').patch });
  assert.equal(rodHealth.status, 'critical');
  assert.equal(rodHealth.alertBadge, 'ROD KNOCK!');

  const agonyHealth = computeEngineHealth({ ...subaru, ...presetById('impending_seize').patch });
  assert.equal(agonyHealth.status, 'critical');
  assert.equal(agonyHealth.alertBadge, 'CRITICAL · SEIZURE!');
  assert.ok(agonyHealth.score <= 10);

  // 2. Misfire cylinder schedule alignment
  assert.deepEqual(getMisfiringScheduleIndices(4, 0), []);
  assert.deepEqual(getMisfiringScheduleIndices(1, 0.5), [0]);
  assert.deepEqual(getMisfiringScheduleIndices(4, 0.4), [0]);
  assert.deepEqual(getMisfiringScheduleIndices(4, 0.8), [0, 2]);
  assert.deepEqual(getMisfiringScheduleIndices(8, 0.85), [0, 4]);

  // 3. Physics degradation: torque loss, overheating, and erratic idle stumble
  const healthyTorque = calculateEngineTorqueNm(subaru, 4200, 1, 1.0);
  const brokenCfg = { ...subaru, ...presetById('impending_seize').patch };
  const brokenTorque = calculateEngineTorqueNm(brokenCfg, 4200, 1, 1.0);
  assert.ok(
    brokenTorque < healthyTorque * 0.65,
    `Severe faults must slash engine torque (healthy=${healthyTorque.toFixed(0)} vs broken=${brokenTorque.toFixed(0)} Nm)`
  );

  const dummyRoad = { autoShift: false, roadGradePct: 0, dynoBrakeLoad: 0, vehicleMassKg: subaru.vehicleMassKg, launchRpm: 3500 };
  let healthySt = { ...createInitialPhysicsState(subaru), running: true, rpm: 3200, throttle: 0.7, gear: 0 };
  let brokenSt = { ...createInitialPhysicsState(brokenCfg), running: true, rpm: 3200, throttle: 0.7, gear: 0 };
  for (let i = 0; i < 180; i++) {
    healthySt = stepEnginePhysics(healthySt, subaru, 'dyno_manual', dummyRoad, 1 / 60);
    brokenSt = stepEnginePhysics(brokenSt, brokenCfg, 'dyno_manual', dummyRoad, 1 / 60);
  }
  assert.ok(
    brokenSt.exhaustTempC > healthySt.exhaustTempC + 140,
    `Severe defects must cause overheating (healthy=${healthySt.exhaustTempC.toFixed(0)}C vs broken=${brokenSt.exhaustTempC.toFixed(0)}C)`
  );

  const misfireCfg = { ...subaru, misfireSeverity: 0.9 };
  let idleSt = { ...createInitialPhysicsState(misfireCfg), running: true, rpm: misfireCfg.idleRpm, throttle: 0, gear: 0 };
  let minIdle = Infinity;
  let maxIdle = 0;
  for (let i = 0; i < 180; i++) {
    idleSt = stepEnginePhysics(idleSt, misfireCfg, 'dyno_manual', dummyRoad, 1 / 60);
    if (i >= 40) {
      if (idleSt.rpm < minIdle) minIdle = idleSt.rpm;
      if (idleSt.rpm > maxIdle) maxIdle = idleSt.rpm;
    }
  }
  assert.ok(
    maxIdle - minIdle > 35,
    `Heavy misfire should cause noticeable stumbling idle RPM oscillation (span=${(maxIdle - minIdle).toFixed(1)} RPM)`
  );

  // 4. DSP acoustic verification for each mechanical defect
  const captureDefectAudio = (
    cfg: EngineConfig,
    rpm: number,
    throttle = 0.25,
    load = 0.3,
    len = 8192
  ) => {
    const core = new EngineDspCore(sr, cfg);
    core.setState({ running: true, rpm, throttle, load, boostBar: 0, masterGain: 0.9 });
    for (let i = 0; i < 6000; i++) core.processSample();
    const buf = new Float32Array(len);
    let sq = 0;
    let peak = 0;
    for (let i = 0; i < len; i++) {
      const s = core.processSample();
      assert.ok(Number.isFinite(s), 'Defect DSP sample must stay finite');
      buf[i] = s;
      sq += s * s;
      const a = Math.abs(s);
      if (a > peak) peak = a;
    }
    return { buf, rms: Math.sqrt(sq / len), peak };
  };

  const bandEnergy = (buf: Float32Array, freqs: number[]) => {
    let total = 0;
    const n = buf.length;
    for (const f of freqs) {
      let re = 0;
      let im = 0;
      const w = (2 * Math.PI * f) / sr;
      for (let i = 0; i < n; i++) {
        const win = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
        const x = buf[i] * win;
        re += x * Math.cos(w * i);
        im -= x * Math.sin(w * i);
      }
      total += Math.hypot(re, im) / n;
    }
    return total;
  };

  const baseIdle = captureDefectAudio(stockSedan, 1400, 0.25, 0.3);

  // Rod knock: sharp metallic 900-2400 Hz hammering energy
  const knockAudio = captureDefectAudio({ ...stockSedan, rodKnock: 0.95 }, 2200, 0.55, 0.5);
  const baseMidAudio = captureDefectAudio(stockSedan, 2200, 0.55, 0.5);
  const knockBand = bandEnergy(knockAudio.buf, [1050, 1200, 1400, 2100, 2400]);
  const baseMidBand = bandEnergy(baseMidAudio.buf, [1050, 1200, 1400, 2100, 2400]);
  assert.ok(
    knockBand > baseMidBand * 1.4,
    `Rod knock metallic impact energy (${knockBand.toFixed(4)}) must clearly exceed healthy engine (${baseMidBand.toFixed(4)})`
  );

  // Valvetrain tick: bright 3400-5400 Hz tappet/chain clicking
  const tickAudio = captureDefectAudio({ ...stockSedan, valvetrainTick: 0.95 }, 1400, 0.25, 0.3);
  const tickBand = bandEnergy(tickAudio.buf, [3500, 3900, 4600, 5300]);
  const baseTickBand = bandEnergy(baseIdle.buf, [3500, 3900, 4600, 5300]);
  assert.ok(
    tickBand > baseTickBand * 1.6,
    `Valvetrain tick HF energy (${tickBand.toFixed(4)}) must exceed healthy idle (${baseTickBand.toFixed(4)})`
  );

  // Belt squeal: piercing 2700-3550 Hz serpentine shriek
  const squealAudio = captureDefectAudio({ ...stockSedan, beltSqueal: 0.95 }, 1400, 0.35, 0.3);
  const squealBand = bandEnergy(squealAudio.buf, [2750, 2950, 3150, 3350, 3550]);
  const baseSquealBand = bandEnergy(baseIdle.buf, [2750, 2950, 3150, 3350, 3550]);
  assert.ok(
    squealBand > baseSquealBand * 1.8,
    `Belt squeal shriek energy (${squealBand.toFixed(4)}) must dominate healthy idle (${baseSquealBand.toFixed(4)})`
  );

  // Exhaust leak: louder & much harsher unmuffled mid-high bark on heavily muffled stock engine
  const leakAudio = captureDefectAudio({ ...stockSedan, exhaustLeak: 0.95 }, 2200, 0.55, 0.5);
  const leakBark = bandEnergy(leakAudio.buf, [700, 950, 1300, 1750, 2200]);
  const baseBark = bandEnergy(baseMidAudio.buf, [700, 950, 1300, 1750, 2200]);
  assert.ok(
    leakBark > baseBark * 1.5,
    `Exhaust leak unmuffled bark (${leakBark.toFixed(4)}) must dramatically exceed muffled stock exhaust (${baseBark.toFixed(4)})`
  );
  assert.ok(
    leakAudio.rms > baseMidAudio.rms * 1.08,
    `Exhaust leak (${leakAudio.rms.toFixed(3)}) must make muffled exhaust noticeably louder (${baseMidAudio.rms.toFixed(3)})`
  );

  // Dry bearing grind: scary 1200-2800 Hz siren & scraping metal
  const grindAudio = captureDefectAudio({ ...stockSedan, bearingGrind: 0.95 }, 2200, 0.55, 0.5);
  const grindBand = bandEnergy(grindAudio.buf, [1300, 1700, 2100, 2500, 2850]);
  const baseGrindBand = bandEnergy(baseMidAudio.buf, [1300, 1700, 2100, 2500, 2850]);
  assert.ok(
    grindBand > baseGrindBand * 1.6,
    `Bearing grind energy (${grindBand.toFixed(4)}) must strongly exceed healthy engine (${baseGrindBand.toFixed(4)})`
  );

  // All defects maxed out together (Agony): finite & non-clipping
  const agonyAudio = captureDefectAudio({ ...subaru, ...presetById('impending_seize').patch }, 3600, 0.9, 0.85);
  assert.ok(agonyAudio.rms > 0.08, 'Agony engine must remain clearly audible');
  assert.ok(agonyAudio.peak <= 1.05, `Agony engine must not clip excessively (peak=${agonyAudio.peak.toFixed(3)})`);

  // 5. Random breakdown generator & API query override validation
  const makeRng = (seed: number) => {
    let s = seed >>> 0;
    return () => {
      s = (Math.imul(1664525, s) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  };
  for (const seed of [11, 22, 33, 44]) {
    const rnd = randomizeEngineDefects(makeRng(seed));
    const active = Object.values(rnd).filter((v) => v > 0);
    assert.ok(active.length >= 1 && active.length <= 3, `Expected 1..3 faults, got ${active.length}`);
    for (const v of active) {
      assert.ok(v >= 0.35 && v <= 1.0, `Expected fault severity in [0.35, 1.0], got ${v}`);
    }
  }

  const defectQuery = parseRenderQueryParams({
    preset: 'subaru-wrx-sti',
    rodKnock: '0.85',
    misfireSeverity: '0.6',
    bearingGrind: '0.7',
  });
  assert.equal(defectQuery.overrides?.rodKnock, 0.85);
  assert.equal(defectQuery.overrides?.misfireSeverity, 0.6);
  assert.equal(defectQuery.overrides?.bearingGrind, 0.7);
});

test('Sound Seed encodes/decodes full engine DNA, rejects corrupted checksums, reproduces text seeds, and renders via API', () => {
  const base = ENGINE_PRESETS.find((p) => p.id === 'subaru-wrx-sti')!;
  const custom: EngineConfig = {
    ...base,
    cylinders: 6,
    layout: 'v_flatplane',
    displacementL: 3.85,
    idleRpm: 920,
    redlineRpm: 8800,
    exhaustType: 'titanium',
    inductionType: 'turbo',
    boostMaxBar: 1.72,
    micPosition: 'exhaust',
    soundSignature: 'porsche_gt3',
    secondarySignature: 'amg_m156',
    signatureBlend: 0.45,
    bassGainDb: 7.5,
    midGrowlDb: -2.5,
    raspGainDb: 6.0,
    subHarmonicBoost: 0.72,
    exhaustRip: 0.64,
    exhaustSaturation: 0.58,
    pitchShiftSemitones: -2.5,
    misfireSeverity: 0.35,
    rodKnock: 0.62,
    valvetrainTick: 0.28,
    beltSqueal: 0.14,
    exhaustLeak: 0.48,
    bearingGrind: 0.22,
    peakTorqueNm: 690,
  };

  // 1. Exact MS1 round-trip
  const packed = encodeSoundSeed(custom);
  assert.ok(packed.startsWith('MS1-'), `Expected MS1- prefix, got ${packed}`);
  const decoded = decodeSoundSeed(packed);
  assert.equal(decoded.kind, 'exact');
  assert.equal(decoded.normalizedSeed, packed);
  assert.equal(decoded.config.cylinders, 6);
  assert.equal(decoded.config.layout, 'v_flatplane');
  assert.equal(decoded.config.displacementL, 3.85);
  assert.equal(decoded.config.idleRpm, 920);
  assert.equal(decoded.config.redlineRpm, 8800);
  assert.equal(decoded.config.exhaustType, 'titanium');
  assert.equal(decoded.config.inductionType, 'turbo');
  assert.equal(decoded.config.micPosition, 'exhaust');
  assert.equal(decoded.config.soundSignature, 'porsche_gt3');
  assert.equal(decoded.config.secondarySignature, 'amg_m156');
  assert.equal(decoded.config.signatureBlend, 0.45);
  assert.equal(decoded.config.bassGainDb, 7.5);
  assert.equal(decoded.config.midGrowlDb, -2.5);
  assert.equal(decoded.config.raspGainDb, 6.0);
  assert.equal(decoded.config.subHarmonicBoost, 0.72);
  assert.equal(decoded.config.exhaustRip, 0.64);
  assert.equal(decoded.config.exhaustSaturation, 0.58);
  assert.equal(decoded.config.pitchShiftSemitones, -2.5);
  assert.equal(decoded.config.misfireSeverity, 0.35);
  assert.equal(decoded.config.rodKnock, 0.62);
  assert.equal(decoded.config.valvetrainTick, 0.28);
  assert.equal(decoded.config.beltSqueal, 0.14);
  assert.equal(decoded.config.exhaustLeak, 0.48);
  assert.equal(decoded.config.bearingGrind, 0.22);
  assert.equal(decoded.config.peakTorqueNm, 690);

  // 2. Corrupted checksum or empty string throws SeedDecodeError
  const lastChar = packed[packed.length - 1];
  const tampered = packed.slice(0, -1) + (lastChar === 'A' ? 'B' : 'A');
  assert.throws(() => decodeSoundSeed(tampered), SeedDecodeError);
  assert.throws(() => decodeSoundSeed('   '), SeedDecodeError);
  assert.throws(() => decodeSoundSeed('MS1-invalid'), SeedDecodeError);

  // 3. Deterministic text/number/short generator seeds reproduce identical engines
  const shortCode = generateRandomSeedCode(() => 0.35);
  assert.match(shortCode, /^MS-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/);
  for (const textSeed of [shortCode, 'drift-king', '42069']) {
    const a = decodeSoundSeed(textSeed);
    const b = decodeSoundSeed(textSeed);
    assert.equal(a.kind, 'generated');
    assert.deepEqual(a.config, b.config);
    assert.ok(a.config.cylinders >= 1 && a.config.cylinders <= 12);
    assert.ok(a.config.redlineRpm > a.config.idleRpm + 600);
  }

  // 4. REST API supports rendering directly from a Sound Seed
  const queryParsed = parseRenderQueryParams({
    seed: packed,
    mode: 'single_loop',
    rpm: '3600',
    durationSec: '0.45',
    sampleRate: '22050',
    format: 'wav',
  });
  assert.equal(queryParsed.seed, packed);
  const apiWav = renderAudioApiRequest(queryParsed);
  assert.equal(apiWav.contentType, 'audio/wav');
  assert.ok(apiWav.body instanceof Uint8Array);
  assert.equal(String.fromCharCode(...apiWav.body.slice(0, 4)), 'RIFF');
  assert.equal(String.fromCharCode(...apiWav.body.slice(8, 12)), 'WAVE');
});

test('i18n covers 10 languages with English default and complete zero-Cyrillic English preset catalog', () => {
  assert.equal(DEFAULT_LANG, 'en');
  assert.equal(SUPPORTED_LANGUAGES.length, 10);

  const expectedLangs = ['en', 'fr', 'ru', 'es', 'de', 'zh', 'ja', 'pt', 'it', 'ko'] as const;
  for (const code of expectedLangs) {
    assert.ok(SUPPORTED_LANGUAGES.some((l) => l.code === code), `Missing language meta for ${code}`);
    const dict = TRANSLATIONS[code];
    assert.ok(dict, `Missing translation dictionary for ${code}`);

    // Recursively verify every required string leaf is non-empty
    const checkStrings = (node: unknown, path: string) => {
      if (typeof node === 'string') {
        if (path === 'units.gearSuffix') return;
        assert.ok(node.trim().length > 0, `Empty translation string at ${code}.${path}`);
      } else if (node && typeof node === 'object') {
        for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
          checkStrings(v, path ? `${path}.${k}` : k);
        }
      }
    };
    checkStrings(dict, '');
  }

  // Verify English base has zero Cyrillic anywhere in dict or presets
  const cyrillicRe = /[А-Яа-яЁё]/;
  const checkNoCyrillic = (node: unknown, path: string) => {
    if (typeof node === 'string') {
      assert.ok(!cyrillicRe.test(node), `Cyrillic leaked into ${path}: ${node}`);
    } else if (node && typeof node === 'object') {
      for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
        checkNoCyrillic(v, path ? `${path}.${k}` : k);
      }
    }
  };
  checkNoCyrillic(TRANSLATIONS.en, 'en');
  checkNoCyrillic(TRANSLATIONS.fr, 'fr');

  // Verify all 33 presets exist in EN_PRESET_COPY and localize cleanly
  assert.ok(ENGINE_PRESETS.length >= 30);
  for (const preset of ENGINE_PRESETS) {
    assert.ok(EN_PRESET_COPY[preset.id], `Missing English copy for preset ${preset.id}`);
    const enLoc = getPresetLocalized(preset, 'en');
    assert.ok(enLoc.name.length > 0 && enLoc.shortName.length > 0 && enLoc.category.length > 0 && enLoc.description.length > 0);
    assert.ok(!cyrillicRe.test(enLoc.name), `Cyrillic in EN preset name ${preset.id}: ${enLoc.name}`);
    assert.ok(!cyrillicRe.test(enLoc.shortName), `Cyrillic in EN preset shortName ${preset.id}: ${enLoc.shortName}`);
    assert.ok(!cyrillicRe.test(enLoc.category), `Cyrillic in EN preset category ${preset.id}: ${enLoc.category}`);
    assert.ok(!cyrillicRe.test(enLoc.description), `Cyrillic in EN preset description ${preset.id}: ${enLoc.description}`);

    const frLoc = getPresetLocalized(preset, 'fr');
    assert.ok(!cyrillicRe.test(frLoc.name), `Cyrillic in FR preset name ${preset.id}: ${frLoc.name}`);
    assert.ok(!cyrillicRe.test(frLoc.category), `Cyrillic in FR preset category ${preset.id}: ${frLoc.category}`);
  }
});

test('Sound Lab generator strictly honors type, fuel, layout, cylinder, displacement, and induction constraints', () => {
  const makeRng = (seed: number) => {
    let s = seed >>> 0;
    return () => {
      s = (Math.imul(1664525, s) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  };
  const base = ENGINE_PRESETS[0];

  // 1. Locked 3.0L V6 diesel car across multiple seeds (both Hybrid and Wild)
  const v6DieselLock = {
    category: 'auto' as const,
    fuel: 'diesel' as const,
    layoutGroup: 'v' as const,
    cylinders: 6,
    displacementL: 3.0,
    induction: 'turbo' as const,
  };
  const hybridNames = new Set<string>();
  for (const seed of [11, 22, 33, 44]) {
    const rng = makeRng(seed);
    const hyb = generateRandomHybridEngine(base, rng, v6DieselLock);
    const wild = generateWildExperimentalEngine(base, rng, v6DieselLock);
    hybridNames.add(hyb.name);

    for (const eng of [hyb, wild]) {
      assert.equal(eng.presetGroup, 'auto');
      assert.equal(eng.isDiesel, true);
      assert.equal(eng.cylinders, 6);
      assert.equal(eng.displacementL, 3.0);
      assert.equal(eng.inductionType, 'turbo');
      assert.ok(eng.boostMaxBar > 0);
      assert.ok(['v_crossplane', 'v_flatplane', 'v60'].includes(eng.layout), `Unexpected layout ${eng.layout}`);
      assert.ok(eng.redlineRpm >= 2400 && eng.redlineRpm <= 4900, `Diesel redline out of range: ${eng.redlineRpm}`);
      assert.equal(eng.popsAndBangs, 0);

      // Synthesize a quick sample block to confirm finite, audible output
      const core = new EngineDspCore(22050, eng);
      core.setState({ running: true, rpm: 2200, throttle: 0.8, load: 0.75, boostBar: 1.0, masterGain: 0.85 });
      let sq = 0;
      for (let i = 0; i < 1024; i++) {
        const s = core.processSample();
        assert.ok(Number.isFinite(s));
        sq += s * s;
      }
      assert.ok(Math.sqrt(sq / 1024) > 0.02);
    }
  }
  assert.ok(hybridNames.size >= 2, 'Constrained 3.0L V6 diesel generator should produce varied sounds across seeds');

  // 2. Tractor category locks heavy diesel low-RPM mechanics and renders tractor silhouette
  const tractorHyb = generateRandomHybridEngine(base, makeRng(77), { category: 'tractor' });
  const tractorWild = generateWildExperimentalEngine(base, makeRng(88), { category: 'tractor' });
  for (const tr of [tractorHyb, tractorWild]) {
    assert.equal(tr.presetGroup, 'heavy');
    assert.equal(tr.isDiesel, true);
    assert.ok(tr.redlineRpm <= 2700, `Tractor redline too high: ${tr.redlineRpm}`);
    assert.ok(tr.flywheelInertia >= 0.75, `Tractor flywheel too light: ${tr.flywheelInertia}`);
    assert.equal(getVehicleSilhouette(tr), 'tractor');
  }

  // 3. Random tone keeps popsAndBangs = 0 for diesel engines
  const dieselTone = randomizeSoundTone(tractorHyb, makeRng(55));
  assert.equal(dieselTone.popsAndBangs, 0);

  // 4. extractConstraintsFromConfig extracts accurate filters from current preset
  const tractorPreset = ENGINE_PRESETS.find((p) => p.id === 'tractor-classic')!;
  const extracted = extractConstraintsFromConfig(tractorPreset);
  assert.equal(extracted.category, 'tractor');
  assert.equal(extracted.fuel, 'diesel');
  assert.equal(extracted.cylinders, tractorPreset.cylinders);
});

test('realistic inertia, throttle dashpot lag, torque ramp, and audible overrun continuity', () => {
  const sport = ENGINE_PRESETS.find((p) => p.id === 'bmw-m4-s58')!;
  const diesel = ENGINE_PRESETS.find((p) => p.id === 'tractor-classic')!;
  const road = {
    vehicleMassKg: 1650,
    roadGradePct: 0,
    dynoBrakeLoad: 0,
    autoShift: true,
    launchRpm: 3500,
  };

  // 1. Throttle dashpot closes smoothly instead of snapping to 0 in one frame
  let lift = createInitialPhysicsState(sport);
  lift.running = true;
  lift.rpm = 5200;
  lift.throttle = 1.0;
  lift.effectiveThrottle = 1.0;
  lift.effectiveTorqueNm = calculateEngineTorqueNm(sport, 5200, 1.0, 0.8);
  lift.manualLoad = 0.25;
  lift.throttle = 0.0;
  const after1Frame = stepEnginePhysics(lift, sport, 'dyno_manual', road, 1 / 60);
  assert.ok(after1Frame.effectiveThrottle > 0.7, `Throttle snapped too hard: ${after1Frame.effectiveThrottle}`);
  assert.ok(after1Frame.effectiveTorqueNm > 0, `Torque snapped negative instantly: ${after1Frame.effectiveTorqueNm}`);
  assert.ok(after1Frame.overrunIntensity > 0.6, `Overrun intensity missing on high-RPM lift-off: ${after1Frame.overrunIntensity}`);

  // 2. Smooth RPM coast-down: faster near high RPM, gentler cushion near idle
  let decel = { ...after1Frame };
  let rpmDropHigh = 0;
  let rpmDropLow = 0;
  for (let i = 0; i < 60; i++) {
    const prevRpm = decel.rpm;
    decel = stepEnginePhysics(decel, sport, 'dyno_manual', road, 1 / 60);
    if (i >= 10 && i < 20) rpmDropHigh += prevRpm - decel.rpm;
    if (decel.rpm > sport.idleRpm + 250 && decel.rpm < sport.idleRpm + 900) {
      rpmDropLow = Math.max(rpmDropLow, (prevRpm - decel.rpm) * 60);
    }
  }
  assert.ok(decel.rpm < 5200, 'RPM should decay after lift-off');
  assert.ok(rpmDropHigh > 100, `High-RPM decel too flat: ${rpmDropHigh}`);
  assert.ok(rpmDropLow < (rpmDropHigh / 10) * 60 * 0.95, `Idle cushion should slow decay near idle: low=${rpmDropLow}, high=${(rpmDropHigh / 10) * 60}`);

  // 3. Heavy flywheel diesel decays markedly slower than lightweight sport engine at equal relative RPM
  let sLight = createInitialPhysicsState(sport);
  sLight.running = true;
  sLight.rpm = sport.redlineRpm * 0.75;
  sLight.throttle = 0;
  sLight.effectiveThrottle = 0;
  sLight.manualLoad = 0.2;

  let sHeavy = createInitialPhysicsState(diesel);
  sHeavy.running = true;
  sHeavy.rpm = diesel.redlineRpm * 0.75;
  sHeavy.throttle = 0;
  sHeavy.effectiveThrottle = 0;
  sHeavy.manualLoad = 0.2;

  for (let i = 0; i < 30; i++) {
    sLight = stepEnginePhysics(sLight, sport, 'dyno_manual', road, 1 / 60);
    sHeavy = stepEnginePhysics(sHeavy, diesel, 'dyno_manual', road, 1 / 60);
  }
  const lightDrop = sport.redlineRpm * 0.75 - sLight.rpm;
  const heavyDrop = diesel.redlineRpm * 0.75 - sHeavy.rpm;
  assert.ok(lightDrop > heavyDrop * 1.4, `Light engine should drop faster: light=${lightDrop}, heavy=${heavyDrop}`);

  // 4. Road-mode high-RPM lift-off keeps realistic overrun acoustic load (never collapses to 0.08)
  let coast = createInitialPhysicsState(sport);
  coast.running = true;
  coast.gear = 3;
  coast.speedMs = 36;
  coast.rpm = 4800;
  coast.throttle = 0;
  coast.effectiveThrottle = 0;
  coast.manualLoad = 0.75;
  for (let i = 0; i < 45; i++) {
    coast = stepEnginePhysics(coast, sport, 'road_accel', road, 1 / 60);
  }
  assert.ok(coast.manualLoad > 0.22, `Road-mode overrun collapsed too quiet: ${coast.manualLoad}`);

  // 5. Smooth torque transition across zero throttle (no hard step discontinuity at 0.03)
  const t00 = calculateEngineTorqueNm(sport, 4200, 0.0, 0);
  const t02 = calculateEngineTorqueNm(sport, 4200, 0.02, 0);
  const t04 = calculateEngineTorqueNm(sport, 4200, 0.04, 0);
  const t06 = calculateEngineTorqueNm(sport, 4200, 0.06, 0);
  assert.ok(t00 < 0, 'Zero throttle above idle should give engine braking');
  assert.ok(t00 < t02 && t02 < t04 && t04 < t06, `Torque blend must be monotonic: ${t00}, ${t02}, ${t04}, ${t06}`);

  // 6. DSP lift-off continuity: releasing throttle at 4500 RPM must stay full & audible (no >10 dB mute cliff!)
  const sr = 44100;
  const dsp = new EngineDspCore(sr, sport);
  dsp.setState({ running: true, rpm: 4500, throttle: 1.0, load: 0.9, boostBar: 0.8, masterGain: 0.85 });
  const pair = [0, 0];
  let wotSq = 0;
  const warmSamples = Math.floor(sr * 0.5);
  for (let i = 0; i < warmSamples; i++) {
    dsp.processStereo(pair);
    if (i >= warmSamples - Math.floor(sr * 0.1)) {
      wotSq += 0.5 * (pair[0] * pair[0] + pair[1] * pair[1]);
    }
  }
  const wotRms = Math.sqrt(wotSq / Math.floor(sr * 0.1));

  // Snap raw DSP throttle to 0 (worst case) while keeping RPM high
  dsp.setState({ running: true, rpm: 4400, throttle: 0.0, load: 0.32, boostBar: -0.4, masterGain: 0.85 });
  let earlyOffSq = 0;
  let lateOffSq = 0;
  const win = Math.floor(sr * 0.05);
  for (let i = 0; i < win * 4; i++) {
    dsp.processStereo(pair);
    const e = 0.5 * (pair[0] * pair[0] + pair[1] * pair[1]);
    if (i < win) earlyOffSq += e;
    if (i >= win * 3) lateOffSq += e;
  }
  const earlyOffRms = Math.sqrt(earlyOffSq / win);
  const lateOffRms = Math.sqrt(lateOffSq / win);
  assert.ok(earlyOffRms > wotRms * 0.65, `Lift-off dropped abruptly in first 50ms: early=${earlyOffRms}, wot=${wotRms}`);
  assert.ok(lateOffRms > wotRms * 0.45, `Overrun at 4400 RPM is too quiet after 200ms: late=${lateOffRms}, wot=${wotRms}`);
  assert.ok(lateOffRms < wotRms * 1.05, `Overrun should still be softer than WOT: late=${lateOffRms}, wot=${wotRms}`);
});







