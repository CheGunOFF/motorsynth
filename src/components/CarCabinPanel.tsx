import React, { useMemo } from 'react';
import { Flame, Gauge, Play, Power, RotateCcw, Square, Volume2, VolumeX } from 'lucide-react';
import { computeEngineHealth } from '../engine/defects';
import { DynoTelemetry, EngineConfig, RoadSimSettings, SimMode } from '../engine/types';
import { getVehicleSilhouette } from '../engine/vehicleProfile';
import { useI18n } from '../i18n/I18nContext';

interface CarCabinPanelProps {
  config: EngineConfig;
  telemetry: DynoTelemetry;
  simMode: SimMode;
  brakeActive: boolean;
  volume: number;
  onVolumeChange: (v: number) => void;
  throttleLocked: number;
  onThrottleLockedChange: (v: number) => void;
  onPedalPress: (active: boolean) => void;
  onBrakePress: (active: boolean) => void;
  manualLoad: number;
  onManualLoadChange: (v: number) => void;
  roadSettings: RoadSimSettings;
  onRoadSettingsChange: (patch: Partial<RoadSimSettings>) => void;
  onToggleIgnition: () => void;
  onSelectDriveMode: (mode: 'N' | 'D' | 'M') => void;
  onSelectGear: (gear: number) => void;
  onShiftUp: () => void;
  onShiftDown: () => void;
  onToggleAccelRun: () => void;
  onToggleLaunchControl: () => void;
  onResetRun: () => void;
  onTriggerBackfire: () => void;
  onQuickRpmTarget: (throttleVal: number) => void;
}

function polar(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function arcPath(cx: number, cy: number, r: number, startDeg: number, endDeg: number) {
  const s = polar(cx, cy, r, startDeg);
  const e = polar(cx, cy, r, endDeg);
  const large = endDeg - startDeg <= 180 ? '0' : '1';
  return `M ${s.x.toFixed(2)} ${s.y.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${e.x.toFixed(2)} ${e.y.toFixed(2)}`;
}

function getSpeedDialMax(config: EngineConfig): number {
  const sil = getVehicleSilhouette(config);
  if (sil === 'tractor' || sil === 'bulldozer') return 60;
  if (sil === 'moto') return config.displacementL < 0.12 ? 120 : 200;
  if (sil === 'pickup' || sil === 'monster') return 220;
  if (sil === 'supercar') return 360;
  if (sil === 'muscle') return 320;
  if (sil === 'chainsaw' || sil === 'generator') return 100;
  return 280;
}

export const CarCabinPanel: React.FC<CarCabinPanelProps> = ({
  config,
  telemetry,
  simMode,
  brakeActive,
  volume,
  onVolumeChange,
  throttleLocked,
  onThrottleLockedChange,
  onPedalPress,
  onBrakePress,
  manualLoad,
  onManualLoadChange,
  roadSettings,
  onRoadSettingsChange,
  onToggleIgnition,
  onSelectDriveMode,
  onSelectGear,
  onShiftUp,
  onShiftDown,
  onToggleAccelRun,
  onToggleLaunchControl,
  onResetRun,
  onTriggerBackfire,
  onQuickRpmTarget,
}) => {
  const { t } = useI18n();
  const isPowered = telemetry.running || telemetry.cranking;
  const activeDriveMode: 'N' | 'D' | 'M' =
    simMode === 'dyno_manual' ? 'N' : roadSettings.autoShift ? 'D' : 'M';

  const maxRpm = Math.max(config.redlineRpm + 1000, config.maxGaugeRpm);
  const startAngle = -215;
  const endAngle = 35;
  const totalSweep = endAngle - startAngle;
  const rpmRatio = Math.max(0, Math.min(1, telemetry.rpm / maxRpm));
  const redlineRatio = Math.max(0, Math.min(1, config.redlineRpm / maxRpm));
  const rpmNeedleAngle = startAngle + rpmRatio * totalSweep;
  const redlineStartAngle = startAngle + redlineRatio * totalSweep;
  const rpmActiveEnd = startAngle + Math.max(0.002, rpmRatio) * totalSweep;

  const majorRpmStep = maxRpm <= 4000 ? 500 : maxRpm >= 12000 ? 2000 : 1000;
  const rpmTicks = useMemo(() => {
    const arr: { rpm: number; angle: number; isMajor: boolean; isRed: boolean }[] = [];
    for (let r = 0; r <= maxRpm; r += majorRpmStep / 2) {
      arr.push({
        rpm: r,
        angle: startAngle + (r / maxRpm) * totalSweep,
        isMajor: r % majorRpmStep === 0,
        isRed: r >= config.redlineRpm,
      });
    }
    return arr;
  }, [maxRpm, majorRpmStep, config.redlineRpm]);

  const silhouette = getVehicleSilhouette(config);
  const isStationaryTool = silhouette === 'chainsaw' || silhouette === 'generator';
  const maxSpeed = getSpeedDialMax(config);
  const speedValue = isStationaryTool ? telemetry.load * 100 : telemetry.speedKmh;
  const speedRatio = Math.max(0, Math.min(1, speedValue / maxSpeed));
  const speedNeedleAngle = startAngle + speedRatio * totalSweep;
  const speedActiveEnd = startAngle + Math.max(0.002, speedRatio) * totalSweep;
  const speedMajorStep = maxSpeed <= 60 ? 10 : maxSpeed <= 120 ? 20 : 40;

  const speedTicks = useMemo(() => {
    const arr: { v: number; angle: number; isMajor: boolean }[] = [];
    for (let v = 0; v <= maxSpeed; v += speedMajorStep / 2) {
      arr.push({
        v,
        angle: startAngle + (v / maxSpeed) * totalSweep,
        isMajor: v % speedMajorStep === 0,
      });
    }
    return arr;
  }, [maxSpeed, speedMajorStep]);

  const cx = 120;
  const cy = 114;
  const r = 88;
  const rpmTip = polar(cx, cy, r - 10, rpmNeedleAngle);
  const rpmTail = polar(cx, cy, 18, rpmNeedleAngle + 180);
  const spdTip = polar(cx, cy, r - 10, speedNeedleAngle);
  const spdTail = polar(cx, cy, 18, speedNeedleAngle + 180);

  // Shift lights across top bezel (8 segments)
  const rpmProgress = telemetry.rpm / Math.max(1000, config.redlineRpm);
  const litShiftCount = !telemetry.running
    ? 0
    : Math.max(0, Math.min(8, Math.floor(((rpmProgress - 0.56) / 0.44) * 8)));

  const gearLabel =
    simMode === 'dyno_manual' || telemetry.gear === 0
      ? 'N'
      : roadSettings.autoShift
        ? `D${telemetry.gear}`
        : `${telemetry.gear}`;

  const health = computeEngineHealth(config);
  const alertText = health.alertKey ? t.enums.defectAlerts[health.alertKey] : null;
  const boostText =
    config.inductionType === 'na'
      ? telemetry.boostBar.toFixed(2)
      : `${telemetry.boostBar >= 0 ? '+' : ''}${telemetry.boostBar.toFixed(2)}`;

  const throttlePct = Math.round(telemetry.throttle * 100);
  const gasDepressed = telemetry.throttle > 0.12 || throttleLocked > 0.12;
  const gears = Array.from({ length: config.gearRatios.length }, (_, i) => i + 1);

  return (
    <section
      aria-label={t.cabin.sectionAria}
      className="bg-[#0D1117] border border-[#232938] rounded-xl overflow-hidden"
    >
      {/* 1. INSTRUMENT CLUSTER BINNACLE (Dual Analog Dials + Center Digital Display) */}
      <div className="px-4 pt-2.5 pb-3 bg-gradient-to-b from-[#141925] to-[#0B0E14] border-b border-[#1E2433]">
        {/* Shift-Light LED Bar */}
        <div className="flex items-center justify-center gap-1.5 mb-1.5" aria-hidden="true">
          {Array.from({ length: 8 }, (_, idx) => {
            const on = idx < litShiftCount;
            const color =
              idx >= 6 ? 'bg-red-500' : idx >= 3 ? 'bg-amber-400' : 'bg-emerald-400';
            return (
              <span
                key={idx}
                className={`h-1.5 w-6 sm:w-8 rounded-[2px] transition-opacity duration-75 ${
                  on ? `${color} opacity-100` : 'bg-[#1F2636] opacity-70'
                }`}
              />
            );
          })}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[1fr_206px_1fr] gap-3 items-center max-w-[780px] mx-auto">
          {/* LEFT DIAL: Tachometer (RPM) */}
          <div className="w-full max-w-[204px] mx-auto">
            <svg
              viewBox="0 0 240 190"
              className="w-full h-auto overflow-visible"
              role="img"
              aria-label={`${t.tach.title}: ${Math.round(telemetry.rpm)} ${t.units.rpm}`}
            >
              <circle
                cx={cx}
                cy={cy}
                r={r + 12}
                fill="#0A0D13"
                stroke="#252D3F"
                strokeWidth="2"
              />
              <path
                d={arcPath(cx, cy, r, startAngle, endAngle)}
                fill="none"
                stroke="#1C2332"
                strokeWidth="9"
              />
              {telemetry.rpm > 10 && (
                <path
                  d={arcPath(cx, cy, r, startAngle, rpmActiveEnd)}
                  fill="none"
                  stroke={telemetry.rpm >= config.redlineRpm - 300 ? '#EF4444' : '#F59E0B'}
                  strokeWidth="9"
                />
              )}
              <path
                d={arcPath(cx, cy, r + 7, redlineStartAngle, endAngle)}
                fill="none"
                stroke="#EF4444"
                strokeWidth="2.5"
              />
              {rpmTicks.map((tk) => {
                const p1 = polar(cx, cy, r - (tk.isMajor ? 12 : 7), tk.angle);
                const p2 = polar(cx, cy, r - 2, tk.angle);
                const lp = polar(cx, cy, r - 22, tk.angle);
                return (
                  <g key={tk.rpm}>
                    <line
                      x1={p1.x}
                      y1={p1.y}
                      x2={p2.x}
                      y2={p2.y}
                      stroke={tk.isRed ? '#EF4444' : tk.isMajor ? '#CBD5E1' : '#475569'}
                      strokeWidth={tk.isMajor ? 1.8 : 1}
                    />
                    {tk.isMajor && (
                      <text
                        x={lp.x}
                        y={lp.y + 3.5}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="600"
                        className="font-mono-num"
                        fill={tk.isRed ? '#F87171' : '#94A3B8'}
                      >
                        {tk.rpm / 1000}
                      </text>
                    )}
                  </g>
                );
              })}
              <line
                x1={rpmTail.x}
                y1={rpmTail.y}
                x2={rpmTip.x}
                y2={rpmTip.y}
                stroke={telemetry.limiterActive ? '#EF4444' : '#F8FAFC'}
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <circle cx={cx} cy={cy} r="6.5" fill="#1C2332" stroke="#F59E0B" strokeWidth="1.8" />
              <text
                x={cx}
                y={cy + 36}
                textAnchor="middle"
                fontSize="26"
                fontWeight="700"
                className="font-display font-mono-num"
                fill={telemetry.limiterActive ? '#F87171' : '#F8FAFC'}
              >
                {Math.round(telemetry.rpm)}
              </text>
              <text
                x={cx}
                y={cy + 51}
                textAnchor="middle"
                fontSize="9.5"
                className="font-mono-num"
                fill="#64748B"
              >
                {t.units.rpmUpper} ×1000
              </text>
            </svg>
          </div>

          {/* CENTER MFD DISPLAY (Gear, Power/Torque/Boost, Alerts, 0-100) */}
          <div className="bg-[#070A0F] border border-[#232B3D] rounded-lg px-3.5 py-2.5 flex flex-col items-center justify-between gap-2 min-h-[136px]">
            <div className="w-full flex items-center justify-between text-[11px] font-mono-num text-slate-400">
              <span>{t.tach.power}: <strong className="text-amber-400">{Math.round(telemetry.powerHp)}</strong> {t.units.hp}</span>
              <span>{boostText} {t.units.bar}</span>
            </div>

            <div className="flex flex-col items-center">
              <div
                data-testid="cabin-gear-display"
                className={`font-display font-mono-num text-5xl leading-none font-bold tracking-wide ${
                  telemetry.limiterActive
                    ? 'text-red-400'
                    : activeDriveMode === 'N'
                      ? 'text-slate-300'
                      : 'text-amber-400'
                }`}
              >
                {gearLabel}
              </div>
              <div className="text-[11px] text-slate-400 mt-1 font-mono-num">
                {Math.round(Math.max(0, telemetry.torqueNm))} {t.units.nm}
              </div>
            </div>

            <div className="w-full pt-2 border-t border-[#1A202E] flex items-center justify-between text-[11px] font-mono-num">
              {alertText ? (
                <span className={health.status === 'critical' ? 'text-red-400 font-semibold truncate' : 'text-amber-300 font-semibold truncate'}>
                  ⚠ {alertText}
                </span>
              ) : (
                <span className="text-slate-500">
                  {t.driver.zeroToHundred}:{' '}
                  <span className="text-slate-200">
                    {telemetry.zeroToHundredSec !== null
                      ? `${telemetry.zeroToHundredSec.toFixed(2)}${t.units.sec}`
                      : telemetry.accelRunActive
                        ? `${telemetry.accelElapsedSec.toFixed(1)}${t.units.sec}`
                        : '—'}
                  </span>
                </span>
              )}
              <span className="text-slate-400 shrink-0 ml-2">{throttlePct}%</span>
            </div>
          </div>

          {/* RIGHT DIAL: Speedometer (KM/H) or Load % for stationary tools */}
          <div className="w-full max-w-[204px] mx-auto">
            <svg
              viewBox="0 0 240 190"
              className="w-full h-auto overflow-visible"
              role="img"
              aria-label={`${t.tach.speed}: ${Math.round(telemetry.speedKmh)} ${t.units.kmh}`}
            >
              <circle
                cx={cx}
                cy={cy}
                r={r + 12}
                fill="#0A0D13"
                stroke="#252D3F"
                strokeWidth="2"
              />
              <path
                d={arcPath(cx, cy, r, startAngle, endAngle)}
                fill="none"
                stroke="#1C2332"
                strokeWidth="9"
              />
              {speedValue > 0.5 && (
                <path
                  d={arcPath(cx, cy, r, startAngle, speedActiveEnd)}
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth="9"
                />
              )}
              {speedTicks.map((tk) => {
                const p1 = polar(cx, cy, r - (tk.isMajor ? 12 : 7), tk.angle);
                const p2 = polar(cx, cy, r - 2, tk.angle);
                const lp = polar(cx, cy, r - 23, tk.angle);
                return (
                  <g key={tk.v}>
                    <line
                      x1={p1.x}
                      y1={p1.y}
                      x2={p2.x}
                      y2={p2.y}
                      stroke={tk.isMajor ? '#CBD5E1' : '#475569'}
                      strokeWidth={tk.isMajor ? 1.8 : 1}
                    />
                    {tk.isMajor && (
                      <text
                        x={lp.x}
                        y={lp.y + 3.5}
                        textAnchor="middle"
                        fontSize="9.5"
                        fontWeight="600"
                        className="font-mono-num"
                        fill="#94A3B8"
                      >
                        {tk.v}
                      </text>
                    )}
                  </g>
                );
              })}
              <line
                x1={spdTail.x}
                y1={spdTail.y}
                x2={spdTip.x}
                y2={spdTip.y}
                stroke="#F8FAFC"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <circle cx={cx} cy={cy} r="6.5" fill="#1C2332" stroke="#38BDF8" strokeWidth="1.8" />
              <text
                x={cx}
                y={cy + 36}
                textAnchor="middle"
                fontSize="26"
                fontWeight="700"
                className="font-display font-mono-num"
                fill="#F8FAFC"
              >
                {Math.round(speedValue)}
              </text>
              <text
                x={cx}
                y={cy + 51}
                textAnchor="middle"
                fontSize="9.5"
                className="font-mono-num"
                fill="#64748B"
              >
                {isStationaryTool ? `${t.tach.load.toUpperCase()} %` : t.cabin.speedometer}
              </text>
            </svg>
          </div>
        </div>
      </div>

      {/* 2. CENTER CONSOLE (Engine Start Push-Button, Gear Selector Gate, Switches & Volume) */}
      <div className="px-4 py-3 bg-[#10141C] border-b border-[#1E2433] grid grid-cols-1 lg:grid-cols-[auto_1fr_auto] gap-4 items-center">
        {/* Left: Tactile Round ENGINE START / STOP Button + Backfire */}
        <div className="flex items-center justify-center lg:justify-start gap-3">
          <button
            type="button"
            onClick={onToggleIgnition}
            aria-label={
              telemetry.cranking
                ? t.driver.cranking
                : telemetry.running
                  ? t.driver.stopEngine
                  : t.driver.startEngine
            }
            className={`relative w-[72px] h-[72px] rounded-full border-2 flex flex-col items-center justify-center select-none transition-all duration-150 cursor-pointer shrink-0 ${
              telemetry.cranking
                ? 'bg-[#2B1F0C] border-amber-400 text-amber-300 shadow-[0_0_18px_rgba(245,158,11,0.35)]'
                : telemetry.running
                  ? 'bg-[#251216] border-red-500/80 text-red-200 hover:bg-[#33161C]'
                  : 'bg-[#181E2B] border-[#4A556E] text-slate-100 hover:border-amber-400 hover:bg-[#1E2636]'
            }`}
          >
            <Power
              className={`w-4 h-4 mb-0.5 ${
                telemetry.cranking
                  ? 'text-amber-400'
                  : telemetry.running
                    ? 'text-red-400'
                    : 'text-amber-400'
              }`}
              aria-hidden="true"
            />
            <span className="text-[9.5px] font-bold tracking-wide leading-tight">
              {t.cabin.engineBtn}
            </span>
            <span
              className={`text-[9px] font-semibold tracking-wide leading-tight ${
                isPowered ? (telemetry.cranking ? 'text-amber-300' : 'text-red-300') : 'text-amber-400'
              }`}
            >
              {telemetry.cranking
                ? t.cabin.crankSub
                : telemetry.running
                  ? t.cabin.stopSub
                  : t.cabin.startSub}
            </span>
          </button>

          <button
            type="button"
            onClick={onTriggerBackfire}
            disabled={!telemetry.running}
            title={t.driver.backfireTitle}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-[#0A0D13] border border-[#2A3244] text-slate-300 hover:text-amber-300 hover:border-amber-500/50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap cursor-pointer"
          >
            <Flame className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
            {t.driver.backfire}
          </button>
        </div>

        {/* Center: Realistic Gear Selector Gate (N / D / M + Direct Gears 1..6 + Paddles) */}
        <div className="flex flex-col items-center gap-2 min-w-0">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span className="text-[11px] font-medium text-slate-400 hidden sm:inline">
              {t.cabin.gearSelector}
            </span>
            <div
              role="group"
              aria-label={t.cabin.gearSelector}
              className="inline-flex items-center p-1 bg-[#080B10] border border-[#232B3D] rounded-lg"
            >
              {(
                [
                  { id: 'N', label: `N · ${t.cabin.modeNeutral}` },
                  { id: 'D', label: `D · ${t.cabin.modeAuto}` },
                  { id: 'M', label: `M · ${t.cabin.modeManual}` },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onSelectDriveMode(m.id)}
                  aria-pressed={activeDriveMode === m.id}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeDriveMode === m.id
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Direct Gear Gate Row */}
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            <button
              type="button"
              onClick={onShiftDown}
              aria-label={t.driver.gearDown}
              className="h-8 px-2.5 rounded-md bg-[#090C12] border border-[#2A3244] text-xs font-bold text-slate-200 hover:border-amber-500 transition-colors cursor-pointer"
            >
              − Q
            </button>

            <button
              type="button"
              onClick={() => onSelectDriveMode('N')}
              aria-pressed={activeDriveMode === 'N'}
              className={`h-8 w-8 rounded-md border font-mono-num text-xs font-bold transition-colors cursor-pointer ${
                activeDriveMode === 'N'
                  ? 'bg-slate-200 text-slate-950 border-slate-100'
                  : 'bg-[#090C12] border-[#232B3D] text-slate-400 hover:text-slate-100'
              }`}
            >
              N
            </button>

            {gears.map((g) => {
              const engaged = simMode === 'road_accel' && telemetry.gear === g;
              return (
                <button
                  key={g}
                  type="button"
                  onClick={() => onSelectGear(g)}
                  aria-pressed={engaged}
                  className={`h-8 w-8 rounded-md border font-mono-num text-xs font-bold transition-colors cursor-pointer ${
                    engaged
                      ? roadSettings.autoShift
                        ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                        : 'bg-amber-500 text-slate-950 border-amber-400'
                      : 'bg-[#090C12] border-[#232B3D] text-slate-400 hover:text-slate-100 hover:border-[#3A455E]'
                  }`}
                >
                  {g}
                </button>
              );
            })}

            <button
              type="button"
              onClick={onShiftUp}
              aria-label={t.driver.gearUp}
              className="h-8 px-2.5 rounded-md bg-[#090C12] border border-[#2A3244] text-xs font-bold text-slate-200 hover:border-amber-500 transition-colors cursor-pointer"
            >
              + E
            </button>
          </div>
        </div>

        {/* Right: Autopilot / Console Actions + Volume */}
        <div className="flex flex-col items-center lg:items-end gap-2">
          <div className="flex flex-wrap items-center justify-center lg:justify-end gap-1.5">
            <button
              type="button"
              onClick={onToggleAccelRun}
              aria-pressed={telemetry.accelRunActive}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
                telemetry.accelRunActive
                  ? 'bg-red-500/20 border-red-500 text-red-300 hover:bg-red-500/30'
                  : 'bg-amber-500/15 border-amber-500/70 text-amber-300 hover:bg-amber-500 hover:text-slate-950'
              }`}
            >
              {telemetry.accelRunActive ? (
                <Square className="w-3 h-3 fill-current" aria-hidden="true" />
              ) : (
                <Play className="w-3 h-3 fill-current" aria-hidden="true" />
              )}
              {telemetry.accelRunActive ? t.driver.stopAccel : t.driver.autoAccel}
            </button>
            <button
              type="button"
              onClick={onToggleLaunchControl}
              aria-pressed={telemetry.launchControlActive}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                telemetry.launchControlActive
                  ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                  : 'bg-[#0A0D13] border-[#2A3244] text-slate-300 hover:text-slate-100'
              }`}
            >
              <Gauge className="w-3.5 h-3.5" aria-hidden="true" />
              {t.driver.launch}
            </button>
            <button
              type="button"
              onClick={onResetRun}
              aria-label={t.driver.resetAria}
              title={t.driver.reset}
              className="p-1.5 rounded-md bg-[#0A0D13] border border-[#2A3244] text-slate-400 hover:text-slate-100 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onVolumeChange(volume > 0 ? 0 : 0.85)}
              aria-label={volume > 0 ? t.driver.mute : t.driver.unmute}
              className="text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              {volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <input
              type="range"
              aria-label={t.driver.volumeAria}
              min={0}
              max={1}
              step={0.02}
              value={volume}
              onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
              className="dyno-slider w-24"
            />
            <span className="font-mono-num text-[11px] text-slate-400 w-8 text-right">
              {Math.round(volume * 100)}%
            </span>
          </div>
        </div>
      </div>

      {/* 3. DRIVER FOOTWELL: Realistic Sculpted Brake & Gas Pedals + Throttle Bar + Cruise Hold */}
      <div className="px-4 py-3 bg-[#080B10] grid grid-cols-1 md:grid-cols-[1fr_290px] gap-4 items-center">
        {/* Realistic Recessed Pedal Bay */}
        <div className="flex items-end justify-center sm:justify-start gap-5 sm:gap-7 px-2 sm:px-5 pt-2 pb-1">
          {/* Subtle non-interactive dead-pedal / footrest texture */}
          <div
            aria-hidden="true"
            className="hidden sm:flex flex-col justify-end w-14 h-[98px] rounded-md border border-[#19202E] bg-[#0D1119] p-2 gap-1.5 opacity-60 shrink-0"
          >
            <div className="h-1 rounded-full bg-[#242E42]" />
            <div className="h-1 rounded-full bg-[#242E42]" />
            <div className="h-1 rounded-full bg-[#242E42]" />
            <div className="h-1 rounded-full bg-[#242E42]" />
          </div>

          {/* BRAKE PEDAL (wide ribbed pad + stem) */}
          <div className="relative flex flex-col items-center">
            <div className="w-2.5 h-4 bg-gradient-to-b from-[#1E2534] to-[#3B465E] rounded-t" aria-hidden="true" />
            <button
              type="button"
              onPointerDown={() => onBrakePress(true)}
              onPointerUp={() => onBrakePress(false)}
              onPointerLeave={() => onBrakePress(false)}
              onPointerCancel={() => onBrakePress(false)}
              className={`w-[138px] sm:w-[152px] h-[80px] rounded-lg border select-none transition-transform duration-100 cursor-pointer flex flex-col items-center justify-between p-2.5 ${
                brakeActive
                  ? 'bg-[#2C1318] border-red-500 text-red-200 scale-[0.95] translate-y-1'
                  : 'bg-gradient-to-b from-[#232A3A] to-[#121620] border-[#354057] text-slate-200 hover:border-red-500/70'
              }`}
            >
              <div className="w-full space-y-1.5 px-1" aria-hidden="true">
                <div className="h-1.5 rounded-full bg-slate-500/45" />
                <div className="h-1.5 rounded-full bg-slate-500/45" />
                <div className="h-1.5 rounded-full bg-slate-500/45" />
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-xs font-bold tracking-wide">{t.cabin.brakePedal}</span>
                <span className="text-[10px] text-slate-400 font-mono-num">S</span>
              </div>
            </button>
            <div className="text-[10px] text-slate-500 mt-1 font-mono-num">{t.cabin.brakeHint}</div>
          </div>

          {/* GAS / THROTTLE PEDAL (tall drilled sport pad + stem + live fill) */}
          <div className="relative flex flex-col items-center">
            <div className="w-2.5 h-2.5 bg-gradient-to-b from-[#1E2534] to-[#3B465E] rounded-t" aria-hidden="true" />
            <button
              type="button"
              onPointerDown={() => onPedalPress(true)}
              onPointerUp={() => onPedalPress(false)}
              onPointerLeave={() => onPedalPress(false)}
              onPointerCancel={() => onPedalPress(false)}
              className={`relative w-[108px] sm:w-[122px] h-[108px] rounded-lg border select-none overflow-hidden transition-transform duration-100 cursor-pointer flex flex-col items-center justify-between p-2.5 ${
                gasDepressed
                  ? 'border-amber-400 scale-[0.95] translate-y-1'
                  : 'border-[#38445C] hover:border-amber-500/75'
              } bg-gradient-to-b from-[#252D3D] to-[#131823]`}
            >
              {/* Dynamic Throttle Fill Level */}
              <div
                className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-amber-500/50 to-amber-400/15 transition-all duration-75 pointer-events-none"
                style={{ height: `${throttlePct}%` }}
                aria-hidden="true"
              />
              <div className="relative z-10 grid grid-cols-2 gap-1.5 pt-0.5" aria-hidden="true">
                {Array.from({ length: 4 }, (_, i) => (
                  <span key={i} className="w-2.5 h-2.5 rounded-full bg-[#080B10]/85 border border-slate-500/40" />
                ))}
              </div>
              <div className="relative z-10 flex flex-col items-center">
                <span className="text-xs font-bold tracking-wide text-slate-100">
                  {t.cabin.gasPedal}
                </span>
                <span className="font-mono-num text-[11px] font-semibold text-amber-400">
                  {throttlePct}%
                </span>
              </div>
            </button>
            <div className="text-[10px] text-slate-500 mt-1 font-mono-num">{t.cabin.gasHint}</div>
          </div>

          {/* Vertical Live Throttle Bar */}
          <div className="hidden sm:flex flex-col items-center gap-1 pb-5" aria-hidden="true">
            <div className="w-2 h-[104px] rounded-full bg-[#151A25] border border-[#232B3D] overflow-hidden flex flex-col justify-end">
              <div
                className="w-full bg-amber-400 transition-all duration-75"
                style={{ height: `${throttlePct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Side Hold / Quick RPM + Active Load/Grade Slider */}
        <div className="bg-[#0F131B] border border-[#1E2534] rounded-lg p-3 flex flex-col justify-between gap-2.5">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <label htmlFor="throttle-hold-slider" className="text-slate-300 font-medium">
                {t.driver.cruiseHold}
              </label>
              <span className="font-mono-num text-amber-400 font-semibold">
                {Math.round(throttleLocked * 100)}%
              </span>
            </div>
            <input
              id="throttle-hold-slider"
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={throttleLocked}
              onChange={(e) => onThrottleLockedChange(parseFloat(e.target.value))}
              className="dyno-slider w-full"
            />
          </div>

          <div className="grid grid-cols-4 gap-1">
            {[
              { label: t.driver.quickIdle, val: 0 },
              { label: t.driver.quickMid, val: 0.42 },
              { label: t.driver.quickHigh, val: 0.76 },
              { label: t.driver.quickLimiter, val: 1.0 },
            ].map((q) => (
              <button
                key={q.val}
                type="button"
                onClick={() => onQuickRpmTarget(q.val)}
                className={`px-1 py-1 text-[10px] font-medium rounded border transition-colors whitespace-nowrap truncate cursor-pointer ${
                  Math.abs(throttleLocked - q.val) < 0.03
                    ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                    : 'bg-[#090C12] border-[#232B3D] text-slate-400 hover:text-slate-200'
                }`}
              >
                {q.label}
              </button>
            ))}
          </div>

          {simMode === 'dyno_manual' ? (
            <div className="pt-2 border-t border-[#1E2534] space-y-1">
              <div className="flex justify-between text-[11px]">
                <label htmlFor="manual-load-slider" className="text-slate-400">
                  {t.tach.load}
                </label>
                <span className="font-mono-num text-slate-200">
                  {Math.round(manualLoad * 100)}%
                </span>
              </div>
              <input
                id="manual-load-slider"
                aria-label={t.driver.benchLoadAria}
                type="range"
                min={0.05}
                max={1.0}
                step={0.02}
                value={manualLoad}
                onChange={(e) => onManualLoadChange(parseFloat(e.target.value))}
                className="dyno-slider w-full"
              />
            </div>
          ) : (
            <div className="pt-2 border-t border-[#1E2534] grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <div className="flex justify-between text-[10px]">
                  <label htmlFor="road-grade-slider" className="text-slate-400 truncate">
                    {t.driver.roadGrade}
                  </label>
                  <span className="font-mono-num text-slate-200">
                    {roadSettings.roadGradePct > 0 ? '+' : ''}
                    {roadSettings.roadGradePct}%
                  </span>
                </div>
                <input
                  id="road-grade-slider"
                  type="range"
                  min={-10}
                  max={20}
                  step={1}
                  value={roadSettings.roadGradePct}
                  onChange={(e) => onRoadSettingsChange({ roadGradePct: parseInt(e.target.value, 10) })}
                  className="dyno-slider w-full"
                />
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-[10px]">
                  <label htmlFor="dyno-brake-slider" className="text-slate-400 truncate">
                    {t.driver.dynoBrake}
                  </label>
                  <span className="font-mono-num text-slate-200">
                    {Math.round(roadSettings.dynoBrakeLoad * 100)}%
                  </span>
                </div>
                <input
                  id="dyno-brake-slider"
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={roadSettings.dynoBrakeLoad}
                  onChange={(e) => onRoadSettingsChange({ dynoBrakeLoad: parseFloat(e.target.value) })}
                  className="dyno-slider w-full"
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
