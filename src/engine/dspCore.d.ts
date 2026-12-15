import { CylinderLayout, EngineConfig, SoundSignature } from './types';

export interface FiringEvent {
  cylinder: number;
  angleDeg: number;
  bank: number;
  headerDelayMs: number;
  gainTrim?: number;
  pitchTrim?: number;
}

export interface DspRuntimeState {
  running?: boolean;
  cranking?: boolean;
  rpm?: number;
  throttle?: number;
  load?: number;
  boostBar?: number;
  masterGain?: number;
  limiterActive?: boolean;
  triggerBackfire?: number;
}

export declare function getCycleDegrees(layout: CylinderLayout): number;
export declare function getFiringSchedule(
  cylinders: number,
  layout: CylinderLayout,
  soundSignature?: SoundSignature
): FiringEvent[];

export declare class EngineDspCore {
  sr: number;
  crankDeg: number;
  cycleDeg: number;
  limiterCutting: boolean;
  schedule: FiringEvent[];
  constructor(sampleRate: number, initialConfig?: Partial<EngineConfig>);
  setConfig(cfg: Partial<EngineConfig>): void;
  setState(state: DspRuntimeState): void;
  processStereo(outPair: number[]): void;
  processSample(): number;
}
