import type {
  CylinderLayout,
  ExhaustType,
  ExportMode,
  InductionType,
  LimiterType,
  MicPosition,
  PresetGroup,
  SoundSignature,
} from '../engine/types';

export type LangCode = 'en' | 'fr' | 'ru' | 'es' | 'de' | 'zh' | 'ja' | 'pt' | 'it' | 'ko';

export interface LanguageMeta {
  code: LangCode;
  nativeName: string;
  shortLabel: string;
}

export const SUPPORTED_LANGUAGES: LanguageMeta[] = [
  { code: 'en', nativeName: 'English', shortLabel: 'EN' },
  { code: 'fr', nativeName: 'Français', shortLabel: 'FR' },
  { code: 'ru', nativeName: 'Русский', shortLabel: 'RU' },
  { code: 'es', nativeName: 'Español', shortLabel: 'ES' },
  { code: 'de', nativeName: 'Deutsch', shortLabel: 'DE' },
  { code: 'zh', nativeName: '中文', shortLabel: 'ZH' },
  { code: 'ja', nativeName: '日本語', shortLabel: 'JA' },
  { code: 'pt', nativeName: 'Português', shortLabel: 'PT' },
  { code: 'it', nativeName: 'Italiano', shortLabel: 'IT' },
  { code: 'ko', nativeName: '한국어', shortLabel: 'KO' },
];

export const DEFAULT_LANG: LangCode = 'en';

export interface TranslationDict {
  meta: {
    pageTitle: string;
    languageLabel: string;
  };
  nav: {
    ariaLabel: string;
    engine: string;
    soundLab: string;
    accel: string;
    presets: string;
    apiAi: string;
    exportForGame: string;
  };
  tabs: {
    ariaLabel: string;
    sidebarAria: string;
    engine: string;
    exhaust: string;
    induction: string;
    lab: string;
    defects: string;
  };
  units: {
    rpm: string;
    rpmUpper: string;
    hz: string;
    kmh: string;
    kmhUpper: string;
    hp: string;
    nm: string;
    bar: string;
    kg: string;
    db: string;
    semitones: string;
    sec: string;
    ms: string;
    liters: string;
    cc: string;
    cylShort: string;
    rotShort: string;
    gearSuffix: string;
    bytes: string;
    kb: string;
    mb: string;
  };
  sidebar: {
    blockConfig: string;
    layoutType: string;
    cylinders: string;
    rotors: string;
    displacement: string;
    dieselCycle: string;
    rpmAndLimiter: string;
    idleRpm: string;
    redlineRpm: string;
    limiterType: string;
    limiterHz: string;
    limiterBounce: string;
    mechanicsChar: string;
    flywheelInertia: string;
    camChop: string;
    valvetrainCrisp: string;
    micPosition: string;
    realEngineVoice: string;
    exhaustSystem: string;
    pipeBassAcoustics: string;
    combustionPunch: string;
    headerLength: string;
    exhaustResonance: string;
    mufflerDamping: string;
    popsAndBangs: string;
    intakeRoar: string;
    forcedInduction: string;
    peakBoost: string;
    bovSound: string;
    bovPssh: string;
    bovFlutter: string;
    dynamicsDrivetrain: string;
    peakTorque: string;
    finalDrive: string;
    vehicleMass: string;
    inventSound: string;
    resetTone: string;
    randomHybrid: string;
    randomTone: string;
    fullChaos: string;
    genFilterTitle: string;
    genFromCurrent: string;
    genResetFilter: string;
    genCategory: string;
    genFuel: string;
    genLayout: string;
    genCylinders: string;
    genDisplacement: string;
    genInduction: string;
    genAny: string;
    genFuelPetrol: string;
    genFuelDiesel: string;
    genCatAuto: string;
    genCatTractor: string;
    genCatHeavyTruck: string;
    genCatMonster: string;
    genCatMoto: string;
    genCatSmallTool: string;
    genLayoutInline: string;
    genLayoutV: string;
    genLayoutBoxer: string;
    genLayoutRotary: string;
    genLayout2T: string;
    morphRealEngines: string;
    primaryVoiceA: string;
    blendVoiceB: string;
    noBlend: string;
    balanceAB: string;
    studioEqChar: string;
    bassSub: string;
    midGrowl: string;
    topRasp: string;
    subHarmonic: string;
    exhaustRip: string;
    exhaustSat: string;
    pitchShift: string;
    engineHealth: string;
    statusOk: string;
    randomFault: string;
    repairAll: string;
    faultScenarios: string;
    sevCrit: string;
    sevWarn: string;
    sevOk: string;
    defectTuning: string;
    defectMisfire: string;
    defectRodKnock: string;
    defectValvetrain: string;
    defectBeltSqueal: string;
    defectExhaustLeak: string;
    defectBearingGrind: string;
  };
  tach: {
    sectionAria: string;
    title: string;
    redlinePrefix: string;
    statusStarter: string;
    statusLimiter: string;
    statusRunning: string;
    statusOff: string;
    speed: string;
    power: string;
    torque: string;
    boost: string;
    load: string;
    roadAria: string;
    roadProfileSlope: string;
    roadProfileBench: string;
    roadProfileIdle: string;
    roadProfileTrack: string;
    roadNeutral: string;
    roadChain: string;
    roadGenStop: string;
  };
  pistons: {
    sectionAria: string;
    title: string;
    firingOrder: string;
    canvasAria: string;
    cycle: string;
    injection: string;
    dieselComp: string;
    spark: string;
    exhaustTemp: string;
    bankL: string;
    bankR: string;
    rotor: string;
  };
  driver: {
    sectionAria: string;
    cranking: string;
    stopEngine: string;
    startEngine: string;
    backfireTitle: string;
    backfire: string;
    simModeAria: string;
    modeBench: string;
    modeRoad: string;
    mute: string;
    unmute: string;
    volumeAria: string;
    throttleLabel: string;
    holdGas: string;
    cruiseHold: string;
    quickIdle: string;
    quickMid: string;
    quickHigh: string;
    quickLimiter: string;
    benchLoadTitle: string;
    benchLoadDesc: string;
    benchLoadAria: string;
    loadFreeRev: string;
    loadMid: string;
    loadFullHill: string;
    statRedline: string;
    statLimiterHz: string;
    statPeakTorque: string;
    stopAccel: string;
    autoAccel: string;
    launch: string;
    resetAria: string;
    reset: string;
    zeroToHundred: string;
    gearDown: string;
    gearUp: string;
    autoShift: string;
    brake: string;
    roadGrade: string;
    dynoBrake: string;
  };
  spectrum: {
    sectionAria: string;
    title: string;
    micAria: string;
    canvasAria: string;
    oscilloscope: string;
    fftSpectrum: string;
    fundFreq: string;
  };
  seed: {
    sectionAria: string;
    title: string;
    subtitle: string;
    inputPlaceholder: string;
    inputAria: string;
    playSeed: string;
    copySeed: string;
    copied: string;
    shareLink: string;
    randomSeed: string;
    saveSeed: string;
    saveNamePlaceholder: string;
    savedTitle: string;
    noSaved: string;
    playSavedAria: string;
    copySavedAria: string;
    deleteSavedAria: string;
    kindExact: string;
    kindGenerated: string;
    invalidSeed: string;
    loadedNotice: string;
  };
  presets: {
    sectionAria: string;
    title: string;
    subtitle: string;
    exportJson: string;
    importJson: string;
    filterAria: string;
    importBadFormat: string;
    importReadError: string;
    savedBuildsTitle: string;
    savedBuildsDesc: string;
    buildNameAria: string;
    buildNamePlaceholder: string;
    save: string;
    noSavedBuilds: string;
    deleteBuildAria: string;
  };
  exportModal: {
    titleApi: string;
    titleExport: string;
    subtitleApi: string;
    subtitleExport: string;
    closeAria: string;
    tabAria: string;
    tabExport: string;
    tabApi: string;
    assetType: string;
    targetEngine: string;
    universalTarget: string;
    sampleRate: string;
    srStandard: string;
    srCinema: string;
    bitDepth: string;
    bit16: string;
    bit24: string;
    rpmLayers: string;
    includeOffThrottle: string;
    loopLength: string;
    rpm: string;
    load: string;
    recordDuration: string;
    rendering: string;
    generateBtn: string;
    readyFiles: string;
    downloadJson: string;
    downloadZip: string;
    listen: string;
    donePrefix: string;
    tabStats: string;
    coffeePromptTitle: string;
    coffeePromptBody: string;
    coffeePromptCta: string;
    coffeePromptSkip: string;
    stopPreview: string;
  };
  aiTab: {
    discoveryTitle: string;
    llmsDesc: string;
    openapiDesc: string;
    toolsDesc: string;
    presetsDesc: string;
    open: string;
    builderTitle: string;
    builderNote: string;
    modeLabel: string;
    formatLabel: string;
    srLabel: string;
    srFast: string;
    srStd: string;
    srStudio: string;
    targetRpm: string;
    testing: string;
    testApiNow: string;
    downloadGet: string;
    copyUrl: string;
    listen: string;
    saveFile: string;
    networkError: string;
    snippetAria: string;
    aiPromptTab: string;
    copied: string;
    copyCode: string;
    bridgeNote: string;
    formatWav: string;
    formatZip: string;
    formatJson: string;
    formatManifest: string;
  };
  cabin: {
    sectionAria: string;
    vehicleAria: string;
    engineBtn: string;
    startSub: string;
    stopSub: string;
    crankSub: string;
    gearSelector: string;
    modeNeutral: string;
    modeAuto: string;
    modeManual: string;
    gasPedal: string;
    brakePedal: string;
    gasHint: string;
    brakeHint: string;
    cruiseShort: string;
    speedometer: string;
    tabPistons: string;
    tabSpectrum: string;
    tabSeed: string;
    workshopAria: string;
  };
  footer: {
    tagline: string;
    controls: string;
    licenseNote: string;
    scrollTop: string;
    supportCoffee: string;
  };
  enums: {
    layout: Record<CylinderLayout, string>;
    exhaust: Record<ExhaustType, string>;
    limiter: Record<LimiterType, string>;
    limiterShort: Record<LimiterType, string>;
    induction: Record<InductionType, string>;
    mic: Record<MicPosition, string>;
    presetGroup: Record<'all' | PresetGroup, string>;
    signature: Record<SoundSignature, string>;
    exportModes: Record<ExportMode, { title: string; short: string; desc: string }>;
    defectPresets: Record<string, { label: string; shortNote: string }>;
    defectAlerts: {
      seize: string;
      rodKnock: string;
      dryGrind: string;
      misfire: string;
      exhaustLeak: string;
      checkEngine: string;
    };
  };
}
