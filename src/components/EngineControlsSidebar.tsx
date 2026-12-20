import React, { useState } from 'react';
import {
  EXHAUST_LABELS,
  INDUCTION_LABELS,
  LAYOUT_LABELS,
  LIMITER_LABELS,
  MIC_LABELS,
  SOUND_SIGNATURE_LABELS,
} from '../engine/presets';
import {
  computeEngineHealth,
  DEFECT_PRESETS,
  extractDefects,
  HEALTHY_DEFECTS_PATCH,
  randomizeEngineDefects,
} from '../engine/defects';
import {
  extractConstraintsFromConfig,
  generateRandomHybridEngine,
  generateWildExperimentalEngine,
  hasActiveLabConstraints,
  type LabFuelFilter,
  type LabGeneratorCategory,
  type LabGeneratorConstraints,
  type LabLayoutGroup,
  randomizeSoundTone,
  RESET_SOUND_LAB_PATCH,
} from '../engine/soundRandomizer';
import { trackAnalyticsEvent } from '../lib/analytics';
import {
  CylinderLayout,
  EngineConfig,
  ExhaustType,
  InductionType,
  LimiterType,
  MicPosition,
  SoundSignature,
} from '../engine/types';
import { formatDisplacementLocalized } from '../i18n';
import { useI18n } from '../i18n/I18nContext';

export type SidebarTabId = 'engine' | 'exhaust' | 'induction' | 'lab' | 'defects';

interface EngineControlsSidebarProps {
  config: EngineConfig;
  onChange: (patch: Partial<EngineConfig>) => void;
  onReplaceConfig?: (next: EngineConfig) => void;
  activeTab?: SidebarTabId;
  onTabChange?: (tab: SidebarTabId) => void;
}

interface SliderRowProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  format?: (v: number) => string;
  onChange: (val: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = ({
  id,
  label,
  value,
  min,
  max,
  step,
  unit = '',
  format,
  onChange,
}) => (
  <div className="space-y-1.5">
    <div className="flex items-center justify-between gap-2 text-xs">
      <label htmlFor={id} className="text-slate-300 font-medium">
        {label}
      </label>
      <span className="font-mono-num text-amber-400 font-semibold">
        {format ? format(value) : value}
        {unit && <span className="text-slate-500 ml-1 font-normal">{unit}</span>}
      </span>
    </div>
    <input
      id={id}
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      className="dyno-slider w-full"
    />
  </div>
);

export const EngineControlsSidebar: React.FC<EngineControlsSidebarProps> = ({
  config,
  onChange,
  onReplaceConfig,
  activeTab: externalTab,
  onTabChange,
}) => {
  const { lang, t } = useI18n();
  const [internalTab, setInternalTab] = useState<SidebarTabId>('engine');
  const [labConstraints, setLabConstraints] = useState<LabGeneratorConstraints>({});
  const tab = externalTab ?? internalTab;
  const setTab = (nextTab: SidebarTabId) => {
    setInternalTab(nextTab);
    onTabChange?.(nextTab);
  };
  const hasLabFilters = hasActiveLabConstraints(labConstraints);
  const updateLabConstraint = (patch: Partial<LabGeneratorConstraints>) =>
    setLabConstraints((prev) => ({ ...prev, ...patch }));
  const dispPresets = [0.1, 0.25, 0.5, 0.6, 1.0, 1.5, 2.0, 2.5, 3.0, 3.5, 4.0, 4.4, 5.0, 6.0, 6.7, 8.0, 10.0, 12.0, 15.0, 18.0, 24.0];
  const dispOptions =
    typeof labConstraints.displacementL === 'number' &&
    !dispPresets.some((d) => Math.abs(d - labConstraints.displacementL!) < 0.005)
      ? [...dispPresets, labConstraints.displacementL].sort((a, b) => a - b)
      : dispPresets;

  const applyFullConfig = (next: EngineConfig) => {
    if (onReplaceConfig) {
      onReplaceConfig(next);
    } else {
      onChange(next);
    }
  };

  const handleLayoutChange = (layout: CylinderLayout) => {
    const patch: Partial<EngineConfig> = { layout };
    if (layout === 'rotary' && config.cylinders > 3) patch.cylinders = 2;
    if (layout === 'two_stroke' && config.cylinders > 4) patch.cylinders = 1;
    if ((layout === 'v_crossplane' || layout === 'v_flatplane') && config.cylinders < 6) {
      patch.cylinders = 8;
    }
    if ((layout === 'boxer_uel' || layout === 'boxer_el') && config.cylinders % 2 !== 0) {
      patch.cylinders = 4;
    }
    onChange(patch);
  };

  return (
    <aside
      aria-label={t.tabs.sidebarAria}
      className="bg-[#11141B] border border-[#232836] rounded-lg flex flex-col overflow-hidden"
    >
      {/* Segmented Parameter Rack Tabs */}
      <div className="p-2 border-b border-[#232836] bg-[#0D1017]">
        {(() => {
          const health = computeEngineHealth(config);
          return (
            <div role="tablist" aria-label={t.tabs.ariaLabel} className="grid grid-cols-5 gap-1">
              {[
                { id: 'engine' as const, label: t.tabs.engine },
                { id: 'exhaust' as const, label: t.tabs.exhaust },
                { id: 'induction' as const, label: t.tabs.induction },
                { id: 'lab' as const, label: t.tabs.lab },
                { id: 'defects' as const, label: t.tabs.defects },
              ].map((item) => {
                const isDefectAlert = item.id === 'defects' && health.activeCount > 0;
                const isSelected = tab === item.id;
                return (
                  <button
                    key={item.id}
                    role="tab"
                    aria-selected={isSelected}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`relative px-0.5 py-2 text-[10px] font-semibold rounded transition-colors whitespace-nowrap truncate shrink-0 cursor-pointer ${
                      isSelected
                        ? item.id === 'defects' && health.status === 'critical'
                          ? 'bg-red-500 text-slate-950'
                          : 'bg-amber-500 text-slate-950'
                        : isDefectAlert
                          ? 'text-red-400 bg-red-500/10 hover:bg-red-500/20'
                          : 'text-slate-400 hover:text-slate-100 hover:bg-[#191E2A]'
                    }`}
                  >
                    {item.label}
                    {isDefectAlert && !isSelected && (
                      <span
                        aria-hidden="true"
                        className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-red-500"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          );
        })()}
      </div>

      {/* Rack Body */}
      <div className="p-3.5 space-y-3.5 overflow-y-auto max-h-[830px]">
        {tab === 'engine' && (
          <>
            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-slate-400">{t.sidebar.blockConfig}</h3>
              <div className="space-y-1.5">
                <label htmlFor="engine-layout" className="block text-xs text-slate-300 font-medium">
                  {t.sidebar.layoutType}
                </label>
                <select
                  id="engine-layout"
                  value={config.layout}
                  onChange={(e) => handleLayoutChange(e.target.value as CylinderLayout)}
                  className="w-full bg-[#0A0C10] border border-[#2A3142] rounded px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                >
                  {(Object.keys(LAYOUT_LABELS) as CylinderLayout[]).map((key) => (
                    <option key={key} value={key}>
                      {t.enums.layout[key]}
                    </option>
                  ))}
                </select>
              </div>

              <SliderRow
                id="cylinders-slider"
                label={config.layout === 'rotary' ? t.sidebar.rotors : t.sidebar.cylinders}
                value={config.cylinders}
                min={1}
                max={config.layout === 'rotary' ? 4 : 12}
                step={1}
                unit={config.layout === 'rotary' ? t.units.rotShort : t.units.cylShort}
                onChange={(v) => onChange({ cylinders: v })}
              />

              <SliderRow
                id="displacement-slider"
                label={t.sidebar.displacement}
                value={config.displacementL}
                min={0.05}
                max={24.0}
                step={0.05}
                format={(v) => formatDisplacementLocalized(v, t)}
                onChange={(v) => onChange({ displacementL: v })}
              />

              <label className="flex items-center justify-between gap-3 pt-1 cursor-pointer">
                <span className="text-xs text-slate-300 font-medium">{t.sidebar.dieselCycle}</span>
                <input
                  type="checkbox"
                  checked={config.isDiesel}
                  onChange={(e) => onChange({ isDiesel: e.target.checked })}
                  className="w-4 h-4 accent-amber-500 rounded"
                />
              </label>
            </div>

            <div className="pt-4 border-t border-[#232836] space-y-3">
              <h3 className="text-xs font-semibold text-slate-400">{t.sidebar.rpmAndLimiter}</h3>

              <SliderRow
                id="idle-rpm-slider"
                label={t.sidebar.idleRpm}
                value={config.idleRpm}
                min={420}
                max={3200}
                step={20}
                unit={t.units.rpm}
                onChange={(v) => onChange({ idleRpm: Math.min(v, config.redlineRpm - 800) })}
              />

              <SliderRow
                id="redline-rpm-slider"
                label={t.sidebar.redlineRpm}
                value={config.redlineRpm}
                min={1800}
                max={14000}
                step={100}
                unit={t.units.rpm}
                onChange={(v) =>
                  onChange({
                    redlineRpm: v,
                    maxGaugeRpm: Math.ceil((v + 1000) / 1000) * 1000,
                  })
                }
              />

              <div className="space-y-1.5">
                <span className="block text-xs text-slate-300 font-medium">{t.sidebar.limiterType}</span>
                <div className="grid grid-cols-3 gap-1">
                  {(Object.keys(LIMITER_LABELS) as LimiterType[]).map((lt) => (
                    <button
                      key={lt}
                      type="button"
                      onClick={() => onChange({ limiterType: lt })}
                      className={`px-2 py-1.5 text-[11px] font-medium rounded border transition-colors whitespace-nowrap truncate cursor-pointer ${
                        config.limiterType === lt
                          ? 'bg-amber-500/15 border-amber-500 text-amber-300'
                          : 'bg-[#0A0C10] border-[#232836] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {t.enums.limiterShort[lt]}
                    </button>
                  ))}
                </div>
              </div>

              <SliderRow
                id="limiter-hz-slider"
                label={t.sidebar.limiterHz}
                value={config.limiterCutHz}
                min={8}
                max={38}
                step={1}
                unit={t.units.hz}
                onChange={(v) => onChange({ limiterCutHz: v })}
              />

              <SliderRow
                id="limiter-bounce-slider"
                label={t.sidebar.limiterBounce}
                value={config.limiterBounceRpm}
                min={100}
                max={500}
                step={10}
                unit={t.units.rpm}
                onChange={(v) => onChange({ limiterBounceRpm: v })}
              />
            </div>

            <div className="pt-4 border-t border-[#232836] space-y-3">
              <h3 className="text-xs font-semibold text-slate-400">{t.sidebar.mechanicsChar}</h3>
              <SliderRow
                id="inertia-slider"
                label={t.sidebar.flywheelInertia}
                value={config.flywheelInertia}
                min={0.14}
                max={1.0}
                step={0.02}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(v) => onChange({ flywheelInertia: v })}
              />
              <SliderRow
                id="roughness-slider"
                label={t.sidebar.camChop}
                value={config.roughness}
                min={0}
                max={1}
                step={0.02}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(v) => onChange({ roughness: v })}
              />
              <SliderRow
                id="crispness-slider"
                label={t.sidebar.valvetrainCrisp}
                value={config.valvetrainCrispness}
                min={0}
                max={1}
                step={0.02}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(v) => onChange({ valvetrainCrispness: v })}
              />
            </div>
          </>
        )}

        {tab === 'exhaust' && (
          <>
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-slate-400">{t.sidebar.micPosition}</h3>
              <div className="grid grid-cols-2 gap-1.5">
                {(Object.keys(MIC_LABELS) as MicPosition[]).map((mic) => (
                  <button
                    key={mic}
                    type="button"
                    onClick={() => onChange({ micPosition: mic })}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded border transition-colors whitespace-nowrap truncate cursor-pointer ${
                      (config.micPosition ?? 'chase') === mic
                        ? 'bg-amber-500/15 border-amber-500 text-amber-300'
                        : 'bg-[#0A0C10] border-[#232836] text-slate-300 hover:border-[#364057]'
                    }`}
                  >
                    {t.enums.mic[mic]}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-[#232836] space-y-2">
              <label htmlFor="sound-signature-select" className="block text-xs font-semibold text-slate-400">
                {t.sidebar.realEngineVoice}
              </label>
              <select
                id="sound-signature-select"
                value={config.soundSignature ?? 'default'}
                onChange={(e) => onChange({ soundSignature: e.target.value as SoundSignature })}
                className="w-full bg-[#0A0C10] border border-[#2A3142] rounded px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
              >
                {(Object.keys(SOUND_SIGNATURE_LABELS) as SoundSignature[]).map((sig) => (
                  <option key={sig} value={sig}>
                    {t.enums.signature[sig]}
                  </option>
                ))}
              </select>
            </div>

            <div className="pt-4 border-t border-[#232836] space-y-3">
              <h3 className="text-xs font-semibold text-slate-400">{t.sidebar.exhaustSystem}</h3>
              <div className="grid grid-cols-1 gap-1.5">
                {(Object.keys(EXHAUST_LABELS) as ExhaustType[]).map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    onClick={() => onChange({ exhaustType: ex })}
                    className={`w-full text-left px-3 py-2 text-xs font-medium rounded border transition-colors cursor-pointer ${
                      config.exhaustType === ex
                        ? 'bg-amber-500/15 border-amber-500 text-amber-300'
                        : 'bg-[#0A0C10] border-[#232836] text-slate-300 hover:border-[#364057]'
                    }`}
                  >
                    {t.enums.exhaust[ex]}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-[#232836] space-y-3">
              <h3 className="text-xs font-semibold text-slate-400">{t.sidebar.pipeBassAcoustics}</h3>
              <SliderRow
                id="punch-slider"
                label={t.sidebar.combustionPunch}
                value={config.combustionPunch}
                min={0.2}
                max={1.0}
                step={0.02}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(v) => onChange({ combustionPunch: v })}
              />
              <SliderRow
                id="header-length-slider"
                label={t.sidebar.headerLength}
                value={config.headerLength}
                min={0.15}
                max={1.0}
                step={0.02}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(v) => onChange({ headerLength: v })}
              />
              <SliderRow
                id="resonance-slider"
                label={t.sidebar.exhaustResonance}
                value={config.exhaustResonance}
                min={0.1}
                max={0.95}
                step={0.02}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(v) => onChange({ exhaustResonance: v })}
              />
              <SliderRow
                id="muffler-slider"
                label={t.sidebar.mufflerDamping}
                value={config.mufflerDamping}
                min={0}
                max={0.95}
                step={0.02}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(v) => onChange({ mufflerDamping: v })}
              />
              <SliderRow
                id="pops-slider"
                label={t.sidebar.popsAndBangs}
                value={config.popsAndBangs}
                min={0}
                max={1}
                step={0.02}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(v) => onChange({ popsAndBangs: v })}
              />
              <SliderRow
                id="intake-slider"
                label={t.sidebar.intakeRoar}
                value={config.intakeRoar}
                min={0}
                max={1}
                step={0.02}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(v) => onChange({ intakeRoar: v })}
              />
            </div>
          </>
        )}

        {tab === 'induction' && (
          <>
            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-slate-400">{t.sidebar.forcedInduction}</h3>
              <div className="grid grid-cols-3 gap-1">
                {(Object.keys(INDUCTION_LABELS) as InductionType[]).map((ind) => (
                  <button
                    key={ind}
                    type="button"
                    onClick={() =>
                      onChange({
                        inductionType: ind,
                        boostMaxBar: ind === 'na' ? 0 : Math.max(0.8, config.boostMaxBar || 1.4),
                      })
                    }
                    className={`px-2 py-2 text-[11px] font-medium rounded border transition-colors whitespace-nowrap truncate cursor-pointer ${
                      config.inductionType === ind
                        ? 'bg-amber-500/15 border-amber-500 text-amber-300'
                        : 'bg-[#0A0C10] border-[#232836] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {t.enums.induction[ind]}
                  </button>
                ))}
              </div>

              {config.inductionType !== 'na' && (
                <>
                  <SliderRow
                    id="boost-slider"
                    label={t.sidebar.peakBoost}
                    value={config.boostMaxBar}
                    min={0.4}
                    max={2.8}
                    step={0.05}
                    unit={t.units.bar}
                    format={(v) => v.toFixed(2)}
                    onChange={(v) => onChange({ boostMaxBar: v })}
                  />

                  {config.inductionType === 'turbo' && (
                    <div className="space-y-1.5">
                      <span className="block text-xs text-slate-300 font-medium">{t.sidebar.bovSound}</span>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => onChange({ bovStyle: 'pssh' })}
                          className={`px-3 py-1.5 text-xs font-medium rounded border transition-colors cursor-pointer ${
                            config.bovStyle === 'pssh'
                              ? 'bg-sky-500/15 border-sky-400 text-sky-300'
                              : 'bg-[#0A0C10] border-[#232836] text-slate-400'
                          }`}
                        >
                          {t.sidebar.bovPssh}
                        </button>
                        <button
                          type="button"
                          onClick={() => onChange({ bovStyle: 'flutter' })}
                          className={`px-3 py-1.5 text-xs font-medium rounded border transition-colors cursor-pointer ${
                            config.bovStyle === 'flutter'
                              ? 'bg-sky-500/15 border-sky-400 text-sky-300'
                              : 'bg-[#0A0C10] border-[#232836] text-slate-400'
                          }`}
                        >
                          {t.sidebar.bovFlutter}
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="pt-4 border-t border-[#232836] space-y-3">
              <h3 className="text-xs font-semibold text-slate-400">{t.sidebar.dynamicsDrivetrain}</h3>
              <SliderRow
                id="torque-slider"
                label={t.sidebar.peakTorque}
                value={config.peakTorqueNm}
                min={4}
                max={3500}
                step={10}
                unit={t.units.nm}
                onChange={(v) => onChange({ peakTorqueNm: v })}
              />
              <SliderRow
                id="final-drive-slider"
                label={t.sidebar.finalDrive}
                value={config.finalDrive}
                min={2.6}
                max={5.4}
                step={0.05}
                format={(v) => v.toFixed(2)}
                onChange={(v) => onChange({ finalDrive: v })}
              />
              <SliderRow
                id="mass-slider"
                label={t.sidebar.vehicleMass}
                value={config.vehicleMassKg}
                min={50}
                max={65000}
                step={50}
                unit={t.units.kg}
                onChange={(v) => onChange({ vehicleMassKg: v })}
              />
            </div>
          </>
        )}

        {tab === 'lab' && (
          <>
            {/* Smart Randomizer Controls */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-slate-400">{t.sidebar.inventSound}</h3>
                <button
                  type="button"
                  onClick={() => onChange(RESET_SOUND_LAB_PATCH)}
                  className="text-[11px] text-slate-400 hover:text-amber-400 transition-colors cursor-pointer"
                >
                  {t.sidebar.resetTone}
                </button>
              </div>
              <div className="bg-[#0A0C10] border border-[#232836] rounded p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-300">{t.sidebar.genFilterTitle}</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setLabConstraints(extractConstraintsFromConfig(config))}
                      className="text-[10px] font-medium text-sky-400 hover:text-sky-300 transition-colors cursor-pointer"
                    >
                      {t.sidebar.genFromCurrent}
                    </button>
                    {hasLabFilters && (
                      <button
                        type="button"
                        onClick={() => setLabConstraints({})}
                        className="text-[10px] font-medium text-slate-400 hover:text-amber-400 transition-colors cursor-pointer"
                      >
                        {t.sidebar.genResetFilter}
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-1">
                  <label htmlFor="lab-gen-category" className="block text-[10px] text-slate-400">
                    {t.sidebar.genCategory}
                  </label>
                  <select
                    id="lab-gen-category"
                    value={labConstraints.category ?? 'any'}
                    onChange={(e) => updateLabConstraint({ category: e.target.value as LabGeneratorCategory })}
                    className={`w-full bg-[#11141B] border rounded px-2 py-1 text-[11px] focus:outline-none focus:border-amber-500 ${
                      labConstraints.category && labConstraints.category !== 'any'
                        ? 'border-amber-500/70 text-amber-200'
                        : 'border-[#2A3142] text-slate-200'
                    }`}
                  >
                    <option value="any">{t.sidebar.genAny}</option>
                    <option value="auto">{t.sidebar.genCatAuto}</option>
                    <option value="tractor">{t.sidebar.genCatTractor}</option>
                    <option value="heavy_truck">{t.sidebar.genCatHeavyTruck}</option>
                    <option value="monster">{t.sidebar.genCatMonster}</option>
                    <option value="moto">{t.sidebar.genCatMoto}</option>
                    <option value="small_tool">{t.sidebar.genCatSmallTool}</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <div className="space-y-1">
                    <label htmlFor="lab-gen-fuel" className="block text-[10px] text-slate-400">
                      {t.sidebar.genFuel}
                    </label>
                    <select
                      id="lab-gen-fuel"
                      value={labConstraints.fuel ?? 'any'}
                      onChange={(e) => updateLabConstraint({ fuel: e.target.value as LabFuelFilter })}
                      className={`w-full bg-[#11141B] border rounded px-2 py-1 text-[11px] focus:outline-none focus:border-amber-500 ${
                        labConstraints.fuel && labConstraints.fuel !== 'any'
                          ? 'border-amber-500/70 text-amber-200'
                          : 'border-[#2A3142] text-slate-200'
                      }`}
                    >
                      <option value="any">{t.sidebar.genAny}</option>
                      <option value="petrol">{t.sidebar.genFuelPetrol}</option>
                      <option value="diesel">{t.sidebar.genFuelDiesel}</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="lab-gen-induction" className="block text-[10px] text-slate-400">
                      {t.sidebar.genInduction}
                    </label>
                    <select
                      id="lab-gen-induction"
                      value={labConstraints.induction ?? 'any'}
                      onChange={(e) => updateLabConstraint({ induction: e.target.value as 'any' | InductionType })}
                      className={`w-full bg-[#11141B] border rounded px-2 py-1 text-[11px] focus:outline-none focus:border-amber-500 ${
                        labConstraints.induction && labConstraints.induction !== 'any'
                          ? 'border-amber-500/70 text-amber-200'
                          : 'border-[#2A3142] text-slate-200'
                      }`}
                    >
                      <option value="any">{t.sidebar.genAny}</option>
                      <option value="na">{t.enums.induction.na}</option>
                      <option value="turbo">{t.enums.induction.turbo}</option>
                      <option value="supercharger">{t.enums.induction.supercharger}</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <div className="space-y-1">
                    <label htmlFor="lab-gen-layout" className="block text-[10px] text-slate-400">
                      {t.sidebar.genLayout}
                    </label>
                    <select
                      id="lab-gen-layout"
                      value={labConstraints.layoutGroup ?? 'any'}
                      onChange={(e) => updateLabConstraint({ layoutGroup: e.target.value as LabLayoutGroup })}
                      className={`w-full bg-[#11141B] border rounded px-2 py-1 text-[11px] focus:outline-none focus:border-amber-500 ${
                        labConstraints.layoutGroup && labConstraints.layoutGroup !== 'any'
                          ? 'border-amber-500/70 text-amber-200'
                          : 'border-[#2A3142] text-slate-200'
                      }`}
                    >
                      <option value="any">{t.sidebar.genAny}</option>
                      <option value="inline">{t.sidebar.genLayoutInline}</option>
                      <option value="v">{t.sidebar.genLayoutV}</option>
                      <option value="boxer">{t.sidebar.genLayoutBoxer}</option>
                      <option value="rotary">{t.sidebar.genLayoutRotary}</option>
                      <option value="two_stroke">{t.sidebar.genLayout2T}</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="lab-gen-cylinders" className="block text-[10px] text-slate-400">
                      {t.sidebar.genCylinders}
                    </label>
                    <select
                      id="lab-gen-cylinders"
                      value={typeof labConstraints.cylinders === 'number' ? String(labConstraints.cylinders) : 'any'}
                      onChange={(e) =>
                        updateLabConstraint({
                          cylinders: e.target.value === 'any' ? 'any' : parseInt(e.target.value, 10),
                        })
                      }
                      className={`w-full bg-[#11141B] border rounded px-2 py-1 text-[11px] focus:outline-none focus:border-amber-500 ${
                        typeof labConstraints.cylinders === 'number'
                          ? 'border-amber-500/70 text-amber-200'
                          : 'border-[#2A3142] text-slate-200'
                      }`}
                    >
                      <option value="any">{t.sidebar.genAny}</option>
                      {[1, 2, 3, 4, 5, 6, 8, 10, 12].map((n) => (
                        <option key={n} value={n}>
                          {n} {t.units.cylShort}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label htmlFor="lab-gen-disp" className="block text-[10px] text-slate-400">
                    {t.sidebar.genDisplacement}
                  </label>
                  <select
                    id="lab-gen-disp"
                    value={typeof labConstraints.displacementL === 'number' ? String(labConstraints.displacementL) : 'any'}
                    onChange={(e) =>
                      updateLabConstraint({
                        displacementL: e.target.value === 'any' ? null : parseFloat(e.target.value),
                      })
                    }
                    className={`w-full bg-[#11141B] border rounded px-2 py-1 text-[11px] focus:outline-none focus:border-amber-500 ${
                      typeof labConstraints.displacementL === 'number'
                        ? 'border-amber-500/70 text-amber-200'
                        : 'border-[#2A3142] text-slate-200'
                    }`}
                  >
                    <option value="any">{t.sidebar.genAny}</option>
                    {dispOptions.map((liters) => (
                      <option key={liters} value={String(liters)}>
                        {formatDisplacementLocalized(liters, t)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const next = generateRandomHybridEngine(config, Math.random, labConstraints);
                    applyFullConfig(next);
                    void trackAnalyticsEvent({
                      eventType: 'lab_generate',
                      presetId: next.id,
                      presetName: next.name,
                      mode: 'hybrid',
                      source: 'lab',
                      lang,
                    });
                  }}
                  className="w-full px-3 py-2 text-xs font-semibold rounded bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer text-left flex items-center justify-between"
                >
                  <span>{t.sidebar.randomHybrid}</span>
                  <span className="text-[10px] font-mono-num opacity-80">A × B</span>
                </button>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onChange(randomizeSoundTone(config));
                      void trackAnalyticsEvent({
                        eventType: 'lab_generate',
                        presetId: config.id,
                        presetName: config.name,
                        mode: 'tone',
                        source: 'lab',
                        lang,
                      });
                    }}
                    className="px-2.5 py-2 text-xs font-medium rounded border border-[#2D3548] bg-[#0A0C10] text-slate-200 hover:border-amber-500/70 hover:text-amber-300 transition-colors cursor-pointer"
                  >
                    {t.sidebar.randomTone}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = generateWildExperimentalEngine(config, Math.random, labConstraints);
                      applyFullConfig(next);
                      void trackAnalyticsEvent({
                        eventType: 'lab_generate',
                        presetId: next.id,
                        presetName: next.name,
                        mode: 'wild',
                        source: 'lab',
                        lang,
                      });
                    }}
                    className="px-2.5 py-2 text-xs font-medium rounded border border-[#2D3548] bg-[#0A0C10] text-slate-200 hover:border-rose-500/70 hover:text-rose-300 transition-colors cursor-pointer"
                  >
                    {t.sidebar.fullChaos}
                  </button>
                </div>
              </div>
            </div>

            {/* Real-Engine Voiceprint Morphing A <-> B */}
            <div className="pt-3 border-t border-[#232836] space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-400">{t.sidebar.morphRealEngines}</h3>
              <div className="space-y-1">
                <label htmlFor="lab-primary-sig" className="block text-xs text-slate-300 font-medium">
                  {t.sidebar.primaryVoiceA}
                </label>
                <select
                  id="lab-primary-sig"
                  value={config.soundSignature ?? 'default'}
                  onChange={(e) => onChange({ soundSignature: e.target.value as SoundSignature })}
                  className="w-full bg-[#0A0C10] border border-[#2A3142] rounded px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                >
                  {(Object.keys(SOUND_SIGNATURE_LABELS) as SoundSignature[]).map((sig) => (
                    <option key={sig} value={sig}>
                      {t.enums.signature[sig]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="lab-secondary-sig" className="block text-xs text-slate-300 font-medium">
                  {t.sidebar.blendVoiceB}
                </label>
                <select
                  id="lab-secondary-sig"
                  value={config.secondarySignature ?? 'none'}
                  onChange={(e) => {
                    const val = e.target.value as SoundSignature | 'none';
                    onChange({
                      secondarySignature: val,
                      signatureBlend: val === 'none' ? 0 : Math.max(0.35, config.signatureBlend ?? 0),
                    });
                  }}
                  className="w-full bg-[#0A0C10] border border-[#2A3142] rounded px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                >
                  <option value="none">{t.sidebar.noBlend}</option>
                  {(Object.keys(SOUND_SIGNATURE_LABELS) as SoundSignature[]).map((sig) => (
                    <option key={sig} value={sig}>
                      {t.enums.signature[sig]}
                    </option>
                  ))}
                </select>
              </div>

              <SliderRow
                id="lab-blend-slider"
                label={t.sidebar.balanceAB}
                value={config.secondarySignature && config.secondarySignature !== 'none' ? (config.signatureBlend ?? 0.5) : 0}
                min={0}
                max={1}
                step={0.05}
                format={(v) => `${Math.round((1 - v) * 100)} / ${Math.round(v * 100)}%`}
                onChange={(v) => onChange({ signatureBlend: v })}
              />
            </div>

            {/* 3-Band Studio EQ & Exhaust Character Sculptor */}
            <div className="pt-3 border-t border-[#232836] space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-400">{t.sidebar.studioEqChar}</h3>

              <SliderRow
                id="lab-bass-slider"
                label={t.sidebar.bassSub}
                value={config.bassGainDb ?? 0}
                min={-12}
                max={14}
                step={0.5}
                unit={t.units.db}
                format={(v) => (v > 0 ? `+${v.toFixed(1)}` : v.toFixed(1))}
                onChange={(v) => onChange({ bassGainDb: v })}
              />

              <SliderRow
                id="lab-mid-slider"
                label={t.sidebar.midGrowl}
                value={config.midGrowlDb ?? 0}
                min={-12}
                max={12}
                step={0.5}
                unit={t.units.db}
                format={(v) => (v > 0 ? `+${v.toFixed(1)}` : v.toFixed(1))}
                onChange={(v) => onChange({ midGrowlDb: v })}
              />

              <SliderRow
                id="lab-rasp-slider"
                label={t.sidebar.topRasp}
                value={config.raspGainDb ?? 0}
                min={-12}
                max={14}
                step={0.5}
                unit={t.units.db}
                format={(v) => (v > 0 ? `+${v.toFixed(1)}` : v.toFixed(1))}
                onChange={(v) => onChange({ raspGainDb: v })}
              />

              <SliderRow
                id="lab-subharm-slider"
                label={t.sidebar.subHarmonic}
                value={config.subHarmonicBoost ?? 0.35}
                min={0}
                max={1}
                step={0.05}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(v) => onChange({ subHarmonicBoost: v })}
              />

              <SliderRow
                id="lab-rip-slider"
                label={t.sidebar.exhaustRip}
                value={config.exhaustRip ?? 0.35}
                min={0}
                max={1}
                step={0.05}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(v) => onChange({ exhaustRip: v })}
              />

              <SliderRow
                id="lab-sat-slider"
                label={t.sidebar.exhaustSat}
                value={config.exhaustSaturation ?? 0.5}
                min={0}
                max={1}
                step={0.05}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={(v) => onChange({ exhaustSaturation: v })}
              />

              <SliderRow
                id="lab-pitch-slider"
                label={t.sidebar.pitchShift}
                value={config.pitchShiftSemitones ?? 0}
                min={-6}
                max={6}
                step={0.5}
                unit={t.units.semitones}
                format={(v) => (v > 0 ? `+${v.toFixed(1)}` : v.toFixed(1))}
                onChange={(v) => onChange({ pitchShiftSemitones: v })}
              />
            </div>
          </>
        )}

        {tab === 'defects' &&
          (() => {
            const defects = extractDefects(config);
            const health = computeEngineHealth(config);
            const alertText = health.alertKey ? t.enums.defectAlerts[health.alertKey] : null;
            const healthBarColor =
              health.status === 'critical'
                ? 'bg-red-500'
                : health.status === 'warn'
                  ? 'bg-amber-400'
                  : 'bg-emerald-500';
            const healthTextColor =
              health.status === 'critical'
                ? 'text-red-400'
                : health.status === 'warn'
                  ? 'text-amber-400'
                  : 'text-emerald-400';

            return (
              <>
                {/* Engine Health & Quick Repair Header */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-slate-300">{t.sidebar.engineHealth}</h3>
                    <span className={`font-mono-num text-xs font-bold ${healthTextColor}`}>
                      {health.score}% {alertText ? `· ${alertText}` : `· ${t.sidebar.statusOk}`}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[#0A0C10] border border-[#232836] overflow-hidden">
                    <div
                      className={`h-full transition-all duration-200 ${healthBarColor}`}
                      style={{ width: `${Math.max(4, health.score)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => onChange(randomizeEngineDefects())}
                      className="flex-1 px-2.5 py-1.5 text-xs font-medium rounded border border-[#2D3548] bg-[#0A0C10] text-slate-200 hover:border-amber-500/70 hover:text-amber-300 transition-colors cursor-pointer"
                    >
                      {t.sidebar.randomFault}
                    </button>
                    <button
                      type="button"
                      onClick={() => onChange({ ...HEALTHY_DEFECTS_PATCH })}
                      className="px-2.5 py-1.5 text-xs font-medium rounded border border-[#2D3548] bg-[#0A0C10] text-emerald-400 hover:border-emerald-500/60 transition-colors cursor-pointer"
                    >
                      {t.sidebar.repairAll}
                    </button>
                  </div>
                </div>

                {/* One-click Mechanical Failure Scenarios */}
                <div className="pt-3 border-t border-[#232836] space-y-2">
                  <h3 className="text-xs font-semibold text-slate-400">{t.sidebar.faultScenarios}</h3>
                  <div className="grid grid-cols-1 gap-1.5">
                    {DEFECT_PRESETS.map((preset) => {
                      const loc = t.enums.defectPresets[preset.id];
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => onChange({ ...preset.patch })}
                          className={`w-full text-left px-2.5 py-1.5 rounded border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                            preset.severity === 'critical'
                              ? 'bg-red-950/25 border-red-900/60 hover:border-red-500 text-red-200'
                              : preset.severity === 'warn'
                                ? 'bg-[#0A0C10] border-[#262E40] hover:border-amber-500/70 text-slate-200'
                                : 'bg-[#0A0C10] border-[#232836] hover:border-emerald-500/60 text-emerald-300'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold truncate">{loc?.label ?? preset.label}</div>
                            <div className="text-[10px] text-slate-400 truncate">{loc?.shortNote ?? preset.shortNote}</div>
                          </div>
                          <span
                            className={`text-[10px] font-mono-num shrink-0 ${
                              preset.severity === 'critical'
                                ? 'text-red-400'
                                : preset.severity === 'warn'
                                  ? 'text-amber-400'
                                  : 'text-emerald-400'
                            }`}
                          >
                            {preset.severity === 'critical'
                              ? t.sidebar.sevCrit
                              : preset.severity === 'warn'
                                ? t.sidebar.sevWarn
                                : t.sidebar.sevOk}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Individual Defect Severity Sliders */}
                <div className="pt-3 border-t border-[#232836] space-y-2.5">
                  <h3 className="text-xs font-semibold text-slate-400">{t.sidebar.defectTuning}</h3>

                  <SliderRow
                    id="defect-misfire-slider"
                    label={t.sidebar.defectMisfire}
                    value={defects.misfireSeverity}
                    min={0}
                    max={1}
                    step={0.05}
                    format={(v) => `${Math.round(v * 100)}%`}
                    onChange={(v) => onChange({ misfireSeverity: v })}
                  />

                  <SliderRow
                    id="defect-rodknock-slider"
                    label={t.sidebar.defectRodKnock}
                    value={defects.rodKnock}
                    min={0}
                    max={1}
                    step={0.05}
                    format={(v) => `${Math.round(v * 100)}%`}
                    onChange={(v) => onChange({ rodKnock: v })}
                  />

                  <SliderRow
                    id="defect-tick-slider"
                    label={t.sidebar.defectValvetrain}
                    value={defects.valvetrainTick}
                    min={0}
                    max={1}
                    step={0.05}
                    format={(v) => `${Math.round(v * 100)}%`}
                    onChange={(v) => onChange({ valvetrainTick: v })}
                  />

                  <SliderRow
                    id="defect-squeal-slider"
                    label={t.sidebar.defectBeltSqueal}
                    value={defects.beltSqueal}
                    min={0}
                    max={1}
                    step={0.05}
                    format={(v) => `${Math.round(v * 100)}%`}
                    onChange={(v) => onChange({ beltSqueal: v })}
                  />

                  <SliderRow
                    id="defect-leak-slider"
                    label={t.sidebar.defectExhaustLeak}
                    value={defects.exhaustLeak}
                    min={0}
                    max={1}
                    step={0.05}
                    format={(v) => `${Math.round(v * 100)}%`}
                    onChange={(v) => onChange({ exhaustLeak: v })}
                  />

                  <SliderRow
                    id="defect-grind-slider"
                    label={t.sidebar.defectBearingGrind}
                    value={defects.bearingGrind}
                    min={0}
                    max={1}
                    step={0.05}
                    format={(v) => `${Math.round(v * 100)}%`}
                    onChange={(v) => onChange({ bearingGrind: v })}
                  />
                </div>
              </>
            );
          })()}
      </div>
    </aside>
  );
};
