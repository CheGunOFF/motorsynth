import React from 'react';
import { computeEngineHealth } from '../engine/defects';
import { DynoTelemetry, EngineConfig, SimMode } from '../engine/types';
import { getPresetLocalized } from '../i18n';
import { useI18n } from '../i18n/I18nContext';
import { VehicleRoadCanvas } from './VehicleRoadCanvas';

interface TachometerGaugeProps {
  config: EngineConfig;
  telemetry: DynoTelemetry;
  telemetryRef: React.MutableRefObject<DynoTelemetry>;
  simMode: SimMode;
  roadGradePct: number;
}

export const TachometerGauge: React.FC<TachometerGaugeProps> = ({
  config,
  telemetry,
  telemetryRef,
  simMode,
  roadGradePct,
}) => {
  const { lang, t } = useI18n();
  const maxRpm = Math.max(config.redlineRpm + 1000, config.maxGaugeRpm);
  const startAngle = -215; // degrees
  const endAngle = 35;
  const totalSweep = endAngle - startAngle; // 250 degrees

  const rpmRatio = Math.max(0, Math.min(1, telemetry.rpm / maxRpm));
  const redlineRatio = Math.max(0, Math.min(1, config.redlineRpm / maxRpm));
  const needleAngle = startAngle + rpmRatio * totalSweep;

  const cx = 150;
  const cy = 148;
  const radius = 114;

  const polarToCartesian = (r: number, angleDeg: number) => {
    const rad = (angleDeg * Math.PI) / 180;
    return {
      x: cx + r * Math.cos(rad),
      y: cy + r * Math.sin(rad),
    };
  };

  const describeArc = (r: number, startDeg: number, endDeg: number) => {
    const start = polarToCartesian(r, startDeg);
    const end = polarToCartesian(r, endDeg);
    const largeArcFlag = endDeg - startDeg <= 180 ? '0' : '1';
    return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArcFlag} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
  };

  const redlineStartAngle = startAngle + redlineRatio * totalSweep;
  const activeSweepEnd = startAngle + Math.max(0.002, rpmRatio) * totalSweep;

  // Adaptive major ticks: 500 for slow tractors/bulldozers, 2000 for 12k-15k chainsaws, 1000 for standard cars
  const majorStep = maxRpm <= 4000 ? 500 : maxRpm >= 12000 ? 2000 : 1000;
  const ticks: { rpm: number; angle: number; isMajor: boolean; isRed: boolean }[] = [];
  for (let r = 0; r <= maxRpm; r += majorStep / 2) {
    const ratio = r / maxRpm;
    ticks.push({
      rpm: r,
      angle: startAngle + ratio * totalSweep,
      isMajor: r % majorStep === 0,
      isRed: r >= config.redlineRpm,
    });
  }

  const needleTip = polarToCartesian(radius - 12, needleAngle);
  const needleTail = polarToCartesian(22, needleAngle + 180);

  const gearDisplay = simMode === 'dyno_manual' || telemetry.gear === 0 ? 'N' : String(telemetry.gear);
  const boostText =
    config.inductionType === 'na'
      ? `${telemetry.boostBar.toFixed(2)}`
      : `${telemetry.boostBar >= 0 ? '+' : ''}${telemetry.boostBar.toFixed(2)}`;

  const health = computeEngineHealth(config);
  const alertText = health.alertKey ? t.enums.defectAlerts[health.alertKey] : null;
  const localizedPreset = getPresetLocalized(config, lang);

  return (
    <section
      aria-label={t.tach.sectionAria}
      className="bg-[#11141B] border border-[#232836] rounded-lg p-4 flex flex-col justify-between"
    >
      <div className="flex items-start justify-between gap-3 mb-1">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-200">{t.tach.title}</h2>
          <p className="text-xs text-slate-400 truncate">
            {localizedPreset.name} · {t.tach.redlinePrefix} {config.redlineRpm} {t.units.rpm}
          </p>
        </div>
        <div className="text-right font-mono-num text-xs whitespace-nowrap shrink-0 flex items-center gap-2">
          {alertText && (
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-bold tracking-wide border ${
                health.status === 'critical'
                  ? 'bg-red-500/15 border-red-500/70 text-red-400'
                  : 'bg-amber-500/15 border-amber-500/60 text-amber-300'
              }`}
            >
              ⚠ {alertText}
            </span>
          )}
          {telemetry.cranking ? (
            <span className="text-amber-400 font-semibold">▲ {t.tach.statusStarter}</span>
          ) : telemetry.limiterActive ? (
            <span className="text-red-400 font-semibold">✖ {t.tach.statusLimiter}</span>
          ) : telemetry.running ? (
            <span className="text-emerald-400 font-medium">● {t.tach.statusRunning}</span>
          ) : (
            <span className="text-slate-500">○ {t.tach.statusOff}</span>
          )}
        </div>
      </div>

      {/* SVG Analog + Digital Tachometer */}
      <div className="relative w-full max-w-[216px] mx-auto">
        <svg viewBox="0 0 300 232" className="w-full h-auto overflow-visible" role="img" aria-label={`${t.tach.title}: ${Math.round(telemetry.rpm)} ${t.units.rpm}`}>
          {/* Base track arc */}
          <path
            d={describeArc(radius, startAngle, endAngle)}
            fill="none"
            stroke="#1E2432"
            strokeWidth="12"
            strokeLinecap="butt"
          />

          {/* Active amber/red RPM sweep */}
          {telemetry.rpm > 10 && (
            <path
              d={describeArc(radius, startAngle, activeSweepEnd)}
              fill="none"
              stroke={telemetry.rpm >= config.redlineRpm - 300 ? '#EF4444' : '#F59E0B'}
              strokeWidth="12"
              strokeLinecap="butt"
            />
          )}

          {/* Redline danger zone outer arc */}
          <path
            d={describeArc(radius + 9, redlineStartAngle, endAngle)}
            fill="none"
            stroke="#EF4444"
            strokeWidth="3"
          />

          {/* Calibration ticks & numbers */}
          {ticks.map((tk) => {
            const p1 = polarToCartesian(radius - (tk.isMajor ? 14 : 9), tk.angle);
            const p2 = polarToCartesian(radius - 2, tk.angle);
            const labelPos = polarToCartesian(radius - 27, tk.angle);
            return (
              <g key={tk.rpm}>
                <line
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke={tk.isRed ? '#EF4444' : tk.isMajor ? '#94A3B8' : '#475569'}
                  strokeWidth={tk.isMajor ? 2 : 1}
                />
                {tk.isMajor && (
                  <text
                    x={labelPos.x}
                    y={labelPos.y + 4}
                    textAnchor="middle"
                    className="font-mono-num"
                    fontSize="11"
                    fontWeight="600"
                    fill={tk.isRed ? '#F87171' : '#94A3B8'}
                  >
                    {tk.rpm / 1000}
                  </text>
                )}
              </g>
            );
          })}

          {/* Needle */}
          <line
            x1={needleTail.x}
            y1={needleTail.y}
            x2={needleTip.x}
            y2={needleTip.y}
            stroke={telemetry.limiterActive ? '#EF4444' : '#F8FAFC'}
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <circle cx={cx} cy={cy} r="7" fill="#1E2432" stroke="#F59E0B" strokeWidth="2" />

          {/* Digital RPM & Gear Readout inside lower dial */}
          <text
            x={cx}
            y={cy + 48}
            textAnchor="middle"
            className="font-display font-mono-num"
            fontSize="34"
            fontWeight="700"
            fill={telemetry.limiterActive ? '#F87171' : '#F8FAFC'}
          >
            {Math.round(telemetry.rpm)}
          </text>
          <text
            x={cx}
            y={cy + 65}
            textAnchor="middle"
            className="font-mono-num"
            fontSize="11"
            fill="#64748B"
          >
            {t.units.rpmUpper} · ×1000
          </text>

          {/* Gear indicator box */}
          <rect
            x={cx - 19}
            y={cy - 44}
            width="38"
            height="30"
            rx="4"
            fill="#0A0C10"
            stroke={telemetry.limiterActive ? '#EF4444' : '#2D3548'}
            strokeWidth="1.5"
          />
          <text
            x={cx}
            y={cy - 23}
            textAnchor="middle"
            className="font-mono-num"
            fontSize="17"
            fontWeight="700"
            fill="#F59E0B"
          >
            {gearDisplay}
          </text>
        </svg>
      </div>

      {/* Live Side-Profile Driving & Speed Visualization */}
      <div className="my-2.5">
        <VehicleRoadCanvas
          config={config}
          telemetryRef={telemetryRef}
          simMode={simMode}
          roadGradePct={roadGradePct}
        />
      </div>

      {/* Tabular Live Telemetry Strip */}
      <div className="grid grid-cols-5 gap-2 pt-3 border-t border-[#232836]">
        <div>
          <div className="text-[11px] text-slate-400">{t.tach.speed}</div>
          <div className="font-mono-num text-sm font-semibold text-slate-100 mt-0.5">
            {Math.round(telemetry.speedKmh)}
            <span className="text-[10px] text-slate-500 ml-1">{t.units.kmh}</span>
          </div>
        </div>
        <div>
          <div className="text-[11px] text-slate-400">{t.tach.power}</div>
          <div className="font-mono-num text-sm font-semibold text-amber-400 mt-0.5">
            {Math.round(telemetry.powerHp)}
            <span className="text-[10px] text-slate-500 ml-1">{t.units.hp}</span>
          </div>
        </div>
        <div>
          <div className="text-[11px] text-slate-400">{t.tach.torque}</div>
          <div className="font-mono-num text-sm font-semibold text-slate-100 mt-0.5">
            {Math.round(Math.max(0, telemetry.torqueNm))}
            <span className="text-[10px] text-slate-500 ml-1">{t.units.nm}</span>
          </div>
        </div>
        <div>
          <div className="text-[11px] text-slate-400">{t.tach.boost}</div>
          <div className="font-mono-num text-sm font-semibold text-sky-400 mt-0.5">
            {boostText}
            <span className="text-[10px] text-slate-500 ml-1">{t.units.bar}</span>
          </div>
        </div>
        <div>
          <div className="text-[11px] text-slate-400">{t.tach.load}</div>
          <div className="font-mono-num text-sm font-semibold text-slate-100 mt-0.5">
            {Math.round(telemetry.load * 100)}
            <span className="text-[10px] text-slate-500 ml-1">%</span>
          </div>
        </div>
      </div>
    </section>
  );
};
