import type { EngineConfig } from './types';

export interface EngineDefectValues {
  misfireSeverity: number;
  rodKnock: number;
  valvetrainTick: number;
  beltSqueal: number;
  exhaustLeak: number;
  bearingGrind: number;
}

export interface DefectPreset {
  id: string;
  label: string;
  shortNote: string;
  severity: 'ok' | 'warn' | 'critical';
  patch: EngineDefectValues;
}

export const HEALTHY_DEFECTS_PATCH: EngineDefectValues = {
  misfireSeverity: 0,
  rodKnock: 0,
  valvetrainTick: 0,
  beltSqueal: 0,
  exhaustLeak: 0,
  bearingGrind: 0,
};

export const DEFECT_PRESETS: DefectPreset[] = [
  {
    id: 'healthy',
    label: 'Исправен',
    shortNote: 'Все узлы в норме',
    severity: 'ok',
    patch: { ...HEALTHY_DEFECTS_PATCH },
  },
  {
    id: 'misfire_coil',
    label: 'Троит катушка',
    shortNote: 'Пропуски зажигания + подсос',
    severity: 'warn',
    patch: {
      misfireSeverity: 0.8,
      rodKnock: 0,
      valvetrainTick: 0.15,
      beltSqueal: 0,
      exhaustLeak: 0.15,
      bearingGrind: 0,
    },
  },
  {
    id: 'spun_bearing',
    label: 'Стук вкладыша',
    shortNote: 'Глухой стук шатуна под газом',
    severity: 'critical',
    patch: {
      misfireSeverity: 0.15,
      rodKnock: 0.92,
      valvetrainTick: 0.35,
      beltSqueal: 0,
      exhaustLeak: 0,
      bearingGrind: 0.3,
    },
  },
  {
    id: 'beater_car',
    label: 'Убитый мотор',
    shortNote: 'Свист ремня, цокот, дыра в выхлопе',
    severity: 'warn',
    patch: {
      misfireSeverity: 0.55,
      rodKnock: 0.25,
      valvetrainTick: 0.78,
      beltSqueal: 0.72,
      exhaustLeak: 0.85,
      bearingGrind: 0.2,
    },
  },
  {
    id: 'impending_seize',
    label: 'Скоро клин! (Агония)',
    shortNote: 'Стук, сухой скрежет, перегрев',
    severity: 'critical',
    patch: {
      misfireSeverity: 0.85,
      rodKnock: 1.0,
      valvetrainTick: 0.85,
      beltSqueal: 0.72,
      exhaustLeak: 0.68,
      bearingGrind: 0.96,
    },
  },
];

export function extractDefects(cfg: Partial<EngineConfig>): EngineDefectValues {
  const clamp = (v: unknown) => Math.max(0, Math.min(1, Number(v) || 0));
  return {
    misfireSeverity: clamp(cfg.misfireSeverity),
    rodKnock: clamp(cfg.rodKnock),
    valvetrainTick: clamp(cfg.valvetrainTick),
    beltSqueal: clamp(cfg.beltSqueal),
    exhaustLeak: clamp(cfg.exhaustLeak),
    bearingGrind: clamp(cfg.bearingGrind),
  };
}

export type DefectAlertKey =
  | 'seize'
  | 'rodKnock'
  | 'dryGrind'
  | 'misfire'
  | 'exhaustLeak'
  | 'checkEngine';

export interface EngineHealthReport {
  score: number; // 0..100
  status: 'ok' | 'warn' | 'critical';
  activeCount: number;
  alertBadge: string | null;
  alertKey: DefectAlertKey | null;
}

export function computeEngineHealth(cfg: Partial<EngineConfig>): EngineHealthReport {
  const d = extractDefects(cfg);
  const vals = Object.values(d);
  const activeCount = vals.filter((v) => v > 0.03).length;
  if (activeCount === 0) {
    return { score: 100, status: 'ok', activeCount: 0, alertBadge: null, alertKey: null };
  }

  // Weighted severity: rod knock & dry bearing grind are mechanically fatal!
  const damage =
    d.rodKnock * 42 +
    d.bearingGrind * 44 +
    d.misfireSeverity * 24 +
    d.valvetrainTick * 16 +
    d.exhaustLeak * 12 +
    d.beltSqueal * 12;

  const score = Math.max(0, Math.min(99, Math.round(100 - damage)));
  const isCritical = d.rodKnock >= 0.45 || d.bearingGrind >= 0.5 || score <= 42;

  let alertBadge = 'CHECK ENGINE';
  let alertKey: DefectAlertKey = 'checkEngine';
  if (d.bearingGrind >= 0.65 && d.rodKnock >= 0.65) {
    alertBadge = 'АВАРИЯ · КЛИН!';
    alertKey = 'seize';
  } else if (d.rodKnock >= 0.45) {
    alertBadge = 'СТУК ДВС!';
    alertKey = 'rodKnock';
  } else if (d.bearingGrind >= 0.5) {
    alertBadge = 'СУХОЕ ТРЕНИЕ!';
    alertKey = 'dryGrind';
  } else if (d.misfireSeverity >= 0.4) {
    alertBadge = 'ТРОИТ ДВС';
    alertKey = 'misfire';
  } else if (d.exhaustLeak >= 0.5) {
    alertBadge = 'ПРОБИТ ВЫХЛОП';
    alertKey = 'exhaustLeak';
  }

  return {
    score,
    status: isCritical ? 'critical' : 'warn',
    activeCount,
    alertBadge,
    alertKey,
  };
}

/**
 * Deterministic indices (0-based into firing schedule) of cylinders suffering ignition misfire.
 * Shared across DSP and PistonVisualizer so skipped cylinders match visually and acoustically.
 */
export function getMisfiringScheduleIndices(scheduleLength: number, misfireSeverity: number): number[] {
  if (misfireSeverity <= 0.04 || scheduleLength <= 0) return [];
  if (scheduleLength === 1) return [0];
  const indices = [0];
  if (scheduleLength >= 4 && misfireSeverity > 0.52) {
    indices.push(Math.floor(scheduleLength / 2));
  }
  return indices;
}

/**
 * Generates an interesting random mechanical fault combination (1 to 4 defects).
 */
export function randomizeEngineDefects(rng: () => number = Math.random): EngineDefectValues {
  const keys: (keyof EngineDefectValues)[] = [
    'misfireSeverity',
    'rodKnock',
    'valvetrainTick',
    'beltSqueal',
    'exhaustLeak',
    'bearingGrind',
  ];
  const out: EngineDefectValues = { ...HEALTHY_DEFECTS_PATCH };
  const count = 1 + Math.floor(Math.max(0, Math.min(0.9999, rng())) * 3); // 1..3 active faults
  const pool = [...keys];
  for (let i = 0; i < count && pool.length > 0; i++) {
    const idx = Math.floor(Math.max(0, Math.min(0.9999, rng())) * pool.length);
    const chosen = pool.splice(idx, 1)[0];
    const sev = Math.round((0.35 + Math.max(0, Math.min(1, rng())) * 0.65) * 20) / 20;
    out[chosen] = sev;
  }
  return out;
}
