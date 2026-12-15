import React from 'react';
import { Flame, Gauge, Play, Power, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { DynoTelemetry, EngineConfig, RoadSimSettings, SimMode } from '../engine/types';
import { useI18n } from '../i18n/I18nContext';

interface DriverDeckProps {
  config: EngineConfig;
  telemetry: DynoTelemetry;
  simMode: SimMode;
  onSimModeChange: (mode: SimMode) => void;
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
  onShiftUp: () => void;
  onShiftDown: () => void;
  onToggleAccelRun: () => void;
  onToggleLaunchControl: () => void;
  onResetRun: () => void;
  onTriggerBackfire: () => void;
  onQuickRpmTarget: (throttleVal: number) => void;
}

export const DriverDeck: React.FC<DriverDeckProps> = ({
  config,
  telemetry,
  simMode,
  onSimModeChange,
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

  return (
    <section
      aria-label={t.driver.sectionAria}
      className="bg-[#11141B] border border-[#232836] rounded-lg p-4 space-y-3.5"
    >
      {/* Top Action Bar: Ignition + Mode Switch + Volume */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#232836]">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onToggleIgnition}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isPowered
                ? 'bg-red-500/15 border border-red-500/60 text-red-300 hover:bg-red-500/25'
                : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
            }`}
          >
            <Power className="w-4 h-4" aria-hidden="true" />
            {telemetry.cranking ? t.driver.cranking : telemetry.running ? t.driver.stopEngine : t.driver.startEngine}
          </button>

          <button
            type="button"
            onClick={onTriggerBackfire}
            disabled={!telemetry.running}
            title={t.driver.backfireTitle}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded text-xs font-medium bg-[#0A0C10] border border-[#2A3142] text-slate-300 hover:text-amber-300 hover:border-amber-500/50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Flame className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
            {t.driver.backfire}
          </button>
        </div>

        {/* Simulation Mode Segmented Toggle */}
        <div
          role="group"
          aria-label={t.driver.simModeAria}
          className="inline-flex items-center p-1 bg-[#0A0C10] border border-[#232836] rounded"
        >
          <button
            type="button"
            onClick={() => onSimModeChange('dyno_manual')}
            aria-pressed={simMode === 'dyno_manual'}
            className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              simMode === 'dyno_manual'
                ? 'bg-[#1D2330] text-amber-400'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {t.driver.modeBench}
          </button>
          <button
            type="button"
            onClick={() => onSimModeChange('road_accel')}
            aria-pressed={simMode === 'road_accel'}
            className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              simMode === 'road_accel'
                ? 'bg-[#1D2330] text-amber-400'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {t.driver.modeRoad}
          </button>
        </div>

        {/* Master Volume */}
        <div className="flex items-center gap-2 min-w-[140px]">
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
          <span className="font-mono-num text-xs text-slate-400 w-9 text-right">
            {Math.round(volume * 100)}%
          </span>
        </div>
      </div>

      {/* Primary Throttle & Load Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Interactive Gas Pedal + Lock Slider */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-3 bg-[#0D1017] border border-[#1E2432] rounded p-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-200">{t.driver.throttleLabel}</span>
            <span className="font-mono-num text-amber-400 font-semibold">
              {Math.round(telemetry.throttle * 100)}%
            </span>
          </div>

          <button
            type="button"
            onPointerDown={() => onPedalPress(true)}
            onPointerUp={() => onPedalPress(false)}
            onPointerLeave={() => onPedalPress(false)}
            onPointerCancel={() => onPedalPress(false)}
            className={`w-full py-4 px-4 rounded border text-sm font-semibold select-none transition-colors cursor-pointer ${
              telemetry.throttle > 0.7
                ? 'bg-amber-500 text-slate-950 border-amber-400'
                : 'bg-[#151A25] text-slate-100 border-[#2B3345] hover:border-amber-500/60'
            }`}
          >
            {t.driver.holdGas}
          </button>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <label htmlFor="throttle-hold-slider">{t.driver.cruiseHold}</label>
              <span className="font-mono-num">{Math.round(throttleLocked * 100)}%</span>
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

          <div className="grid grid-cols-4 gap-1.5 pt-1">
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
                className={`px-2 py-1.5 text-[11px] font-medium rounded border transition-colors whitespace-nowrap truncate cursor-pointer ${
                  Math.abs(throttleLocked - q.val) < 0.03
                    ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                    : 'bg-[#11141B] border-[#232836] text-slate-400 hover:text-slate-200'
                }`}
              >
                {q.label}
              </button>
            ))}
          </div>
        </div>

        {/* Mode-Specific Simulation Controls */}
        <div className="lg:col-span-7 bg-[#0D1017] border border-[#1E2432] rounded p-4 flex flex-col justify-between gap-4">
          {simMode === 'dyno_manual' ? (
            <>
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-200">
                    {t.driver.benchLoadTitle}
                  </h3>
                  <span className="font-mono-num text-xs text-amber-400 font-semibold">
                    {Math.round(manualLoad * 100)}%
                  </span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  {t.driver.benchLoadDesc}
                </p>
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
                <div className="flex justify-between text-[11px] text-slate-500 font-mono-num">
                  <span>{t.driver.loadFreeRev}</span>
                  <span>{t.driver.loadMid}</span>
                  <span>{t.driver.loadFullHill}</span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 pt-3 border-t border-[#1E2432] text-xs">
                <div>
                  <div className="text-slate-500">{t.driver.statRedline}</div>
                  <div className="font-mono-num text-slate-200 font-semibold mt-0.5">
                    {config.redlineRpm} {t.units.rpm}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">{t.driver.statLimiterHz}</div>
                  <div className="font-mono-num text-slate-200 font-semibold mt-0.5">
                    {config.limiterCutHz} {t.units.hz}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">{t.driver.statPeakTorque}</div>
                  <div className="font-mono-num text-slate-200 font-semibold mt-0.5">
                    {config.peakTorqueNm} {t.units.nm}
                  </div>
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Road / Dyno Acceleration Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onToggleAccelRun}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      telemetry.accelRunActive
                        ? 'bg-red-500/20 border border-red-500 text-red-300'
                        : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                    }`}
                  >
                    <Play className="w-3.5 h-3.5" aria-hidden="true" />
                    {telemetry.accelRunActive ? t.driver.stopAccel : t.driver.autoAccel}
                  </button>

                  <button
                    type="button"
                    onClick={onToggleLaunchControl}
                    aria-pressed={telemetry.launchControlActive}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                      telemetry.launchControlActive
                        ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                        : 'bg-[#11141B] border-[#2A3142] text-slate-300 hover:text-slate-100'
                    }`}
                  >
                    <Gauge className="w-3.5 h-3.5" aria-hidden="true" />
                    {t.driver.launch} ({roadSettings.launchRpm})
                  </button>

                  <button
                    type="button"
                    onClick={onResetRun}
                    aria-label={t.driver.resetAria}
                    className="inline-flex items-center gap-1 px-2.5 py-2 rounded text-xs font-medium bg-[#11141B] border border-[#2A3142] text-slate-400 hover:text-slate-100 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    {t.driver.reset}
                  </button>
                </div>

                {/* 0-100 Timer */}
                <div className="font-mono-num text-xs text-slate-300">
                  {t.driver.zeroToHundred}:{' '}
                  <span className="text-amber-400 font-semibold">
                    {telemetry.zeroToHundredSec !== null
                      ? `${telemetry.zeroToHundredSec.toFixed(2)} ${t.units.sec}`
                      : telemetry.accelRunActive
                        ? `${telemetry.accelElapsedSec.toFixed(1)} ${t.units.sec}...`
                        : '—'}
                  </span>
                </div>
              </div>

              {/* Gearbox + Brake Row */}
              <div className="flex flex-wrap items-center justify-between gap-3 py-2 border-y border-[#1E2432]">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onShiftDown}
                    className="px-3 py-1.5 rounded bg-[#151A25] border border-[#2A3142] text-xs font-semibold text-slate-200 hover:border-amber-500 cursor-pointer"
                  >
                    {t.driver.gearDown}
                  </button>
                  <span className="font-mono-num text-sm font-bold text-amber-400 w-8 text-center">
                    {telemetry.gear === 0 ? 'N' : `${telemetry.gear}${t.units.gearSuffix}`}
                  </span>
                  <button
                    type="button"
                    onClick={onShiftUp}
                    className="px-3 py-1.5 rounded bg-[#151A25] border border-[#2A3142] text-xs font-semibold text-slate-200 hover:border-amber-500 cursor-pointer"
                  >
                    {t.driver.gearUp}
                  </button>
                </div>

                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={roadSettings.autoShift}
                      onChange={(e) => onRoadSettingsChange({ autoShift: e.target.checked })}
                      className="w-3.5 h-3.5 accent-amber-500"
                    />
                    {t.driver.autoShift}
                  </label>

                  <button
                    type="button"
                    onPointerDown={() => onBrakePress(true)}
                    onPointerUp={() => onBrakePress(false)}
                    onPointerLeave={() => onBrakePress(false)}
                    className="px-3 py-1.5 rounded bg-red-500/10 border border-red-500/40 text-xs font-semibold text-red-300 hover:bg-red-500/20 cursor-pointer"
                  >
                    {t.driver.brake}
                  </button>
                </div>
              </div>

              {/* Road Grade & Dyno Brake Load Sliders */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <label htmlFor="road-grade-slider" className="text-slate-300">
                      {t.driver.roadGrade}
                    </label>
                    <span className="font-mono-num text-amber-400">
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
                  <div className="flex justify-between text-xs">
                    <label htmlFor="dyno-brake-slider" className="text-slate-300">
                      {t.driver.dynoBrake}
                    </label>
                    <span className="font-mono-num text-amber-400">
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
            </>
          )}
        </div>
      </div>
    </section>
  );
};
