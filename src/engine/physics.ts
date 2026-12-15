import type { EngineConfig, RoadSimSettings } from './types.ts';

export interface PhysicsState {
  running: boolean;
  cranking: boolean;
  crankTimerSec: number;
  rpm: number;
  throttle: number;
  brake: number;
  clutch: number;
  manualLoad: number;
  boostBar: number;
  gear: number; // 0 = N, 1..gearRatios.length
  speedMs: number; // m/s
  limiterActive: boolean;
  shiftCooldownSec: number;
  upshiftCutSec: number;
  crankAngleDeg: number;
  exhaustTempC: number;
  accelRunActive: boolean;
  accelElapsedSec: number;
  zeroToHundredSec: number | null;
  launchControlActive: boolean;
  backfireEventStrength: number; // consumed by audio controller each frame
}

export function createInitialPhysicsState(config: EngineConfig): PhysicsState {
  return {
    running: false,
    cranking: false,
    crankTimerSec: 0,
    rpm: 0,
    throttle: 0,
    brake: 0,
    clutch: 0,
    manualLoad: 0.25,
    boostBar: 0,
    gear: 1,
    speedMs: 0,
    limiterActive: false,
    shiftCooldownSec: 0,
    upshiftCutSec: 0,
    crankAngleDeg: 0,
    exhaustTempC: 120,
    accelRunActive: false,
    accelElapsedSec: 0,
    zeroToHundredSec: null,
    launchControlActive: false,
    backfireEventStrength: 0,
  };
}

/**
 * Evaluates a realistic normalized torque curve (0.35 .. 1.0) at a given RPM.
 */
export function calculateEngineTorqueNm(config: EngineConfig, rpm: number, throttle: number, boostBar: number): number {
  if (rpm < 200) return 0;
  const peakRpm = config.peakTorqueRpm;
  const spread = Math.max(1200, config.redlineRpm * 0.55);
  const diff = (rpm - peakRpm) / spread;
  // Asymmetric bell curve: strong mid-range, gentle drop past peak
  const shape = diff < 0
    ? Math.exp(-0.5 * diff * diff * 0.95)
    : Math.exp(-0.5 * diff * diff * 1.15);

  const baseTorque = config.peakTorqueNm * (0.34 + 0.66 * shape);
  const boostFactor =
    config.inductionType === 'turbo' && config.boostMaxBar > 0
      ? 0.62 + 0.38 * Math.max(0, boostBar / config.boostMaxBar)
      : 1.0;

  // Mechanical defects degrade usable engine torque & increase internal friction drag
  const misfire = Math.max(0, Math.min(1, config.misfireSeverity ?? 0));
  const mechDrag = Math.max(0, Math.min(1, (config.rodKnock ?? 0) * 0.5 + (config.bearingGrind ?? 0) * 0.65));
  const defectTorqueMult = (1 - misfire * 0.34) * (1 - mechDrag * 0.22);

  // Engine braking (negative torque) when off throttle above idle
  if (throttle < 0.03 && rpm > config.idleRpm + 120) {
    const braking = -(0.12 + 0.16 * (rpm / config.redlineRpm) + mechDrag * 0.16) * config.peakTorqueNm * 0.32;
    return braking;
  }

  return baseTorque * throttle * boostFactor * defectTorqueMult;
}

export function calculatePowerHp(torqueNm: number, rpm: number): number {
  // Power (kW) = Torque (Nm) * RPM / 9549; 1 kW = 1.35962 metric HP
  const hp = (Math.max(0, torqueNm) * Math.max(0, rpm)) / 7023.5;
  return hp;
}

export function speedToRpm(speedMs: number, gearRatio: number, finalDrive: number, wheelRadiusM = 0.33): number {
  const wheelRpm = (speedMs / (2 * Math.PI * wheelRadiusM)) * 60;
  return wheelRpm * gearRatio * finalDrive;
}

export function rpmToSpeedMs(rpm: number, gearRatio: number, finalDrive: number, wheelRadiusM = 0.33): number {
  if (gearRatio <= 0 || finalDrive <= 0) return 0;
  const wheelRpm = rpm / (gearRatio * finalDrive);
  return (wheelRpm / 60) * (2 * Math.PI * wheelRadiusM);
}

/**
 * Advances the engine + vehicle drivetrain physics by dt seconds.
 * Pure, deterministic step function — unit tested directly with node:test.
 */
export function stepEnginePhysics(
  prev: PhysicsState,
  config: EngineConfig,
  simMode: 'dyno_manual' | 'road_accel',
  roadSettings: RoadSimSettings,
  dt: number
): PhysicsState {
  const s: PhysicsState = { ...prev, backfireEventStrength: 0 };
  const clampedDt = Math.min(0.05, Math.max(0.001, dt));

  // 1. Realistic Starter Cranking State Machine (compression lugging + engine-class timing + cold-start catch)
  const misfire = Math.max(0, Math.min(1, config.misfireSeverity ?? 0));
  const rodKnock = Math.max(0, Math.min(1, config.rodKnock ?? 0));
  const bearingGrind = Math.max(0, Math.min(1, config.bearingGrind ?? 0));
  const wornDrag = Math.min(1, rodKnock * 0.45 + bearingGrind * 0.65);

  if (s.cranking) {
    s.crankTimerSec += clampedDt;
    const isSmallPull = config.layout === 'two_stroke' || (config.cylinders === 1 && config.displacementL < 0.6);
    const isHeavyDiesel = config.isDiesel && (config.displacementL >= 3.0 || config.presetGroup === 'heavy');
    const baseDuration = isSmallPull ? 0.48 : isHeavyDiesel ? 1.32 : config.displacementL >= 4.5 ? 0.96 : 0.84;
    const crankDuration = baseDuration + misfire * 0.28 + wornDrag * 0.24;

    const baseCrankRpm = isSmallPull
      ? 420
      : isHeavyDiesel
        ? 165
        : config.displacementL >= 4.8
          ? 220
          : 255;

    // Compression strokes resist the starter before TDC and release after TDC -> authentic "vzhik-vzhik-vzhik" RPM ripple!
    const cycleDeg = config.layout === 'two_stroke' || config.layout === 'rotary' ? 360 : 720;
    const compEventsPerRev = Math.max(1, (config.cylinders * 360) / cycleDeg);
    const compPhase = (s.crankAngleDeg * (Math.PI / 180)) * compEventsPerRev;
    const lugDepth = isHeavyDiesel ? 0.38 : isSmallPull ? 0.24 : 0.28;
    const compressionRipple = 1 - lugDepth * Math.sin(compPhase);

    // Final 20% of cranking: first cylinder catches and kicks crank speed upward into startup flare
    const progress = s.crankTimerSec / crankDuration;
    const catchKick = progress > 0.8 ? (progress - 0.8) / 0.2 : 0;
    const rampIn = Math.min(1, s.crankTimerSec / 0.08);
    const targetCrankRpm = baseCrankRpm * rampIn * compressionRipple + catchKick * (config.idleRpm * 0.62);

    s.rpm += (targetCrankRpm - s.rpm) * Math.min(1, 24 * clampedDt);
    s.crankAngleDeg = (s.crankAngleDeg + (Math.max(40, s.rpm) / 60) * 360 * clampedDt) % cycleDeg;

    if (s.crankTimerSec >= crankDuration) {
      s.cranking = false;
      s.running = true;
      const flareMult = isHeavyDiesel ? 1.38 : isSmallPull ? 1.48 : 1.82;
      s.rpm = Math.min(config.redlineRpm * 0.62, config.idleRpm * flareMult);
      s.exhaustTempC = 280;
    }
    return s;
  }

  if (!s.running) {
    s.rpm = Math.max(0, s.rpm - 1800 * clampedDt);
    s.boostBar += (0 - s.boostBar) * Math.min(1, 6 * clampedDt);
    s.speedMs = Math.max(0, s.speedMs - 8 * clampedDt);
    s.limiterActive = false;
    s.accelRunActive = false;
    s.exhaustTempC = Math.max(90, s.exhaustTempC - 25 * clampedDt);
    return s;
  }

  if (s.shiftCooldownSec > 0) s.shiftCooldownSec = Math.max(0, s.shiftCooldownSec - clampedDt);
  if (s.upshiftCutSec > 0) s.upshiftCutSec = Math.max(0, s.upshiftCutSec - clampedDt);

  // Auto acceleration run drives 100% throttle automatically
  const activeThrottle = s.accelRunActive ? 1.0 : s.upshiftCutSec > 0 ? 0.0 : s.throttle;
  const inertia = Math.max(0.14, Math.min(1.0, config.flywheelInertia));
  const rpmNorm = Math.max(0, Math.min(1.2, s.rpm / Math.max(2000, config.redlineRpm)));

  // 2. Boost Pressure Dynamics (Turbo spool lag vs Supercharger instant)
  if (config.inductionType === 'turbo') {
    const fuelCutActive = s.limiterActive && config.limiterType === 'fuel';
    const exhaustEnergy =
      Math.pow(rpmNorm, 1.35) *
      activeThrottle *
      (0.45 + s.manualLoad * 0.55) *
      (fuelCutActive ? 0.32 : 1.0);
    const targetBoost =
      activeThrottle > 0.12
        ? -0.35 + (config.boostMaxBar + 0.35) * Math.min(1, exhaustEnergy * 1.45)
        : -0.65;
    const spoolRate = targetBoost > s.boostBar ? 2.4 + rpmNorm * 2.8 : 7.5;
    s.boostBar += (targetBoost - s.boostBar) * Math.min(1, spoolRate * clampedDt);
  } else if (config.inductionType === 'supercharger') {
    const targetBoost = activeThrottle > 0.08 ? config.boostMaxBar * (0.2 + 0.8 * rpmNorm) * activeThrottle : -0.4;
    s.boostBar += (targetBoost - s.boostBar) * Math.min(1, 14 * clampedDt);
  } else {
    s.boostBar = -0.55 * (1 - activeThrottle);
  }

  // 3. Launch Control Check
  const isLaunching = s.launchControlActive && simMode === 'road_accel' && s.speedMs < 0.8 && activeThrottle > 0.65;
  const effectiveRedline = isLaunching ? Math.min(config.redlineRpm - 600, roadSettings.launchRpm) : config.redlineRpm;

  // 4. Rev Limiter Engagement (clean mode-accurate latching)
  if (config.limiterType === 'fuel') {
    if (s.rpm >= effectiveRedline && activeThrottle > 0.15) {
      s.limiterActive = true;
    } else if (s.rpm <= effectiveRedline - Math.max(120, config.limiterBounceRpm) || activeThrottle < 0.12) {
      s.limiterActive = false;
    }
  } else {
    // Ignition cut & Soft track limiter stay cleanly engaged while throttle is held at redline
    if (s.rpm >= effectiveRedline - 30 && activeThrottle > 0.25) {
      s.limiterActive = true;
    } else if (activeThrottle < 0.18 || s.rpm < effectiveRedline - 160) {
      s.limiterActive = false;
    }
  }

  // 5. Mode-Specific RPM & Speed Integration
  if (simMode === 'dyno_manual' || s.gear === 0 || s.clutch > 0.6 || isLaunching) {
    // Free-rev or Manual Dyno Load Brake simulation
    const loadDrag = s.manualLoad * 0.72 + wornDrag * 0.26;
    const maxAccelRate =
      (9800 / (0.42 + inertia * 1.45)) * (1 - Math.min(0.84, loadDrag * 0.68)) * (1 - misfire * 0.28);
    const decelRate = (3800 / (0.45 + inertia * 1.3)) * (1 + s.manualLoad * 0.9 + wornDrag * 0.55);

    if (s.limiterActive) {
      if (config.limiterType === 'fuel') {
        // Classic ECU fuel-cut bounce: crisp drop (~42% cut / ~58% roaring surge back up to redline)
        const dropSpeed = Math.max(2400, maxAccelRate * 1.38);
        s.rpm -= dropSpeed * clampedDt;
      } else if (config.limiterType === 'ignition') {
        // Hold tachometer dancing tightly right at redline while DSP chops spark cleanly
        const jitter = Math.sin(s.crankAngleDeg * 0.17) * 32;
        const holdTarget = effectiveRedline - 35 + jitter;
        s.rpm += (holdTarget - s.rpm) * Math.min(1, 22 * clampedDt);
      } else {
        // Soft track limiter: smooth plateau right on redline
        const holdTarget = effectiveRedline - 15;
        s.rpm += (holdTarget - s.rpm) * Math.min(1, 18 * clampedDt);
      }
    } else if (activeThrottle > 0.03) {
      const targetFreeRpm =
        config.idleRpm + (effectiveRedline + 300 - config.idleRpm) * activeThrottle * (1 - wornDrag * 0.14);
      if (s.rpm < targetFreeRpm) {
        s.rpm += maxAccelRate * Math.pow(activeThrottle, 0.85) * clampedDt;
      } else {
        s.rpm -= decelRate * 0.55 * clampedDt;
      }
    } else {
      // Return smoothly to idle with realistic idle governor (stumbles when misfiring!)
      const stumbleWave =
        misfire > 0.04
          ? (Math.sin(s.crankAngleDeg * 0.09) * 0.65 + Math.sin(s.crankAngleDeg * 0.23) * 0.35) * misfire * 125
          : 0;
      const idleTarget = Math.max(config.idleRpm * 0.72, config.idleRpm - misfire * 55 + stumbleWave);
      const idleErr = idleTarget - s.rpm;
      if (idleErr < 0) {
        s.rpm = Math.max(idleTarget, s.rpm - decelRate * clampedDt);
      } else {
        s.rpm += idleErr * Math.min(1, 8 * clampedDt);
      }
    }

    // Coast speed down in neutral/manual
    s.speedMs = Math.max(0, s.speedMs - 3.5 * clampedDt);
  } else {
    // ROAD / DYNO ACCELERATION UNDER REAL LOAD & GEARBOX
    const gearIdx = Math.max(0, Math.min(config.gearRatios.length - 1, s.gear - 1));
    const gearRatio = config.gearRatios[gearIdx];
    const finalDrive = config.finalDrive;
    const wheelRadius = 0.33;
    const mass = Math.max(150, roadSettings.vehicleMassKg || config.vehicleMassKg);

    const engineTorque = s.limiterActive
      ? config.limiterType === 'fuel'
        ? -config.peakTorqueNm * 0.28
        : 0
      : calculateEngineTorqueNm(config, s.rpm, activeThrottle, Math.max(0, s.boostBar));

    // Wheel tractive force capped by realistic street/sport tire grip (~1.08g)
    const drivetrainEff = 0.88;
    const rawWheelForceN = (engineTorque * gearRatio * finalDrive * drivetrainEff) / wheelRadius;
    const maxTireGripN = mass * 9.81 * 1.08;
    const wheelForceN = rawWheelForceN > 0 ? Math.min(rawWheelForceN, maxTireGripN) : rawWheelForceN;

    // Resistive forces: Aerodynamic drag + Rolling resistance + Road Grade (Hill!) + Dyno Eddy Brake
    const airDensity = 1.225;
    const frontalArea = config.layout === 'two_stroke' ? 0.65 : 2.25;
    const aeroDragN = 0.5 * airDensity * config.dragCoeff * frontalArea * s.speedMs * s.speedMs;
    const rollingN = mass * 9.81 * 0.015 * (s.speedMs > 0.1 ? 1 : 0);
    const gradeAngle = Math.atan((roadSettings.roadGradePct || 0) / 100);
    const gradeForceN = mass * 9.81 * Math.sin(gradeAngle) * 1.35;
    const dynoBrakeN = (roadSettings.dynoBrakeLoad || 0) * mass * 6.5 * (s.speedMs > 0.2 ? 1 : 0.2);
    const footBrakeN = s.brake * mass * 10.5 * (s.speedMs > 0.1 ? 1 : 0);

    const netForceN = wheelForceN - aeroDragN - rollingN - gradeForceN - dynoBrakeN - footBrakeN;
    const accelMs2 = netForceN / mass;

    s.speedMs = Math.max(0, s.speedMs + accelMs2 * clampedDt);

    // Clutch slip near standstill so engine doesn't stall below idle!
    const wheelDrivenRpm = speedToRpm(s.speedMs, gearRatio, finalDrive, wheelRadius);
    const launchSlipRpm = config.idleRpm + activeThrottle * Math.min(2200, config.redlineRpm * 0.32);

    if (wheelDrivenRpm < launchSlipRpm) {
      // Smooth clutch engagement slip at low speed
      const blend = Math.max(0, Math.min(1, wheelDrivenRpm / Math.max(1, launchSlipRpm)));
      const targetRpm = launchSlipRpm * (1 - blend) + wheelDrivenRpm * blend;
      s.rpm += (targetRpm - s.rpm) * Math.min(1, 10 * clampedDt);
    } else {
      // Locked drivetrain: RPM coupled to wheel speed + limiter ceiling
      if (s.limiterActive) {
        if (config.limiterType === 'fuel') {
          s.rpm = Math.min(effectiveRedline, wheelDrivenRpm);
        } else {
          s.rpm = Math.min(effectiveRedline, wheelDrivenRpm);
          const maxSpeedMs = rpmToSpeedMs(effectiveRedline, gearRatio, finalDrive, wheelRadius);
          if (s.speedMs > maxSpeedMs) s.speedMs = maxSpeedMs;
        }
      } else {
        s.rpm = wheelDrivenRpm;
      }
    }

    // Compute real acoustic load (0..1) from throttle + hill/dyno resistance!
    const hillStress = Math.max(0, (roadSettings.roadGradePct || 0) / 18) + (roadSettings.dynoBrakeLoad || 0) * 0.65;
    s.manualLoad = Math.max(0.08, Math.min(1.0, activeThrottle * (0.62 + hillStress * 0.55)));

    // Track 0–100 km/h sprint timer during acceleration runs
    if (s.accelRunActive) {
      s.accelElapsedSec += clampedDt;
      if (s.zeroToHundredSec === null && s.speedMs * 3.6 >= 100) {
        s.zeroToHundredSec = Number(s.accelElapsedSec.toFixed(2));
      }
      // End auto run cleanly near top gear redline
      if (s.gear >= config.gearRatios.length && s.rpm >= config.redlineRpm * 0.96) {
        s.accelRunActive = false;
      }
    }

    // Auto-Shift Gearbox Logic
    if ((roadSettings.autoShift || s.accelRunActive) && s.shiftCooldownSec <= 0) {
      const upshiftRpm = config.redlineRpm * (activeThrottle > 0.75 ? 0.96 : 0.62);
      const downshiftRpm = Math.max(config.idleRpm * 1.45, config.redlineRpm * 0.28);

      if (s.rpm >= upshiftRpm && s.gear < config.gearRatios.length && activeThrottle > 0.15) {
        s.gear += 1;
        s.shiftCooldownSec = 0.42;
        s.upshiftCutSec = 0.11;
        // Upshift ignition-cut exhaust BRAP pop!
        if (config.popsAndBangs > 0.25 && activeThrottle > 0.6) {
          s.backfireEventStrength = 0.55 + config.popsAndBangs * 0.55;
        }
      } else if (s.rpm <= downshiftRpm && s.gear > 1 && s.speedMs > 2) {
        s.gear -= 1;
        s.shiftCooldownSec = 0.48;
      }
    }
  }

  // Clamp RPM safely & update crank angle + exhaust temp (defects overheat the engine!)
  const minFloorRpm = config.idleRpm * (misfire > 0.25 ? 0.65 : 0.85);
  s.rpm = Math.max(minFloorRpm, Math.min(config.redlineRpm + 260, s.rpm));
  s.crankAngleDeg = (s.crankAngleDeg + (s.rpm / 60) * 360 * clampedDt) % 720;

  const defectHeat = rodKnock * 155 + bearingGrind * 210 + misfire * 95 + (config.exhaustLeak ?? 0) * 55;
  const targetTemp = 260 + rpmNorm * 420 + s.manualLoad * 240 + defectHeat;
  s.exhaustTempC += (targetTemp - s.exhaustTempC) * Math.min(1, 0.9 * clampedDt);

  return s;
}
