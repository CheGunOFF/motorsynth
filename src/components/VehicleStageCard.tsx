import React, { useEffect, useRef, useState } from 'react';
import { BookmarkPlus, Check, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { computeEngineHealth } from '../engine/defects';
import { DynoTelemetry, EngineConfig, SimMode } from '../engine/types';
import { formatDisplacementLocalized, getPresetLocalized } from '../i18n';
import { useI18n } from '../i18n/I18nContext';
import { VehicleRoadCanvas } from './VehicleRoadCanvas';

interface VehicleStageCardProps {
  config: EngineConfig;
  telemetry: DynoTelemetry;
  telemetryRef: React.MutableRefObject<DynoTelemetry>;
  simMode: SimMode;
  autoShift: boolean;
  roadGradePct: number;
  brakeActive: boolean;
  presetIndex: number;
  presetCount: number;
  onPrevPreset: () => void;
  onNextPreset: () => void;
  onSavePreset: (name: string) => void;
}

export const VehicleStageCard: React.FC<VehicleStageCardProps> = ({
  config,
  telemetry,
  telemetryRef,
  simMode,
  autoShift,
  roadGradePct,
  brakeActive,
  presetIndex,
  presetCount,
  onPrevPreset,
  onNextPreset,
  onSavePreset,
}) => {
  const { lang, t } = useI18n();
  const localizedPreset = getPresetLocalized(config, lang);
  const health = computeEngineHealth(config);
  const alertText = health.alertKey ? t.enums.defectAlerts[health.alertKey] : null;

  const [saveOpen, setSaveOpen] = useState(false);
  const [presetName, setPresetName] = useState('');
  const [justSaved, setJustSaved] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (saveOpen) {
      inputRef.current?.focus();
    }
  }, [saveOpen]);

  useEffect(() => {
    if (!justSaved) return;
    const timer = window.setTimeout(() => setJustSaved(false), 1800);
    return () => window.clearTimeout(timer);
  }, [justSaved]);

  const handleOpenSave = () => {
    setPresetName(localizedPreset.shortName || localizedPreset.name);
    setSaveOpen(true);
  };

  const handleSubmitSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = presetName.trim();
    if (!trimmed) return;
    onSavePreset(trimmed);
    setSaveOpen(false);
    setPresetName('');
    setJustSaved(true);
  };

  const modeLabel =
    simMode === 'dyno_manual'
      ? `N · ${t.cabin.modeNeutral}`
      : autoShift
        ? `D · ${t.cabin.modeAuto}`
        : `M · ${t.cabin.modeManual}`;

  const indexLabel = presetIndex >= 0 ? `${presetIndex + 1}/${presetCount}` : `—/${presetCount}`;

  return (
    <section
      aria-label={t.cabin.vehicleAria}
      className="bg-[#0F131A] border border-[#232938] rounded-xl overflow-hidden"
    >
      {/* Top Bar: Preset Switcher Arrows + Title + Inline Save + Live Status */}
      <div className="px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2 border-b border-[#1D2330] bg-[#121620]">
        <div className="min-w-0 flex items-center gap-1.5 sm:gap-2 flex-1">
          <button
            type="button"
            onClick={onPrevPreset}
            aria-label="Previous preset"
            title="←"
            className="h-7 w-7 shrink-0 rounded-md bg-[#0B0E14] border border-[#262E40] text-slate-300 hover:border-amber-500 hover:text-amber-300 flex items-center justify-center transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>

          <div className="min-w-0 flex items-baseline gap-2 flex-1">
            <h2 className="text-sm sm:text-base font-semibold text-slate-100 truncate">
              {localizedPreset.name}
            </h2>
            <span className="hidden md:inline text-xs text-slate-400 whitespace-nowrap shrink-0">
              {t.enums.layout[config.layout]} · {config.cylinders}{' '}
              {config.layout === 'rotary' ? t.units.rotShort : t.units.cylShort} ·{' '}
              {formatDisplacementLocalized(config.displacementL, t)}
            </span>
          </div>

          <span className="hidden sm:inline font-mono-num text-[11px] text-slate-500 shrink-0">
            {indexLabel}
          </span>

          <button
            type="button"
            onClick={onNextPreset}
            aria-label="Next preset"
            title="→"
            className="h-7 w-7 shrink-0 rounded-md bg-[#0B0E14] border border-[#262E40] text-slate-300 hover:border-amber-500 hover:text-amber-300 flex items-center justify-center transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5 text-xs font-mono-num whitespace-nowrap shrink-0">
          <button
            type="button"
            onClick={saveOpen ? () => setSaveOpen(false) : handleOpenSave}
            aria-expanded={saveOpen}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-sans font-medium transition-colors cursor-pointer ${
              justSaved
                ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-300'
                : saveOpen
                  ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                  : 'bg-[#0B0E14] border-[#262E40] text-slate-200 hover:border-amber-500/70 hover:text-amber-300'
            }`}
          >
            {justSaved ? (
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{justSaved ? '✓' : t.presets.save}</span>
          </button>

          {alertText && (
            <span
              className={`hidden sm:inline font-semibold ${
                health.status === 'critical' ? 'text-red-400' : 'text-amber-300'
              }`}
            >
              ⚠ {alertText}
            </span>
          )}
          <span className="hidden sm:inline text-slate-400">{modeLabel}</span>
          <span aria-hidden="true" className="hidden sm:inline text-slate-600">
            ·
          </span>
          {telemetry.cranking ? (
            <span className="text-amber-400 font-semibold">{t.tach.statusStarter}</span>
          ) : telemetry.limiterActive ? (
            <span className="text-red-400 font-semibold">{t.tach.statusLimiter}</span>
          ) : telemetry.running ? (
            <span className="text-emerald-400 font-medium">{t.tach.statusRunning}</span>
          ) : (
            <span className="text-slate-500">{t.tach.statusOff}</span>
          )}
        </div>
      </div>

      {/* Inline Quick-Save Preset Drawer */}
      {saveOpen && (
        <form
          onSubmit={handleSubmitSave}
          className="px-3 sm:px-4 py-2 bg-[#0B0E14] border-b border-[#1D2330] flex flex-wrap items-center gap-2"
        >
          <label htmlFor="quick-save-preset-name" className="sr-only">
            {t.presets.buildNameAria}
          </label>
          <input
            ref={inputRef}
            id="quick-save-preset-name"
            type="text"
            value={presetName}
            onChange={(e) => setPresetName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setSaveOpen(false);
              }
            }}
            placeholder={t.presets.buildNamePlaceholder}
            className="flex-1 min-w-[180px] bg-[#121620] border border-[#2C3548] rounded-md px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
          />
          <button
            type="submit"
            disabled={!presetName.trim()}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" aria-hidden="true" />
            {t.presets.save}
          </button>
          <button
            type="button"
            onClick={() => setSaveOpen(false)}
            aria-label="Cancel"
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-100 hover:bg-[#19202E] transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </form>
      )}

      {/* Prominent Panoramic Side-Profile Car & Road Simulation */}
      <VehicleRoadCanvas
        config={config}
        telemetryRef={telemetryRef}
        simMode={simMode}
        roadGradePct={roadGradePct}
        brakeActive={brakeActive}
        heightClass="h-[152px] sm:h-[166px]"
        bare
      />
    </section>
  );
};
