import React, { useEffect, useRef, useState } from 'react';
import { Archive, BarChart3, Check, Code2, Coffee, Download, FileJson, Play, Square, X } from 'lucide-react';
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
import { trackAnalyticsEvent } from '../lib/analytics';
import { AiToolsTab } from './AiToolsTab';
import { AnalyticsStatsTab } from './AnalyticsStatsTab';

interface ExportStudioModalProps {
  open: boolean;
  initialTab?: 'export' | 'api' | 'stats';
  onClose: () => void;
  config: EngineConfig;
  currentSeed: string;
  roadSettings: RoadSimSettings;
  onPreviewAudio: (samples: Float32Array, sampleRate: number, onEnded?: () => void) => void;
  onStopPreview: () => void;
}

type PendingDownloadAction =
  | { kind: 'zip' }
  | { kind: 'manifest' }
  | { kind: 'wav'; clip: RenderedClip };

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
  onStopPreview,
}) => {
  const { lang, t } = useI18n();
  const [activeTab, setActiveTab] = useState<'export' | 'api' | 'stats'>(initialTab);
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
  const [playingClipName, setPlayingClipName] = useState<string | null>(null);
  const [pendingDownload, setPendingDownload] = useState<PendingDownloadAction | null>(null);

  const onStopPreviewRef = useRef(onStopPreview);
  onStopPreviewRef.current = onStopPreview;

  useEffect(() => {
    if (!open) {
      onStopPreviewRef.current();
      setPlayingClipName(null);
      setPendingDownload(null);
      return;
    }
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
    setPlayingClipName(null);
    setPendingDownload(null);
  }, [open, initialTab, config]);

  if (!open) return null;

  const localizedPreset = getPresetLocalized(config, lang);

  const handleClose = () => {
    onStopPreview();
    setPlayingClipName(null);
    setPendingDownload(null);
    onClose();
  };

  const handleSwitchTab = (tab: 'export' | 'api' | 'stats') => {
    onStopPreview();
    setPlayingClipName(null);
    setActiveTab(tab);
  };

  const handleTogglePreviewClip = (clip: RenderedClip) => {
    if (playingClipName === clip.filename) {
      onStopPreview();
      setPlayingClipName(null);
      return;
    }
    setPlayingClipName(clip.filename);
    onPreviewAudio(clip.samples, clip.sampleRate, () => {
      setPlayingClipName((curr) => (curr === clip.filename ? null : curr));
    });
  };

  const handleGenerate = () => {
    onStopPreview();
    setPlayingClipName(null);
    setIsRendering(true);
    setStatusMessage(null);

    // Yield one frame so the button updates before synchronous offline DSP rendering
    setTimeout(() => {
      try {
        const { clips, manifest } = buildExportBundle(config, options, roadSettings);
        setGeneratedClips(clips);
        setManifestObj(manifest);
        setStatusMessage(
          `${t.exportModal.donePrefix.replace(/:+$/, '')}: ${clips.length} WAV · ${options.sampleRate / 1000} kHz / ${options.bitDepth}-bit PCM`
        );
        void trackAnalyticsEvent({
          eventType: 'export_generate',
          presetId: config.id,
          presetName: localizedPreset.name,
          mode: options.mode,
          source: 'export_modal',
          lang,
        });
      } finally {
        setIsRendering(false);
      }
    }, 30);
  };

  const executePendingDownload = (action: PendingDownloadAction) => {
    if (action.kind === 'wav') {
      const wavBytes = encodeWav(action.clip.samples, action.clip.sampleRate, options.bitDepth);
      triggerFileDownload(wavBytes, action.clip.filename, 'audio/wav');
      void trackAnalyticsEvent({
        eventType: 'export_download_wav',
        presetId: config.id,
        presetName: localizedPreset.name,
        mode: options.mode,
        source: 'export_modal',
        lang,
      });
      return;
    }
    if (action.kind === 'manifest') {
      if (!manifestObj) return;
      const slug = config.id.replace(/[^a-z0-9_-]/gi, '_').toLowerCase();
      triggerFileDownload(JSON.stringify(manifestObj, null, 2), `${slug}_engine_manifest.json`, 'application/json');
      void trackAnalyticsEvent({
        eventType: 'export_download_manifest',
        presetId: config.id,
        presetName: localizedPreset.name,
        mode: options.mode,
        source: 'export_modal',
        lang,
      });
      return;
    }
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
    void trackAnalyticsEvent({
      eventType: 'export_download_zip',
      presetId: config.id,
      presetName: localizedPreset.name,
      mode: options.mode,
      source: 'export_modal',
      lang,
    });
  };

  const handleCoffeeAndDownload = () => {
    const action = pendingDownload;
    setPendingDownload(null);
    void trackAnalyticsEvent({
      eventType: 'coffee_click',
      presetId: config.id,
      presetName: localizedPreset.name,
      mode: options.mode,
      source: 'export_prompt',
      lang,
    });
    if (action) executePendingDownload(action);
  };

  const handleSkipCoffeeAndDownload = () => {
    const action = pendingDownload;
    setPendingDownload(null);
    void trackAnalyticsEvent({
      eventType: 'coffee_skip',
      presetId: config.id,
      presetName: localizedPreset.name,
      mode: options.mode,
      source: 'export_prompt',
      lang,
    });
    if (action) executePendingDownload(action);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto"
    >
      <div className="bg-[#11141B] border border-[#2A3142] rounded-lg w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Modal Header with clear underline tabs */}
        <div className="px-6 pt-4 border-b border-[#232836] bg-[#0D1017] space-y-3">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 id="export-modal-title" className="text-base font-semibold text-slate-100">
                {activeTab === 'api'
                  ? t.exportModal.titleApi
                  : activeTab === 'stats'
                    ? t.exportModal.tabStats
                    : t.exportModal.titleExport}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {activeTab === 'api'
                  ? t.exportModal.subtitleApi
                  : activeTab === 'stats'
                    ? 'MotorSynth · Firestore'
                    : `${localizedPreset.name} · ${t.exportModal.subtitleExport}`}
              </p>
            </div>
            <button
              type="button"
              onClick={handleClose}
              aria-label={t.exportModal.closeAria}
              className="p-2 text-slate-400 hover:text-slate-100 rounded hover:bg-[#191E2A] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Flush underline tab strip (clearly distinct from action buttons) */}
          <div role="tablist" aria-label={t.exportModal.tabAria} className="flex items-center gap-5 sm:gap-7 -mb-px overflow-x-auto">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'export'}
              onClick={() => handleSwitchTab('export')}
              className={`inline-flex items-center gap-1.5 pb-2.5 pt-1 border-b-2 text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'export'
                  ? 'border-amber-500 text-amber-400 font-semibold'
                  : 'border-transparent text-slate-400 hover:text-slate-200 font-medium'
              }`}
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              {t.exportModal.tabExport}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'api'}
              onClick={() => handleSwitchTab('api')}
              className={`inline-flex items-center gap-1.5 pb-2.5 pt-1 border-b-2 text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'api'
                  ? 'border-amber-500 text-amber-400 font-semibold'
                  : 'border-transparent text-slate-400 hover:text-slate-200 font-medium'
              }`}
            >
              <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
              {t.exportModal.tabApi}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'stats'}
              onClick={() => handleSwitchTab('stats')}
              className={`inline-flex items-center gap-1.5 pb-2.5 pt-1 border-b-2 text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'stats'
                  ? 'border-amber-500 text-amber-400 font-semibold'
                  : 'border-transparent text-slate-400 hover:text-slate-200 font-medium'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />
              {t.exportModal.tabStats}
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-6 overflow-y-auto flex-1 relative">
          {activeTab === 'stats' ? (
            <AnalyticsStatsTab />
          ) : activeTab === 'api' ? (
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
                        onClick={() => setPendingDownload({ kind: 'manifest' })}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium bg-[#0D1017] border border-[#2A3142] text-slate-200 hover:border-amber-500 cursor-pointer"
                      >
                        <FileJson className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
                        {t.exportModal.downloadJson}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDownload({ kind: 'zip' })}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded text-xs font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 cursor-pointer"
                      >
                        <Archive className="w-3.5 h-3.5" aria-hidden="true" />
                        {t.exportModal.downloadZip}
                      </button>
                    </div>
                  </div>

                  <div className="divide-y divide-[#1E2432] border border-[#232836] rounded bg-[#0D1017] max-h-56 overflow-y-auto">
                    {generatedClips.map((clip) => {
                      const isPlaying = playingClipName === clip.filename;
                      return (
                        <div
                          key={clip.filename}
                          className={`flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs ${
                            isPlaying ? 'bg-amber-500/8' : ''
                          }`}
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
                              onClick={() => handleTogglePreviewClip(clip)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded border cursor-pointer transition-colors ${
                                isPlaying
                                  ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                                  : 'bg-[#161B26] border-[#2A3142] text-slate-200 hover:border-amber-500'
                              }`}
                            >
                              {isPlaying ? (
                                <>
                                  <Square className="w-3 h-3 fill-amber-400 text-amber-400" aria-hidden="true" />
                                  {t.exportModal.stopPreview}
                                </>
                              ) : (
                                <>
                                  <Play className="w-3 h-3 text-amber-400" aria-hidden="true" />
                                  {t.exportModal.listen}
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDownload({ kind: 'wav', clip })}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#161B26] border border-[#2A3142] text-slate-200 hover:border-amber-500 cursor-pointer"
                            >
                              <Download className="w-3 h-3" aria-hidden="true" />
                              WAV
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Friendly Buy Me a Coffee reminder before download */}
              {pendingDownload && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4">
                  <div
                    role="dialog"
                    aria-modal="true"
                    className="w-full max-w-md rounded-lg bg-[#12161F] border border-[#FFDD00]/40 p-5 shadow-2xl space-y-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-full bg-[#FFDD00]/15 border border-[#FFDD00]/40 flex items-center justify-center shrink-0">
                          <Coffee className="w-4 h-4 text-[#FFDD00]" aria-hidden="true" />
                        </div>
                        <h3 className="text-sm font-semibold text-slate-100">
                          {t.exportModal.coffeePromptTitle}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPendingDownload(null)}
                        aria-label={t.exportModal.closeAria}
                        className="p-1 text-slate-400 hover:text-slate-100 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {t.exportModal.coffeePromptBody}
                    </p>
                    <div className="flex flex-col gap-2">
                      <a
                        href="https://buymeacoffee.com/devcheg"
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={handleCoffeeAndDownload}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded text-xs font-semibold bg-[#FFDD00] hover:bg-[#FFE640] text-[#0A0C10] transition-colors"
                      >
                        <Coffee className="w-4 h-4 shrink-0" aria-hidden="true" />
                        {t.exportModal.coffeePromptCta}
                      </a>
                      <button
                        type="button"
                        onClick={handleSkipCoffeeAndDownload}
                        className="w-full px-4 py-2 rounded text-xs font-medium bg-[#181D28] border border-[#2A3142] text-slate-300 hover:text-slate-100 hover:border-slate-500 transition-colors cursor-pointer"
                      >
                        {t.exportModal.coffeePromptSkip}
                      </button>
                    </div>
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
