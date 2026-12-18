import React, { useEffect, useRef } from 'react';
import { DynoTelemetry, EngineConfig, SimMode } from '../engine/types';
import {
  computeSpeedMotionMetrics,
  computeVisualSpeedKmh,
  getVehicleSilhouette,
  VehicleSilhouette,
} from '../engine/vehicleProfile';
import { useI18n } from '../i18n/I18nContext';

interface VehicleRoadCanvasProps {
  config: EngineConfig;
  telemetryRef: React.MutableRefObject<DynoTelemetry>;
  simMode: SimMode;
  roadGradePct: number;
  brakeActive?: boolean;
  heightClass?: string;
  bare?: boolean;
}

interface ExhaustParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  kind: 'smoke' | 'flame' | 'chip';
}

interface CarPalette {
  top: string;
  mid: string;
  bottom: string;
  rim: string;
  accent: string;
  caliper: string;
}

function getCarPalette(config: EngineConfig, silhouette: VehicleSilhouette): CarPalette {
  const id = config.id.toLowerCase();
  if (silhouette === 'supercar') {
    if (id.includes('flatplane')) {
      // Rosso Corsa metallic crimson (Ferrari 458)
      return {
        top: '#DC2626',
        mid: '#991B1B',
        bottom: '#450A0A',
        rim: '#FCA5A5',
        accent: '#F59E0B',
        caliper: '#FACC15',
      };
    }
    if (id.includes('porsche')) {
      // Porsche GT Silver Metallic + Racing Yellow PCCB calipers
      return {
        top: '#CBD5E1',
        mid: '#64748B',
        bottom: '#1E293B',
        rim: '#F8FAFC',
        accent: '#FACC15',
        caliper: '#FACC15',
      };
    }
    if (id.includes('v12')) {
      // Liquid titanium silver-gold (Aventador)
      return {
        top: '#94A3B8',
        mid: '#475569',
        bottom: '#1E293B',
        rim: '#F1F5F9',
        accent: '#F59E0B',
        caliper: '#EF4444',
      };
    }
    // Deep burnt-amber supercar (Huracan / M5 V10)
    return {
      top: '#D97706',
      mid: '#92400E',
      bottom: '#3B1806',
      rim: '#FDE68A',
      accent: '#FBBF24',
      caliper: '#EF4444',
    };
  }
  if (silhouette === 'muscle') {
    if (id.includes('mustang-gt350')) {
      // Ford Performance Shelby Blue + white/silver trim
      return {
        top: '#1D4ED8',
        mid: '#1E3A8A',
        bottom: '#0F172A',
        rim: '#E2E8F0',
        accent: '#F8FAFC',
        caliper: '#EF4444',
      };
    }
    if (id.includes('mustang')) {
      // Ford Mustang Race Red / Rapid Crimson metallic
      return {
        top: '#B91C1C',
        mid: '#7F1D1D',
        bottom: '#2B0808',
        rim: '#E2E8F0',
        accent: '#F59E0B',
        caliper: '#EF4444',
      };
    }
    if (id.includes('amg')) {
      // Mercedes-AMG Selenite Graphite Silver + red AMG calipers
      return {
        top: '#94A3B8',
        mid: '#334155',
        bottom: '#0F172A',
        rim: '#F1F5F9',
        accent: '#EF4444',
        caliper: '#EF4444',
      };
    }
    // Gunmetal obsidian steel (Hellcat / Camaro V8)
    return {
      top: '#4B5563',
      mid: '#1F2937',
      bottom: '#0F141D',
      rim: '#CBD5E1',
      accent: '#F59E0B',
      caliper: '#EF4444',
    };
  }
  if (silhouette === 'sport_coupe') {
    if (id.includes('subaru') || id.includes('boxer')) {
      // Subaru World Rally Blue Metallic + iconic gold STI wheels
      return {
        top: '#2563EB',
        mid: '#1D4ED8',
        bottom: '#172554',
        rim: '#FACC15',
        accent: '#FACC15',
        caliper: '#F59E0B',
      };
    }
    if (id.includes('bmw-m4')) {
      // BMW M4 Isle of Man Metallic Green
      return {
        top: '#059669',
        mid: '#065F46',
        bottom: '#022C22',
        rim: '#E2E8F0',
        accent: '#F59E0B',
        caliper: '#EF4444',
      };
    }
    if (id.includes('bmw')) {
      // BMW M3 E46 Laguna Seca / Steel Blue Metallic
      return {
        top: '#0284C7',
        mid: '#0369A1',
        bottom: '#0C2D48',
        rim: '#E2E8F0',
        accent: '#38BDF8',
        caliper: '#F59E0B',
      };
    }
    if (id.includes('amg')) {
      // Mercedes-AMG Obsidian Metallic
      return {
        top: '#64748B',
        mid: '#1E293B',
        bottom: '#090D16',
        rim: '#F1F5F9',
        accent: '#EF4444',
        caliper: '#EF4444',
      };
    }
    if (id.includes('gtr') || id.includes('i5') || id.includes('audi')) {
      // Bayside Blue / Rally Cobalt
      return {
        top: '#2563EB',
        mid: '#1E40AF',
        bottom: '#172554',
        rim: '#CBD5E1',
        accent: '#F59E0B',
        caliper: '#F59E0B',
      };
    }
    if (id.includes('rotary') || id.includes('i4')) {
      // Midnight crimson-wine JDM
      return {
        top: '#BE123C',
        mid: '#881337',
        bottom: '#3B0818',
        rim: '#FDA4AF',
        accent: '#F59E0B',
        caliper: '#F59E0B',
      };
    }
    // Metallic graphite-slate GT
    return {
      top: '#64748B',
      mid: '#334155',
      bottom: '#0F172A',
      rim: '#E2E8F0',
      accent: '#F59E0B',
      caliper: '#EF4444',
    };
  }
  if (silhouette === 'pickup') {
    return {
      top: '#475569',
      mid: '#263142',
      bottom: '#111827',
      rim: '#CBD5E1',
      accent: '#F59E0B',
      caliper: '#EF4444',
    };
  }
  return {
    top: '#475569',
    mid: '#1E293B',
    bottom: '#0F172A',
    rim: '#CBD5E1',
    accent: '#F59E0B',
    caliper: '#EF4444',
  };
}

export const VehicleRoadCanvas: React.FC<VehicleRoadCanvasProps> = ({
  config,
  telemetryRef,
  simMode,
  roadGradePct,
  brakeActive = false,
  heightClass = 'h-[130px]',
  bare = false,
}) => {
  const { t } = useI18n();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const configRef = useRef(config);
  const simModeRef = useRef(simMode);
  const gradeRef = useRef(roadGradePct);
  const brakeRef = useRef(brakeActive);
  const tRef = useRef(t);

  configRef.current = config;
  simModeRef.current = simMode;
  gradeRef.current = roadGradePct;
  brakeRef.current = brakeActive;
  tRef.current = t;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTs = performance.now();
    let roadOffsetPx = 0;
    let wheelAngle = 0;
    let smoothedSpeedKmh = 0;
    let prevSpeedKmh = 0;
    let prevRpm = 0;
    let smoothedPitch = 0;
    let smoothedTorqueLift = 0;
    let chainOffset = 0;
    let particles: ExhaustParticle[] = [];

    const render = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const cfg = configRef.current;
      const tel = telemetryRef.current;
      const mode = simModeRef.current;
      const grade = gradeRef.current;
      const silhouette = getVehicleSilhouette(cfg);

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(260, Math.floor(rect.width));
      const height = Math.max(110, Math.floor(rect.height));

      if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
      }

      const targetSpeed = computeVisualSpeedKmh(cfg, tel, mode);
      // Fast snap to 0 when stopped in neutral so wheels never creep
      if (targetSpeed < 0.05 && smoothedSpeedKmh < 0.5) {
        smoothedSpeedKmh = 0;
      } else {
        smoothedSpeedKmh += (targetSpeed - smoothedSpeedKmh) * Math.min(1, 10 * dt);
      }

      const accelDelta = (smoothedSpeedKmh - prevSpeedKmh) / dt;
      prevSpeedKmh = smoothedSpeedKmh;

      const rpmDelta = (tel.rpm - prevRpm) / dt;
      prevRpm = tel.rpm;

      const motion = computeSpeedMotionMetrics(smoothedSpeedKmh);
      roadOffsetPx = (roadOffsetPx + motion.pixelsPerSecond * dt) % 100000;
      wheelAngle = (wheelAngle + motion.wheelRadPerSec * dt) % (Math.PI * 2);

      // For stationary tools (chainsaw chain / generator cooling fan)
      const toolRpmFactor = tel.running ? Math.max(0.15, tel.rpm / Math.max(1800, cfg.redlineRpm)) : 0;
      chainOffset = (chainOffset + toolRpmFactor * 360 * dt) % 1000;

      const isNeutral = mode === 'dyno_manual' || tel.gear === 0;
      const isStationaryTool = silhouette === 'chainsaw' || silhouette === 'generator';

      // Suspension squat under acceleration / dive under braking + subtle engine-mount torque rock on neutral blips
      const targetTorqueLift =
        !isStationaryTool && tel.running && isNeutral && rpmDelta > 800
          ? -Math.min(1.6, (rpmDelta / 12000) * 1.6)
          : 0;
      smoothedTorqueLift += (targetTorqueLift - smoothedTorqueLift) * Math.min(1, 14 * dt);

      const targetPitch = isStationaryTool
        ? 0
        : isNeutral && smoothedSpeedKmh < 1
          ? Math.max(-0.014, Math.min(0.008, -rpmDelta * 0.0000014))
          : Math.max(-0.042, Math.min(0.042, -accelDelta * 0.00052 - (tel.throttle > 0.65 && smoothedSpeedKmh > 2 ? 0.01 : 0)));
      smoothedPitch += (targetPitch - smoothedPitch) * Math.min(1, 10 * dt);

      // Subtle engine idle & cam-chop vibration
      const vibAmp = tel.running
        ? (0.28 + cfg.roughness * 0.72) * (tel.limiterActive ? 1.85 : 1.0)
        : tel.cranking
          ? 1.05
          : 0;
      const vibY = vibAmp * Math.sin(now * 0.068);

      ctx.save();
      ctx.scale(dpr, dpr);

      // 1. Night Test-Track / Dyno Horizon Sky Backdrop
      const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
      skyGrad.addColorStop(0, '#07090E');
      skyGrad.addColorStop(0.56, '#0E1420');
      skyGrad.addColorStop(0.76, '#151D2D');
      skyGrad.addColorStop(1, '#090C12');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, width, height);

      // Subtle warm horizon rim glow right behind the vehicle
      const studioGlow = ctx.createRadialGradient(width * 0.46, height * 0.54, 12, width * 0.46, height * 0.54, width * 0.42);
      studioGlow.addColorStop(0, 'rgba(56, 189, 248, 0.065)');
      studioGlow.addColorStop(0.55, 'rgba(245, 158, 11, 0.035)');
      studioGlow.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = studioGlow;
      ctx.fillRect(0, 0, width, height);

      const roadY = Math.round(height * 0.77);

      // Subtle road grade tilt when driving on a slope in road_accel mode
      const slopeRad = mode === 'road_accel' && !isStationaryTool ? Math.max(-0.075, Math.min(0.075, -(grade / 100) * 0.35)) : 0;
      if (Math.abs(slopeRad) > 0.001) {
        ctx.translate(width * 0.5, roadY);
        ctx.rotate(slopeRad);
        ctx.translate(-width * 0.5, -roadY);
      }

      if (isStationaryTool) {
        drawWorkbenchBackground(ctx, width, height, roadY);
      } else {
        drawParallaxRoadScene(ctx, width, height, roadY, roadOffsetPx, smoothedSpeedKmh, motion.stripeStretch, motion.windLineAlpha);
      }

      // 2. Spawn Exhaust Puffs / Flames / Sawdust Chips
      const carCenterX = width * 0.45 + Math.min(16, smoothedSpeedKmh * 0.06);
      const tailPos = getExhaustOrigin(silhouette, carCenterX, roadY);

      if (tel.running) {
        if (silhouette === 'chainsaw' && tel.throttle > 0.35 && Math.random() < 0.45) {
          particles.push({
            x: carCenterX + 46 + Math.random() * 14,
            y: roadY - 15 + Math.random() * 6,
            vx: -45 - Math.random() * 65,
            vy: -18 - Math.random() * 35,
            life: 0,
            maxLife: 0.38,
            size: 1.8 + Math.random() * 1.6,
            kind: 'chip',
          });
        } else {
          // Limiter flame pop!
          if (tel.limiterActive && cfg.popsAndBangs > 0.15 && !cfg.isDiesel && Math.random() < 0.58) {
            particles.push({
              x: tailPos.x,
              y: tailPos.y,
              vx: -95 - smoothedSpeedKmh * 1.15 - Math.random() * 60,
              vy: (Math.random() - 0.5) * 12,
              life: 0,
              maxLife: 0.16,
              size: 4.5 + Math.random() * 4.5,
              kind: 'flame',
            });
          }
          // Smoke / diesel coal / defect oil-burning plume
          const defectSmoke = Math.min(
            1,
            (cfg.misfireSeverity ?? 0) * 0.6 + (cfg.rodKnock ?? 0) * 0.7 + (cfg.bearingGrind ?? 0) * 0.9 + (cfg.exhaustLeak ?? 0) * 0.5
          );
          const smokeChance =
            (cfg.isDiesel ? 0.38 + tel.throttle * 0.5 : 0.14 + tel.throttle * 0.22) + defectSmoke * 0.52;
          if (Math.random() < smokeChance) {
            const verticalPipe = silhouette === 'tractor' || silhouette === 'bulldozer';
            particles.push({
              x: tailPos.x,
              y: tailPos.y,
              vx: verticalPipe ? -16 - smoothedSpeedKmh * 0.9 : -32 - smoothedSpeedKmh * 1.15,
              vy: verticalPipe ? -34 - Math.random() * 24 : -5 - Math.random() * 12,
              life: 0,
              maxLife: cfg.isDiesel || defectSmoke > 0.35 ? 0.65 : 0.4,
              size: (cfg.isDiesel ? 4 + tel.throttle * 4.5 : 2.3 + tel.throttle * 2.5) + defectSmoke * 3.8,
              kind: 'smoke',
            });
          }
          // Glowing hot sparks when severe bearing grind / rod knock is about to seize!
          if (((cfg.bearingGrind ?? 0) > 0.6 || (cfg.rodKnock ?? 0) > 0.75) && Math.random() < 0.28) {
            particles.push({
              x: tailPos.x,
              y: tailPos.y,
              vx: -80 - smoothedSpeedKmh * 1.2 - Math.random() * 65,
              vy: (Math.random() - 0.5) * 30,
              life: 0,
              maxLife: 0.24,
              size: 1.8 + Math.random() * 1.4,
              kind: 'chip',
            });
          }
        }
      }

      // Update & draw particles behind vehicle
      const heavyDefectSmoke = Math.min(1, (cfg.rodKnock ?? 0) * 0.7 + (cfg.bearingGrind ?? 0) * 0.85 + (cfg.misfireSeverity ?? 0) * 0.5);
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          particles.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const alpha = 1 - p.life / p.maxLife;
        if (p.kind === 'flame') {
          const grad = ctx.createRadialGradient(p.x, p.y, 0.5, p.x, p.y, p.size * (1.25 + p.life * 4));
          grad.addColorStop(0, `rgba(255, 250, 225, ${alpha * 0.95})`);
          grad.addColorStop(0.35, `rgba(96, 165, 250, ${alpha * 0.5})`);
          grad.addColorStop(0.65, `rgba(245, 158, 11, ${alpha * 0.85})`);
          grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.ellipse(p.x - p.size * 0.9, p.y, p.size * 2.4, p.size * 0.9, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === 'chip') {
          ctx.fillStyle = `rgba(245, 158, 11, ${alpha * 0.85})`;
          ctx.fillRect(p.x, p.y, p.size, p.size);
        } else {
          const r = p.size + p.life * 11;
          ctx.fillStyle =
            cfg.isDiesel || heavyDefectSmoke > 0.35
              ? `rgba(38, 44, 56, ${alpha * (0.48 + heavyDefectSmoke * 0.25)})`
              : `rgba(148, 163, 184, ${alpha * 0.22})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 3. Draw Sculpted Side-Profile Vehicle / Machine (visible shudder when misfiring / knocking!)
      const faultTremor =
        tel.running && !isStationaryTool
          ? ((cfg.misfireSeverity ?? 0) * 1.15 + (cfg.rodKnock ?? 0) * 0.95) * Math.sin(now * 0.055)
          : 0;
      ctx.save();
      ctx.translate(carCenterX, roadY + vibY + smoothedTorqueLift + faultTremor);
      ctx.rotate(smoothedPitch);
      drawVehicleProfile(ctx, silhouette, cfg, tel, wheelAngle, chainOffset, smoothedSpeedKmh, brakeRef.current);
      ctx.restore();

      // 4. Foreground fast speed streaks (for high-speed tunnel sensation)
      if (!isStationaryTool && motion.windLineAlpha > 0.01) {
        drawForegroundSpeedLines(ctx, width, height, roadY, roadOffsetPx, motion.windLineAlpha, smoothedSpeedKmh);
      }

      // 5. Crisp Corner Telemetry Tag (speed feel / neutral status inside road frame)
      const loc = tRef.current;
      ctx.restore();
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      const labelText = isStationaryTool
        ? silhouette === 'chainsaw'
          ? `${loc.tach.roadChain} · ${Math.round(tel.rpm)} ${loc.units.rpmUpper}`
          : `${loc.tach.roadGenStop} · ${tel.running ? `50 ${loc.units.hz}` : loc.tach.statusOff}`
        : isNeutral && smoothedSpeedKmh < 0.5
          ? loc.tach.roadNeutral
          : `${Math.round(smoothedSpeedKmh)} ${loc.units.kmhUpper}`;
      ctx.fillStyle = smoothedSpeedKmh > 140 ? '#F59E0B' : isNeutral && smoothedSpeedKmh < 0.5 ? '#64748B' : '#CBD5E1';
      ctx.fillText(labelText, width - 10, 16);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#64748B';
      const leftLabel =
        mode === 'road_accel' && Math.abs(grade) > 0
          ? `${loc.tach.roadProfileSlope} ${grade > 0 ? '+' : ''}${grade}%`
          : isStationaryTool
            ? loc.tach.roadProfileBench
            : isNeutral
              ? loc.tach.roadProfileIdle
              : loc.tach.roadProfileTrack;
      ctx.fillText(leftLabel, 10, 16);
      ctx.restore();

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [telemetryRef]);

  return (
    <div
      className={`w-full ${heightClass} overflow-hidden bg-[#0A0C10] ${
        bare ? '' : 'rounded border border-[#1E2432]'
      }`}
    >
      <canvas
        ref={canvasRef}
        data-testid="vehicle-road-canvas"
        aria-label={t.tach.roadAria}
        className="w-full h-full block"
      />
    </div>
  );
};

function getExhaustOrigin(silhouette: VehicleSilhouette, cx: number, roadY: number): { x: number; y: number } {
  switch (silhouette) {
    case 'tractor':
      return { x: cx + 16, y: roadY - 62 };
    case 'bulldozer':
      return { x: cx + 16, y: roadY - 67 };
    case 'monster':
      return { x: cx - 50, y: roadY - 34 };
    case 'pickup':
      return { x: cx - 64, y: roadY - 14 };
    case 'moto':
      return { x: cx - 34, y: roadY - 19 };
    case 'generator':
      return { x: cx - 28, y: roadY - 24 };
    case 'chainsaw':
      return { x: cx - 10, y: roadY - 24 };
    case 'supercar':
      return { x: cx - 68, y: roadY - 12 };
    default:
      return { x: cx - 66, y: roadY - 11 };
  }
}

function drawWorkbenchBackground(ctx: CanvasRenderingContext2D, width: number, height: number, roadY: number) {
  ctx.strokeStyle = '#161B26';
  ctx.lineWidth = 1;
  for (let x = 20; x < width; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, roadY);
    ctx.stroke();
  }
  ctx.fillStyle = '#131823';
  ctx.fillRect(0, roadY, width, height - roadY);
  ctx.strokeStyle = '#2B3345';
  ctx.beginPath();
  ctx.moveTo(0, roadY);
  ctx.lineTo(width, roadY);
  ctx.stroke();
}

function drawParallaxRoadScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  roadY: number,
  roadOffsetPx: number,
  speedKmh: number,
  stripeStretch: number,
  windAlpha: number
) {
  // 1. Distant Horizon Silhouette & Track Lighting (Parallax 0.16x)
  const farOffset = (roadOffsetPx * 0.16) % 180;
  ctx.strokeStyle = '#1D2536';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, roadY - 13);
  ctx.lineTo(width, roadY - 13);
  ctx.stroke();

  // Subtle guardrail rail behind roadside posts
  ctx.fillStyle = '#141B29';
  ctx.fillRect(0, roadY - 15, width, 3);

  for (let x = width + 40 - farOffset; x > -40; x -= 180) {
    ctx.strokeStyle = '#1F283B';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, roadY - 13);
    ctx.lineTo(x, roadY - 48);
    ctx.lineTo(x + 8, roadY - 48);
    ctx.stroke();
    // Soft distant lamp glow
    const lampGrad = ctx.createRadialGradient(x + 7, roadY - 46, 0.5, x + 7, roadY - 46, 12);
    lampGrad.addColorStop(0, 'rgba(253, 224, 71, 0.45)');
    lampGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = lampGrad;
    ctx.beginPath();
    ctx.arc(x + 7, roadY - 46, 12, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Roadside Guide Posts ("столбики" along road edge — Parallax 0.88x)
  const postSpacing = 128;
  const postOffset = (roadOffsetPx * 0.88) % postSpacing;
  const blurLen = Math.min(28, speedKmh * 0.11);

  for (let x = width + postSpacing - postOffset; x > -40; x -= postSpacing) {
    if (blurLen > 2) {
      const blurGrad = ctx.createLinearGradient(x, 0, x + blurLen, 0);
      blurGrad.addColorStop(0, 'rgba(148, 163, 184, 0.32)');
      blurGrad.addColorStop(1, 'rgba(148, 163, 184, 0)');
      ctx.fillStyle = blurGrad;
      ctx.fillRect(x, roadY - 22, blurLen, 19);

      const refGrad = ctx.createLinearGradient(x, 0, x + blurLen * 1.25, 0);
      refGrad.addColorStop(0, 'rgba(245, 158, 11, 0.78)');
      refGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = refGrad;
      ctx.fillRect(x, roadY - 19, blurLen * 1.25, 4);
    }

    ctx.fillStyle = '#475569';
    ctx.fillRect(x - 1.5, roadY - 23, 3, 21);
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(x - 1.5, roadY - 23, 3, 6);
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(x - 1.5, roadY - 18, 3, 3.5);
  }

  // 3. Asphalt Road Surface with subtle tarmac sheen
  const roadGrad = ctx.createLinearGradient(0, roadY - 2, 0, height);
  roadGrad.addColorStop(0, '#1B2230');
  roadGrad.addColorStop(0.22, '#111620');
  roadGrad.addColorStop(1, '#080A0F');
  ctx.fillStyle = roadGrad;
  ctx.fillRect(0, roadY - 2, width, height - roadY + 2);

  // Upper road curb/shoulder edge line
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, roadY - 2);
  ctx.lineTo(width, roadY - 2);
  ctx.stroke();

  // 4. Flying Dashed Road Lane Stripes ("полосы") — stretch with speed!
  const dashSpacing = 76;
  const dashLen = Math.min(58, 22 * stripeStretch);
  const dashOffset = roadOffsetPx % dashSpacing;
  const stripeY = roadY + Math.round((height - roadY) * 0.46);

  ctx.fillStyle = speedKmh > 120 ? 'rgba(245, 158, 11, 0.78)' : 'rgba(148, 163, 184, 0.56)';
  for (let x = width + dashSpacing - dashOffset; x > -dashLen - 10; x -= dashSpacing) {
    ctx.fillRect(x, stripeY, dashLen, 2.5);
  }

  // 5. Fast asphalt texture grain right under the tires (1.12x speed)
  const grainSpacing = 44;
  const grainOffset = (roadOffsetPx * 1.12) % grainSpacing;
  ctx.fillStyle = 'rgba(148, 163, 184, 0.18)';
  for (let x = width + grainSpacing - grainOffset; x > -20; x -= grainSpacing) {
    ctx.fillRect(x, roadY + 2, 6 + blurLen * 0.45, 1);
  }

  // Subtle background wind streaks when fast
  if (windAlpha > 0.02) {
    const windSpacing = 140;
    const windOffset = (roadOffsetPx * 1.25) % windSpacing;
    ctx.strokeStyle = `rgba(226, 232, 240, ${windAlpha * 0.45})`;
    ctx.lineWidth = 1;
    for (let i = 0; i < 3; i++) {
      const y = 26 + i * 18;
      const shift = (windOffset + i * 47) % windSpacing;
      for (let x = width + windSpacing - shift; x > -50; x -= windSpacing) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 22 + speedKmh * 0.14, y);
        ctx.stroke();
      }
    }
  }
}

function drawForegroundSpeedLines(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  roadY: number,
  roadOffsetPx: number,
  windAlpha: number,
  speedKmh: number
) {
  const fgSpacing = 96;
  const fgOffset = (roadOffsetPx * 1.45) % fgSpacing;
  const fgLen = 18 + Math.min(42, speedKmh * 0.16);
  ctx.fillStyle = `rgba(245, 158, 11, ${windAlpha * 0.55})`;
  for (let x = width + fgSpacing - fgOffset; x > -fgLen; x -= fgSpacing) {
    ctx.fillRect(x, height - 4, fgLen, 2);
  }

  ctx.strokeStyle = `rgba(248, 250, 252, ${windAlpha * 0.28})`;
  ctx.lineWidth = 1;
  const streakX = width - ((roadOffsetPx * 1.6) % (width + 120));
  ctx.beginPath();
  ctx.moveTo(streakX, roadY - 46);
  ctx.lineTo(streakX + 36 + speedKmh * 0.16, roadY - 46);
  ctx.stroke();
}

function drawSportWheel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  angle: number,
  speedKmh: number,
  caliperColor = '#EF4444',
  spokes = 5,
  isHeavyLug = false
) {
  // Deep tire rubber
  const tireGrad = ctx.createRadialGradient(x, y, radius * 0.52, x, y, radius);
  tireGrad.addColorStop(0, '#181E29');
  tireGrad.addColorStop(0.72, '#0B0E14');
  tireGrad.addColorStop(1, '#1E2533');
  ctx.fillStyle = tireGrad;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = isHeavyLug ? '#475569' : '#263042';
  ctx.lineWidth = isHeavyLug ? 2.2 : 1.1;
  ctx.stroke();

  // Heavy knobby tread lugs for Monster Truck / Tractor / Pickup
  if (isHeavyLug) {
    const lugs = 14;
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 2.2;
    for (let i = 0; i < lugs; i++) {
      const a = angle + (i * Math.PI * 2) / lugs;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * (radius - 2.6), y + Math.sin(a) * (radius - 2.6));
      ctx.lineTo(x + Math.cos(a) * (radius + 1.4), y + Math.sin(a) * (radius + 1.4));
      ctx.stroke();
    }
  }

  // Dark alloy rim inner barrel
  const rimR = radius * (isHeavyLug ? 0.48 : 0.67);
  ctx.fillStyle = '#0D1119';
  ctx.beginPath();
  ctx.arc(x, y, rimR, 0, Math.PI * 2);
  ctx.fill();

  // Metallic vented brake rotor + stationary painted brake caliper behind spokes (cars & pickups)
  if (!isHeavyLug && radius >= 11) {
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.arc(x, y, rimR * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 0.7;
    ctx.stroke();

    // Stationary brake caliper (rear-upper quadrant)
    ctx.strokeStyle = caliperColor;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(x, y, rimR * 0.68, -Math.PI * 0.92, -Math.PI * 0.56);
    ctx.stroke();
    ctx.lineCap = 'butt';
  }

  // Rotating machined split-spokes (subtle blur ring at high speed)
  const blurAlpha = Math.min(0.45, Math.max(0, (speedKmh - 75) / 170) * 0.45);
  if (blurAlpha > 0.02) {
    ctx.strokeStyle = `rgba(226, 232, 240, ${blurAlpha})`;
    ctx.lineWidth = rimR * 0.42;
    ctx.beginPath();
    ctx.arc(x, y, rimR * 0.58, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.strokeStyle = isHeavyLug ? '#CBD5E1' : '#E2E8F0';
  ctx.lineWidth = isHeavyLug ? 1.6 : 1.35;
  for (let i = 0; i < spokes; i++) {
    const a = angle + (i * Math.PI * 2) / spokes;
    if (!isHeavyLug && radius >= 11) {
      // Sculpted Y-spoke / twin-spoke look
      const a1 = a - 0.14;
      const a2 = a + 0.14;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * 2.2, y + Math.sin(a) * 2.2);
      ctx.lineTo(x + Math.cos(a1) * (rimR - 0.8), y + Math.sin(a1) * (rimR - 0.8));
      ctx.moveTo(x + Math.cos(a) * 2.2, y + Math.sin(a) * 2.2);
      ctx.lineTo(x + Math.cos(a2) * (rimR - 0.8), y + Math.sin(a2) * (rimR - 0.8));
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * (rimR - 1), y + Math.sin(a) * (rimR - 1));
      ctx.stroke();
    }
  }

  // Machined outer lip ring
  ctx.strokeStyle = isHeavyLug ? '#94A3B8' : '#CBD5E1';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(x, y, rimR, 0, Math.PI * 2);
  ctx.stroke();

  // Center lock / hubcap
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(x, y, Math.max(2.1, radius * 0.17), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#F59E0B';
  ctx.beginPath();
  ctx.arc(x, y, Math.max(1.2, radius * 0.09), 0, Math.PI * 2);
  ctx.fill();
}

function drawHeadlightBeam(ctx: CanvasRenderingContext2D, x: number, y: number, running: boolean, length = 105) {
  if (!running) return;
  const grad = ctx.createLinearGradient(x, y, x + length, y + 6);
  grad.addColorStop(0, 'rgba(254, 249, 195, 0.42)');
  grad.addColorStop(0.35, 'rgba(253, 224, 71, 0.16)');
  grad.addColorStop(1, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(x, y - 2.5);
  ctx.lineTo(x + length, y - 12);
  ctx.lineTo(x + length, y + 17);
  ctx.lineTo(x, y + 3.5);
  ctx.closePath();
  ctx.fill();

  // Soft tarmac light pool ahead of front bumper
  const poolGrad = ctx.createRadialGradient(x + length * 0.45, 0, 2, x + length * 0.45, 0, length * 0.48);
  poolGrad.addColorStop(0, 'rgba(253, 224, 71, 0.16)');
  poolGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');
  ctx.fillStyle = poolGrad;
  ctx.beginPath();
  ctx.ellipse(x + length * 0.45, 0, length * 0.48, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawRecessedWheelWells(ctx: CanvasRenderingContext2D, rearX: number, frontX: number, wheelR: number) {
  ctx.fillStyle = '#06080D';
  for (const wx of [rearX, frontX]) {
    ctx.beginPath();
    ctx.arc(wx, -wheelR, wheelR + 3.1, Math.PI * 0.92, Math.PI * 2.08);
    ctx.closePath();
    ctx.fill();
  }
}

function drawGlassWithSheen(
  ctx: CanvasRenderingContext2D,
  buildPath: () => void,
  minX: number,
  maxX: number,
  topY: number,
  botY: number
) {
  ctx.save();
  buildPath();
  const glassGrad = ctx.createLinearGradient(0, topY, 0, botY);
  glassGrad.addColorStop(0, '#273549');
  glassGrad.addColorStop(0.45, '#111827');
  glassGrad.addColorStop(1, '#070A12');
  ctx.fillStyle = glassGrad;
  ctx.fill();

  ctx.clip();
  // Diagonal studio reflection across cabin windows
  const sheen = ctx.createLinearGradient(minX + 10, topY, maxX - 4, botY);
  sheen.addColorStop(0, 'rgba(226, 232, 240, 0)');
  sheen.addColorStop(0.35, 'rgba(226, 232, 240, 0.16)');
  sheen.addColorStop(0.5, 'rgba(226, 232, 240, 0.04)');
  sheen.addColorStop(0.75, 'rgba(148, 163, 184, 0.12)');
  sheen.addColorStop(1, 'rgba(226, 232, 240, 0)');
  ctx.fillStyle = sheen;
  ctx.beginPath();
  ctx.moveTo(minX + 6, topY - 2);
  ctx.lineTo(minX + 26, topY - 2);
  ctx.lineTo(minX + 10, botY + 2);
  ctx.lineTo(minX - 6, botY + 2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  buildPath();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = 0.9;
  ctx.stroke();
}

function drawVehicleProfile(
  ctx: CanvasRenderingContext2D,
  silhouette: VehicleSilhouette,
  cfg: EngineConfig,
  tel: DynoTelemetry,
  wheelAngle: number,
  chainOffset: number,
  speedKmh: number,
  brakeActive = false
) {
  // Soft multi-layer ground contact shadow
  const shadowRx = silhouette === 'moto' || silhouette === 'chainsaw' || silhouette === 'generator' ? 38 : 70;
  const shadowGrad = ctx.createRadialGradient(0, 1, 6, 0, 1, shadowRx);
  shadowGrad.addColorStop(0, 'rgba(0, 0, 0, 0.82)');
  shadowGrad.addColorStop(0.7, 'rgba(0, 0, 0, 0.45)');
  shadowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = shadowGrad;
  ctx.beginPath();
  ctx.ellipse(0, 1, shadowRx, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  const isBraking = brakeActive || (tel.running && tel.throttle < 0.05 && speedKmh > 12);

  if (silhouette === 'monster') {
    // MONSTER TRUCK: Giant beadlock mud tires + 4-link tubular suspension + coiled shocks + sculpted metallic cab + blower/stack
    const wheelR = 21;
    const frontX = 37;
    const rearX = -37;

    // 4-link chassis & axles
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(rearX, -wheelR);
    ctx.lineTo(frontX, -wheelR);
    ctx.moveTo(rearX, -wheelR);
    ctx.lineTo(rearX + 14, -37);
    ctx.moveTo(frontX, -wheelR);
    ctx.lineTo(frontX - 14, -37);
    ctx.moveTo(rearX + 12, -37);
    ctx.lineTo(frontX - 12, -37);
    ctx.stroke();

    // Amber coiled coilover shocks
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 1.9;
    for (const sx of [rearX + 5, frontX - 5]) {
      ctx.beginPath();
      ctx.moveTo(sx, -wheelR - 2);
      ctx.lineTo(sx - 2, -wheelR - 6);
      ctx.lineTo(sx + 2, -wheelR - 9);
      ctx.lineTo(sx - 2, -wheelR - 12);
      ctx.lineTo(sx + 2, -wheelR - 15);
      ctx.lineTo(sx, -38);
      ctx.stroke();
    }

    // Metallic lifted pickup body
    const bodyGrad = ctx.createLinearGradient(0, -64, 0, -34);
    bodyGrad.addColorStop(0, '#B91C1C');
    bodyGrad.addColorStop(0.45, '#7F1D1D');
    bodyGrad.addColorStop(1, '#2B0A0A');
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = '#FCA5A5';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-56, -35);
    ctx.lineTo(-56, -49);
    ctx.lineTo(-16, -49);
    ctx.quadraticCurveTo(-12, -62, -6, -63);
    ctx.lineTo(15, -63);
    ctx.quadraticCurveTo(22, -62, 28, -49);
    ctx.lineTo(54, -47);
    ctx.quadraticCurveTo(59, -46, 59, -39);
    ctx.lineTo(57, -35);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Chrome roll bar & spotlights in truck bed
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-42, -49);
    ctx.lineTo(-22, -61);
    ctx.lineTo(-16, -61);
    ctx.lineTo(-16, -49);
    ctx.stroke();

    // Tinted cab glass with sheen
    drawGlassWithSheen(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(-9, -49);
        ctx.lineTo(-5, -60);
        ctx.lineTo(13, -60);
        ctx.lineTo(22, -49);
        ctx.closePath();
      },
      -9,
      22,
      -60,
      -49
    );

    // Racing stripe accent
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(-54, -42, 110, 2.2);

    // Chrome Roots Supercharger Blower OR Tall Diesel Stack
    if (cfg.inductionType === 'supercharger') {
      const blowerGrad = ctx.createLinearGradient(32, -59, 32, -47);
      blowerGrad.addColorStop(0, '#F8FAFC');
      blowerGrad.addColorStop(1, '#64748B');
      ctx.fillStyle = blowerGrad;
      ctx.beginPath();
      ctx.roundRect(31, -57, 15, 10, 2);
      ctx.fill();
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(43, -56, 3.5, 6);
    } else {
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-18, -49);
      ctx.lineTo(-18, -70);
      ctx.lineTo(-23, -73);
      ctx.stroke();
    }

    drawHeadlightBeam(ctx, 59, -42, tel.running, 105);
    ctx.fillStyle = tel.running ? '#FEF08A' : '#64748B';
    ctx.fillRect(55, -45, 4, 4.5);
    ctx.fillStyle = isBraking ? '#FF3B3B' : '#DC2626';
    ctx.fillRect(-57, -45, 3, 5);

    drawSportWheel(ctx, rearX, -wheelR, wheelR, wheelAngle, speedKmh, '#F59E0B', 6, true);
    drawSportWheel(ctx, frontX, -wheelR, wheelR, wheelAngle, speedKmh, '#F59E0B', 6, true);
    return;
  }

  if (silhouette === 'tractor') {
    const rearR = 20;
    const frontR = 11;
    const rearX = -26;
    const frontX = 35;

    // Metallic emerald-industrial tractor hood
    const hoodGrad = ctx.createLinearGradient(0, -40, 0, -14);
    hoodGrad.addColorStop(0, '#15803D');
    hoodGrad.addColorStop(0.55, '#14532D');
    hoodGrad.addColorStop(1, '#0B2818');
    ctx.fillStyle = hoodGrad;
    ctx.strokeStyle = '#86EFAC';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-40, -26);
    ctx.lineTo(-40, -38);
    ctx.lineTo(42, -38);
    ctx.quadraticCurveTo(46, -37, 46, -24);
    ctx.lineTo(41, -15);
    ctx.lineTo(-26, -15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Side cooling grille louvers
    ctx.fillStyle = '#090D14';
    ctx.fillRect(10, -33, 28, 10);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1;
    for (let gy = -31; gy <= -25; gy += 3) {
      ctx.beginPath();
      ctx.moveTo(12, gy);
      ctx.lineTo(36, gy);
      ctx.stroke();
    }

    // Tall panoramic tractor cab
    ctx.fillStyle = '#182130';
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-38, -38);
    ctx.lineTo(-34, -63);
    ctx.lineTo(-3, -63);
    ctx.lineTo(4, -38);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    drawGlassWithSheen(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(-32, -40);
        ctx.lineTo(-29, -59);
        ctx.lineTo(-6, -59);
        ctx.lineTo(0, -40);
        ctx.closePath();
      },
      -32,
      0,
      -59,
      -40
    );

    // Vertical tractor chimney exhaust + animated rain flapper
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(16, -38);
    ctx.lineTo(16, -62);
    ctx.stroke();
    const flapAngle = -0.15 - (tel.running ? 0.25 + tel.throttle * 0.72 : 0);
    ctx.save();
    ctx.translate(16, -62);
    ctx.rotate(flapAngle);
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-3, 0);
    ctx.lineTo(5, 0);
    ctx.stroke();
    ctx.restore();

    drawHeadlightBeam(ctx, 46, -31, tel.running, 80);
    ctx.fillStyle = tel.running ? '#FEF08A' : '#64748B';
    ctx.fillRect(43, -33, 3.5, 4.5);

    drawSportWheel(ctx, rearX, -rearR, rearR, wheelAngle * 0.72, speedKmh, '#F59E0B', 6, true);
    drawSportWheel(ctx, frontX, -frontR, frontR, wheelAngle * 1.25, speedKmh, '#F59E0B', 5, true);
    return;
  }

  if (silhouette === 'bulldozer') {
    // CRAWLER BULLDOZER: Hydraulic blade + metallic Caterpillar yellow hull + armored cab + animated tracks
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(14, -14);
    ctx.lineTo(53, -11);
    ctx.stroke();
    // Upper hydraulic tilt cylinder
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(30, -34);
    ctx.lineTo(52, -29);
    ctx.stroke();

    // Curved steel front dozer blade
    const bladeGrad = ctx.createLinearGradient(50, -38, 62, 0);
    bladeGrad.addColorStop(0, '#F59E0B');
    bladeGrad.addColorStop(0.6, '#B45309');
    bladeGrad.addColorStop(1, '#78350F');
    ctx.fillStyle = bladeGrad;
    ctx.strokeStyle = '#FDE68A';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(50, -2);
    ctx.quadraticCurveTo(62, -16, 51, -38);
    ctx.lineTo(57, -38);
    ctx.quadraticCurveTo(68, -16, 58, -1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Heavy industrial yellow engine hull
    const hullGrad = ctx.createLinearGradient(0, -42, 0, -20);
    hullGrad.addColorStop(0, '#D97706');
    hullGrad.addColorStop(0.55, '#92400E');
    hullGrad.addColorStop(1, '#451A03');
    ctx.fillStyle = hullGrad;
    ctx.strokeStyle = '#FCD34D';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-46, -22);
    ctx.lineTo(-46, -42);
    ctx.lineTo(35, -42);
    ctx.lineTo(40, -22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Armored ROPS cab
    ctx.fillStyle = '#181E2B';
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-40, -42);
    ctx.lineTo(-35, -66);
    ctx.lineTo(-4, -66);
    ctx.lineTo(3, -42);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    drawGlassWithSheen(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(-34, -44);
        ctx.lineTo(-30, -61);
        ctx.lineTo(-7, -61);
        ctx.lineTo(-1, -44);
        ctx.closePath();
      },
      -34,
      -1,
      -61,
      -44
    );

    // Tall vertical exhaust stack
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(16, -42);
    ctx.lineTo(16, -67);
    ctx.lineTo(11, -69);
    ctx.stroke();

    drawHeadlightBeam(ctx, 38, -35, tel.running, 85);

    // Caterpillar track assembly
    ctx.fillStyle = '#090C12';
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(-44, -23, 82, 22, 11);
    ctx.fill();
    ctx.stroke();

    const linkStep = 9;
    const linkShift = ((wheelAngle * 15) % linkStep + linkStep) % linkStep;
    ctx.fillStyle = '#CBD5E1';
    for (let lx = -35 + linkShift; lx <= 30; lx += linkStep) {
      ctx.fillRect(lx, -24.5, 3.2, 2.2);
      ctx.fillRect(-lx - 5, -2.2, 3.2, 2.2);
    }

    for (const rx of [-31, -13, 5, 25]) {
      drawSportWheel(ctx, rx, -12, rx === -31 || rx === 25 ? 8 : 5.5, wheelAngle * 1.4, speedKmh, '#F59E0B', 4, false);
    }
    return;
  }

  if (silhouette === 'moto') {
    const wheelR = cfg.displacementL < 0.1 ? 11.5 : 13.5;
    const rearX = -28;
    const frontX = 30;

    drawSportWheel(ctx, rearX, -wheelR, wheelR, wheelAngle * 1.3, speedKmh, '#F59E0B', 6, false);
    drawSportWheel(ctx, frontX, -wheelR, wheelR, wheelAngle * 1.3, speedKmh, '#F59E0B', 6, false);

    // Swingarm + engine case + gold anodized USD front forks
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(rearX, -wheelR);
    ctx.lineTo(-4, -19);
    ctx.lineTo(14, -37);
    ctx.stroke();
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(15, -39);
    ctx.lineTo(frontX, -wheelR);
    ctx.stroke();

    // Sculpted sport/MX tank, seat & fairing
    const bodyGrad = ctx.createLinearGradient(0, -42, 0, -20);
    bodyGrad.addColorStop(0, '#EA580C');
    bodyGrad.addColorStop(1, '#7C2D12');
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = '#FDBA74';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-34, -31);
    ctx.quadraticCurveTo(-18, -28, -4, -30);
    ctx.quadraticCurveTo(6, -42, 22, -37);
    ctx.lineTo(13, -24);
    ctx.lineTo(-14, -22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 2T expansion pipe
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(6, -17);
    ctx.quadraticCurveTo(-8, -11, -31, -19);
    ctx.stroke();

    drawHeadlightBeam(ctx, 23, -36, tel.running, 85);
    return;
  }

  if (silhouette === 'chainsaw') {
    const barGrad = ctx.createLinearGradient(6, -26, 68, -12);
    barGrad.addColorStop(0, '#64748B');
    barGrad.addColorStop(1, '#334155');
    ctx.fillStyle = barGrad;
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(6, -26, 62, 13, 6.5);
    ctx.fill();
    ctx.stroke();

    const step = 8;
    const shift = chainOffset % step;
    ctx.fillStyle = '#F59E0B';
    for (let x = 10 + shift; x < 64; x += step) {
      ctx.fillRect(x, -28.5, 3.2, 2.5);
    }
    for (let x = 62 - shift; x > 10; x -= step) {
      ctx.fillRect(x, -13, 3.2, 2.5);
    }

    const sawGrad = ctx.createLinearGradient(0, -38, 0, -6);
    sawGrad.addColorStop(0, '#EA580C');
    sawGrad.addColorStop(1, '#9A3412');
    ctx.fillStyle = sawGrad;
    ctx.strokeStyle = '#FDBA74';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(-36, -37, 46, 30, 6);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-25, -37);
    ctx.lineTo(-19, -48);
    ctx.lineTo(3, -48);
    ctx.lineTo(7, -37);
    ctx.moveTo(-36, -32);
    ctx.lineTo(-53, -30);
    ctx.lineTo(-53, -10);
    ctx.lineTo(-36, -10);
    ctx.stroke();

    ctx.fillStyle = '#0F172A';
    for (let vx = -28; vx <= -6; vx += 6) {
      ctx.fillRect(vx, -30, 3, 15);
    }
    return;
  }

  if (silhouette === 'generator') {
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 2.6;
    ctx.strokeRect(-40, -48, 80, 44);

    const tankGrad = ctx.createLinearGradient(0, -47, 0, -35);
    tankGrad.addColorStop(0, '#D97706');
    tankGrad.addColorStop(1, '#92400E');
    ctx.fillStyle = tankGrad;
    ctx.strokeStyle = '#FCD34D';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(-32, -47, 64, 12, 3);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1E293B';
    ctx.strokeStyle = '#64748B';
    ctx.fillRect(-28, -31, 56, 24);
    ctx.strokeRect(-28, -31, 56, 24);

    drawSportWheel(ctx, -11, -19, 10, chainOffset * 0.08, 0, '#F59E0B', 6, false);

    ctx.fillStyle = '#0B111C';
    ctx.fillRect(10, -29, 15, 20);
    ctx.fillStyle = tel.running ? '#10B981' : '#475569';
    ctx.beginPath();
    ctx.arc(17.5, -23, 2.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#090B0F';
    ctx.fillRect(-37, -4, 9, 4);
    ctx.fillRect(28, -4, 9, 4);
    return;
  }

  const palette = getCarPalette(cfg, silhouette);

  if (silhouette === 'pickup') {
    // SCULPTED HEAVY DIESEL PICKUP TRUCK
    const wheelR = 14.5;
    const rearX = -38;
    const frontX = 40;

    drawHeadlightBeam(ctx, 64, -27, tel.running, 105);

    const bodyGrad = ctx.createLinearGradient(0, -54, 0, -12);
    bodyGrad.addColorStop(0, palette.top);
    bodyGrad.addColorStop(0.5, palette.mid);
    bodyGrad.addColorStop(1, palette.bottom);

    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = palette.rim;
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(-63, -15);
    ctx.lineTo(-64, -34);
    ctx.quadraticCurveTo(-64, -36, -61, -36);
    ctx.lineTo(-17, -36);
    ctx.quadraticCurveTo(-13, -52, -7, -53);
    ctx.lineTo(20, -53);
    ctx.quadraticCurveTo(28, -51, 35, -36);
    ctx.lineTo(61, -34);
    ctx.quadraticCurveTo(66, -33, 66, -24);
    ctx.lineTo(65, -14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Recessed fender wheel wells
    drawRecessedWheelWells(ctx, rearX, frontX, wheelR);

    // Side step bar + amber character line
    ctx.fillStyle = '#94A3B8';
    ctx.fillRect(-20, -13, 44, 2.2);
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-58, -28);
    ctx.lineTo(58, -28);
    ctx.stroke();

    // Tinted crew-cab glass with B-pillar
    drawGlassWithSheen(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(-13, -36);
        ctx.lineTo(-7, -49);
        ctx.lineTo(18, -49);
        ctx.lineTo(29, -36);
        ctx.closePath();
      },
      -13,
      29,
      -49,
      -36
    );
    ctx.strokeStyle = palette.bottom;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(4, -49);
    ctx.lineTo(4, -36);
    ctx.stroke();

    // Headlight & LED taillight
    ctx.fillStyle = tel.running ? '#FEF08A' : '#64748B';
    ctx.fillRect(61, -30, 4.5, 5);
    ctx.fillStyle = isBraking ? '#FF3B3B' : '#DC2626';
    ctx.fillRect(-64, -32, 3.2, 7);

    drawSportWheel(ctx, rearX, -wheelR, wheelR, wheelAngle, speedKmh, palette.caliper, 6, true);
    drawSportWheel(ctx, frontX, -wheelR, wheelR, wheelAngle, speedKmh, palette.caliper, 6, true);
    return;
  }

  // =========================================================================
  // SCULPTED STUDIO AUTOMOTIVE PROFILES (Muscle / Exotic Supercar / Sport Coupe)
  // =========================================================================
  const wheelR = 13.5;
  const rearX = -39;
  const frontX = 41;

  // Volumetric headlight cone projected onto tarmac ahead
  drawHeadlightBeam(ctx, 67, silhouette === 'supercar' ? -19 : -23, tel.running, 112);

  const bodyGrad = ctx.createLinearGradient(0, -47, 0, -10);
  bodyGrad.addColorStop(0, palette.top);
  bodyGrad.addColorStop(0.46, palette.mid);
  bodyGrad.addColorStop(0.84, palette.bottom);
  bodyGrad.addColorStop(1, '#080B10');

  // Chrome dual exhaust tip peeking at the rear diffuser
  ctx.fillStyle = '#CBD5E1';
  ctx.fillRect(-68, -13.5, 6, 3);

  if (silhouette === 'supercar') {
    // EXOTIC MID-ENGINE SUPERCAR (sleek low teardrop canopy, side intake scoop, swan-neck GT wing, front splitter)
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(-64, -10); // rear diffuser bottom
    ctx.lineTo(-65, -24); // rear fascia
    ctx.quadraticCurveTo(-60, -28, -42, -30); // engine decklid
    ctx.bezierCurveTo(-28, -41, -14, -44, 6, -43); // sleek teardrop roof arch
    ctx.bezierCurveTo(22, -41, 34, -31, 46, -27); // steep raked windshield to hood
    ctx.bezierCurveTo(58, -25, 68, -21, 70, -14); // sharp aerodynamic nose
    ctx.quadraticCurveTo(70, -10, 64, -9.5); // front carbon splitter lip
    ctx.lineTo(-64, -10);
    ctx.closePath();
    ctx.fill();

    // Metallic rim highlight along upper silhouette
    ctx.strokeStyle = palette.rim;
    ctx.lineWidth = 1.15;
    ctx.stroke();

    // Front carbon splitter + side skirt + rear diffuser
    ctx.fillStyle = '#090C12';
    ctx.fillRect(-64, -11.5, 134, 2.6);

    // Sculpted side engine air intake scoop behind door
    ctx.fillStyle = '#090D16';
    ctx.beginPath();
    ctx.moveTo(-26, -15);
    ctx.lineTo(-20, -26);
    ctx.lineTo(-10, -25);
    ctx.lineTo(-15, -15);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 0.9;
    ctx.stroke();

    // Swan-neck carbon GT rear wing
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-54, -27);
    ctx.lineTo(-58, -38);
    ctx.stroke();
    ctx.fillStyle = palette.accent;
    ctx.beginPath();
    ctx.moveTo(-65, -39);
    ctx.lineTo(-47, -37);
    ctx.lineTo(-48, -35);
    ctx.lineTo(-66, -37);
    ctx.closePath();
    ctx.fill();

    // Teardrop canopy glass with studio reflection
    drawGlassWithSheen(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(-26, -29);
        ctx.bezierCurveTo(-16, -40, 2, -41, 12, -39);
        ctx.bezierCurveTo(20, -37, 29, -31, 35, -26.5);
        ctx.lineTo(-26, -29);
        ctx.closePath();
      },
      -26,
      35,
      -41,
      -26.5
    );

    // Side mirror
    ctx.fillStyle = palette.top;
    ctx.beginPath();
    ctx.ellipse(22, -29, 3.8, 1.9, -0.15, 0, Math.PI * 2);
    ctx.fill();

    // Specular body highlight ribbon
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-58, -25);
    ctx.quadraticCurveTo(0, -25, 62, -19);
    ctx.stroke();

    // Aggressive LED headlight blade & thin ruby taillight
    ctx.fillStyle = tel.running ? '#FEF9C3' : '#94A3B8';
    ctx.beginPath();
    ctx.moveTo(57, -21);
    ctx.lineTo(67, -18);
    ctx.lineTo(65, -16);
    ctx.lineTo(56, -19);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = isBraking ? '#FF3B3B' : '#EF4444';
    ctx.fillRect(-65, -23.5, 4, 3);
  } else if (silhouette === 'muscle') {
    // SCULPTED WIDEBODY FASTBACK MUSCLE COUPE (curved fastback roof, rear haunch, power-dome hood scoop, ducktail)
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(-64, -10.5);
    ctx.lineTo(-65, -26);
    ctx.lineTo(-68, -29); // rear ducktail lip spoiler
    ctx.lineTo(-56, -30);
    ctx.bezierCurveTo(-40, -32, -24, -44, -8, -45); // sweeping fastback roofline
    ctx.lineTo(14, -45);
    ctx.bezierCurveTo(22, -44, 28, -34, 34, -31); // windshield base
    ctx.lineTo(44, -33.5); // raised power-dome hood scoop
    ctx.lineTo(54, -32);
    ctx.quadraticCurveTo(64, -30, 68, -25); // aggressive forward-raked muscle nose
    ctx.lineTo(66, -11);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = palette.rim;
    ctx.lineWidth = 1.15;
    ctx.stroke();

    // Lower black splitter, rocker skirt & diffuser
    ctx.fillStyle = '#090C12';
    ctx.fillRect(-64, -12, 131, 2.6);

    // Signature sculpted amber side hockey-stripe & character crease
    const stripeGrad = ctx.createLinearGradient(-56, 0, 56, 0);
    stripeGrad.addColorStop(0, 'rgba(245, 158, 11, 0.85)');
    stripeGrad.addColorStop(0.7, 'rgba(245, 158, 11, 0.55)');
    stripeGrad.addColorStop(1, 'rgba(245, 158, 11, 0.15)');
    ctx.strokeStyle = stripeGrad;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-58, -24);
    ctx.quadraticCurveTo(-18, -25.5, 56, -23);
    ctx.stroke();

    // Fastback greenhouse glass + B-pillar + C-pillar louvers
    drawGlassWithSheen(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(-33, -31);
        ctx.bezierCurveTo(-22, -39, -12, -42, -5, -42);
        ctx.lineTo(13, -42);
        ctx.lineTo(27, -31);
        ctx.closePath();
      },
      -33,
      27,
      -42,
      -31
    );

    // B-pillar & door seam + chrome door handle
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-6, -42);
    ctx.lineTo(-8, -31);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.75)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-14, -31);
    ctx.lineTo(-14, -14);
    ctx.moveTo(22, -31);
    ctx.lineTo(22, -14);
    ctx.stroke();
    ctx.fillStyle = '#CBD5E1';
    ctx.fillRect(-9, -27.5, 5.5, 1.6);

    // Side mirror
    ctx.fillStyle = palette.top;
    ctx.beginPath();
    ctx.ellipse(21, -32.5, 3.8, 2, -0.1, 0, Math.PI * 2);
    ctx.fill();

    // Specular roof & hood rim sheen
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-8, -44);
    ctx.lineTo(14, -44);
    ctx.moveTo(35, -30.5);
    ctx.lineTo(56, -29.5);
    ctx.stroke();

    // Recessed twin halo headlight & full-width muscle taillight
    ctx.fillStyle = tel.running ? '#FEF08A' : '#94A3B8';
    ctx.fillRect(62, -25.5, 4.5, 4);
    ctx.fillStyle = isBraking ? '#FF3B3B' : '#EF4444';
    ctx.fillRect(-65, -26.5, 3.8, 5.5);
  } else {
    // SCULPTED JDM / RALLY SPORT COUPE (rounded aerodynamic greenhouse, flared arches, GT wing, front intercooler)
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(-63, -10.5);
    ctx.lineTo(-64, -27);
    ctx.quadraticCurveTo(-56, -30, -40, -31);
    ctx.bezierCurveTo(-28, -42, -18, -45, -4, -45);
    ctx.lineTo(14, -44.5);
    ctx.bezierCurveTo(23, -43, 29, -34, 36, -30.5);
    ctx.bezierCurveTo(50, -29, 63, -26, 67, -21);
    ctx.quadraticCurveTo(68, -14, 65, -10.5);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = palette.rim;
    ctx.lineWidth = 1.15;
    ctx.stroke();

    // Carbon lip + side skirt
    ctx.fillStyle = '#090C12';
    ctx.fillRect(-62, -12, 128, 2.5);

    // Sculpted GT / Rally wing
    ctx.strokeStyle = palette.rim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-55, -29);
    ctx.lineTo(-59, -39);
    ctx.lineTo(-47, -39);
    ctx.stroke();
    ctx.fillStyle = palette.accent;
    ctx.fillRect(-61, -40.5, 16, 2.2);

    // Tinted coupe cabin glass
    drawGlassWithSheen(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(-30, -31);
        ctx.bezierCurveTo(-22, -40, -14, -42, -3, -42);
        ctx.lineTo(13, -42);
        ctx.lineTo(28, -30.5);
        ctx.closePath();
      },
      -30,
      28,
      -42,
      -30.5
    );

    // B-pillar + door seam + mirror
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-4, -42);
    ctx.lineTo(-5, -31);
    ctx.stroke();
    ctx.fillStyle = '#CBD5E1';
    ctx.fillRect(-9, -27, 5, 1.5);
    ctx.fillStyle = palette.top;
    ctx.beginPath();
    ctx.ellipse(22, -32, 3.6, 1.9, -0.1, 0, Math.PI * 2);
    ctx.fill();

    // Crisp side character line
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-56, -24);
    ctx.quadraticCurveTo(0, -25, 58, -22);
    ctx.stroke();

    // Swept-back projector headlight & taillight
    ctx.fillStyle = tel.running ? '#FEF08A' : '#94A3B8';
    ctx.beginPath();
    ctx.moveTo(57, -24);
    ctx.lineTo(66, -22);
    ctx.lineTo(65, -19);
    ctx.lineTo(56, -21.5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = isBraking ? '#FF3B3B' : '#EF4444';
    ctx.fillRect(-64, -26, 4, 4.5);
  }

  // Brake light ambient bloom when braking
  if (isBraking) {
    const brkGrad = ctx.createRadialGradient(-65, -23, 1, -65, -23, 14);
    brkGrad.addColorStop(0, 'rgba(239, 68, 68, 0.65)');
    brkGrad.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = brkGrad;
    ctx.beginPath();
    ctx.arc(-65, -23, 14, 0, Math.PI * 2);
    ctx.fill();
  }

  // Recessed fender wheel arches & machined alloy wheels with vented brake rotors + calipers
  drawRecessedWheelWells(ctx, rearX, frontX, wheelR);
  drawSportWheel(ctx, rearX, -wheelR, wheelR, wheelAngle, speedKmh, palette.caliper, 5, false);
  drawSportWheel(ctx, frontX, -wheelR, wheelR, wheelAngle, speedKmh, palette.caliper, 5, false);
}
