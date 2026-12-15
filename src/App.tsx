import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Globe } from 'lucide-react';
import { DriverDeck } from './components/DriverDeck';
import { EngineControlsSidebar, SidebarTabId } from './components/EngineControlsSidebar';
import { ExportStudioModal } from './components/ExportStudioModal';
import { PistonVisualizer } from './components/PistonVisualizer';
import { PresetLibraryPanel } from './components/PresetLibraryPanel';
import { SoundSeedPanel } from './components/SoundSeedPanel';
import { SpectrumAnalyzer } from './components/SpectrumAnalyzer';
import { TachometerGauge } from './components/TachometerGauge';
import { EngineAudioController } from './engine/audioController';
import { renderAudioApiRequest, RenderApiInput } from './engine/apiService';
import {
  calculateEngineTorqueNm,
  calculatePowerHp,
  createInitialPhysicsState,
  PhysicsState,
  stepEnginePhysics,
} from './engine/physics';
import { ENGINE_PRESETS } from './engine/presets';
import { decodeSoundSeed, encodeSoundSeed } from './engine/soundSeed';
import {
  deleteUserPreset,
  deleteUserSoundSeed,
  loadSavedPresets,
  loadSavedSeeds,
  SavedSoundSeed,
  saveUserPreset,
  saveUserSoundSeed,
} from './engine/storage';
import { DynoTelemetry, EngineConfig, RoadSimSettings, SavedPreset, SimMode } from './engine/types';
import { getPresetLocalized, LangCode, SUPPORTED_LANGUAGES } from './i18n';
import { useI18n } from './i18n/I18nContext';

function resolveInitialConfig(): EngineConfig {
  if (typeof window !== 'undefined') {
    try {
      const seedParam = new URLSearchParams(window.location.search).get('seed');
      if (seedParam && seedParam.trim().length > 0) {
        return decodeSoundSeed(seedParam, ENGINE_PRESETS[0]).config;
      }
    } catch {
      // Fall back to default preset if URL seed is malformed
    }
  }
  return ENGINE_PRESETS[0];
}

export default function App() {
  const { lang, t, setLang } = useI18n();
  const [config, setConfig] = useState<EngineConfig>(() => resolveInitialConfig());
  const [simMode, setSimMode] = useState<SimMode>('dyno_manual');
  const [sidebarTab, setSidebarTab] = useState<SidebarTabId>('engine');
  const [volume, setVolume] = useState(0.85);
  const [throttleLocked, setThrottleLocked] = useState(0);
  const [manualLoad, setManualLoad] = useState(0.35);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportTab, setExportTab] = useState<'export' | 'api'>('export');
  const [savedPresets, setSavedPresets] = useState<SavedPreset[]>(() => loadSavedPresets());
  const [savedSeeds, setSavedSeeds] = useState<SavedSoundSeed[]>(() => loadSavedSeeds());

  const currentSeed = useMemo(() => encodeSoundSeed(config), [config]);

  const [roadSettings, setRoadSettings] = useState<RoadSimSettings>(() => ({
    autoShift: true,
    roadGradePct: 0,
    dynoBrakeLoad: 0,
    vehicleMassKg: ENGINE_PRESETS[0].vehicleMassKg,
    launchRpm: Math.round(ENGINE_PRESETS[0].redlineRpm * 0.52),
  }));

  const [telemetry, setTelemetry] = useState<DynoTelemetry>({
    running: false,
    cranking: false,
    rpm: 0,
    targetRpm: 0,
    throttle: 0,
    load: 0.35,
    boostBar: 0,
    gear: 1,
    speedKmh: 0,
    powerHp: 0,
    torqueNm: 0,
    limiterActive: false,
    crankAngleDeg: 0,
    exhaustTempC: 120,
    zeroToHundredSec: null,
    accelRunActive: false,
    accelElapsedSec: 0,
    launchControlActive: false,
  });

  const audioRef = useRef<EngineAudioController | null>(null);
  const configRef = useRef(config);
  const simModeRef = useRef(simMode);
  const roadSettingsRef = useRef(roadSettings);
  const throttleLockedRef = useRef(throttleLocked);
  const pedalHeldRef = useRef(false);
  const brakeHeldRef = useRef(false);
  const manualLoadRef = useRef(manualLoad);
  const physicsRef = useRef<PhysicsState>(createInitialPhysicsState(config));
  const telemetryRef = useRef<DynoTelemetry>(telemetry);

  configRef.current = config;
  simModeRef.current = simMode;
  roadSettingsRef.current = roadSettings;
  throttleLockedRef.current = throttleLocked;
  manualLoadRef.current = manualLoad;

  const ensureAudio = useCallback(async () => {
    if (!audioRef.current) {
      audioRef.current = new EngineAudioController();
    }
    await audioRef.current.init(configRef.current);
    audioRef.current.setVolume(volume);
    return audioRef.current;
  }, [volume]);

  // Dispose AudioContext on unmount
  useEffect(() => {
    return () => {
      audioRef.current?.dispose();
    };
  }, []);

  // Push config updates live into AudioWorklet
  useEffect(() => {
    audioRef.current?.updateConfig(config);
  }, [config]);

  // Push volume updates
  useEffect(() => {
    audioRef.current?.setVolume(volume);
  }, [volume]);

  // 60Hz Physics & Telemetry Loop (writes to ref at 60Hz, throttles React UI HUD to ~25Hz)
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let lastUiSync = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const cfg = configRef.current;
      const mode = simModeRef.current;
      const road = roadSettingsRef.current;
      const p = physicsRef.current;

      p.throttle = pedalHeldRef.current ? 1.0 : throttleLockedRef.current;
      p.brake = brakeHeldRef.current ? 1.0 : 0.0;
      if (mode === 'dyno_manual') {
        p.manualLoad = manualLoadRef.current;
      }

      const next = stepEnginePhysics(p, cfg, mode, road, dt);
      physicsRef.current = next;

      const activeThrottle = next.accelRunActive ? 1.0 : next.upshiftCutSec > 0 ? 0.0 : next.throttle;
      const effectiveLoad = mode === 'dyno_manual' ? manualLoadRef.current : next.manualLoad;
      const torqueNm = next.running
        ? calculateEngineTorqueNm(cfg, next.rpm, Math.max(activeThrottle, effectiveLoad * 0.5), Math.max(0, next.boostBar))
        : 0;
      const powerHp = next.running ? calculatePowerHp(torqueNm, next.rpm) : 0;

      // Update live Web AudioWorklet DSP state
      audioRef.current?.updateState({
        running: next.running,
        cranking: next.cranking,
        rpm: next.rpm,
        throttle: activeThrottle,
        load: effectiveLoad,
        boostBar: next.boostBar,
        limiterActive: next.limiterActive,
        triggerBackfire: next.backfireEventStrength > 0 ? next.backfireEventStrength : undefined,
      });

      const snap: DynoTelemetry = {
        running: next.running,
        cranking: next.cranking,
        rpm: next.rpm,
        targetRpm: cfg.redlineRpm,
        throttle: activeThrottle,
        load: effectiveLoad,
        boostBar: next.boostBar,
        gear: mode === 'dyno_manual' ? 0 : next.gear,
        speedKmh: next.speedMs * 3.6,
        powerHp,
        torqueNm,
        limiterActive: next.limiterActive,
        crankAngleDeg: next.crankAngleDeg,
        exhaustTempC: next.exhaustTempC,
        zeroToHundredSec: next.zeroToHundredSec,
        accelRunActive: next.accelRunActive,
        accelElapsedSec: next.accelElapsedSec,
        launchControlActive: next.launchControlActive,
      };
      telemetryRef.current = snap;

      if (now - lastUiSync >= 40) {
        lastUiSync = now;
        setTelemetry(snap);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const handleToggleIgnition = useCallback(() => {
    const p = physicsRef.current;
    if (p.running || p.cranking) {
      p.running = false;
      p.cranking = false;
      p.accelRunActive = false;
      setThrottleLocked(0);
      return;
    }

    p.cranking = true;
    p.crankTimerSec = 0;
    p.running = false;
    p.rpm = 140;
    void ensureAudio().catch(() => {});
  }, [ensureAudio]);

  const handlePedalPress = useCallback(
    (active: boolean) => {
      pedalHeldRef.current = active;
      if (active && !physicsRef.current.running && !physicsRef.current.cranking) {
        handleToggleIgnition();
      }
    },
    [handleToggleIgnition]
  );

  const handleShiftUp = useCallback(() => {
    const p = physicsRef.current;
    const maxGear = configRef.current.gearRatios.length;
    if (p.gear < maxGear) {
      p.gear += 1;
      p.upshiftCutSec = 0.09;
      if (configRef.current.popsAndBangs > 0.25 && p.throttle > 0.5) {
        p.backfireEventStrength = 0.65;
      }
    }
  }, []);

  const handleShiftDown = useCallback(() => {
    const p = physicsRef.current;
    if (p.gear > 0) {
      p.gear -= 1;
      if (p.running && p.gear >= 1) {
        // Rev-match blip
        p.rpm = Math.min(configRef.current.redlineRpm - 150, p.rpm + 900);
      }
    }
  }, []);

  const handleToggleAccelRun = useCallback(() => {
    const p = physicsRef.current;
    if (p.accelRunActive) {
      p.accelRunActive = false;
      return;
    }
    setSimMode('road_accel');
    p.running = true;
    p.cranking = false;
    p.gear = 1;
    p.speedMs = 0;
    p.rpm = Math.max(configRef.current.idleRpm, p.launchControlActive ? roadSettingsRef.current.launchRpm : configRef.current.idleRpm + 800);
    p.accelElapsedSec = 0;
    p.zeroToHundredSec = null;
    p.accelRunActive = true;
    void ensureAudio().catch(() => {});
  }, [ensureAudio]);

  const handleResetRun = useCallback(() => {
    const p = physicsRef.current;
    p.speedMs = 0;
    p.gear = 1;
    p.accelRunActive = false;
    p.accelElapsedSec = 0;
    p.zeroToHundredSec = null;
    p.rpm = p.running ? configRef.current.idleRpm : 0;
    setThrottleLocked(0);
  }, []);

  const handleSelectPreset = useCallback((preset: EngineConfig) => {
    setConfig({ ...preset });
    setRoadSettings((prev) => ({
      ...prev,
      vehicleMassKg: preset.vehicleMassKg,
      launchRpm: Math.round(preset.redlineRpm * 0.52),
    }));
    const p = physicsRef.current;
    p.limiterActive = false;
    if (p.running) {
      p.rpm = Math.min(preset.redlineRpm - 100, Math.max(preset.idleRpm, p.rpm));
    }
    p.gear = Math.min(p.gear, preset.gearRatios.length);
  }, []);

  const handleConfigPatch = useCallback((patch: Partial<EngineConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
    if (patch.vehicleMassKg !== undefined) {
      setRoadSettings((prev) => ({ ...prev, vehicleMassKg: patch.vehicleMassKg! }));
    }
  }, []);

  const handleQuickRpmTarget = useCallback(
    async (throttleVal: number) => {
      setThrottleLocked(throttleVal);
      if (throttleVal > 0 && !physicsRef.current.running && !physicsRef.current.cranking) {
        await handleToggleIgnition();
      }
    },
    [handleToggleIgnition]
  );

  // Keyboard controls: W / Space = Throttle, S = Brake, E / Q = Gear Up/Down, R = Start/Stop
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      if (e.code === 'Space' || e.code === 'KeyW') {
        e.preventDefault();
        if (!pedalHeldRef.current) {
          handlePedalPress(true);
        }
      } else if (e.code === 'KeyS') {
        brakeHeldRef.current = true;
      } else if (e.code === 'KeyE') {
        handleShiftUp();
      } else if (e.code === 'KeyQ') {
        handleShiftDown();
      } else if (e.code === 'KeyR') {
        handleToggleIgnition();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'KeyW') {
        pedalHeldRef.current = false;
      } else if (e.code === 'KeyS') {
        brakeHeldRef.current = false;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [handlePedalPress, handleShiftDown, handleShiftUp, handleToggleIgnition]);

  const handleLoadSeed = useCallback(
    (seedStr: string, autoPlay: boolean) => {
      try {
        const decoded = decodeSoundSeed(seedStr, configRef.current);
        handleSelectPreset(decoded.config);
        if (autoPlay && !physicsRef.current.running && !physicsRef.current.cranking) {
          handleToggleIgnition();
        }
        return { ok: true as const, kind: decoded.kind };
      } catch {
        return { ok: false as const, error: t.seed.invalidSeed };
      }
    },
    [handleSelectPreset, handleToggleIgnition, t.seed.invalidSeed]
  );

  const handleSaveSeed = useCallback(
    (name: string, seedStr: string) => {
      const fallbackName = getPresetLocalized(configRef.current, lang).shortName || configRef.current.shortName;
      setSavedSeeds(saveUserSoundSeed(name || fallbackName, seedStr, configRef.current));
    },
    [lang]
  );

  const handleDeleteSeed = useCallback((id: string) => {
    setSavedSeeds(deleteUserSoundSeed(id));
  }, []);

  // Programmatic browser API bridge (window.MotorSynthAPI) for DevTools and external automation
  useEffect(() => {
    const api = {
      version: '1.0.0',
      endpoints: {
        llmsTxt: '/api/llms.txt',
        openApi: '/api/openapi.json',
        toolsSchema: '/api/tools.json',
        mcp: '/api/mcp',
        presets: '/api/presets',
        render: '/api/render',
        batch: '/api/batch',
      },
      listPresets: () =>
        ENGINE_PRESETS.map((p) => ({
          id: p.id,
          name: getPresetLocalized(p, lang).name,
          category: p.presetGroup ?? 'auto',
          redlineRpm: p.redlineRpm,
        })),
      getConfig: () => ({ ...configRef.current }),
      getSeed: () => encodeSoundSeed(configRef.current),
      loadSeed: (seed: string, autoPlay = false) => handleLoadSeed(seed, autoPlay),
      getTelemetry: () => ({ ...telemetryRef.current }),
      setPreset: (id: string) => {
        const found = ENGINE_PRESETS.find((p) => p.id.toLowerCase() === String(id).toLowerCase());
        if (!found) return false;
        handleSelectPreset(found);
        return true;
      },
      patchConfig: (patch: Partial<EngineConfig>) => {
        handleConfigPatch(patch);
      },
      setSimMode: (mode: SimMode) => setSimMode(mode),
      setThrottle: (value: number) => setThrottleLocked(Math.max(0, Math.min(1, value))),
      startEngine: () => {
        if (!physicsRef.current.running && !physicsRef.current.cranking) {
          handleToggleIgnition();
        }
      },
      stopEngine: () => {
        if (physicsRef.current.running || physicsRef.current.cranking) {
          handleToggleIgnition();
        }
      },
      startAccelRun: () => {
        if (!physicsRef.current.accelRunActive) {
          handleToggleAccelRun();
        }
      },
      render: (opts: RenderApiInput = {}) =>
        renderAudioApiRequest({
          preset: opts.preset ?? configRef.current.id,
          overrides: opts.overrides ?? configRef.current,
          ...opts,
        }),
    };
    (window as unknown as { MotorSynthAPI?: typeof api }).MotorSynthAPI = api;
    return () => {
      delete (window as unknown as { MotorSynthAPI?: typeof api }).MotorSynthAPI;
    };
  }, [handleConfigPatch, handleLoadSeed, handleSelectPreset, handleToggleAccelRun, handleToggleIgnition]);

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="min-h-screen bg-[#0A0C10] text-slate-100 flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-[#0A0C10]/95 backdrop-blur border-b border-[#1E2432]">
        <div className="max-w-[1440px] mx-auto px-5 sm:px-6 h-14 flex items-center justify-between gap-4 sm:gap-6">
          {/* Zone 1: Brand Wordmark + (by devcheg.com) */}
          <div className="flex items-baseline gap-2 whitespace-nowrap shrink-0">
            <a
              href="#bench"
              onClick={(e) => {
                e.preventDefault();
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="font-display text-xl font-bold tracking-wide text-slate-100"
            >
              MotorSynth
            </a>
            <a
              href="https://devcheg.com"
              target="_blank"
              rel="noreferrer"
              className="text-[11px] font-medium text-slate-400 hover:text-amber-400 transition-colors"
            >
              (by devcheg.com)
            </a>
          </div>

          {/* Zone 2: Concise single-line nav links */}
          <nav aria-label={t.nav.ariaLabel} className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-400">
            <a
              href="#bench"
              onClick={(e) => {
                e.preventDefault();
                setSidebarTab('engine');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              {t.nav.engine}
            </a>
            <a
              href="#sound-lab"
              onClick={(e) => {
                e.preventDefault();
                setSidebarTab('lab');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              {t.nav.soundLab}
            </a>
            <a
              href="#dyno"
              onClick={(e) => {
                e.preventDefault();
                setSimMode('road_accel');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              {t.nav.accel}
            </a>
            <a
              href="#presets-section"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('presets-section');
              }}
              className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              {t.nav.presets}
            </a>
            <button
              type="button"
              onClick={() => {
                setExportTab('api');
                setExportOpen(true);
              }}
              className="hover:text-amber-400 text-slate-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.nav.apiAi}
            </button>
          </nav>

          {/* Zone 3: Compact Language Selector + Primary Export CTA */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="relative flex items-center">
              <Globe className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute left-2.5" aria-hidden="true" />
              <select
                aria-label={t.meta.languageLabel}
                value={lang}
                onChange={(e) => setLang(e.target.value as LangCode)}
                className="h-8 pl-7 pr-2.5 rounded bg-[#12161F] border border-[#242B38] hover:border-[#364057] text-xs font-medium text-slate-200 focus:outline-none focus:border-amber-500 cursor-pointer"
              >
                {SUPPORTED_LANGUAGES.map((item) => (
                  <option key={item.code} value={item.code}>
                    {item.shortLabel} · {item.nativeName}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => {
                setExportTab('export');
                setExportOpen(true);
              }}
              className="px-3.5 py-2 text-xs font-semibold bg-amber-500 text-slate-950 rounded hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.nav.exportForGame}
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace Container (1440px full desktop presence) */}
      <main id="bench" className="flex-1 max-w-[1440px] w-full mx-auto px-5 sm:px-6 py-5 space-y-8">
        {/* Asymmetric Split Console: Left Parameter Rack (340px) + Right Dyno Stage (Flex-1) */}
        <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-4 items-start">
          <div className="order-2 lg:order-1">
            <EngineControlsSidebar
              config={config}
              onChange={handleConfigPatch}
              onReplaceConfig={handleSelectPreset}
              activeTab={sidebarTab}
              onTabChange={setSidebarTab}
            />
          </div>

          <div className="order-1 lg:order-2 space-y-4 min-w-0">
            {/* Top 2-Column Visualization Deck: Tachometer + Live Piston Kinematics */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-stretch">
              <TachometerGauge
                config={config}
                telemetry={telemetry}
                telemetryRef={telemetryRef}
                simMode={simMode}
                roadGradePct={roadSettings.roadGradePct}
              />
              <PistonVisualizer config={config} telemetryRef={telemetryRef} />
            </div>

            {/* Interactive Driver & Load Simulation Deck */}
            <DriverDeck
              config={config}
              telemetry={telemetry}
              simMode={simMode}
              onSimModeChange={setSimMode}
              volume={volume}
              onVolumeChange={setVolume}
              throttleLocked={throttleLocked}
              onThrottleLockedChange={async (v) => {
                setThrottleLocked(v);
                if (v > 0.04 && !physicsRef.current.running && !physicsRef.current.cranking) {
                  await handleToggleIgnition();
                }
              }}
              onPedalPress={handlePedalPress}
              onBrakePress={(active) => {
                brakeHeldRef.current = active;
              }}
              manualLoad={manualLoad}
              onManualLoadChange={setManualLoad}
              roadSettings={roadSettings}
              onRoadSettingsChange={(patch) => setRoadSettings((prev) => ({ ...prev, ...patch }))}
              onToggleIgnition={handleToggleIgnition}
              onShiftUp={handleShiftUp}
              onShiftDown={handleShiftDown}
              onToggleAccelRun={handleToggleAccelRun}
              onToggleLaunchControl={() => {
                physicsRef.current.launchControlActive = !physicsRef.current.launchControlActive;
              }}
              onResetRun={handleResetRun}
              onTriggerBackfire={() => {
                audioRef.current?.updateState({ triggerBackfire: 1.05 });
              }}
              onQuickRpmTarget={handleQuickRpmTarget}
            />

            {/* Live Oscilloscope & Exhaust Spectrum Analyzer */}
            <SpectrumAnalyzer
              getAnalyser={() => audioRef.current?.getAnalyser() ?? null}
              config={config}
              telemetryRef={telemetryRef}
              onMicChange={(mic) => handleConfigPatch({ micPosition: mic })}
            />

            {/* Deterministic Sound Seed Studio */}
            <SoundSeedPanel
              currentSeed={currentSeed}
              savedSeeds={savedSeeds}
              onLoadSeed={handleLoadSeed}
              onSaveSeed={handleSaveSeed}
              onDeleteSeed={handleDeleteSeed}
            />
          </div>
        </div>

        {/* Full Engine Library & Custom Saved Presets */}
        <PresetLibraryPanel
          activeConfig={config}
          savedPresets={savedPresets}
          onSelectPreset={handleSelectPreset}
          onSavePreset={(name) => setSavedPresets(saveUserPreset(name, config))}
          onDeletePreset={(id) => setSavedPresets(deleteUserPreset(id))}
          onImportPreset={(imported) => handleSelectPreset(imported)}
        />
      </main>

      <footer className="border-t border-[#1E2432] py-5 mt-8">
        <div className="max-w-[1440px] mx-auto px-5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>MotorSynth · {t.footer.tagline}</span>
            <span className="text-slate-600">·</span>
            <a
              href="https://devcheg.com"
              target="_blank"
              rel="noreferrer"
              className="text-slate-400 hover:text-amber-400 transition-colors"
            >
              {t.footer.licenseNote}
            </a>
          </div>
          <span className="font-mono-num">{t.footer.controls}</span>
        </div>
      </footer>

      {/* Game Audio Export & AI API Tools Modal */}
      <ExportStudioModal
        open={exportOpen}
        initialTab={exportTab}
        onClose={() => setExportOpen(false)}
        config={config}
        currentSeed={currentSeed}
        roadSettings={roadSettings}
        onPreviewAudio={async (samples, sampleRate) => {
          const ctrl = await ensureAudio();
          await ctrl.previewBuffer(samples, sampleRate);
        }}
      />
    </div>
  );
}
