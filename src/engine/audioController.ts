import dspCoreSource from './dspCore.js?raw';
import { DspRuntimeState } from './dspCore';
import { EngineConfig } from './types';

function createWorkletBlobUrl(): string {
  const strippedCore = dspCoreSource.replace(/^export\s+/gm, '');

  const workletScript = `
${strippedCore}

class MotorSynthWorkletProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.core = new EngineDspCore(sampleRate);
    this.pair = [0, 0];
    this.port.onmessage = (e) => {
      const msg = e.data;
      if (!msg) return;
      if (msg.type === 'config') {
        this.core.setConfig(msg.payload);
      } else if (msg.type === 'state') {
        this.core.setState(msg.payload);
      }
    };
  }

  process(_inputs, outputs) {
    const output = outputs[0];
    if (!output || output.length === 0) return true;
    const ch0 = output[0];
    const ch1 = output.length > 1 ? output[1] : null;
    const len = ch0.length;
    const pair = this.pair;

    for (let i = 0; i < len; i++) {
      this.core.processStereo(pair);
      ch0[i] = pair[0];
      if (ch1) ch1[i] = pair[1];
    }
    return true;
  }
}

registerProcessor('motor-synth-processor', MotorSynthWorkletProcessor);
`;

  const blob = new Blob([workletScript], { type: 'application/javascript' });
  return URL.createObjectURL(blob);
}

/**
 * Generates a short, tight stereo impulse response (155ms) modeling a real concrete
 * dynamometer cell & tarmac floor early reflections (no muddy hall reverb).
 */
function createDynoCellImpulseResponse(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const length = Math.round(sr * 0.155);
  const ir = ctx.createBuffer(2, length, sr);
  const left = ir.getChannelData(0);
  const right = ir.getChannelData(1);

  // Deterministic PRNG for consistent acoustic room reflections
  let seed = 0x19a3b7c1;
  const rand = () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return ((seed >>> 0) / 4294967296) * 2 - 1;
  };

  // Discrete early reflections: asphalt floor bounce, side dyno walls, rear acoustic baffle
  const earlyTaps = [
    { ms: 2.3, l: 0.48, r: 0.42 },
    { ms: 5.8, l: -0.34, r: 0.28 },
    { ms: 9.4, l: 0.24, r: -0.31 },
    { ms: 14.2, l: -0.22, r: -0.18 },
    { ms: 21.5, l: 0.16, r: 0.19 },
    { ms: 31.0, l: -0.12, r: 0.14 },
  ];

  for (const tap of earlyTaps) {
    const idx = Math.min(length - 1, Math.round((tap.ms / 1000) * sr));
    left[idx] += tap.l;
    right[idx] += tap.r;
  }

  // Tight damped diffuse tail (rolls off high frequencies naturally like concrete/tarmac air absorption)
  let lpL = 0;
  let lpR = 0;
  for (let i = Math.round(sr * 0.008); i < length; i++) {
    const t = i / length;
    const env = Math.exp(-t * 6.8) * 0.16;
    lpL += (rand() * env - lpL) * 0.34;
    lpR += (rand() * env - lpR) * 0.34;
    left[i] += lpL;
    right[i] += lpR;
  }

  return ir;
}

export class EngineAudioController {
  private ctx: AudioContext | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private analyser: AnalyserNode | null = null;
  private masterGainNode: GainNode | null = null;
  private wetGainNode: GainNode | null = null;
  private initPromise: Promise<void> | null = null;
  private workletUrl: string | null = null;
  private latestConfig: EngineConfig | null = null;
  private latestState: DspRuntimeState = {};
  private volume = 0.85;
  private previewSource: AudioBufferSourceNode | null = null;
  private previewGain: GainNode | null = null;
  private previewRequestId = 0;

  async init(initialConfig: EngineConfig): Promise<void> {
    this.latestConfig = initialConfig;
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
      return;
    }
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx({ latencyHint: 'interactive' });
      this.ctx = ctx;

      this.workletUrl = createWorkletBlobUrl();
      await ctx.audioWorklet.addModule(this.workletUrl);

      const node = new AudioWorkletNode(ctx, 'motor-synth-processor', {
        numberOfInputs: 0,
        numberOfOutputs: 1,
        outputChannelCount: [2],
      });

      // Parallel Dry + Tight Dyno-Cell Early Reflections (adds physical 3D realism without muddying punch!)
      const dryGain = ctx.createGain();
      dryGain.gain.value = 0.92;

      const convolver = ctx.createConvolver();
      convolver.buffer = createDynoCellImpulseResponse(ctx);

      const wetGain = ctx.createGain();
      wetGain.gain.value = this._getWetAmount(initialConfig.micPosition);
      this.wetGainNode = wetGain;

      // Transient-preserving studio bus limiter (higher threshold + slower attack so combustion snaps punch hard!)
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -3.5;
      limiter.knee.value = 8;
      limiter.ratio.value = 2.4;
      limiter.attack.value = 0.014;
      limiter.release.value = 0.085;

      const gain = ctx.createGain();
      gain.gain.value = this.volume;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.72;

      node.connect(dryGain);
      node.connect(convolver);
      convolver.connect(wetGain);

      dryGain.connect(limiter);
      wetGain.connect(limiter);
      limiter.connect(gain);
      gain.connect(analyser);
      analyser.connect(ctx.destination);

      this.workletNode = node;
      this.masterGainNode = gain;
      this.analyser = analyser;

      if (this.latestConfig) {
        this.updateConfig(this.latestConfig);
      }
      this.updateState(this.latestState);

      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
    })();

    return this.initPromise;
  }

  private _getWetAmount(mic?: EngineConfig['micPosition']): number {
    if (mic === 'exhaust') return 0.14;
    if (mic === 'cabin') return 0.24;
    if (mic === 'engine_bay') return 0.12;
    return 0.2; // chase / exterior dyno cell
  }

  updateConfig(config: EngineConfig): void {
    this.latestConfig = config;
    if (this.workletNode) {
      this.workletNode.port.postMessage({ type: 'config', payload: config });
    }
    if (this.wetGainNode && this.ctx) {
      this.wetGainNode.gain.setTargetAtTime(this._getWetAmount(config.micPosition), this.ctx.currentTime, 0.04);
    }
  }

  updateState(state: DspRuntimeState): void {
    this.latestState = { ...this.latestState, ...state, triggerBackfire: undefined };
    if (this.workletNode) {
      this.workletNode.port.postMessage({ type: 'state', payload: state });
    }
  }

  setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1.2, vol));
    if (this.masterGainNode && this.ctx) {
      this.masterGainNode.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
  }

  getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  stopPreview(): void {
    this.previewRequestId += 1;
    if (this.previewSource) {
      try {
        this.previewSource.onended = null;
        this.previewSource.stop();
        this.previewSource.disconnect();
      } catch {
        // Ignore if already stopped
      }
      this.previewSource = null;
    }
    if (this.previewGain) {
      try {
        this.previewGain.disconnect();
      } catch {
        // Ignore if already disconnected
      }
      this.previewGain = null;
    }
  }

  async previewBuffer(samples: Float32Array, sampleRate: number, onEnded?: () => void): Promise<void> {
    // Always interrupt any previously playing rendered preview clip
    this.stopPreview();
    const reqId = this.previewRequestId;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    // Abort if stopped or superseded by a newer preview request while resuming
    if (this.previewRequestId !== reqId) {
      return;
    }

    const buf = this.ctx.createBuffer(1, samples.length, sampleRate);
    buf.getChannelData(0).set(samples);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const g = this.ctx.createGain();
    g.gain.value = Math.min(1, this.volume);
    src.connect(g);
    g.connect(this.ctx.destination);

    src.onended = () => {
      if (this.previewSource === src) {
        this.previewSource = null;
        this.previewGain = null;
        try {
          src.disconnect();
          g.disconnect();
        } catch {
          // ignore
        }
        onEnded?.();
      }
    };

    this.previewSource = src;
    this.previewGain = g;
    src.start();
  }

  dispose(): void {
    this.stopPreview();
    if (this.workletNode) {
      this.workletNode.disconnect();
      this.workletNode = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    if (this.workletUrl) {
      URL.revokeObjectURL(this.workletUrl);
      this.workletUrl = null;
    }
    this.initPromise = null;
  }
}
