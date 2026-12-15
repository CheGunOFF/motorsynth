import { EngineDspCore, getCycleDegrees, getFiringSchedule } from './dspCore.js';
import { createInitialPhysicsState, stepEnginePhysics } from './physics.ts';
import type { EngineConfig, ExportOptions, RoadSimSettings } from './types.ts';

export interface RenderedClip {
  filename: string;
  label: string;
  rpm?: number;
  load?: number;
  durationSec: number;
  sampleRate: number;
  samples: Float32Array;
}

/**
 * Renders a phase-aligned, zero-click seamless looping engine clip at a steady RPM and Load.
 * Aligns exact loop length to an integer number of combustion cycles and applies a short
 * equal-power overlap crossfade so game engines (Unity/Unreal/Godot/FMOD) loop infinitely cleanly.
 */
export function renderSeamlessRpmLoop(
  config: EngineConfig,
  rpm: number,
  load: number,
  throttle: number,
  targetDurationSec: number,
  sampleRate: number
): Float32Array {
  const safeRpm = Math.max(300, Math.min(config.redlineRpm - 50, rpm));
  const cycleDeg = getCycleDegrees(config.layout);
  const cyclesPerSec = (safeRpm / 60) * (360 / cycleDeg);
  const cycleDurationSec = 1 / Math.max(1, cyclesPerSec);

  // Align total loop length to an exact integer number of complete combustion cycles
  const numCycles = Math.max(4, Math.round(Math.max(0.6, targetDurationSec) / cycleDurationSec));
  const loopSamples = Math.max(2048, Math.round(numCycles * cycleDurationSec * sampleRate));

  // Crossfade over 2-4 cycles (~50-120ms) for seamless tail-to-head waveguide continuity
  const fadeSamples = Math.min(Math.floor(loopSamples * 0.2), Math.max(512, Math.round(0.08 * sampleRate)));
  const warmupSamples = Math.round(0.45 * sampleRate);

  const core = new EngineDspCore(sampleRate, config);
  const boostBar =
    config.inductionType === 'turbo'
      ? throttle > 0.15
        ? config.boostMaxBar * Math.min(1, (safeRpm / config.redlineRpm) * throttle * (0.5 + load * 0.5))
        : -0.5
      : config.inductionType === 'supercharger'
        ? config.boostMaxBar * (safeRpm / config.redlineRpm) * throttle
        : 0;

  core.setState({
    running: true,
    cranking: false,
    rpm: safeRpm,
    throttle,
    load,
    boostBar,
    masterGain: 0.92,
  });

  // Warm up filters, smoothing, and exhaust waveguides
  for (let i = 0; i < warmupSamples; i++) {
    core.processSample();
  }

  const totalGen = loopSamples + fadeSamples;
  const raw = new Float32Array(totalGen);
  for (let i = 0; i < totalGen; i++) {
    raw[i] = core.processSample();
  }

  // Equal-power overlap-add crossfade of extra tail onto loop start
  const out = new Float32Array(loopSamples);
  for (let i = 0; i < loopSamples; i++) {
    if (i < fadeSamples) {
      const t = i / fadeSamples;
      const wHead = Math.sin(t * Math.PI * 0.5);
      const wTail = Math.cos(t * Math.PI * 0.5);
      out[i] = raw[i] * wHead + raw[loopSamples + i] * wTail;
    } else {
      out[i] = raw[i];
    }
  }

  return normalizePeak(out, 0.94);
}

/**
 * Renders a smooth linear/logarithmic dyno sweep from startRpm to endRpm under full load.
 */
export function renderDynoSweep(
  config: EngineConfig,
  startRpm: number,
  endRpm: number,
  durationSec: number,
  sampleRate: number
): Float32Array {
  const totalSamples = Math.max(sampleRate, Math.round(durationSec * sampleRate));
  const core = new EngineDspCore(sampleRate, config);

  core.setState({
    running: true,
    cranking: false,
    rpm: startRpm,
    throttle: 0.95,
    load: 0.88,
    boostBar: 0,
    masterGain: 0.92,
  });

  // Warmup
  for (let i = 0; i < Math.round(0.25 * sampleRate); i++) {
    core.processSample();
  }

  const out = new Float32Array(totalSamples);
  const blockSize = 64;
  for (let i = 0; i < totalSamples; i++) {
    if ((i & (blockSize - 1)) === 0) {
      const progress = i / totalSamples;
      const curRpm = startRpm + (endRpm - startRpm) * progress;
      const boostBar =
        config.inductionType === 'turbo'
          ? config.boostMaxBar * Math.min(1, progress * 1.25)
          : config.inductionType === 'supercharger'
            ? config.boostMaxBar * (curRpm / config.redlineRpm)
            : 0;
      core.setState({
        rpm: curRpm,
        throttle: 0.98,
        load: 0.9,
        boostBar,
      });
    }
    out[i] = core.processSample();
  }

  applyEdgeFades(out, Math.round(0.015 * sampleRate));
  return normalizePeak(out, 0.95);
}

/**
 * Renders a realistic multi-gear acceleration run under road/dyno load with gear shifts & pops.
 */
export function renderAccelerationRun(
  config: EngineConfig,
  roadSettings: RoadSimSettings,
  durationSec: number,
  sampleRate: number
): Float32Array {
  const totalSamples = Math.max(sampleRate, Math.round(durationSec * sampleRate));
  const core = new EngineDspCore(sampleRate, config);
  let phys = createInitialPhysicsState(config);
  phys.running = true;
  phys.rpm = config.idleRpm;
  phys.gear = 1;
  phys.accelRunActive = true;
  phys.throttle = 1.0;

  core.setState({
    running: true,
    cranking: false,
    rpm: phys.rpm,
    throttle: 1.0,
    load: 0.85,
    boostBar: 0,
    masterGain: 0.92,
  });

  for (let i = 0; i < Math.round(0.2 * sampleRate); i++) {
    core.processSample();
  }

  const out = new Float32Array(totalSamples);
  const stepSamples = 256;
  const stepDt = stepSamples / sampleRate;

  for (let i = 0; i < totalSamples; i++) {
    if (i % stepSamples === 0) {
      // Lift off in the final 1.2 seconds so the clip finishes with realistic overrun pops & BOV!
      const remainingSec = (totalSamples - i) / sampleRate;
      if (remainingSec < 1.2) {
        phys.accelRunActive = false;
        phys.throttle = 0;
      }
      phys = stepEnginePhysics(phys, config, 'road_accel', { ...roadSettings, autoShift: true }, stepDt);
      core.setState({
        rpm: phys.rpm,
        throttle: phys.accelRunActive ? 1.0 : phys.upshiftCutSec > 0 ? 0 : phys.throttle,
        load: phys.manualLoad,
        boostBar: phys.boostBar,
        limiterActive: phys.limiterActive,
        triggerBackfire: phys.backfireEventStrength > 0 ? phys.backfireEventStrength : undefined,
      });
    }
    out[i] = core.processSample();
  }

  applyEdgeFades(out, Math.round(0.02 * sampleRate));
  return normalizePeak(out, 0.95);
}

/**
 * Renders a dedicated rev-up -> rev-limiter (осечка) -> overrun pops clip.
 */
export function renderRevLimiterClip(
  config: EngineConfig,
  durationSec: number,
  sampleRate: number
): Float32Array {
  const totalSamples = Math.max(sampleRate, Math.round(durationSec * sampleRate));
  const core = new EngineDspCore(sampleRate, config);
  let phys = createInitialPhysicsState(config);
  phys.running = true;
  phys.rpm = config.idleRpm;
  phys.gear = 0;
  phys.manualLoad = 0.35;

  core.setState({
    running: true,
    cranking: false,
    rpm: phys.rpm,
    throttle: 0,
    load: 0.35,
    boostBar: 0,
    masterGain: 0.92,
  });

  for (let i = 0; i < Math.round(0.25 * sampleRate); i++) {
    core.processSample();
  }

  const out = new Float32Array(totalSamples);
  const stepSamples = 128;
  const stepDt = stepSamples / sampleRate;
  const liftSec = Math.max(1.5, durationSec - 1.3);

  for (let i = 0; i < totalSamples; i++) {
    if (i % stepSamples === 0) {
      const tSec = i / sampleRate;
      phys.throttle = tSec < liftSec ? 1.0 : 0.0;
      phys = stepEnginePhysics(
        phys,
        config,
        'dyno_manual',
        { autoShift: false, roadGradePct: 0, dynoBrakeLoad: 0, vehicleMassKg: config.vehicleMassKg, launchRpm: 3500 },
        stepDt
      );
      core.setState({
        rpm: phys.rpm,
        throttle: phys.throttle,
        load: phys.throttle > 0.5 ? 0.72 : 0.15,
        boostBar: phys.boostBar,
        limiterActive: phys.limiterActive,
      });
    }
    out[i] = core.processSample();
  }

  applyEdgeFades(out, Math.round(0.02 * sampleRate));
  return normalizePeak(out, 0.95);
}

function applyEdgeFades(samples: Float32Array, fadeLen: number): void {
  const n = Math.min(fadeLen, Math.floor(samples.length / 4));
  for (let i = 0; i < n; i++) {
    const g = i / n;
    samples[i] *= g;
    samples[samples.length - 1 - i] *= g;
  }
}

function normalizePeak(samples: Float32Array, targetPeak: number): Float32Array {
  let maxAbs = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = Math.abs(samples[i]);
    if (a > maxAbs) maxAbs = a;
  }
  if (maxAbs > 0.001 && maxAbs > targetPeak) {
    const scale = targetPeak / maxAbs;
    for (let i = 0; i < samples.length; i++) {
      samples[i] *= scale;
    }
  }
  return samples;
}

/**
 * Encodes mono Float32 PCM samples into a standard RIFF WAVE (.wav) byte array (16-bit or 24-bit PCM).
 */
export function encodeWav(samples: Float32Array, sampleRate: number, bitDepth: 16 | 24 = 16): Uint8Array {
  const numChannels = 1;
  const bytesPerSample = bitDepth / 8;
  const dataByteLength = samples.length * numChannels * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // AudioFormat = PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * bytesPerSample, true);
  view.setUint16(32, numChannels * bytesPerSample, true);
  view.setUint16(34, bitDepth, true);
  writeStr(36, 'data');
  view.setUint32(40, dataByteLength, true);

  let offset = 44;
  if (bitDepth === 16) {
    for (let i = 0; i < samples.length; i++) {
      const s = Math.max(-1, Math.min(1, samples[i]));
      const val = s < 0 ? Math.round(s * 32768) : Math.round(s * 32767);
      view.setInt16(offset, val, true);
      offset += 2;
    }
  } else {
    for (let i = 0; i < samples.length; i++) {
      const s = Math.max(-1, Math.min(1, samples[i]));
      const val = Math.round(s * 8388607);
      view.setUint8(offset, val & 0xff);
      view.setUint8(offset + 1, (val >> 8) & 0xff);
      view.setUint8(offset + 2, (val >> 16) & 0xff);
      offset += 3;
    }
  }

  return new Uint8Array(buffer);
}

/**
 * Generates game-engine-ready JSON metadata describing RPM layers, pitch reference points,
 * crossfade ranges, and engine configuration for Unity / Unreal / Godot / FMOD.
 */
export function buildGameAudioManifest(
  config: EngineConfig,
  clips: RenderedClip[],
  options: ExportOptions
): Record<string, unknown> {
  const firingOrder = getFiringSchedule(config.cylinders, config.layout).map((e) => ({
    cylinder: e.cylinder,
    angleDeg: e.angleDeg,
    bank: e.bank,
  }));

  return {
    generator: 'MotorSynth',
    targetEngine: options.engineTarget,
    exportedAt: new Date().toISOString(),
    audioFormat: {
      sampleRate: options.sampleRate,
      bitDepth: options.bitDepth,
      channels: 1,
      seamlessLoops: options.mode === 'rpm_loop_pack' || options.mode === 'single_loop',
    },
    engineSpecs: {
      id: config.id,
      name: config.name,
      cylinders: config.cylinders,
      layout: config.layout,
      displacementL: config.displacementL,
      isDiesel: config.isDiesel,
      idleRpm: config.idleRpm,
      redlineRpm: config.redlineRpm,
      limiterType: config.limiterType,
      limiterCutHz: config.limiterCutHz,
      exhaustType: config.exhaustType,
      inductionType: config.inductionType,
      peakTorqueNm: config.peakTorqueNm,
      peakPowerHp: config.peakPowerHp,
      gearRatios: config.gearRatios,
      finalDrive: config.finalDrive,
      firingOrder,
    },
    clips: clips.map((c) => ({
      file: c.filename,
      label: c.label,
      baseRpm: c.rpm ?? null,
      load: c.load ?? null,
      durationSec: Number(c.durationSec.toFixed(3)),
      loop: options.mode === 'rpm_loop_pack' || options.mode === 'single_loop',
      recommendedPitchFormula: c.rpm ? `currentRpm / ${c.rpm}` : '1.0',
    })),
    integrationNotes: {
      unity: 'Attach AudioSources for each RPM layer with Loop=true, crossfade volume by RPM curve and set pitch = currentRpm / baseRpm.',
      unreal: 'Import WAVs into MetaSounds or SoundCue Continuous Modulator using baseRpm pitch anchors.',
      godot: 'Load WAVs into AudioStreamPlayer3D nodes with Loop Mode = Forward and scale pitch_scale = current_rpm / base_rpm.',
      fmod: 'Drag RPM loops onto a single RPM parameter sheet with Autopitch enabled at each clip baseRpm.',
    },
  };
}

// CRC-32 lookup table for standard ZIP archives
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export interface ZipEntryInput {
  name: string;
  data: Uint8Array;
}

/**
 * Pure TypeScript uncompressed (STORE) ZIP archive generator.
 * Produces a standard .zip file readable by Windows/macOS/Linux/Unity/Unreal/Godot.
 */
export function buildZipArchive(entries: ZipEntryInput[]): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const data = entry.data;
    const crc = crc32(data);

    // Local file header (30 bytes + filename)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true); // Local file header signature
    lv.setUint16(4, 20, true); // Version needed
    lv.setUint16(6, 0, true); // Flags
    lv.setUint16(8, 0, true); // Compression: 0 = STORE
    lv.setUint16(10, 0, true); // Mod time
    lv.setUint16(12, 0, true); // Mod date
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, data);

    // Central directory header (46 bytes + filename)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + data.length;
  }

  let centralSize = 0;
  for (const cp of centralParts) centralSize += cp.length;

  // End of Central Directory Record (22 bytes)
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + eocd.length;
  const result = new Uint8Array(totalSize);
  let pos = 0;
  for (const p of localParts) {
    result.set(p, pos);
    pos += p.length;
  }
  for (const p of centralParts) {
    result.set(p, pos);
    pos += p.length;
  }
  result.set(eocd, pos);
  return result;
}

export function generateDefaultRpmPoints(config: EngineConfig): number[] {
  const idle = Math.round(config.idleRpm / 50) * 50;
  const max = Math.round((config.redlineRpm - 200) / 100) * 100;
  const span = Math.max(1500, max - idle);
  return [
    idle,
    Math.round((idle + span * 0.25) / 100) * 100,
    Math.round((idle + span * 0.5) / 100) * 100,
    Math.round((idle + span * 0.75) / 100) * 100,
    max,
  ];
}

export function buildExportBundle(
  config: EngineConfig,
  options: ExportOptions,
  roadSettings: RoadSimSettings
): { clips: RenderedClip[]; manifest: Record<string, unknown> } {
  const slug = config.id.replace(/[^a-z0-9_-]/gi, '_').toLowerCase();
  const clips: RenderedClip[] = [];

  if (options.mode === 'rpm_loop_pack') {
    for (const rpm of options.rpmPoints) {
      const clampedRpm = Math.max(config.idleRpm, Math.min(config.redlineRpm - 80, rpm));
      const isIdle = Math.abs(clampedRpm - config.idleRpm) < 180;
      const onSamples = renderSeamlessRpmLoop(
        config,
        clampedRpm,
        isIdle ? 0.18 : 0.85,
        isIdle ? 0.05 : 0.92,
        options.loopDurationSec,
        options.sampleRate
      );
      clips.push({
        filename: `${slug}_on_${clampedRpm}rpm.wav`,
        label: isIdle ? `Холостой ход (${clampedRpm} об/мин)` : `Под нагрузкой · ${clampedRpm} об/мин`,
        rpm: clampedRpm,
        load: isIdle ? 0.18 : 0.85,
        durationSec: onSamples.length / options.sampleRate,
        sampleRate: options.sampleRate,
        samples: onSamples,
      });

      if (options.includeOffThrottle && !isIdle) {
        const offSamples = renderSeamlessRpmLoop(
          config,
          clampedRpm,
          0.12,
          0.02,
          options.loopDurationSec,
          options.sampleRate
        );
        clips.push({
          filename: `${slug}_off_${clampedRpm}rpm.wav`,
          label: `Накат / Сброс · ${clampedRpm} об/мин`,
          rpm: clampedRpm,
          load: 0.12,
          durationSec: offSamples.length / options.sampleRate,
          sampleRate: options.sampleRate,
          samples: offSamples,
        });
      }
    }
  } else if (options.mode === 'single_loop') {
    const samples = renderSeamlessRpmLoop(
      config,
      options.singleRpm,
      options.singleLoad,
      Math.max(0.05, options.singleLoad),
      options.loopDurationSec,
      options.sampleRate
    );
    clips.push({
      filename: `${slug}_loop_${options.singleRpm}rpm_load${Math.round(options.singleLoad * 100)}.wav`,
      label: `Бесшовный луп · ${options.singleRpm} об/мин`,
      rpm: options.singleRpm,
      load: options.singleLoad,
      durationSec: samples.length / options.sampleRate,
      sampleRate: options.sampleRate,
      samples,
    });
  } else if (options.mode === 'dyno_sweep') {
    const samples = renderDynoSweep(
      config,
      options.sweepStartRpm,
      options.sweepEndRpm,
      options.sweepDurationSec,
      options.sampleRate
    );
    clips.push({
      filename: `${slug}_sweep_${options.sweepStartRpm}_${options.sweepEndRpm}rpm.wav`,
      label: `Диностенд-протяжка ${options.sweepStartRpm} → ${options.sweepEndRpm} об/мин`,
      durationSec: samples.length / options.sampleRate,
      sampleRate: options.sampleRate,
      samples,
    });
  } else if (options.mode === 'accel_run') {
    const samples = renderAccelerationRun(config, roadSettings, options.sweepDurationSec, options.sampleRate);
    clips.push({
      filename: `${slug}_accel_gears_${Math.round(roadSettings.roadGradePct)}pct.wav`,
      label: `Разгон с переключениями КПП (${options.sweepDurationSec}с)`,
      durationSec: samples.length / options.sampleRate,
      sampleRate: options.sampleRate,
      samples,
    });
  } else if (options.mode === 'limiter_clip') {
    const samples = renderRevLimiterClip(config, Math.max(3.5, options.sweepDurationSec), options.sampleRate);
    clips.push({
      filename: `${slug}_rev_limiter_${config.redlineRpm}rpm.wav`,
      label: `Осечка ${config.redlineRpm} об/мин + сброс газа`,
      durationSec: samples.length / options.sampleRate,
      sampleRate: options.sampleRate,
      samples,
    });
  }

  const manifest = buildGameAudioManifest(config, clips, options);
  return { clips, manifest };
}

export function triggerFileDownload(data: Uint8Array | string, filename: string, mimeType: string): void {
  const blobPart: BlobPart = typeof data === 'string' ? data : new Uint8Array(data);
  const blob = new Blob([blobPart], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
