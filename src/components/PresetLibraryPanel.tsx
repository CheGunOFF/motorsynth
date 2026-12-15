import React, { useRef, useState } from 'react';
import { Download, Save, Trash2, Upload } from 'lucide-react';
import { ENGINE_PRESETS, PRESET_GROUP_LABELS } from '../engine/presets';
import { triggerFileDownload } from '../engine/exporter';
import { EngineConfig, PresetGroup, SavedPreset } from '../engine/types';
import { formatDisplacementLocalized, getPresetLocalized } from '../i18n';
import { useI18n } from '../i18n/I18nContext';

interface PresetLibraryPanelProps {
  activeConfig: EngineConfig;
  savedPresets: SavedPreset[];
  onSelectPreset: (config: EngineConfig) => void;
  onSavePreset: (name: string) => void;
  onDeletePreset: (id: string) => void;
  onImportPreset: (config: EngineConfig) => void;
}

export const PresetLibraryPanel: React.FC<PresetLibraryPanelProps> = ({
  activeConfig,
  savedPresets,
  onSelectPreset,
  onSavePreset,
  onDeletePreset,
  onImportPreset,
}) => {
  const { lang, t } = useI18n();
  const [activeGroup, setActiveGroup] = useState<'all' | PresetGroup>('all');
  const [presetName, setPresetName] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const visiblePresets =
    activeGroup === 'all'
      ? ENGINE_PRESETS
      : ENGINE_PRESETS.filter((p) => (p.presetGroup ?? 'auto') === activeGroup);

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = presetName.trim();
    if (!trimmed) return;
    onSavePreset(trimmed);
    setPresetName('');
  };

  const handleExportJson = () => {
    const slug = activeConfig.name.toLowerCase().replace(/[^a-zа-я0-9]+/gi, '_');
    triggerFileDownload(JSON.stringify(activeConfig, null, 2), `${slug}_preset.json`, 'application/json');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed || typeof parsed.cylinders !== 'number' || typeof parsed.redlineRpm !== 'number') {
          setImportError(t.presets.importBadFormat);
          return;
        }
        setImportError(null);
        onImportPreset({ ...activeConfig, ...parsed, id: `imported-${Date.now()}` });
      } catch {
        setImportError(t.presets.importReadError);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <section
      id="presets-section"
      aria-label={t.presets.sectionAria}
      className="space-y-5 scroll-mt-20"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-100">{t.presets.title}</h2>
          <p className="text-xs text-slate-400 mt-1">{t.presets.subtitle}</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded bg-[#11141B] border border-[#232836] text-slate-300 hover:border-amber-500/60 hover:text-slate-100 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            {t.presets.exportJson}
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded bg-[#11141B] border border-[#232836] text-slate-300 hover:border-amber-500/60 hover:text-slate-100 transition-colors cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            {t.presets.importJson}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>
      </div>

      {/* Category Filter Bar */}
      <div
        role="group"
        aria-label={t.presets.filterAria}
        className="flex flex-wrap items-center gap-1.5"
      >
        {(Object.keys(PRESET_GROUP_LABELS) as ('all' | PresetGroup)[]).map((groupKey) => {
          const isSelected = activeGroup === groupKey;
          const label =
            groupKey === 'all'
              ? `${t.enums.presetGroup.all} (${ENGINE_PRESETS.length})`
              : t.enums.presetGroup[groupKey];
          return (
            <button
              key={groupKey}
              type="button"
              onClick={() => setActiveGroup(groupKey)}
              aria-pressed={isSelected}
              className={`px-3 py-1.5 text-xs font-medium rounded border transition-colors whitespace-nowrap cursor-pointer ${
                isSelected
                  ? 'bg-amber-500 text-slate-950 border-amber-500 font-semibold'
                  : 'bg-[#11141B] border-[#232836] text-slate-300 hover:border-[#374157] hover:text-slate-100'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {importError && (
        <p role="alert" className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded px-3 py-2">
          {importError}
        </p>
      )}

      {/* Built-In ICE & Machinery Presets Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
        {visiblePresets.map((preset) => {
          const isActive = activeConfig.id === preset.id;
          const loc = getPresetLocalized(preset, lang);
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onSelectPreset(preset)}
              aria-pressed={isActive}
              className={`text-left p-4 rounded-lg border transition-colors flex flex-col justify-between gap-2.5 cursor-pointer ${
                isActive
                  ? 'bg-[#171C27] border-amber-500'
                  : 'bg-[#11141B] border-[#232836] hover:border-[#374157] hover:bg-[#141822]'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-100 truncate">{loc.name}</span>
                  <span className="font-mono-num text-[11px] font-semibold text-amber-400 shrink-0">
                    {preset.redlineRpm}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {loc.category} · {t.enums.induction[preset.inductionType]}
                </div>
                <p className="text-xs text-slate-400 mt-2 leading-relaxed line-clamp-2">
                  {loc.description}
                </p>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[#1E2432] text-[11px] text-slate-500 font-mono-num">
                <span>
                  {formatDisplacementLocalized(preset.displacementL, t)} · {preset.peakPowerHp} {t.units.hp}
                </span>
                <span>{t.enums.exhaust[preset.exhaustType].split(' ')[0]}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Custom Saved User Presets */}
      <div className="bg-[#11141B] border border-[#232836] rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-200">{t.presets.savedBuildsTitle}</h3>
            <p className="text-xs text-slate-400 mt-0.5">{t.presets.savedBuildsDesc}</p>
          </div>

          <form onSubmit={handleSaveSubmit} className="flex items-center gap-2 w-full sm:w-auto">
            <label htmlFor="save-preset-name" className="sr-only">
              {t.presets.buildNameAria}
            </label>
            <input
              id="save-preset-name"
              type="text"
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              placeholder={t.presets.buildNamePlaceholder}
              className="flex-1 sm:w-64 bg-[#0A0C10] border border-[#2A3142] rounded px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
            />
            <button
              type="submit"
              disabled={!presetName.trim()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded text-xs font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
              {t.presets.save}
            </button>
          </form>
        </div>

        {savedPresets.length === 0 ? (
          <p className="text-xs text-slate-500 pt-2 border-t border-[#1E2432]">
            {t.presets.noSavedBuilds}
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-2 border-t border-[#1E2432]">
            {savedPresets.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 bg-[#0D1017] border border-[#232836] rounded px-3 py-2.5"
              >
                <button
                  type="button"
                  onClick={() => onSelectPreset(item.config)}
                  className="text-left flex-1 min-w-0 cursor-pointer"
                >
                  <div className="text-xs font-semibold text-slate-200 truncate hover:text-amber-400">
                    {item.name}
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono-num">
                    {item.config.cylinders} {item.config.layout === 'rotary' ? t.units.rotShort : t.units.cylShort} ·{' '}
                    {formatDisplacementLocalized(item.config.displacementL, t)} · {item.config.redlineRpm} {t.units.rpm}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onDeletePreset(item.id)}
                  aria-label={`${t.presets.deleteBuildAria} ${item.name}`}
                  className="p-1.5 text-slate-500 hover:text-red-400 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
