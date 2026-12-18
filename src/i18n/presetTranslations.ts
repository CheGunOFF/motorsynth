import type { EngineConfig } from '../engine/types.ts';
import type { LangCode } from './types.ts';

export interface LocalizedPresetCopy {
  name: string;
  shortName: string;
  category: string;
  description: string;
}

/**
 * English canonical copy for all 33 presets in ENGINE_PRESETS.
 * Guarantees English-base clean display with zero Cyrillic leakage on non-Russian locales.
 */
export const EN_PRESET_COPY: Record<string, LocalizedPresetCopy> = {
  'mustang-gt-50': {
    name: 'Ford Mustang GT 5.0L Coyote',
    shortName: 'Mustang GT 5.0',
    category: 'V8 · Coyote 1-5-4-8-6-3-7-2',
    description: 'Authentic American H-pipe V8: deep low-end rumble rising into the signature Coyote roar up to 7,500 RPM.',
  },
  'subaru-wrx-sti': {
    name: 'Subaru Impreza WRX STI (EJ257)',
    shortName: 'Subaru WRX STI',
    category: 'Flat-4 · UEL 1-3-2-4',
    description: 'Iconic unequal-length Subaru boxer rumble, deep canister tone, and crisp turbo BOV release.',
  },
  'amg-c63-m156': {
    name: 'Mercedes-AMG C63 W204 (M156 6.2)',
    shortName: 'AMG C63 6.2',
    category: 'V8 · Naturally Aspirated M156',
    description: 'Signature thunderous AMG bark: dense dry bass, savage full-throttle howl, and cannon-like overrun pops.',
  },
  'bmw-m3-e46': {
    name: 'BMW M3 E46 (S54 3.2L I6)',
    shortName: 'BMW M3 E46',
    category: 'Inline-6 · Metallic Rasp',
    description: 'Cult BMW M metallic exhaust rasp from 4,000–8,000 RPM paired with a resonant carbon ITB intake plenum.',
  },
  'bmw-m4-s58': {
    name: 'BMW M4 Competition (S58 3.0 TT)',
    shortName: 'BMW M4 S58',
    category: 'Inline-6 · Twin-Turbo M',
    description: 'Aggressive deep twin-turbo BMW M inline-six growl, sharp upshifts, and rapid overrun crackles.',
  },
  'amg-e63-m177': {
    name: 'Mercedes-AMG E63 S / GT (4.0 TT)',
    shortName: 'AMG 4.0 Biturbo',
    category: 'V8 · Hot-V Biturbo M177',
    description: 'Deep German Hot-V biturbo V8 bass, massive low-end torque surge, and rolling AMG exhaust cracks.',
  },
  'bmw-m5-e60': {
    name: 'BMW M5 E60 (S85 5.0L V10)',
    shortName: 'BMW M5 V10',
    category: 'V10 · 90° NA S85',
    description: 'Formula-inspired 10-cylinder S85 wail with 54°/90° firing intervals soaring to an operatic 8,250 RPM scream.',
  },
  'mustang-gt350': {
    name: 'Ford Mustang Shelby GT350 (Voodoo)',
    shortName: 'Shelby GT350',
    category: 'V8 · Flat-Plane 5.2L',
    description: 'Ferocious flat-plane American V8 with razor-sharp metallic scream and an 8,250 RPM redline.',
  },
  'porsche-911-gt3': {
    name: 'Porsche 911 GT3 (4.0L Flat-6)',
    shortName: 'Porsche GT3',
    category: 'Flat-6 · NA 9,000 RPM',
    description: 'Dry motorsport flat-six roar transforming into a piercing mechanical wail all the way to 9,000 RPM.',
  },
  'gtr-r34-rb26': {
    name: 'Nissan Skyline GT-R R34 (RB26)',
    shortName: 'Skyline R34',
    category: 'Inline-6 · Twin-Turbo JDM',
    description: 'Silky Japanese inline-six howl to 8,500 RPM with titanium exhaust and iconic stu-tu-tu turbo flutter.',
  },
  'hellcat-v8': {
    name: 'Dodge Challenger Hellcat 6.2L SC',
    shortName: 'Hellcat 6.2 SC',
    category: 'V8 HEMI · Supercharged',
    description: 'Heavy HEMI V8 thunder layered with a screaming supercharger whine under full throttle.',
  },
  'audi-rs3-i5': {
    name: 'Audi RS3 (2.5L TFSI I5)',
    shortName: 'Audi RS3 I5',
    category: 'Inline-5 · Mini-V10',
    description: 'Unmistakable 1-2-4-5-3 five-cylinder warble like half a V10, paired with turbo punch and fierce pops.',
  },
  'v8-muscle': {
    name: 'Chevrolet Camaro / LS3 V8 6.2L',
    shortName: 'Camaro V8 6.2',
    category: 'V8 · Crossplane Crank',
    description: 'Classic deep muscle-car LS V8 bass, choppy loping idle, and thunderous side-pipe bark.',
  },
  'i6-turbo': {
    name: 'Toyota Supra MK4 (2JZ-GTE 3.0L)',
    shortName: 'Supra 2JZ',
    category: 'Inline-6 · Big Single Turbo',
    description: 'Legendary big-turbo 2JZ: dense high-RPM inline roar, spool whistle, and rally-style compressor flutter.',
  },
  'boxer-4': {
    name: 'Subaru Impreza WRC (EJ207 Rally)',
    shortName: 'Subaru WRC',
    category: 'Flat-4 · Rally Anti-Lag',
    description: 'Competition WRC Subaru boxer with straight-through exhaust, fierce UEL rumble, and violent anti-lag bangs.',
  },
  'v10-f1': {
    name: 'Lamborghini Huracán (5.2L V10)',
    shortName: 'Huracán V10',
    category: 'V10 · 90° NA',
    description: 'Piercing Italian 54°/90° V10 shriek, titanium exhaust resonance, instant throttle snap, and fiery crackles.',
  },
  'v8-flatplane': {
    name: 'Ferrari 458 Italia (4.5L V8)',
    shortName: 'Ferrari 458',
    category: 'V8 · 180° Flat-Plane',
    description: 'Crisp Italian flat-plane bark and operatic high-revving fury all the way to 9,000 RPM.',
  },
  'i5-rally': {
    name: 'Audi Sport Quattro S1 (Group B)',
    shortName: 'Quattro S1 I5',
    category: 'Inline-5 · Group B Rally',
    description: 'Legendary Group B five-cylinder war cry with explosive anti-lag cracks and wastegate flutter.',
  },
  'i4-sport': {
    name: 'Honda S2000 (F20C 2.0L VTEC)',
    shortName: 'Honda S2000',
    category: 'Inline-4 · 9,000 RPM VTEC',
    description: 'Crisp intake snarl, razor-sharp naturally aspirated four-cylinder scream, and ultra-light flywheel response.',
  },
  'rotary-13b': {
    name: 'Mazda RX-7 FD (13B Rotary)',
    shortName: 'Mazda RX-7 13B',
    category: '2-Rotor · Bridge-Port',
    description: 'Signature brap-brap-brap rotary idle rising into a blistering 9,400 RPM Wankel scream.',
  },
  'v12-hyper': {
    name: 'Lamborghini Aventador SVJ (6.5 V12)',
    shortName: 'Aventador V12',
    category: 'V12 · 60° Bank Angle',
    description: 'Dense silky wall of 12-cylinder sound escalating into an unmistakable hypercar symphony.',
  },
  'v6-gt': {
    name: 'Nissan GT-R R35 (VR38DETT V6)',
    shortName: 'GT-R R35 V6',
    category: 'V6 · 60° Twin-Turbo',
    description: 'Dense twin-turbo V6 trumpet timbre, ferocious mid-range pull, and crisp dual-clutch shifts.',
  },
  'diesel-v8': {
    name: 'Ford F-250 Power Stroke (6.7 Diesel)',
    shortName: 'Diesel V8 6.7',
    category: 'V8 · Turbo Diesel',
    description: 'Heavy diesel injector clatter, locomotive torque rumble, and loud VGT turbo whistle.',
  },
  'moto-2t': {
    name: '2-Stroke Dirt Bike 250cc',
    shortName: '2T Dirt Bike',
    category: '1-Cyl · 2-Stroke',
    description: 'Snappy resonant 2-stroke expansion chamber ping, explosive top-end powerband, and instant revving.',
  },
  'monster-blower': {
    name: 'Monster Truck V8 9.4L Blower',
    shortName: 'Monster V8 Blower',
    category: 'V8 572ci · Roots Blower',
    description: 'Brutal methanol V8 with open zoomie headers, wild cam chop, and screaming Roots supercharger.',
  },
  'monster-diesel': {
    name: 'Monster Truck Diesel V8 12.0L',
    shortName: 'Monster Diesel',
    category: 'V8 Diesel · Twin-Turbo',
    description: 'Colossal diesel monster truck: earth-shaking rumble, hard injector knock, and massive boost hiss.',
  },
  'tractor-classic': {
    name: 'Classic Diesel Tractor 4.7L (MTZ)',
    shortName: 'MTZ Tractor',
    category: 'Inline-4 · Farm Diesel',
    description: 'Classic heavy agricultural diesel chug with vertical stack resonance and massive flywheel inertia.',
  },
  'tractor-old-2cyl': {
    name: 'Vintage 2-Cyl Tractor 3.2L',
    shortName: '2-Cyl Tractor',
    category: '2-Cyl · Low-RPM Diesel',
    description: 'Slow rhythmic puff-puff-puff of two giant pistons with heavy low-frequency idle pulses.',
  },
  'bulldozer-heavy': {
    name: 'Heavy Bulldozer 18.1L Turbo Diesel',
    shortName: 'Bulldozer 18L',
    category: 'Inline-6 · Quarry Diesel',
    description: 'Monumental crawler dozer: sub-bass ground rumble, high-pressure pump clatter, and heavy turbo spool.',
  },
  'bulldozer-v12': {
    name: 'Mining Bulldozer V12 24.0L',
    shortName: 'Bulldozer V12',
    category: 'V12 Diesel · 24 Liters',
    description: 'Super-heavy mining V12 diesel delivering an unstoppable wall of low-RPM earthmoving thunder.',
  },
  'chainsaw-2t': {
    name: '2-Stroke Chainsaw 62cc',
    shortName: 'Chainsaw 62cc',
    category: '1-Cyl · 2T 13,500 RPM',
    description: 'Jittery ring-ding-ding idle snapping instantly into a piercing 13,500 RPM saw scream.',
  },
  'moped-50cc': {
    name: '50cc 2-Stroke Moped / Scooter',
    shortName: 'Moped 50cc',
    category: '1-Cyl · 2T 50cc',
    description: 'Classic mosquito-like 2-stroke scooter putt-putt rising into a thin ringing buzz under load.',
  },
  'generator-4t': {
    name: '4-Stroke Gas Generator 420cc',
    shortName: 'Generator 4T',
    category: '1-Cyl · 4T 50 Hz',
    description: 'Steady single-cylinder utility generator thump with deeper bass bark when electrical load engages.',
  },
  'f1-v10-30': {
    name: 'Formula 1 V10 3.0L (18,500 RPM)',
    shortName: 'F1 V10 3.0',
    category: 'V10 · 72° Naturally Aspirated',
    description: 'Iconic piercing Formula 1 V10 shriek soaring to 18,500 RPM with featherweight flywheel response and titanium resonance.',
  },
  'harley-vtwin-1800': {
    name: 'Harley-Davidson V-Twin 45° (1.8L)',
    shortName: 'Harley V-Twin',
    category: 'V-Twin · Air-Cooled 45° Cruiser',
    description: 'Classic lopey potato-potato American V-twin idle, heavy low-end thump, and long open chrome cruiser pipes.',
  },
  'bugatti-w16-quad': {
    name: 'Hypercar W16 8.0L Quad-Turbo',
    shortName: 'Hypercar W16',
    category: 'W16 · Quad-Turbo 8.0L',
    description: 'Colossal 16-cylinder wall of sound driven by four turbochargers with jet-like boost surge and deep rolling shifts.',
  },
  'yamaha-r1-crossplane': {
    name: 'Yamaha YZF-R1 1000cc (Crossplane)',
    shortName: 'Yamaha R1',
    category: 'Inline-4 · Crossplane 14,500 RPM',
    description: 'MotoGP-inspired crossplane firing bark climbing to 14,500 RPM with crisp titanium quickshifter cracks.',
  },
  'semi-truck-diesel-15l': {
    name: 'Semi Truck 15.0L Turbo-Diesel',
    shortName: 'Semi Truck 15L',
    category: 'Inline-6 · Heavy Highway Rig',
    description: 'Towering inline-six highway rig rumble with heavy diesel clatter, deep vertical stack bass, and big turbo whistle.',
  },
  'mazda-787b-4rotor': {
    name: 'Mazda 787B 2.6L 4-Rotor (Le Mans)',
    shortName: 'Mazda 787B',
    category: '4-Rotor · Peripheral Port',
    description: 'Legendary Le Mans prototype: choppy peripheral-port idle erupting into an unforgettable 9,500 RPM quad-rotor wail.',
  },
};

const MACHINERY_NAMES_BY_LANG: Partial<
  Record<LangCode, Record<string, { name: string; shortName: string }>>
> = {
  fr: {
    'moto-2t': { name: 'Moto Cross 2-Temps 250cc', shortName: 'Moto 2T' },
    'monster-blower': { name: 'Monster Truck V8 9.4L Blower', shortName: 'Monster V8' },
    'monster-diesel': { name: 'Monster Truck Diesel V8 12.0L', shortName: 'Monster Diesel' },
    'tractor-classic': { name: 'Tracteur Diesel 4.7L (MTZ)', shortName: 'Tracteur MTZ' },
    'tractor-old-2cyl': { name: 'Vieux Tracteur 2-Cyl. 3.2L', shortName: 'Tracteur 2-Cyl.' },
    'bulldozer-heavy': { name: 'Bulldozer 18.1L Turbo Diesel', shortName: 'Bulldozer 18L' },
    'bulldozer-v12': { name: 'Bulldozer Minier V12 24.0L', shortName: 'Bulldozer V12' },
    'chainsaw-2t': { name: 'Tronçonneuse 2T 62cc', shortName: 'Tronçonneuse' },
    'moped-50cc': { name: 'Mobylette / Scooter 50cc 2T', shortName: 'Scooter 50cc' },
    'generator-4t': { name: 'Groupe Électrogène 4T 420cc', shortName: 'Générateur 4T' },
  },
  es: {
    'moto-2t': { name: 'Moto Cross 2 Tiempos 250cc', shortName: 'Moto 2T' },
    'tractor-classic': { name: 'Tractor Diésel 4.7L (MTZ)', shortName: 'Tractor MTZ' },
    'tractor-old-2cyl': { name: 'Tractor Antiguo 2-Cil. 3.2L', shortName: 'Tractor 2-Cil.' },
    'bulldozer-heavy': { name: 'Bulldozer 18.1L Turbo Diésel', shortName: 'Bulldozer 18L' },
    'bulldozer-v12': { name: 'Bulldozer Minero V12 24.0L', shortName: 'Bulldozer V12' },
    'chainsaw-2t': { name: 'Motosierra 2T 62cc', shortName: 'Motosierra' },
    'moped-50cc': { name: 'Ciclomotor / Scooter 50cc 2T', shortName: 'Ciclomotor 50cc' },
    'generator-4t': { name: 'Generador 4T 420cc', shortName: 'Generador 4T' },
  },
  de: {
    'moto-2t': { name: '2-Takt Motocross 250ccm', shortName: '2T Cross' },
    'tractor-classic': { name: 'Diesel-Traktor 4.7L (MTZ)', shortName: 'Traktor MTZ' },
    'tractor-old-2cyl': { name: 'Oldtimer-Traktor 2-Zyl. 3.2L', shortName: '2-Zyl. Traktor' },
    'bulldozer-heavy': { name: 'Planierraupe 18.1L Turbodiesel', shortName: 'Raupe 18L' },
    'bulldozer-v12': { name: 'Tagebau-Bulldozer V12 24.0L', shortName: 'Bulldozer V12' },
    'chainsaw-2t': { name: 'Kettensäge 2T 62ccm', shortName: 'Kettensäge' },
    'moped-50cc': { name: 'Moped / Roller 50ccm 2T', shortName: 'Moped 50ccm' },
    'generator-4t': { name: 'Stromgenerator 4T 420ccm', shortName: 'Generator 4T' },
  },
  zh: {
    'moto-2t': { name: '250cc 二冲程越野摩托', shortName: '二冲程摩托' },
    'monster-blower': { name: '9.4L 机械增压怪兽卡车 V8', shortName: '怪兽卡车 V8' },
    'monster-diesel': { name: '12.0L 柴油怪兽卡车 V8', shortName: '柴油怪兽' },
    'tractor-classic': { name: '经典 4.7L 柴油拖拉机 (MTZ)', shortName: '柴油拖拉机' },
    'tractor-old-2cyl': { name: '老式双缸拖拉机 3.2L', shortName: '双缸拖拉机' },
    'bulldozer-heavy': { name: '18.1L 重型涡轮柴油推土机', shortName: '18L 推土机' },
    'bulldozer-v12': { name: '24.0L 矿山 V12 推土机', shortName: 'V12 推土机' },
    'chainsaw-2t': { name: '62cc 二冲程油锯', shortName: '油锯 62cc' },
    'moped-50cc': { name: '50cc 二冲程踏板摩托', shortName: '踏板 50cc' },
    'generator-4t': { name: '420cc 四冲程汽油发电机', shortName: '发电机 4T' },
  },
  ja: {
    'moto-2t': { name: '2スト オフロード 250cc', shortName: '2スト250' },
    'monster-blower': { name: 'モンスタートラック V8 9.4L SC', shortName: 'モンスターV8' },
    'monster-diesel': { name: 'モンスタートラック ディーゼル 12L', shortName: 'モンスターD' },
    'tractor-classic': { name: 'クラシックトラクター 4.7L', shortName: 'トラクター' },
    'tractor-old-2cyl': { name: '旧型2気筒トラクター 3.2L', shortName: '2気筒トラクター' },
    'bulldozer-heavy': { name: '大型ブルドーザー 18.1L', shortName: 'ブルドーザー18L' },
    'bulldozer-v12': { name: '鉱山用ブルドーザー V12 24L', shortName: 'ブルドーザーV12' },
    'chainsaw-2t': { name: '2スト チェーンソー 62cc', shortName: 'チェーンソー' },
    'moped-50cc': { name: '50cc 2スト 原付スクーター', shortName: '原付 50cc' },
    'generator-4t': { name: '4スト 発電機 420cc', shortName: '発電機 4T' },
  },
  pt: {
    'moto-2t': { name: 'Moto Cross 2 Tempos 250cc', shortName: 'Moto 2T' },
    'tractor-classic': { name: 'Trator Diesel 4.7L (MTZ)', shortName: 'Trator MTZ' },
    'tractor-old-2cyl': { name: 'Trator Antigo 2-Cil. 3.2L', shortName: 'Trator 2-Cil.' },
    'bulldozer-heavy': { name: 'Trator de Esteira 18.1L', shortName: 'Bulldozer 18L' },
    'bulldozer-v12': { name: 'Bulldozer Minerador V12 24L', shortName: 'Bulldozer V12' },
    'chainsaw-2t': { name: 'Motosserra 2T 62cc', shortName: 'Motosserra' },
    'moped-50cc': { name: 'Ciclomotor / Scooter 50cc 2T', shortName: 'Ciclomotor 50cc' },
    'generator-4t': { name: 'Gerador 4T 420cc', shortName: 'Gerador 4T' },
  },
  it: {
    'moto-2t': { name: 'Moto Cross 2 Tempi 250cc', shortName: 'Moto 2T' },
    'tractor-classic': { name: 'Trattore Diesel 4.7L (MTZ)', shortName: 'Trattore MTZ' },
    'tractor-old-2cyl': { name: 'Trattore Storico 2-Cil. 3.2L', shortName: 'Trattore 2-Cil.' },
    'bulldozer-heavy': { name: 'Bulldozer 18.1L Turbo Diesel', shortName: 'Bulldozer 18L' },
    'bulldozer-v12': { name: 'Bulldozer da Cava V12 24.0L', shortName: 'Bulldozer V12' },
    'chainsaw-2t': { name: 'Motosega 2T 62cc', shortName: 'Motosega' },
    'moped-50cc': { name: 'Motorino / Scooter 50cc 2T', shortName: 'Scooter 50cc' },
    'generator-4t': { name: 'Generatore 4T 420cc', shortName: 'Generatore 4T' },
  },
  ko: {
    'moto-2t': { name: '2행정 크로스 바이크 250cc', shortName: '2T 바이크' },
    'monster-blower': { name: '몬스터 트럭 V8 9.4L 블로어', shortName: '몬스터 V8' },
    'monster-diesel': { name: '몬스터 트럭 디젤 V8 12.0L', shortName: '몬스터 디젤' },
    'tractor-classic': { name: '디젤 트랙터 4.7L (MTZ)', shortName: '트랙터 MTZ' },
    'tractor-old-2cyl': { name: '구형 2기통 트랙터 3.2L', shortName: '2기통 트랙터' },
    'bulldozer-heavy': { name: '대형 불도저 18.1L 터보디젤', shortName: '불도저 18L' },
    'bulldozer-v12': { name: '광산용 불도저 V12 24.0L', shortName: '불도저 V12' },
    'chainsaw-2t': { name: '2행정 엔진톱 62cc', shortName: '엔진톱 62cc' },
    'moped-50cc': { name: '50cc 2행정 스쿠터', shortName: '스쿠터 50cc' },
    'generator-4t': { name: '4행정 가솔린 발전기 420cc', shortName: '발전기 4T' },
  },
};

export function getPresetLocalized(preset: EngineConfig, lang: LangCode): LocalizedPresetCopy {
  if (lang === 'ru') {
    return {
      name: preset.name,
      shortName: preset.shortName,
      category: preset.category,
      description: preset.description,
    };
  }
  const en = EN_PRESET_COPY[preset.id];
  if (!en) {
    return {
      name: preset.name,
      shortName: preset.shortName,
      category: preset.category,
      description: preset.description,
    };
  }
  const override = MACHINERY_NAMES_BY_LANG[lang]?.[preset.id];
  return {
    name: override?.name ?? en.name,
    shortName: override?.shortName ?? en.shortName,
    category: en.category,
    description: en.description,
  };
}
