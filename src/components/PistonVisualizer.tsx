import React, { useEffect, useRef } from 'react';
import { getMisfiringScheduleIndices } from '../engine/defects';
import { getCycleDegrees, getFiringSchedule } from '../engine/dspCore.js';
import { DynoTelemetry, EngineConfig } from '../engine/types';
import { formatDisplacementLocalized } from '../i18n';
import { useI18n } from '../i18n/I18nContext';

interface PistonVisualizerProps {
  config: EngineConfig;
  telemetryRef: React.MutableRefObject<DynoTelemetry>;
}

export const PistonVisualizer: React.FC<PistonVisualizerProps> = ({ config, telemetryRef }) => {
  const { t } = useI18n();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const configRef = useRef(config);
  const tRef = useRef(t);
  configRef.current = config;
  tRef.current = t;

  useEffect(() => {
    let rafId = 0;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const render = () => {
      const cfg = configRef.current;
      const tel = telemetryRef.current;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(240, Math.floor(rect.width));
      const height = Math.max(180, Math.floor(rect.height));

      if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      // Matte obsidian canvas background with fine coordinate grid
      ctx.fillStyle = '#0D1017';
      ctx.fillRect(0, 0, width, height);

      ctx.strokeStyle = '#171C28';
      ctx.lineWidth = 1;
      for (let gx = 24; gx < width; gx += 24) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, height);
        ctx.stroke();
      }
      for (let gy = 24; gy < height; gy += 24) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(width, gy);
        ctx.stroke();
      }

      const schedule = getFiringSchedule(cfg.cylinders, cfg.layout, cfg.soundSignature);
      const cycleDeg = getCycleDegrees(cfg.layout);
      const crankDeg = tel.crankAngleDeg % cycleDeg;
      const misfireIdx = new Set(getMisfiringScheduleIndices(schedule.length, cfg.misfireSeverity ?? 0));
      const deadCyls = new Set<number>();
      misfireIdx.forEach((idx) => {
        if (schedule[idx]) deadCyls.add(schedule[idx].cylinder);
      });

      const loc = tRef.current;
      if (cfg.layout === 'rotary') {
        drawRotaryWankel(ctx, width, height, cfg.cylinders, crankDeg, tel, loc.pistons.rotor);
      } else if (cfg.layout === 'boxer_uel' || cfg.layout === 'boxer_el') {
        drawBoxerEngine(ctx, width, height, schedule, cycleDeg, crankDeg, tel, deadCyls);
      } else if (cfg.layout === 'v_crossplane' || cfg.layout === 'v_flatplane' || cfg.layout === 'v60') {
        drawVEngine(
          ctx,
          width,
          height,
          schedule,
          cycleDeg,
          crankDeg,
          cfg.layout === 'v60' ? 30 : 45,
          tel,
          deadCyls,
          loc.pistons.bankL,
          loc.pistons.bankR
        );
      } else {
        drawInlineEngine(ctx, width, height, schedule, cycleDeg, crankDeg, tel, deadCyls);
      }

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [telemetryRef]);

  const schedule = getFiringSchedule(config.cylinders, config.layout, config.soundSignature);
  const firingOrderText = schedule.map((e) => e.cylinder).join('-');
  const cycleDeg = getCycleDegrees(config.layout);

  return (
    <section
      aria-label={t.pistons.sectionAria}
      className="bg-[#11141B] border border-[#232836] rounded-lg p-4 flex flex-col justify-between"
    >
      <div className="flex items-center justify-between gap-3 mb-2">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-200">{t.pistons.title}</h2>
          <p className="text-xs text-slate-400 truncate">
            {t.enums.layout[config.layout]} · {config.cylinders}{' '}
            {config.layout === 'rotary' ? t.units.rotShort : t.units.cylShort} · {formatDisplacementLocalized(config.displacementL, t)}
          </p>
        </div>
        <div className="text-right shrink-0">
          <div className="text-[11px] text-slate-500">{t.pistons.firingOrder}</div>
          <div className="font-mono-num text-xs font-semibold text-amber-400">{firingOrderText}</div>
        </div>
      </div>

      <div className="relative flex-1 min-h-[186px] rounded border border-[#1E2432] overflow-hidden">
        <canvas
          ref={canvasRef}
          data-testid="piston-canvas"
          className="w-full h-full block"
          aria-label={t.pistons.canvasAria}
        />
      </div>

      <div className="flex items-center justify-between text-xs text-slate-400 pt-2.5 mt-2.5 border-t border-[#232836] font-mono-num">
        <span>{t.pistons.cycle}: {cycleDeg}°</span>
        <span>{t.pistons.injection}: {config.isDiesel ? t.pistons.dieselComp : t.pistons.spark}</span>
        <span className={(telemetryRef.current.exhaustTempC || 120) > 760 ? 'text-red-400 font-semibold' : ''}>
          {t.pistons.exhaustTemp}: {Math.round(telemetryRef.current.exhaustTempC || 120)}°C
        </span>
      </div>
    </section>
  );
};

function combustionFlashIntensity(crankDeg: number, fireAngle: number, cycleDeg: number, tel: DynoTelemetry): number {
  if (!tel.running || tel.limiterActive) return 0;
  let diff = crankDeg - fireAngle;
  if (diff < 0) diff += cycleDeg;
  if (diff >= 0 && diff < 120) {
    const decay = Math.exp(-diff / 34);
    return Math.min(1, decay * (0.45 + tel.load * 0.55));
  }
  return 0;
}

function drawInlineEngine(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  schedule: { cylinder: number; angleDeg: number; bank: number }[],
  cycleDeg: number,
  crankDeg: number,
  tel: DynoTelemetry,
  deadCyls: Set<number>
) {
  const n = schedule.length;
  const padX = Math.max(20, w * 0.08);
  const availW = w - padX * 2;
  const spacing = availW / Math.max(1, n);
  const cylW = Math.min(44, spacing * 0.72);
  const cylTop = 26;
  const cylH = h * 0.48;
  const crankY = h - 38;
  const strokeR = Math.min(24, h * 0.12);

  // Crankshaft axis line
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(padX * 0.6, crankY);
  ctx.lineTo(w - padX * 0.6, crankY);
  ctx.stroke();

  // Order visually left-to-right by cylinder number 1..N
  const sorted = [...schedule].sort((a, b) => a.cylinder - b.cylinder);

  sorted.forEach((ev, idx) => {
    const cx = padX + spacing * (idx + 0.5);
    const phaseRad = ((crankDeg - ev.angleDeg) * Math.PI) / 180;
    const pistonOffset = Math.cos(phaseRad) * strokeR; // +strokeR at TDC (top)
    const pinX = cx + Math.sin(phaseRad) * strokeR * 0.65;
    const pinY = crankY - Math.cos(phaseRad) * strokeR;

    const pistonY = cylTop + cylH * 0.52 - pistonOffset;
    const isDead = deadCyls.has(ev.cylinder);
    const flash = isDead ? 0 : combustionFlashIntensity(crankDeg, ev.angleDeg, cycleDeg, tel);

    // Cylinder liner
    ctx.fillStyle = isDead ? '#241218' : '#131823';
    ctx.strokeStyle = isDead ? '#EF4444' : '#2A3347';
    ctx.lineWidth = 1.5;
    ctx.fillRect(cx - cylW / 2, cylTop, cylW, cylH);
    ctx.strokeRect(cx - cylW / 2, cylTop, cylW, cylH);

    // Combustion chamber flame flash
    if (flash > 0.04) {
      const chamberH = Math.max(6, pistonY - cylTop);
      const grad = ctx.createLinearGradient(cx, cylTop, cx, cylTop + chamberH);
      grad.addColorStop(0, `rgba(251, 191, 36, ${(flash * 0.95).toFixed(2)})`);
      grad.addColorStop(0.55, `rgba(239, 68, 68, ${(flash * 0.75).toFixed(2)})`);
      grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(cx - cylW / 2 + 1, cylTop + 1, cylW - 2, chamberH);
    }

    // Connecting rod
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = Math.max(2.5, cylW * 0.12);
    ctx.beginPath();
    ctx.moveTo(cx, pistonY + 11);
    ctx.lineTo(pinX, pinY);
    ctx.stroke();

    // Crank journal pin
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.arc(pinX, pinY, 4, 0, Math.PI * 2);
    ctx.fill();

    // Piston head
    const pH = 18;
    ctx.fillStyle = flash > 0.25 ? '#FDE68A' : '#CBD5E1';
    ctx.fillRect(cx - cylW / 2 + 3, pistonY, cylW - 6, pH);
    ctx.fillStyle = '#475569';
    ctx.fillRect(cx - cylW / 2 + 3, pistonY + 4, cylW - 6, 2);
    ctx.fillRect(cx - cylW / 2 + 3, pistonY + 9, cylW - 6, 2);

    // Cylinder index
    ctx.fillStyle = flash > 0.2 ? '#F59E0B' : '#64748B';
    ctx.font = '600 10px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(ev.cylinder), cx, cylTop - 7);
  });
}

function drawVEngine(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  schedule: { cylinder: number; angleDeg: number; bank: number }[],
  cycleDeg: number,
  crankDeg: number,
  halfBankDeg: number,
  tel: DynoTelemetry,
  deadCyls: Set<number>,
  bankLLabel: string,
  bankRLabel: string
) {
  const sorted = [...schedule].sort((a, b) => a.cylinder - b.cylinder);
  const bank0 = sorted.filter((e) => e.bank === 0);
  const bank1 = sorted.filter((e) => e.bank === 1);
  const pairs = Math.max(bank0.length, bank1.length);

  // Left half: V Cross-Section Animated View; Right half: Bank Firing Matrix
  const crossCx = w * 0.34;
  const crossCy = h * 0.72;
  const strokeR = Math.min(20, h * 0.1);
  const rodLen = Math.min(54, h * 0.26);
  const radBank = (halfBankDeg * Math.PI) / 180;

  // Draw two representative opposing V cylinders on left + bank firing columns on right
  const drawBankCylinder = (ev: { cylinder: number; angleDeg: number } | undefined, sign: number) => {
    if (!ev) return;
    const angle = -Math.PI / 2 + sign * radBank;
    const ux = Math.cos(angle);
    const uy = Math.sin(angle);
    const px = -uy;
    const py = ux;

    const phaseRad = ((crankDeg - ev.angleDeg) * Math.PI) / 180;
    const crankPinX = crossCx + Math.sin(phaseRad) * strokeR;
    const crankPinY = crossCy - Math.cos(phaseRad) * strokeR;
    const pistonDist = rodLen + Math.cos(phaseRad) * strokeR;
    const flash = combustionFlashIntensity(crankDeg, ev.angleDeg, cycleDeg, tel);

    const cylLen = 78;
    const cylW = 30;
    const baseDist = rodLen - strokeR - 4;

    ctx.save();
    ctx.translate(crossCx, crossCy);
    ctx.rotate(angle + Math.PI / 2);

    // Cylinder wall
    ctx.fillStyle = '#131823';
    ctx.strokeStyle = '#2A3347';
    ctx.lineWidth = 1.5;
    ctx.fillRect(-cylW / 2, -(baseDist + cylLen), cylW, cylLen);
    ctx.strokeRect(-cylW / 2, -(baseDist + cylLen), cylW, cylLen);

    // Flame
    if (flash > 0.04) {
      const topY = -(baseDist + cylLen);
      const pTop = -(pistonDist + 14);
      const chH = Math.max(5, pTop - topY);
      ctx.fillStyle = `rgba(245, 158, 11, ${(flash * 0.85).toFixed(2)})`;
      ctx.fillRect(-cylW / 2 + 2, topY + 2, cylW - 4, chH);
    }

    // Piston
    ctx.fillStyle = flash > 0.25 ? '#FDE68A' : '#CBD5E1';
    ctx.fillRect(-cylW / 2 + 3, -(pistonDist + 14), cylW - 6, 16);
    ctx.restore();

    // Connecting rod
    const pistX = crossCx + ux * pistonDist;
    const pistY = crossCy + uy * pistonDist;
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(pistX, pistY);
    ctx.lineTo(crankPinX, crankPinY);
    ctx.stroke();

    // Unused helper vars kept clean
    void px;
    void py;
  };

  drawBankCylinder(bank0[0], -1);
  drawBankCylinder(bank1[0], 1);

  // Crankshaft hub
  ctx.fillStyle = '#1E2432';
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(crossCx, crossCy, strokeR * 0.72, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Right side: All cylinders firing status rows (Bank A & Bank B)
  const rightX = w * 0.62;
  const colW = Math.min(130, w * 0.34);
  const cellW = Math.min(26, (colW - 14) / Math.max(1, pairs));
  const startY = 38;

  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 10px JetBrains Mono, monospace';
  ctx.textAlign = 'left';
  ctx.fillText(bankLLabel, rightX, startY - 10);
  ctx.fillText(bankRLabel, rightX, startY + 62);

  const drawBankRow = (bankList: { cylinder: number; angleDeg: number }[], rowY: number) => {
    bankList.forEach((ev, idx) => {
      const bx = rightX + idx * (cellW + 6);
      const isDead = deadCyls.has(ev.cylinder);
      const flash = isDead ? 0 : combustionFlashIntensity(crankDeg, ev.angleDeg, cycleDeg, tel);
      const phaseRad = ((crankDeg - ev.angleDeg) * Math.PI) / 180;
      const strokePct = 0.5 + 0.5 * Math.cos(phaseRad);

      ctx.fillStyle = isDead ? '#241218' : '#131823';
      ctx.strokeStyle = isDead ? '#EF4444' : flash > 0.2 ? '#F59E0B' : '#2A3347';
      ctx.lineWidth = 1.5;
      ctx.fillRect(bx, rowY, cellW, 38);
      ctx.strokeRect(bx, rowY, cellW, 38);

      // Fill stroke height
      const barH = Math.max(4, strokePct * 32);
      ctx.fillStyle = isDead
        ? 'rgba(239, 68, 68, 0.32)'
        : flash > 0.15
          ? `rgba(245, 158, 11, ${0.4 + flash * 0.6})`
          : '#334155';
      ctx.fillRect(bx + 2, rowY + 36 - barH, cellW - 4, barH);

      ctx.fillStyle = isDead ? '#FCA5A5' : flash > 0.2 ? '#FEF3C7' : '#94A3B8';
      ctx.font = '600 10px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(isDead ? '×' : String(ev.cylinder), bx + cellW / 2, rowY + 23);
    });
  };

  drawBankRow(bank0, startY);
  drawBankRow(bank1, startY + 72);
}

function drawBoxerEngine(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  schedule: { cylinder: number; angleDeg: number; bank: number }[],
  cycleDeg: number,
  crankDeg: number,
  tel: DynoTelemetry,
  deadCyls: Set<number>
) {
  const cx = w / 2;
  const bank0 = schedule.filter((e) => e.bank === 0);
  const bank1 = schedule.filter((e) => e.bank === 1);
  const rows = Math.max(bank0.length, bank1.length, 1);
  const rowStep = (h - 48) / rows;
  const strokeR = Math.min(22, w * 0.06);

  // Vertical central crankshaft
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx, 18);
  ctx.lineTo(cx, h - 18);
  ctx.stroke();

  for (let r = 0; r < rows; r++) {
    const ry = 24 + rowStep * (r + 0.5);
    const cylH = Math.min(34, rowStep * 0.62);
    const cylW = Math.min(82, w * 0.28);

    const drawSide = (ev: { cylinder: number; angleDeg: number } | undefined, dir: -1 | 1) => {
      if (!ev) return;
      const phaseRad = ((crankDeg - ev.angleDeg) * Math.PI) / 180;
      const offset = Math.cos(phaseRad) * strokeR;
      const isDead = deadCyls.has(ev.cylinder);
      const flash = isDead ? 0 : combustionFlashIntensity(crankDeg, ev.angleDeg, cycleDeg, tel);

      const startX = cx + dir * 28;
      const outerX = startX + dir * cylW;
      const leftX = Math.min(startX, outerX);

      ctx.fillStyle = isDead ? '#241218' : '#131823';
      ctx.strokeStyle = isDead ? '#EF4444' : '#2A3347';
      ctx.lineWidth = 1.5;
      ctx.fillRect(leftX, ry - cylH / 2, cylW, cylH);
      ctx.strokeRect(leftX, ry - cylH / 2, cylW, cylH);

      const pistonCenterX = cx + dir * (58 + offset);

      if (flash > 0.04) {
        const chamberW = Math.max(6, Math.abs(outerX - (pistonCenterX + dir * 8)));
        const fx = dir === 1 ? pistonCenterX + 8 : outerX + 1;
        ctx.fillStyle = `rgba(245, 158, 11, ${(flash * 0.85).toFixed(2)})`;
        ctx.fillRect(fx, ry - cylH / 2 + 2, chamberW - 2, cylH - 4);
      }

      // Rod
      ctx.strokeStyle = '#64748B';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx, ry);
      ctx.lineTo(pistonCenterX, ry);
      ctx.stroke();

      // Piston
      ctx.fillStyle = flash > 0.25 ? '#FDE68A' : '#CBD5E1';
      ctx.fillRect(pistonCenterX - 7, ry - cylH / 2 + 3, 14, cylH - 6);

      ctx.fillStyle = flash > 0.2 ? '#F59E0B' : '#94A3B8';
      ctx.font = '600 10px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`#${ev.cylinder}`, outerX + dir * 16, ry + 4);
    };

    drawSide(bank0[r], -1);
    drawSide(bank1[r], 1);
  }
}

function drawRotaryWankel(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  rotors: number,
  crankDeg: number,
  tel: DynoTelemetry,
  rotorLabel: string
) {
  const count = Math.max(1, Math.min(3, rotors));
  const spacing = w / (count + 1);
  const cy = h / 2;
  const rHousing = Math.min(68, h * 0.36, spacing * 0.44);

  for (let i = 0; i < count; i++) {
    const cx = spacing * (i + 1);
    const rotorAngle = (((crankDeg + i * (360 / count)) / 3) * Math.PI) / 180;
    const flash = combustionFlashIntensity(crankDeg, i * (360 / count), 360, tel);

    // Epitrochoid housing outline
    ctx.beginPath();
    for (let a = 0; a <= 360; a += 4) {
      const rad = (a * Math.PI) / 180;
      const rx = cx + rHousing * (Math.cos(rad) + 0.14 * Math.cos(3 * rad));
      const ry = cy + rHousing * (Math.sin(rad) * 0.78 + 0.14 * Math.sin(3 * rad));
      if (a === 0) ctx.moveTo(rx, ry);
      else ctx.lineTo(rx, ry);
    }
    ctx.closePath();
    ctx.fillStyle = '#131823';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.fill();
    ctx.stroke();

    // Spark side glow (right side of housing)
    if (flash > 0.05) {
      ctx.fillStyle = `rgba(245, 158, 11, ${(flash * 0.7).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(cx + rHousing * 0.58, cy, rHousing * 0.34, 0, Math.PI * 2);
      ctx.fill();
    }

    // Reuleaux triangle rotor
    const eccX = cx + Math.cos(rotorAngle * 3) * rHousing * 0.11;
    const eccY = cy + Math.sin(rotorAngle * 3) * rHousing * 0.11;
    const rv = rHousing * 0.72;

    ctx.beginPath();
    for (let v = 0; v < 3; v++) {
      const a1 = rotorAngle + (v * 2 * Math.PI) / 3;
      const a2 = rotorAngle + ((v + 1) * 2 * Math.PI) / 3;
      const x1 = eccX + Math.cos(a1) * rv;
      const y1 = eccY + Math.sin(a1) * rv;
      const x2 = eccX + Math.cos(a2) * rv;
      const y2 = eccY + Math.sin(a2) * rv;
      const midA = (a1 + a2) / 2;
      const ctrlX = eccX + Math.cos(midA) * rv * 0.74;
      const ctrlY = eccY + Math.sin(midA) * rv * 0.74;
      if (v === 0) ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(ctrlX, ctrlY, x2, y2);
    }
    ctx.closePath();
    ctx.fillStyle = '#94A3B8';
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 1.5;
    ctx.fill();
    ctx.stroke();

    // Rotor center gear
    ctx.fillStyle = '#0A0C10';
    ctx.beginPath();
    ctx.arc(eccX, eccY, rHousing * 0.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 10px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${rotorLabel} ${i + 1}`, cx, h - 12);
  }
}
