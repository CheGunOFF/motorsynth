import React, { useEffect, useState } from 'react';
import { Archive, Check, Code2, Download, FileJson, Play, X } from 'lucide-react';
import {
  buildExportBundle,
  buildZipArchive,
  encodeWav,
  generateDefaultRpmPoints,
  RenderedClip,
  triggerFileDownload,
} from '../engine/exporter';
import { EngineConfig, ExportMode, ExportOptions, RoadSimSettings } from '../engine/types';
import { getPresetLocalized } from '../i18n';
import { useI18n } from '../i18n/I18nContext';
import { AiToolsTab } from './AiToolsTab';

interface ExportStudioModalProps {
  open: boolean;
  initialTab?: 'export' | 'api';
  onClose: () => void;
  config: EngineConfig;
  currentSeed: string;
  roadSettings: RoadSimSettings;
  onPreviewAudio: (samples: Float32Array, sampleRate: number) => void;
}

const EXPORT_MODE_IDS: ExportMode[] = [
  'rpm_loop_pack',
  'single_loop',
  'dyno_sweep',
  'accel_run',
  'limiter_clip',
];

export const ExportStudioModal: React.FC<ExportStudioModalProps> = ({
  open,
  initialTab = 'export',
  onClose,
  config,
  currentSeed,
  roadSettings,
  onPreviewAudio,
}) => {
  const { lang, t } = useI18n();
  const [activeTab, setActiveTab] = useState<'export' | 'api'>(initialTab);
  const [options, setOptions] = useState<ExportOptions>(() => ({
    mode: 'rpm_loop_pack',
    sampleRate: 44100,
    bitDepth: 16,
    loopDurationSec: 2.0,
    singleRpm: Math.round(config.redlineRpm * 0.55),
    singleLoad: 0.8,
    includeOffThrottle: true,
    rpmPoints: generateDefaultRpmPoints(config),
    sweepStartRpm: config.idleRpm,
    sweepEndRpm: config.redlineRpm - 100,
    sweepDurationSec: 5.5,
    engineTarget: 'unity',
  }));

  const [isRendering, setIsRendering] = useState(false);
  const [generatedClips, setGeneratedClips] = useState<RenderedClip[]>([]);
  const [manifestObj, setManifestObj] = useState<Record<string, unknown> | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setActiveTab(initialTab);
    setOptions((prev) => ({
      ...prev,
      singleRpm: Math.min(config.redlineRpm - 150, Math.max(config.idleRpm, Math.round(config.redlineRpm * 0.55))),
      rpmPoints: generateDefaultRpmPoints(config),
      sweepStartRpm: config.idleRpm,
      sweepEndRpm: config.redlineRpm - 100,
    }));
    setGeneratedClips([]);
    setManifestObj(null);
    setStatusMessage(null);
  }, [open, initialTab, config]);

  if (!open) return null;

  const localizedPreset = getPresetLocalized(config, lang);

  const handleGenerate = () => {
    setIsRendering(true);
    setStatusMessage(null);

    // Yield one frame so the button updates before synchronous offline DSP rendering
    setTimeout(() => {
      try {
        const { clips, manifest } = buildExportBundle(config, options, roadSettings);
        setGeneratedClips(clips);
        setManifestObj(manifest);
        setStatusMessage(
          `${t.exportModal.donePrefix}: ${clips.length} WAV · ${options.sampleRate / 1000} kHz / ${options.bitDepth}-bit PCM`
        );
      } finally {
        setIsRendering(false);
      }
    }, 30);
  };

  const handleDownloadSingleWav = (clip: RenderedClip) => {
    const wavBytes = encodeWav(clip.samples, clip.sampleRate, options.bitDepth);
    triggerFileDownload(wavBytes, clip.filename, 'audio/wav');
  };

  const handleDownloadManifest = () => {
    if (!manifestObj) return;
    const slug = config.id.replace(/[^a-z0-9_-]/gi, '_').toLowerCase();
    triggerFileDownload(JSON.stringify(manifestObj, null, 2), `${slug}_engine_manifest.json`, 'application/json');
  };

  const handleDownloadZip = () => {
    if (generatedClips.length === 0 || !manifestObj) return;
    const encoder = new TextEncoder();
    const entries = generatedClips.map((c) => ({
      name: `audio/${c.filename}`,
      data: encodeWav(c.samples, c.sampleRate, options.bitDepth),
    }));
    entries.push({
      name: 'engine_audio_manifest.json',
      data: encoder.encode(JSON.stringify(manifestObj, null, 2)),
    });
    const zipBytes = buildZipArchive(entries);
    const slug = config.id.replace(/[^a-z0-9_-]/gi, '_').toLowerCase();
    triggerFileDownload(zipBytes, `motorsynth_${slug}_game_pack.zip`, 'application/zip');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto"
    >
      <div className="bg-[#11141B] border border-[#2A3142] rounded-lg w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 pt-4 pb-3 border-b border-[#232836] bg-[#0D1017] space-y-3">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 id="export-modal-title" className="text-base font-semibold text-slate-100">
                {activeTab === 'api' ? t.exportModal.titleApi : t.exportModal.titleExport}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {activeTab === 'api'
                  ? t.exportModal.subtitleApi
                  : `${localizedPreset.name} · ${t.exportModal.subtitleExport}`}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t.exportModal.closeAria}
              className="p-2 text-slate-400 hover:text-slate-100 rounded hover:bg-[#191E2A] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Modal Tab Bar */}
          <div role="tablist" aria-label={t.exportModal.tabAria} className="flex items-center gap-2">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'export'}
              onClick={() => setActiveTab('export')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'export'
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-[#141822] text-slate-300 border border-[#232836] hover:text-slate-100'
              }`}
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              {t.exportModal.tabExport}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'api'}
              onClick={() => setActiveTab('api')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'api'
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-[#141822] text-slate-300 border border-[#232836] hover:text-slate-100'
              }`}
            >
              <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
              {t.exportModal.tabApi}
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-6 overflow-y-auto flex-1">
          {activeTab === 'api' ? (
            <AiToolsTab config={config} currentSeed={currentSeed} onPreviewAudio={onPreviewAudio} />
          ) : (
            <>
              {/* Export Mode Grid */}
              <div className="space-y-2">
                <span className="text-xs font-semibold text-slate-300">{t.exportModal.assetType}</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {EXPORT_MODE_IDS.map((modeId) => {
                    const m = t.enums.exportModes[modeId];
                    return (
                      <button
                        key={modeId}
                        type="button"
                        onClick={() => {
                          setOptions((prev) => ({ ...prev, mode: modeId }));
                          setGeneratedClips([]);
                        }}
                        className={`text-left p-3 rounded border transition-colors cursor-pointer ${
                          options.mode === modeId
                            ? 'bg-amber-500/10 border-amber-500 text-slate-100'
                            : 'bg-[#0D1017] border-[#232836] text-slate-300 hover:border-[#364057]'
                        }`}
                      >
                        <div className="text-xs font-semibold">{m.title}</div>
                        <div className="text-[11px] text-slate-400 mt-1 leading-snug">{m.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Mode-Specific Parameters */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-[#0D1017] border border-[#1E2432] rounded p-4">
                <div className="space-y-1.5">
                  <label htmlFor="export-engine-target" className="block text-xs text-slate-300 font-medium">
                    {t.exportModal.targetEngine}
                  </label>
                  <select
                    id="export-engine-target"
                    value={options.engineTarget}
                    onChange={(e) =>
                      setOptions((prev) => ({ ...prev, engineTarget: e.target.value as ExportOptions['engineTarget'] }))
                    }
                    className="w-full bg-[#0A0C10] border border-[#2A3142] rounded px-2.5 py-2 text-xs text-slate-100"
                  >
                    <option value="unity">Unity (AudioSource)</option>
                    <option value="unreal">Unreal Engine (MetaSounds)</option>
                    <option value="godot">Godot 4 (AudioStream)</option>
                    <option value="fmod">FMOD Studio / Wwise</option>
                    <option value="universal">{t.exportModal.universalTarget}</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="export-samplerate" className="block text-xs text-slate-300 font-medium">
                    {t.exportModal.sampleRate}
                  </label>
                  <select
                    id="export-samplerate"
                    value={options.sampleRate}
                    onChange={(e) =>
                      setOptions((prev) => ({ ...prev, sampleRate: Number(e.target.value) as 44100 | 48000 }))
                    }
                    className="w-full bg-[#0A0C10] border border-[#2A3142] rounded px-2.5 py-2 text-xs text-slate-100 font-mono-num"
                  >
                    <option value={44100}>{t.exportModal.srStandard}</option>
                    <option value={48000}>{t.exportModal.srCinema}</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="export-bitdepth" className="block text-xs text-slate-300 font-medium">
                    {t.exportModal.bitDepth}
                  </label>
                  <select
                    id="export-bitdepth"
                    value={options.bitDepth}
                    onChange={(e) =>
                      setOptions((prev) => ({ ...prev, bitDepth: Number(e.target.value) as 16 | 24 }))
                    }
                    className="w-full bg-[#0A0C10] border border-[#2A3142] rounded px-2.5 py-2 text-xs text-slate-100 font-mono-num"
                  >
                    <option value={16}>{t.exportModal.bit16}</option>
                    <option value={24}>{t.exportModal.bit24}</option>
                  </select>
                </div>

                {options.mode === 'rpm_loop_pack' && (
                  <>
                    <div className="sm:col-span-2 space-y-1.5">
                      <div className="text-xs text-slate-300 font-medium">
                        {t.exportModal.rpmLayers}:{' '}
                        <span className="font-mono-num text-amber-400">{options.rpmPoints.join(' · ')}</span>
                      </div>
                      <label className="flex items-center gap-2 text-xs text-slate-400 cursor-pointer pt-1">
                        <input
                          type="checkbox"
                          checked={options.includeOffThrottle}
                          onChange={(e) =>
                            setOptions((prev) => ({ ...prev, includeOffThrottle: e.target.checked }))
                          }
                          className="w-3.5 h-3.5 accent-amber-500"
                        />
                        {t.exportModal.includeOffThrottle}
                      </label>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs text-slate-300">
                        <label htmlFor="loop-dur-slider">{t.exportModal.loopLength}</label>
                        <span className="font-mono-num text-amber-400">
                          {options.loopDurationSec.toFixed(1)} {t.units.sec}
                        </span>
                      </div>
                      <input
                        id="loop-dur-slider"
                        type="range"
                        min={1.0}
                        max={4.0}
                        step={0.5}
                        value={options.loopDurationSec}
                        onChange={(e) =>
                          setOptions((prev) => ({ ...prev, loopDurationSec: parseFloat(e.target.value) }))
                        }
                        className="dyno-slider w-full"
                      />
                    </div>
                  </>
                )}

                {options.mode === 'single_loop' && (
                  <>
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs text-slate-300">
                        <label htmlFor="single-rpm-slider">{t.exportModal.rpm}</label>
                        <span className="font-mono-num text-amber-400">
                          {options.singleRpm} {t.units.rpm}
                        </span>
                      </div>
                      <input
                        id="single-rpm-slider"
                        type="range"
                        min={config.idleRpm}
                        max={config.redlineRpm - 100}
                        step={50}
                        value={options.singleRpm}
                        onChange={(e) =>
                          setOptions((prev) => ({ ...prev, singleRpm: parseInt(e.target.value, 10) }))
                        }
                        className="dyno-slider w-full"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs text-slate-300">
                        <label htmlFor="single-load-slider">{t.exportModal.load}</label>
                        <span className="font-mono-num text-amber-400">{Math.round(options.singleLoad * 100)}%</span>
                      </div>
                      <input
                        id="single-load-slider"
                        type="range"
                        min={0.1}
                        max={1}
                        step={0.05}
                        value={options.singleLoad}
                        onChange={(e) =>
                          setOptions((prev) => ({ ...prev, singleLoad: parseFloat(e.target.value) }))
                        }
                        className="dyno-slider w-full"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs text-slate-300">
                        <label htmlFor="single-dur-slider">{t.exportModal.loopLength}</label>
                        <span className="font-mono-num text-amber-400">
                          {options.loopDurationSec.toFixed(1)} {t.units.sec}
                        </span>
                      </div>
                      <input
                        id="single-dur-slider"
                        type="range"
                        min={1.0}
                        max={5.0}
                        step={0.5}
                        value={options.loopDurationSec}
                        onChange={(e) =>
                          setOptions((prev) => ({ ...prev, loopDurationSec: parseFloat(e.target.value) }))
                        }
                        className="dyno-slider w-full"
                      />
                    </div>
                  </>
                )}

                {(options.mode === 'dyno_sweep' || options.mode === 'accel_run' || options.mode === 'limiter_clip') && (
                  <div className="sm:col-span-3 space-y-1.5">
                    <div className="flex justify-between text-xs text-slate-300">
                      <label htmlFor="sweep-dur-slider">{t.exportModal.recordDuration}</label>
                      <span className="font-mono-num text-amber-400">
                        {options.sweepDurationSec.toFixed(1)} {t.units.sec}
                      </span>
                    </div>
                    <input
                      id="sweep-dur-slider"
                      type="range"
                      min={3.0}
                      max={10.0}
                      step={0.5}
                      value={options.sweepDurationSec}
                      onChange={(e) =>
                        setOptions((prev) => ({ ...prev, sweepDurationSec: parseFloat(e.target.value) }))
                      }
                      className="dyno-slider w-full"
                    />
                  </div>
                )}
              </div>

              {/* Render Action */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={handleGenerate}
                  disabled={isRendering}
                  className="px-5 py-2.5 rounded text-sm font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {isRendering ? t.exportModal.rendering : t.exportModal.generateBtn}
                </button>

                {statusMessage && (
                  <div className="flex items-center gap-1.5 text-xs text-emerald-400">
                    <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{statusMessage}</span>
                  </div>
                )}
              </div>

              {/* Generated Clips List & Download Actions */}
              {generatedClips.length > 0 && (
                <div className="space-y-3 pt-4 border-t border-[#232836]">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-xs font-semibold text-slate-200">
                      {t.exportModal.readyFiles} ({generatedClips.length})
                    </h3>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleDownloadManifest}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium bg-[#0D1017] border border-[#2A3142] text-slate-200 hover:border-amber-500 cursor-pointer"
                      >
                        <FileJson className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
                        {t.exportModal.downloadJson}
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadZip}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded text-xs font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 cursor-pointer"
                      >
                        <Archive className="w-3.5 h-3.5" aria-hidden="true" />
                        {t.exportModal.downloadZip}
                      </button>
                    </div>
                  </div>

                  <div className="divide-y divide-[#1E2432] border border-[#232836] rounded bg-[#0D1017] max-h-56 overflow-y-auto">
                    {generatedClips.map((clip) => (
                      <div
                        key={clip.filename}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-mono-num text-slate-200 truncate">{clip.filename}</div>
                          <div className="text-[11px] text-slate-400">
                            {clip.label} · {clip.durationSec.toFixed(2)} {t.units.sec}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => onPreviewAudio(clip.samples, clip.sampleRate)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#161B26] border border-[#2A3142] text-slate-200 hover:border-amber-500 cursor-pointer"
                          >
                            <Play className="w-3 h-3 text-amber-400" aria-hidden="true" />
                            {t.exportModal.listen}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadSingleWav(clip)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#161B26] border border-[#2A3142] text-slate-200 hover:border-amber-500 cursor-pointer"
                          >
                            <Download className="w-3 h-3" aria-hidden="true" />
                            WAV
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
