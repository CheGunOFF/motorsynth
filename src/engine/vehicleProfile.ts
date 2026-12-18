import { DynoTelemetry, EngineConfig, SimMode } from './types';

export type VehicleSilhouette =
  | 'muscle'
  | 'supercar'
  | 'sport_coupe'
  | 'pickup'
  | 'monster'
  | 'tractor'
  | 'bulldozer'
  | 'moto'
  | 'chainsaw'
  | 'generator';

/**
 * Classifies an EngineConfig into a distinct side-profile vehicle or machine silhouette.
 */
export function getVehicleSilhouette(config: EngineConfig): VehicleSilhouette {
  const id = config.id.toLowerCase();
  if (id.includes('chainsaw')) return 'chainsaw';
  if (id.includes('generator')) return 'generator';
  if (id.includes('bulldozer')) return 'bulldozer';
  if (id.includes('tractor')) return 'tractor';
  if (id.includes('monster')) return 'monster';
  if (id.includes('moto') || id.includes('moped') || id.includes('harley') || id.includes('yamaha')) return 'moto';
  if (id.includes('diesel')) return 'pickup';
  if (id.includes('v10') || id.includes('v12') || id.includes('flatplane') || id.includes('porsche') || id.includes('f1') || id.includes('w16') || id.includes('787b')) return 'supercar';
  if (id.includes('mustang') || id.includes('hellcat') || id.includes('v8-muscle') || id.includes('amg-c63')) return 'muscle';
  if (config.presetGroup === 'monster') return 'monster';
  if (config.presetGroup === 'heavy') return config.displacementL >= 12 ? 'bulldozer' : 'tractor';
  if (config.layout === 'two_stroke' && config.cylinders <= 2) return 'moto';
  if (config.isDiesel && config.displacementL >= 5.5) return 'pickup';
  if (config.layout === 'v_crossplane' && config.displacementL >= 5.0) return 'muscle';
  if (config.cylinders >= 10 || config.layout === 'v_flatplane') return 'supercar';
  return 'sport_coupe';
}

/**
 * Computes the visual driving speed (km/h) for the side-profile road strip.
 * - Stationary tools (chainsaw, generator) always return 0 km/h (they animate chain/fan instead).
 * - In dyno_manual mode (bench / neutral): the vehicle is stationary (0 km/h) and only revs/rocks in place.
 * - In road_accel mode: strictly uses real drivetrain physics speedKmh (stays 0 when revved in Neutral).
 */
export function computeVisualSpeedKmh(
  config: EngineConfig,
  telemetry: Pick<DynoTelemetry, 'running' | 'rpm' | 'speedKmh' | 'throttle' | 'gear'>,
  simMode: SimMode
): number {
  const silhouette = getVehicleSilhouette(config);
  if (silhouette === 'chainsaw' || silhouette === 'generator') return 0;
  if (simMode === 'dyno_manual') return 0;

  return Math.max(0, telemetry.speedKmh);
}

/**
 * Computes motion-blur stretch factor for road stripes & roadside posts based on speed.
 */
export function computeSpeedMotionMetrics(speedKmh: number): {
  pixelsPerSecond: number;
  stripeStretch: number;
  windLineAlpha: number;
  wheelRadPerSec: number;
} {
  const speedMs = Math.max(0, speedKmh) / 3.6;
  // ~11.5 px per meter gives crisp, readable post/stripe passage from 15 km/h to 320 km/h
  const pixelsPerSecond = speedMs * 11.5;
  const stripeStretch = 1 + Math.min(2.6, speedKmh / 95);
  const windLineAlpha = speedKmh < 45 ? 0 : Math.min(0.45, ((speedKmh - 45) / 180) * 0.45);
  const wheelRadPerSec = speedMs / 0.34;
  return { pixelsPerSecond, stripeStretch, windLineAlpha, wheelRadPerSec };
}
