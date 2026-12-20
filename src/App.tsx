import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUp, Coffee, ExternalLink, Globe } from 'lucide-react';
import { CarCabinPanel } from './components/CarCabinPanel';
import { EngineControlsSidebar, SidebarTabId } from './components/EngineControlsSidebar';
import { ExportStudioModal } from './components/ExportStudioModal';
import { PistonVisualizer } from './components/PistonVisualizer';
import { PresetLibraryPanel } from './components/PresetLibraryPanel';
import { SoundSeedPanel } from './components/SoundSeedPanel';
import { SpectrumAnalyzer } from './components/SpectrumAnalyzer';
import { VehicleStageCard } from './components/VehicleStageCard';
import { EngineAudioController } from './engine/audioController';
import { trackAnalyticsEvent } from './lib/analytics';
import { renderAudioApiRequest, RenderApiInput } from './engine/apiService';
import {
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

function isTextEntryElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target.tagName === 'TEXTAREA') return true;
  if (target.tagName === 'INPUT') {
    const type = (target as HTMLInputElement).type.toLowerCase();
    return (
      type === 'text' ||
      type === 'search' ||
      type === 'url' ||
      type === 'tel' ||
      type === 'email' ||
      type === 'password' ||
      type === 'number'
    );
  }
  return false;
}

export default function App() {
  const { lang, t, setLang } = useI18n();
  const [config, setConfig] = useState<EngineConfig>(() => resolveInitialConfig());
  const [simMode, setSimMode] = useState<SimMode>('dyno_manual');
  const [sidebarTab, setSidebarTab] = useState<SidebarTabId>('engine');
  const [workshopTab, setWorkshopTab] = useState<'pistons' | 'spectrum' | 'seed'>('pistons');
  const [brakeActive, setBrakeActive] = useState(false);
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
  const autopilotRef = useRef(false);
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

  const handlePreviewAudio = useCallback(
    async (samples: Float32Array, sampleRate: number, onEnded?: () => void) => {
      const ctrl = await ensureAudio();
      await ctrl.previewBuffer(samples, sampleRate, onEnded);
    },
    [ensureAudio]
  );

  const handleStopPreview = useCallback(() => {
    audioRef.current?.stopPreview();
  }, []);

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

      p.throttle = autopilotRef.current || pedalHeldRef.current ? 1.0 : throttleLockedRef.current;
      p.brake = brakeHeldRef.current ? 1.0 : 0.0;
      if (mode === 'dyno_manual') {
        p.manualLoad = manualLoadRef.current;
      }

      const next = stepEnginePhysics(p, cfg, mode, road, dt);
      if (autopilotRef.current && next.running) {
        // Keep autopilot floored at max speed in top gear until the user stops or brakes.
        next.accelRunActive = true;
      }
      physicsRef.current = next;

      const activeThrottle = next.effectiveThrottle;
      const effectiveLoad =
        mode === 'dyno_manual'
          ? Math.max(manualLoadRef.current, next.overrunIntensity * 0.42)
          : next.manualLoad;
      const torqueNm = next.running ? next.effectiveTorqueNm : 0;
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
      autopilotRef.current = false;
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

  const handleBrakePress = useCallback((active: boolean) => {
    brakeHeldRef.current = active;
    if (active && autopilotRef.current) {
      autopilotRef.current = false;
      physicsRef.current.accelRunActive = false;
    }
    setBrakeActive(active);
  }, []);

  const handleSelectDriveMode = useCallback((mode: 'N' | 'D' | 'M') => {
    const p = physicsRef.current;
    if (mode === 'N') {
      autopilotRef.current = false;
      setSimMode('dyno_manual');
      p.accelRunActive = false;
      p.gear = 0;
      return;
    }
    if (mode === 'M') {
      autopilotRef.current = false;
      p.accelRunActive = false;
    }
    setSimMode('road_accel');
    setRoadSettings((prev) => ({ ...prev, autoShift: mode === 'D' }));
    if (p.gear < 1) {
      p.gear = 1;
    }
  }, []);

  const handleSelectGear = useCallback((gear: number) => {
    const p = physicsRef.current;
    const maxGear = configRef.current.gearRatios.length;
    const target = Math.max(0, Math.min(maxGear, gear));
    autopilotRef.current = false;
    if (target === 0) {
      setSimMode('dyno_manual');
      p.accelRunActive = false;
      p.gear = 0;
      return;
    }
    const prevGear = p.gear;
    p.accelRunActive = false;
    setSimMode('road_accel');
    setRoadSettings((prev) => ({ ...prev, autoShift: false }));
    p.gear = target;
    if (p.running) {
      if (target < prevGear && prevGear >= 1) {
        p.rpm = Math.min(configRef.current.redlineRpm - 150, p.rpm + 900);
      } else if (target > prevGear) {
        p.upshiftCutSec = 0.09;
        if (configRef.current.popsAndBangs > 0.25 && p.throttle > 0.5) {
          p.backfireEventStrength = 0.65;
        }
      }
    }
  }, []);

  const handleShiftUp = useCallback(() => {
    const p = physicsRef.current;
    if (simModeRef.current === 'dyno_manual' || p.gear === 0) {
      setSimMode('road_accel');
      setRoadSettings((prev) => ({ ...prev, autoShift: false }));
      p.gear = 1;
      return;
    }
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
    if (simModeRef.current === 'dyno_manual' || p.gear <= 1) {
      p.gear = 0;
      p.accelRunActive = false;
      setSimMode('dyno_manual');
      return;
    }
    p.gear -= 1;
    if (p.running && p.gear >= 1) {
      // Rev-match blip
      p.rpm = Math.min(configRef.current.redlineRpm - 150, p.rpm + 900);
    }
  }, []);

  const handleToggleAccelRun = useCallback(() => {
    const p = physicsRef.current;
    if (autopilotRef.current || p.accelRunActive) {
      autopilotRef.current = false;
      p.accelRunActive = false;
      return;
    }
    autopilotRef.current = true;
    setSimMode('road_accel');
    setRoadSettings((prev) => ({ ...prev, autoShift: true }));
    p.running = true;
    p.cranking = false;
    if (p.speedMs < 0.8) {
      p.gear = 1;
      p.speedMs = 0;
      p.rpm = Math.max(
        configRef.current.idleRpm,
        p.launchControlActive ? roadSettingsRef.current.launchRpm : configRef.current.idleRpm + 800
      );
      p.accelElapsedSec = 0;
      p.zeroToHundredSec = null;
    } else if (p.gear < 1) {
      p.gear = 1;
    }
    p.accelRunActive = true;
    void ensureAudio().catch(() => {});
  }, [ensureAudio]);

  const handleResetRun = useCallback(() => {
    const p = physicsRef.current;
    autopilotRef.current = false;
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

  const allCarouselPresets = useMemo(
    () => [
      ...ENGINE_PRESETS,
      ...savedPresets.map((item) => ({
        ...item.config,
        id: item.id,
        name: item.name,
        shortName: item.name,
      })),
    ],
    [savedPresets]
  );

  const currentPresetIndex = useMemo(
    () => allCarouselPresets.findIndex((p) => p.id === config.id),
    [allCarouselPresets, config.id]
  );

  const handlePrevPreset = useCallback(() => {
    if (allCarouselPresets.length === 0) return;
    const prevIdx =
      currentPresetIndex <= 0 ? allCarouselPresets.length - 1 : currentPresetIndex - 1;
    handleSelectPreset(allCarouselPresets[prevIdx]);
  }, [allCarouselPresets, currentPresetIndex, handleSelectPreset]);

  const handleNextPreset = useCallback(() => {
    if (allCarouselPresets.length === 0) return;
    const nextIdx =
      currentPresetIndex < 0 ? 0 : (currentPresetIndex + 1) % allCarouselPresets.length;
    handleSelectPreset(allCarouselPresets[nextIdx]);
  }, [allCarouselPresets, currentPresetIndex, handleSelectPreset]);

  const handleSavePresetAndActivate = useCallback(
    (name: string) => {
      const updated = saveUserPreset(name, configRef.current);
      setSavedPresets(updated);
      if (updated[0]) {
        setConfig({ ...updated[0].config });
      }
    },
    []
  );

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
  // Only text-entry fields block driving shortcuts so sliders, dropdowns, checkboxes, and buttons
  // never hijack Space / W / S / Q / E / R after being adjusted.
  useEffect(() => {
    if (exportOpen) {
      pedalHeldRef.current = false;
      if (brakeHeldRef.current) {
        handleBrakePress(false);
      }
      return;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (isTextEntryElement(e.target)) return;

      if (e.code === 'Space' || e.code === 'KeyW') {
        e.preventDefault();
        if (!pedalHeldRef.current) {
          handlePedalPress(true);
        }
      } else if (e.code === 'KeyS') {
        e.preventDefault();
        if (!brakeHeldRef.current) handleBrakePress(true);
      } else if (e.code === 'KeyE') {
        e.preventDefault();
        if (!e.repeat) handleShiftUp();
      } else if (e.code === 'KeyQ') {
        e.preventDefault();
        if (!e.repeat) handleShiftDown();
      } else if (e.code === 'KeyR') {
        e.preventDefault();
        if (!e.repeat) handleToggleIgnition();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'KeyW') {
        if (e.code === 'Space' && !isTextEntryElement(e.target)) {
          e.preventDefault();
        }
        pedalHeldRef.current = false;
      } else if (e.code === 'KeyS') {
        if (brakeHeldRef.current) {
          handleBrakePress(false);
        }
      }
    };

    const onWindowBlur = () => {
      pedalHeldRef.current = false;
      if (brakeHeldRef.current) {
        handleBrakePress(false);
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('blur', onWindowBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, [exportOpen, handleBrakePress, handlePedalPress, handleShiftDown, handleShiftUp, handleToggleIgnition]);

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
        <div className="max-w-[1440px] mx-auto px-3 sm:px-5 xl:px-6 h-14 flex items-center justify-between gap-2 lg:gap-3 xl:gap-6">
          {/* Zone 1: Single solid clickable 2-tier nameplate opening devcheg.com in a new tab */}
          <a
            href="https://devcheg.com"
            target="_blank"
            rel="noopener noreferrer"
            title="MotorSynth · devcheg.com"
            className="group inline-flex flex-col rounded-lg overflow-hidden border border-[#2C3548] hover:border-amber-500/65 bg-[#0F131B] shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_2px_10px_rgba(0,0,0,0.4)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_0_18px_rgba(245,158,11,0.16)] transition-all shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/70"
          >
            <span className="flex items-center justify-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 h-[27px] sm:h-[29px] group-hover:bg-white/[0.03] transition-colors">
              <svg viewBox="0 0 24 24" fill="none" className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true">
                <path
                  d="M4.5 16.5a8 8 0 1 1 15 0"
                  stroke="#94A3B8"
                  strokeOpacity="0.65"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <path
                  d="M15.8 7.6a8 8 0 0 1 3.7 8.9"
                  stroke="#F59E0B"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <path
                  d="M12 14.5l4.2-4.6"
                  stroke="#FBBF24"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <circle cx="12" cy="14.5" r="2" fill="#F8FAFC" />
                <path
                  d="M6.5 19h11"
                  stroke="#F59E0B"
                  strokeOpacity="0.75"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              </svg>
              <span className="font-display text-[13.5px] sm:text-[15px] leading-none font-bold tracking-wide text-slate-100 group-hover:text-white transition-colors whitespace-nowrap">
                Motor<span className="text-amber-400">Synth</span>
              </span>
            </span>

            <span className="flex items-center justify-center gap-1 px-2 sm:px-2.5 h-[16px] sm:h-[17px] border-t border-[#252E40] group-hover:border-amber-500/50 bg-gradient-to-r from-[#141A26] via-[#1C2434] to-[#141A26] group-hover:from-amber-500/22 group-hover:via-amber-500/18 group-hover:to-amber-500/12 transition-all">
              <span className="text-[8px] sm:text-[8.5px] font-medium lowercase tracking-[0.06em] text-slate-400 group-hover:text-amber-200/90 leading-none">
                by
              </span>
              <span className="text-[8.5px] sm:text-[9.5px] font-semibold tracking-wide text-amber-400/90 group-hover:text-amber-300 leading-none whitespace-nowrap">
                Devcheg.com
              </span>
              <ExternalLink
                className="w-2 h-2 sm:w-2.5 sm:h-2.5 text-slate-400 group-hover:text-amber-300 group-hover:translate-x-[0.5px] group-hover:-translate-y-[0.5px] transition-all shrink-0"
                aria-hidden="true"
              />
            </span>
          </a>

          {/* Zone 2: Concise single-line nav links */}
          <nav aria-label={t.nav.ariaLabel} className="hidden lg:flex items-center gap-3.5 xl:gap-6 text-[13px] xl:text-sm font-medium text-slate-400">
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
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0 min-w-0">
            <div className="relative flex items-center">
              <Globe className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute left-2" aria-hidden="true" />
              <select
                aria-label={t.meta.languageLabel}
                value={lang}
                onChange={(e) => {
                  setLang(e.target.value as LangCode);
                  e.currentTarget.blur();
                }}
                className="h-8 pl-6 sm:pl-7 pr-1.5 sm:pr-2.5 max-w-[66px] sm:max-w-none rounded bg-[#12161F] border border-[#242B38] hover:border-[#364057] text-[11px] sm:text-xs font-medium text-slate-200 focus:outline-none focus:border-amber-500 cursor-pointer"
              >
                {SUPPORTED_LANGUAGES.map((item) => (
                  <option key={item.code} value={item.code}>
                    {item.shortLabel} · {item.nativeName}
                  </option>
                ))}
              </select>
            </div>
            <a
              href="https://buymeacoffee.com/devcheg"
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t.footer.supportCoffee}
              title={t.footer.supportCoffee}
              onClick={() =>
                void trackAnalyticsEvent({
                  eventType: 'coffee_click',
                  presetId: config.id,
                  presetName: config.name,
                  source: 'header',
                  lang,
                })
              }
              className="h-8 px-2 sm:px-2.5 lg:px-2 xl:px-3 inline-flex items-center gap-1.5 rounded bg-[#FFDD00] hover:bg-[#FFE640] text-[#0A0C10] text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <Coffee className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline lg:hidden xl:inline">{t.footer.supportCoffee}</span>
            </a>
            <button
              type="button"
              onClick={() => {
                setExportTab('export');
                setExportOpen(true);
              }}
              className="px-2.5 sm:px-3.5 py-2 text-[11px] sm:text-xs font-semibold bg-amber-500 text-slate-950 rounded hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer max-w-[104px] sm:max-w-none truncate"
            >
              {t.nav.exportForGame}
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace Container (1440px full desktop presence) */}
      <main id="bench" className="flex-1 max-w-[1440px] w-full mx-auto px-5 sm:px-6 py-5 space-y-8">
        {/* Simplified Split Console: Left Parameter Rack (316px) + Right Vehicle & Cockpit */}
        <div className="grid grid-cols-1 lg:grid-cols-[316px_1fr] gap-4 items-start">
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
            {/* 1. Prominent Car & Road Simulation Block */}
            <VehicleStageCard
              config={config}
              telemetry={telemetry}
              telemetryRef={telemetryRef}
              simMode={simMode}
              autoShift={roadSettings.autoShift}
              roadGradePct={roadSettings.roadGradePct}
              brakeActive={brakeActive}
              presetIndex={currentPresetIndex}
              presetCount={allCarouselPresets.length}
              onPrevPreset={handlePrevPreset}
              onNextPreset={handleNextPreset}
              onSavePreset={handleSavePresetAndActivate}
            />

            {/* 2. Intuitive Car Cabin / Pseudo-Dashboard (Gauges, Start Button, Gear Gate, Pedals) */}
            <CarCabinPanel
              config={config}
              telemetry={telemetry}
              simMode={simMode}
              brakeActive={brakeActive}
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
              onBrakePress={handleBrakePress}
              manualLoad={manualLoad}
              onManualLoadChange={setManualLoad}
              roadSettings={roadSettings}
              onRoadSettingsChange={(patch) => setRoadSettings((prev) => ({ ...prev, ...patch }))}
              onToggleIgnition={handleToggleIgnition}
              onSelectDriveMode={handleSelectDriveMode}
              onSelectGear={handleSelectGear}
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

            {/* 3. Compact Tabbed Workshop Strip (Pistons / Spectrum / Sound Seed) */}
            <section aria-label={t.cabin.workshopAria} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  role="tablist"
                  aria-label={t.cabin.workshopAria}
                  className="inline-flex items-center p-1 bg-[#0F131A] border border-[#232938] rounded-lg"
                >
                  {(
                    [
                      { id: 'pistons', label: t.cabin.tabPistons },
                      { id: 'spectrum', label: t.cabin.tabSpectrum },
                      { id: 'seed', label: t.cabin.tabSeed },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={workshopTab === tab.id}
                      onClick={() => setWorkshopTab(tab.id)}
                      className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        workshopTab === tab.id
                          ? 'bg-[#1C2332] text-amber-400'
                          : 'text-slate-400 hover:text-slate-100'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {workshopTab !== 'seed' && (
                  <button
                    type="button"
                    onClick={() => setWorkshopTab('seed')}
                    className="font-mono-num text-[11px] text-slate-400 hover:text-amber-400 transition-colors truncate max-w-[260px] cursor-pointer"
                    title={currentSeed}
                  >
                    {currentSeed.slice(0, 26)}…
                  </button>
                )}
              </div>

              {workshopTab === 'pistons' && (
                <PistonVisualizer config={config} telemetryRef={telemetryRef} />
              )}
              {workshopTab === 'spectrum' && (
                <SpectrumAnalyzer
                  getAnalyser={() => audioRef.current?.getAnalyser() ?? null}
                  config={config}
                  telemetryRef={telemetryRef}
                  onMicChange={(mic) => handleConfigPatch({ micPosition: mic })}
                />
              )}
              {workshopTab === 'seed' && (
                <SoundSeedPanel
                  currentSeed={currentSeed}
                  savedSeeds={savedSeeds}
                  onLoadSeed={handleLoadSeed}
                  onSaveSeed={handleSaveSeed}
                  onDeleteSeed={handleDeleteSeed}
                />
              )}
            </section>
          </div>
        </div>

        {/* Full Engine Library & Custom Saved Presets */}
        <PresetLibraryPanel
          activeConfig={config}
          savedPresets={savedPresets}
          onSelectPreset={handleSelectPreset}
          onSavePreset={(name) => {
            setSavedPresets(saveUserPreset(name, config));
            void trackAnalyticsEvent({
              eventType: 'preset_save',
              presetId: config.id,
              presetName: name || config.name,
              source: 'library',
              lang,
            });
          }}
          onDeletePreset={(id) => setSavedPresets(deleteUserPreset(id))}
          onImportPreset={(imported) => handleSelectPreset(imported)}
        />
      </main>

      <footer className="border-t border-[#1E2432] py-5 mt-8">
        <div className="max-w-[1440px] mx-auto px-5 sm:px-6 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 text-xs text-slate-500">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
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
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <a
              href="https://buymeacoffee.com/devcheg"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() =>
                void trackAnalyticsEvent({
                  eventType: 'coffee_click',
                  presetId: config.id,
                  presetName: config.name,
                  source: 'footer',
                  lang,
                })
              }
              className="inline-flex items-center gap-1.5 text-[#FFDD00] hover:text-[#FFE640] font-medium transition-colors whitespace-nowrap"
            >
              <Coffee className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t.footer.supportCoffee}</span>
            </a>
            <span className="font-mono-num whitespace-nowrap">{t.footer.controls}</span>
          </div>
        </div>
      </footer>

      {/* Always-visible floating Back-to-Top button */}
      <button
        type="button"
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        aria-label={t.footer.scrollTop}
        title={t.footer.scrollTop}
        className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-40 w-10 h-10 rounded-full bg-[#12161F]/90 border border-[#2E384D] text-slate-200 hover:bg-amber-500 hover:text-slate-950 hover:border-amber-400 shadow-lg backdrop-blur-sm flex items-center justify-center transition-colors cursor-pointer"
      >
        <ArrowUp className="w-4 h-4" aria-hidden="true" />
      </button>

      {/* Game Audio Export & AI API Tools Modal */}
      <ExportStudioModal
        open={exportOpen}
        initialTab={exportTab}
        onClose={() => setExportOpen(false)}
        config={config}
        currentSeed={currentSeed}
        roadSettings={roadSettings}
        onPreviewAudio={handlePreviewAudio}
        onStopPreview={handleStopPreview}
      />
    </div>
  );
}
