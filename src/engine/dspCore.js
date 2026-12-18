// High-Realism Physically Modeled ICE Acoustic Synthesizer (v4 — Real-World Engine Voiceprints)
// Key acoustic guarantees:
// - Strictly zero-mean bipolar EVO (Exhaust Valve Opening) pitch-gliding combustion blowdown pulses.
// - Authentic real-world per-cylinder firing orders & header runner delays:
//   Subaru EJ257 UEL Boxer (1-3-2-4 w/ physical Bank-1 crossover lowpass & asymmetric rumble),
//   Ford Mustang 5.0 Coyote (1-5-4-8-6-3-7-2 H-pipe), Shelby GT350 Voodoo Flat-Plane,
//   Mercedes-AMG M156/M177 (1-5-4-2-6-3-7-8 dry thunderclap rip),
//   BMW M3 E46 S54 & M4 S58 (1-5-3-6-2-4 split 3+3 headers + metallic brassy rasp + ITB airbox),
//   BMW M5 E60 S85 & Lamborghini V10 (authentic 54/90 deg odd-fire 90 deg V10 shriek),
//   Porsche 911 GT3 Flat-6 (1-6-2-4-3-5 dry 9000 RPM howl), Audi RS 5-cyl (1-2-4-5-3),
//   Nissan Skyline GT-R RB26, Dodge Hellcat Supercharged V8, Rotary, Diesel, 2-Stroke.
// - Crank-envelope-modulated turbulent exhaust gas rip & throttle tip-in induction bellow.
// - 3-Band Voiceprint Formant Cavity Sculptor per iconic engine architecture.
// - Crisp, rhythmic, distortion-free Rev Limiter + level-matched Turbo / BOV / Supercharger.

export function getCycleDegrees(layout) {
  if (layout === 'two_stroke') return 360;
  if (layout === 'rotary') return 360;
  return 720;
}

const VOICEPRINT_PROFILES = {
  default: {
    f1: [90, 1.15, 0],
    f2: [260, 520, 1.3, 0],
    f3: [1200, 2200, 1.6, 0],
    ripGain: 0.14,
    intakeBoost: 1.0,
    subOrderGain: 0.12,
    upperOrderGain: 1.0,
    pipeMerge: 'auto',
    scWhineBoost: 1.0,
    burbleCluster: 1.0,
  },
  subaru_ej: {
    // Deep EJ257 2.5L UEL Boxer chest throb + hollow 3" turbo-back cannon + damped mid-honk
    f1: [106, 1.55, 5.8],
    f2: [255, 390, 1.85, 4.6],
    f3: [1650, 2450, 1.7, 2.2],
    ripGain: 0.22,
    intakeBoost: 1.05,
    subOrderGain: 0.56,
    upperOrderGain: 0.82,
    pipeMerge: 'uel_single',
    scWhineBoost: 1.0,
    burbleCluster: 1.35,
  },
  mustang_coyote: {
    // Ford Mustang GT 5.0 Coyote: deep H-pipe V8 gurgle + signature DOHC trumpet howl at 4000-7500 RPM
    f1: [92, 1.35, 5.0],
    f2: [640, 1080, 1.85, 5.4],
    f3: [1850, 2800, 1.65, 2.8],
    ripGain: 0.24,
    intakeBoost: 1.25,
    subOrderGain: 0.42,
    upperOrderGain: 1.15,
    pipeMerge: 'h_pipe',
    scWhineBoost: 1.0,
    burbleCluster: 1.15,
  },
  mustang_voodoo: {
    // Shelby GT350 5.2L Flat-Plane Voodoo: furious metallic NASCAR/American flat-plane snarl
    f1: [112, 1.3, 3.4],
    f2: [820, 1450, 2.0, 6.2],
    f3: [2150, 3400, 1.9, 4.4],
    ripGain: 0.32,
    intakeBoost: 1.28,
    subOrderGain: 0.16,
    upperOrderGain: 1.32,
    pipeMerge: 'x_pipe',
    scWhineBoost: 1.0,
    burbleCluster: 1.25,
  },
  amg_m156: {
    // Mercedes-AMG C63 W204 6.2L NA V8: violent tight hammer sub-bass + iconic dry tearing canvas rip!
    f1: [86, 1.45, 6.4],
    f2: [430, 780, 1.75, 6.0],
    f3: [1520, 2380, 1.75, 4.2],
    ripGain: 0.42,
    intakeBoost: 1.18,
    subOrderGain: 0.48,
    upperOrderGain: 1.08,
    pipeMerge: 'h_pipe',
    scWhineBoost: 1.0,
    burbleCluster: 1.55,
  },
  amg_m177: {
    // Mercedes-AMG E63 S / GT R 4.0L Hot-V Biturbo V8: thunderous deep German bass + brutal decel burbles
    f1: [76, 1.35, 6.2],
    f2: [330, 610, 1.55, 4.8],
    f3: [1280, 1950, 1.6, 2.4],
    ripGain: 0.34,
    intakeBoost: 1.0,
    subOrderGain: 0.45,
    upperOrderGain: 0.9,
    pipeMerge: 'h_pipe',
    scWhineBoost: 1.0,
    burbleCluster: 1.6,
  },
  bmw_s54: {
    // BMW M3 E46 3.2L NA I6: legendary brassy metallic BMW M rasp (1.1-1.9kHz) + carbon ITB airbox howl!
    f1: [138, 1.25, 2.8],
    f2: [460, 820, 1.65, 4.6],
    f3: [1180, 1880, 2.35, 7.2],
    ripGain: 0.34,
    intakeBoost: 1.55,
    subOrderGain: 0.1,
    upperOrderGain: 1.36,
    pipeMerge: 'twin_i6',
    scWhineBoost: 1.0,
    burbleCluster: 1.1,
  },
  bmw_s58: {
    // BMW M4 Competition 3.0L Twin-Turbo I6: muscular deep straight-6 bark + crisp M-Performance rasp & pops
    f1: [116, 1.3, 4.4],
    f2: [410, 780, 1.75, 4.8],
    f3: [1380, 2200, 2.0, 5.2],
    ripGain: 0.3,
    intakeBoost: 1.15,
    subOrderGain: 0.16,
    upperOrderGain: 1.18,
    pipeMerge: 'twin_i6',
    scWhineBoost: 1.0,
    burbleCluster: 1.55,
  },
  bmw_s85: {
    // BMW M5 E60 5.0L NA V10: screaming Formula-1 choir wail (54/90 odd-fire) + metallic upper shriek
    f1: [132, 1.25, 2.6],
    f2: [620, 1180, 1.9, 5.4],
    f3: [2050, 3450, 2.15, 6.8],
    ripGain: 0.26,
    intakeBoost: 1.4,
    subOrderGain: 0.12,
    upperOrderGain: 1.42,
    pipeMerge: 'x_pipe',
    scWhineBoost: 1.0,
    burbleCluster: 1.2,
  },
  porsche_gt3: {
    // Porsche 911 GT3 4.0L Flat-6: razor-sharp dry mechanical flat-6 symphony howling to 9000 RPM
    f1: [148, 1.2, 2.4],
    f2: [740, 1380, 2.1, 5.8],
    f3: [2350, 3850, 2.25, 6.4],
    ripGain: 0.28,
    intakeBoost: 1.38,
    subOrderGain: 0.08,
    upperOrderGain: 1.45,
    pipeMerge: 'x_pipe',
    scWhineBoost: 1.0,
    burbleCluster: 1.05,
  },
  gtr_rb26: {
    // Nissan Skyline GT-R R34 RB26DETT: velvety singing JDM straight-6 scream + titanium resonance
    f1: [122, 1.3, 4.0],
    f2: [510, 960, 1.75, 4.8],
    f3: [1750, 2750, 1.95, 5.0],
    ripGain: 0.22,
    intakeBoost: 1.18,
    subOrderGain: 0.12,
    upperOrderGain: 1.25,
    pipeMerge: 'twin_i6',
    scWhineBoost: 1.0,
    burbleCluster: 1.3,
  },
  audi_rs5cyl: {
    // Audi RS3 / Quattro S1 2.5L Inline-5: unmistakable warbling 2.5-order "baby V10" growl
    f1: [115, 1.4, 4.8],
    f2: [410, 790, 1.9, 5.6],
    f3: [1580, 2550, 1.85, 4.4],
    ripGain: 0.28,
    intakeBoost: 1.2,
    subOrderGain: 0.28,
    upperOrderGain: 1.22,
    pipeMerge: 'single',
    scWhineBoost: 1.0,
    burbleCluster: 1.5,
  },
  ferrari_v8: {
    // Ferrari 458 Italia 4.5L Flat-Plane V8: singing Italian soprano crescendo up to 9000 RPM
    f1: [138, 1.2, 2.2],
    f2: [860, 1520, 2.05, 5.6],
    f3: [2350, 3900, 2.2, 6.6],
    ripGain: 0.26,
    intakeBoost: 1.32,
    subOrderGain: 0.06,
    upperOrderGain: 1.46,
    pipeMerge: 'x_pipe',
    scWhineBoost: 1.0,
    burbleCluster: 1.15,
  },
  lambo_v10: {
    // Lamborghini Huracan 5.2L V10: visceral Italian 90 deg V10 opera howl + fiery overrun crackles
    f1: [118, 1.3, 3.6],
    f2: [680, 1260, 1.95, 5.8],
    f3: [2150, 3550, 2.15, 6.4],
    ripGain: 0.3,
    intakeBoost: 1.34,
    subOrderGain: 0.14,
    upperOrderGain: 1.4,
    pipeMerge: 'x_pipe',
    scWhineBoost: 1.0,
    burbleCluster: 1.4,
  },
  hellcat_v8: {
    // Dodge Challenger Hellcat 6.2L Supercharged HEMI: thunderous V8 bass + screaming twin-screw whine
    f1: [76, 1.38, 6.0],
    f2: [310, 580, 1.55, 5.0],
    f3: [1320, 2150, 1.7, 3.2],
    ripGain: 0.3,
    intakeBoost: 1.3,
    subOrderGain: 0.46,
    upperOrderGain: 1.0,
    pipeMerge: 'h_pipe',
    scWhineBoost: 1.95,
    burbleCluster: 1.25,
  },
};

function getCylVariation(idx) {
  // Deterministic mechanical cylinder-to-cylinder personality (destroys sterile synth symmetry)
  const s1 = Math.sin((idx + 1) * 12.9898) * 43758.5453;
  const r1 = s1 - Math.floor(s1);
  const s2 = Math.sin((idx + 1) * 78.233) * 19341.231;
  const r2 = s2 - Math.floor(s2);
  return {
    gainTrim: 0.94 + r1 * 0.12,
    pitchTrim: 0.965 + r2 * 0.07,
  };
}

export function getFiringSchedule(cylinders, layout, soundSignature = 'default') {
  const n = Math.max(1, Math.min(12, Math.round(cylinders)));
  const cycleDeg = getCycleDegrees(layout);
  const events = [];

  if (layout === 'two_stroke') {
    const step = 360 / n;
    for (let i = 0; i < n; i++) {
      const v = getCylVariation(i);
      events.push({
        cylinder: i + 1,
        angleDeg: i * step,
        bank: i % 2,
        headerDelayMs: 0.2 + i * 0.12,
        gainTrim: v.gainTrim,
        pitchTrim: v.pitchTrim,
      });
    }
    return events;
  }

  if (layout === 'rotary') {
    const rotors = Math.max(1, Math.min(4, n));
    const step = 360 / rotors;
    for (let i = 0; i < rotors; i++) {
      const v = getCylVariation(i);
      events.push({
        cylinder: i + 1,
        angleDeg: i * step,
        bank: i % 2,
        headerDelayMs: 0.35 + i * 0.45,
        gainTrim: v.gainTrim,
        pitchTrim: v.pitchTrim,
      });
    }
    return events;
  }

  // Ford Mustang GT 5.0L Coyote V8: 1-5-4-8-6-3-7-2 (Bank 0: 1-4, Bank 1: 5-8)
  if (layout === 'v_crossplane' && n === 8 && soundSignature === 'mustang_coyote') {
    const order = [
      { cyl: 1, bank: 0, len: 0.78 },
      { cyl: 5, bank: 1, len: 0.92 },
      { cyl: 4, bank: 0, len: 1.48 },
      { cyl: 8, bank: 1, len: 1.56 },
      { cyl: 6, bank: 1, len: 1.15 },
      { cyl: 3, bank: 0, len: 1.22 },
      { cyl: 7, bank: 1, len: 1.38 },
      { cyl: 2, bank: 0, len: 0.98 },
    ];
    for (let i = 0; i < 8; i++) {
      const v = getCylVariation(order[i].cyl);
      events.push({
        cylinder: order[i].cyl,
        angleDeg: i * 90,
        bank: order[i].bank,
        headerDelayMs: order[i].len,
        gainTrim: v.gainTrim,
        pitchTrim: v.pitchTrim,
      });
    }
    return events;
  }

  // Mercedes-AMG M156 6.2L & M177 4.0L V8: 1-5-4-2-6-3-7-8 (Bank 0: 1-4, Bank 1: 5-8)
  if (layout === 'v_crossplane' && n === 8 && (soundSignature === 'amg_m156' || soundSignature === 'amg_m177')) {
    const order = [
      { cyl: 1, bank: 0, len: 0.72 },
      { cyl: 5, bank: 1, len: 0.84 },
      { cyl: 4, bank: 0, len: 1.32 },
      { cyl: 2, bank: 0, len: 0.96 },
      { cyl: 6, bank: 1, len: 1.08 },
      { cyl: 3, bank: 0, len: 1.18 },
      { cyl: 7, bank: 1, len: 1.28 },
      { cyl: 8, bank: 1, len: 1.44 },
    ];
    for (let i = 0; i < 8; i++) {
      const v = getCylVariation(order[i].cyl);
      events.push({
        cylinder: order[i].cyl,
        angleDeg: i * 90,
        bank: order[i].bank,
        headerDelayMs: order[i].len,
        gainTrim: v.gainTrim,
        pitchTrim: v.pitchTrim,
      });
    }
    return events;
  }

  if (layout === 'v_crossplane' && n === 8) {
    // Classic 90 deg Cross-Plane V8: 1-8-4-3-6-5-7-2
    const order = [
      { cyl: 1, bank: 0, len: 0.8 },
      { cyl: 8, bank: 1, len: 1.55 },
      { cyl: 4, bank: 1, len: 1.2 },
      { cyl: 3, bank: 0, len: 1.05 },
      { cyl: 6, bank: 1, len: 1.4 },
      { cyl: 5, bank: 0, len: 1.25 },
      { cyl: 7, bank: 0, len: 1.48 },
      { cyl: 2, bank: 1, len: 0.95 },
    ];
    for (let i = 0; i < 8; i++) {
      const v = getCylVariation(order[i].cyl);
      events.push({
        cylinder: order[i].cyl,
        angleDeg: i * 90,
        bank: order[i].bank,
        headerDelayMs: order[i].len,
        gainTrim: v.gainTrim,
        pitchTrim: v.pitchTrim,
      });
    }
    return events;
  }

  if (layout === 'v_flatplane' && n === 8) {
    const order = soundSignature === 'mustang_voodoo' ? [1, 5, 4, 8, 3, 7, 2, 6] : [1, 5, 3, 7, 4, 8, 2, 6];
    for (let i = 0; i < 8; i++) {
      const bank = i % 2;
      const v = getCylVariation(order[i]);
      events.push({
        cylinder: order[i],
        angleDeg: i * 90,
        bank,
        headerDelayMs: 0.72 + (i % 4) * 0.08,
        gainTrim: v.gainTrim,
        pitchTrim: v.pitchTrim,
      });
    }
    return events;
  }

  if (layout === 'boxer_uel' && n === 4) {
    // Authentic Subaru EJ257 Boxer-4 1-3-2-4 with Unequal-Length (UEL) Exhaust Headers:
    // Bank 0 (Cyls 1, 3): short sharp runners (~0.7ms).
    // Bank 1 (Cyls 2, 4): long crossover up-pipe (~5.1ms) -> pairs pulses into unmistakable "bu-bu-bu-bu" rumble!
    const order = [
      { cyl: 1, bank: 0, len: 0.62, g: 1.08, p: 1.04 },
      { cyl: 3, bank: 0, len: 0.88, g: 1.03, p: 1.01 },
      { cyl: 2, bank: 1, len: 4.85, g: 0.9, p: 0.87 },
      { cyl: 4, bank: 1, len: 5.35, g: 0.86, p: 0.84 },
    ];
    for (let i = 0; i < 4; i++) {
      events.push({
        cylinder: order[i].cyl,
        angleDeg: i * 180,
        bank: order[i].bank,
        headerDelayMs: order[i].len,
        gainTrim: order[i].g,
        pitchTrim: order[i].p,
      });
    }
    return events;
  }

  // Porsche 911 GT3 Flat-6 (boxer_el, 6 cyl): 1-6-2-4-3-5
  if (layout === 'boxer_el' && n === 6) {
    const order = [
      { cyl: 1, bank: 0, len: 0.62 },
      { cyl: 6, bank: 1, len: 0.68 },
      { cyl: 2, bank: 0, len: 0.65 },
      { cyl: 4, bank: 1, len: 0.64 },
      { cyl: 3, bank: 0, len: 0.7 },
      { cyl: 5, bank: 1, len: 0.66 },
    ];
    for (let i = 0; i < 6; i++) {
      const v = getCylVariation(order[i].cyl);
      events.push({
        cylinder: order[i].cyl,
        angleDeg: i * 120,
        bank: order[i].bank,
        headerDelayMs: order[i].len,
        gainTrim: v.gainTrim,
        pitchTrim: v.pitchTrim,
      });
    }
    return events;
  }

  // BMW M3 S54 / M4 S58 / Nissan RB26 Straight-6: 1-5-3-6-2-4 with split 3+3 dual headers!
  if (layout === 'inline' && n === 6 && (soundSignature === 'bmw_s54' || soundSignature === 'bmw_s58' || soundSignature === 'gtr_rb26')) {
    const order = [
      { cyl: 1, bank: 0, len: 0.65 },
      { cyl: 5, bank: 1, len: 1.15 },
      { cyl: 3, bank: 0, len: 0.92 },
      { cyl: 6, bank: 1, len: 1.32 },
      { cyl: 2, bank: 0, len: 0.78 },
      { cyl: 4, bank: 1, len: 1.02 },
    ];
    for (let i = 0; i < 6; i++) {
      const v = getCylVariation(order[i].cyl);
      events.push({
        cylinder: order[i].cyl,
        angleDeg: i * 120,
        bank: order[i].bank,
        headerDelayMs: order[i].len,
        gainTrim: v.gainTrim,
        pitchTrim: v.pitchTrim,
      });
    }
    return events;
  }

  // Audi Inline-5: 1-2-4-5-3
  if (layout === 'inline' && n === 5) {
    const order = [1, 2, 4, 5, 3];
    for (let i = 0; i < 5; i++) {
      const v = getCylVariation(order[i]);
      events.push({
        cylinder: order[i],
        angleDeg: i * 144,
        bank: 0,
        headerDelayMs: 0.58 + (order[i] - 1) * 0.2,
        gainTrim: v.gainTrim,
        pitchTrim: v.pitchTrim,
      });
    }
    return events;
  }

  // Authentic 90-degree Odd-Fire V10 (BMW M5 E60 S85 / Lamborghini Huracan / Audi R8): 54 deg / 90 deg spacing!
  if (layout === 'v60' && n === 10) {
    let angle = 0;
    for (let i = 0; i < 10; i++) {
      const bank = i % 2;
      const v = getCylVariation(i + 1);
      events.push({
        cylinder: i + 1,
        angleDeg: angle % 720,
        bank,
        headerDelayMs: 0.72 + bank * 0.24 + (i % 5) * 0.08,
        gainTrim: v.gainTrim,
        pitchTrim: v.pitchTrim,
      });
      angle += i % 2 === 0 ? 54 : 90;
    }
    return events;
  }

  if (layout === 'v60') {
    const step = cycleDeg / n;
    for (let i = 0; i < n; i++) {
      const bank = i % 2;
      const v = getCylVariation(i + 1);
      events.push({
        cylinder: i + 1,
        angleDeg: (i * step) % cycleDeg,
        bank,
        headerDelayMs: 0.78 + bank * 0.32 + (i % 3) * 0.1,
        gainTrim: v.gainTrim,
        pitchTrim: v.pitchTrim,
      });
    }
    return events;
  }

  const step = cycleDeg / n;
  for (let i = 0; i < n; i++) {
    const bank = layout === 'boxer_el' || layout === 'v_crossplane' || layout === 'v_flatplane' ? i % 2 : 0;
    const uelExtra = layout === 'v_crossplane' && bank === 1 ? 1.35 : 0;
    const v = getCylVariation(i + 1);
    events.push({
      cylinder: i + 1,
      angleDeg: i * step,
      bank,
      headerDelayMs: 0.68 + uelExtra + (i % 4) * 0.16,
      gainTrim: v.gainTrim,
      pitchTrim: v.pitchTrim,
    });
  }
  return events;
}

class BiquadFilter {
  constructor() {
    this.b0 = 1;
    this.b1 = 0;
    this.b2 = 0;
    this.a1 = 0;
    this.a2 = 0;
    this.x1 = 0;
    this.x2 = 0;
    this.y1 = 0;
    this.y2 = 0;
  }

  setLowpass(sr, freq, q) {
    const f = Math.max(25, Math.min(sr * 0.44, freq));
    const w0 = (2 * Math.PI * f) / sr;
    const cosw = Math.cos(w0);
    const alpha = Math.sin(w0) / (2 * Math.max(0.25, q));
    const a0 = 1 + alpha;
    this.b0 = ((1 - cosw) * 0.5) / a0;
    this.b1 = (1 - cosw) / a0;
    this.b2 = this.b0;
    this.a1 = (-2 * cosw) / a0;
    this.a2 = (1 - alpha) / a0;
  }

  setHighpass(sr, freq, q) {
    const f = Math.max(15, Math.min(sr * 0.44, freq));
    const w0 = (2 * Math.PI * f) / sr;
    const cosw = Math.cos(w0);
    const alpha = Math.sin(w0) / (2 * Math.max(0.25, q));
    const a0 = 1 + alpha;
    this.b0 = ((1 + cosw) * 0.5) / a0;
    this.b1 = -(1 + cosw) / a0;
    this.b2 = this.b0;
    this.a1 = (-2 * cosw) / a0;
    this.a2 = (1 - alpha) / a0;
  }

  setBandpass(sr, freq, q) {
    const f = Math.max(30, Math.min(sr * 0.44, freq));
    const w0 = (2 * Math.PI * f) / sr;
    const cosw = Math.cos(w0);
    const alpha = Math.sin(w0) / (2 * Math.max(0.3, q));
    const a0 = 1 + alpha;
    this.b0 = alpha / a0;
    this.b1 = 0;
    this.b2 = -alpha / a0;
    this.a1 = (-2 * cosw) / a0;
    this.a2 = (1 - alpha) / a0;
  }

  setPeaking(sr, freq, q, gainDb) {
    const f = Math.max(30, Math.min(sr * 0.44, freq));
    const A = Math.pow(10, gainDb / 40);
    const w0 = (2 * Math.PI * f) / sr;
    const cosw = Math.cos(w0);
    const alpha = Math.sin(w0) / (2 * Math.max(0.3, q));
    const a0 = 1 + alpha / A;
    this.b0 = (1 + alpha * A) / a0;
    this.b1 = (-2 * cosw) / a0;
    this.b2 = (1 - alpha * A) / a0;
    this.a1 = (-2 * cosw) / a0;
    this.a2 = (1 - alpha / A) / a0;
  }

  setLowShelf(sr, freq, gainDb) {
    const f = Math.max(25, Math.min(sr * 0.42, freq));
    const A = Math.pow(10, gainDb / 40);
    const w0 = (2 * Math.PI * f) / sr;
    const cosw = Math.cos(w0);
    const alpha = (Math.sin(w0) / 2) * Math.SQRT2;
    const twoSqrtAAlpha = 2 * Math.sqrt(A) * alpha;
    const a0 = A + 1 + (A - 1) * cosw + twoSqrtAAlpha;
    this.b0 = (A * (A + 1 - (A - 1) * cosw + twoSqrtAAlpha)) / a0;
    this.b1 = (2 * A * (A - 1 - (A + 1) * cosw)) / a0;
    this.b2 = (A * (A + 1 - (A - 1) * cosw - twoSqrtAAlpha)) / a0;
    this.a1 = (-2 * (A - 1 + (A + 1) * cosw)) / a0;
    this.a2 = (A + 1 + (A - 1) * cosw - twoSqrtAAlpha) / a0;
  }

  setHighShelf(sr, freq, gainDb) {
    const f = Math.max(200, Math.min(sr * 0.44, freq));
    const A = Math.pow(10, gainDb / 40);
    const w0 = (2 * Math.PI * f) / sr;
    const cosw = Math.cos(w0);
    const alpha = (Math.sin(w0) / 2) * Math.SQRT2;
    const twoSqrtAAlpha = 2 * Math.sqrt(A) * alpha;
    const a0 = A + 1 - (A - 1) * cosw + twoSqrtAAlpha;
    this.b0 = (A * (A + 1 + (A - 1) * cosw + twoSqrtAAlpha)) / a0;
    this.b1 = (-2 * A * (A - 1 + (A + 1) * cosw)) / a0;
    this.b2 = (A * (A + 1 + (A - 1) * cosw - twoSqrtAAlpha)) / a0;
    this.a1 = (2 * (A - 1 - (A + 1) * cosw)) / a0;
    this.a2 = (A + 1 - (A - 1) * cosw - twoSqrtAAlpha) / a0;
  }

  process(x) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1;
    this.x1 = x;
    this.y2 = this.y1;
    this.y1 = y;
    return y;
  }
}

class DelayLine {
  constructor(maxSamples) {
    this.size = 1;
    while (this.size < maxSamples) this.size <<= 1;
    this.mask = this.size - 1;
    this.buf = new Float32Array(this.size);
    this.writeIdx = 0;
  }

  write(val) {
    this.buf[this.writeIdx] = val;
    this.writeIdx = (this.writeIdx + 1) & this.mask;
  }

  read(delaySamples) {
    const d = Math.max(1, Math.min(this.size - 2, delaySamples));
    const idx = this.writeIdx - d;
    const i0 = Math.floor(idx);
    const frac = idx - i0;
    const p0 = i0 & this.mask;
    const p1 = (i0 + 1) & this.mask;
    return this.buf[p0] * (1 - frac) + this.buf[p1] * frac;
  }
}

class ColoredNoise {
  constructor() {
    this.b0 = 0;
    this.b1 = 0;
    this.b2 = 0;
    this.brown = 0;
  }

  processPink(white) {
    this.b0 = 0.99765 * this.b0 + white * 0.099046;
    this.b1 = 0.963 * this.b1 + white * 0.2965164;
    this.b2 = 0.57 * this.b2 + white * 1.0526913;
    return (this.b0 + this.b1 + this.b2 + white * 0.1848) * 0.2;
  }

  processBrown(white) {
    this.brown = (this.brown + 0.045 * white) / 1.045;
    return this.brown * 2.8;
  }
}

function asymExhaustShape(x) {
  // Real exhaust pressure shockwaves steepen faster on positive compression than negative rarefaction,
  // naturally generating rich even harmonics (2nd, 4th) for fleshy real-world engine tone.
  return x >= 0 ? Math.tanh(x * 1.18) : Math.tanh(x * 0.88) * 1.06;
}

export class EngineDspCore {
  constructor(sampleRate, initialConfig) {
    this.sr = sampleRate;
    this.dt = 1 / sampleRate;
    this.rngState = 0x5a3c9e17;

    // Runtime state
    this.running = false;
    this.cranking = false;
    this.rpm = 800;
    this.throttle = 0;
    this.load = 0.15;
    this.boostBar = 0;
    this.masterGain = 0.85;
    this.extLimiterActive = false;
    this.hasExtLimiter = false;

    // Smoothed parameters
    this.sRpm = 800;
    this.sThrottle = 0;
    this.sLoad = 0.15;
    this.sBoost = 0;
    this.throttleSurge = 0; // Instant intake/combustion bellow on throttle tip-in!
    this.pullPeakThrottle = 0;
    this.kRpm = 1 - Math.exp(-26 * this.dt);
    this.kThrAttack = 1 - Math.exp(-22 * this.dt);
    this.kThrRelease = 1 - Math.exp(-5.0 * this.dt);
    this.kLoadAttack = 1 - Math.exp(-15 * this.dt);
    this.kLoadRelease = 1 - Math.exp(-3.4 * this.dt);
    this.kBoostAttack = 1 - Math.exp(-14 * this.dt);
    this.kBoostRelease = 1 - Math.exp(-5.0 * this.dt);
    this.engineEnv = 0;
    this.rpmLopePhase = 0;

    // Crank & cylinder voices
    this.crankDeg = 0;
    this.cycleDeg = 720;
    this.schedule = [];
    this.cylVoices = [];

    // Authoritative Rev Limiter state
    this.limiterPhase = 0;
    this.limiterCutting = false;
    this.limiterFuelCutLatched = false;
    this.limiterGate = 1.0;
    this.prevSparkCut = false;

    // Realistic Starter Motor state
    this.prevCranking = false;
    this.starterGearPhase = 0;
    this.starterArmPhase = 0;
    this.starterSolenoidAge = 1.0;
    this.starterCrankTime = 0;
    this.starterTailEnv = 0;
    this.starterTailFreq = 680;
    this.lastStarterGearFreq = 680;
    this.starterGearBp = new BiquadFilter();
    this.starterBrushBp = new BiquadFilter();
    this.starterChuffBp = new BiquadFilter();
    this.starterSolenoidBp = new BiquadFilter();
    this.starterGearBp.setBandpass(sampleRate, 720, 2.4);
    this.starterBrushBp.setBandpass(sampleRate, 2600, 1.25);
    this.starterChuffBp.setBandpass(sampleRate, 260, 1.4);
    this.starterSolenoidBp.setBandpass(sampleRate, 1350, 1.8);

    // Forced induction
    this.turboPhase = 0;
    this.scPhase = 0;
    this.bovEnv = 0;
    this.bovCooldown = 0;
    this.bovFlutterPhase = 0;

    // Exhaust overrun pops & German/Rally decel burbles
    this.popCooldown = 0;
    this.popVoices = [];

    this.gasNoise = new ColoredNoise();
    this.intakeNoise = new ColoredNoise();

    // Per-cylinder Primary Header Runner Delay Lines (up to 16ms for long Subaru UEL crossover pipes!)
    const maxRunnerSamples = Math.ceil(sampleRate * 0.018);
    this.runnerDelays = [];
    for (let i = 0; i < 12; i++) {
      this.runnerDelays.push(new DelayLine(maxRunnerSamples));
    }
    this.uelCrossLp = 0;

    // Physical Exhaust Pipe Waveguides
    const maxPipeSamples = Math.ceil(sampleRate * 0.036);
    this.midPipeL = new DelayLine(maxPipeSamples);
    this.midPipeR = new DelayLine(maxPipeSamples);
    this.tailPipeL = new DelayLine(maxPipeSamples);
    this.tailPipeR = new DelayLine(maxPipeSamples);
    this.groundDelayL = new DelayLine(Math.ceil(sampleRate * 0.008));
    this.groundDelayR = new DelayLine(Math.ceil(sampleRate * 0.008));
    this.intakeDelay = new DelayLine(Math.ceil(sampleRate * 0.016));

    this.midLpL = 0;
    this.midLpR = 0;
    this.tailLpL = 0;
    this.tailLpR = 0;
    this.intakeLp = 0;

    // Pre-saturation & Output DC blockers (strictly zero DC drift!)
    this.preDcL = new BiquadFilter();
    this.preDcR = new BiquadFilter();
    this.preDcL.setHighpass(sampleRate, 28, 0.707);
    this.preDcR.setHighpass(sampleRate, 28, 0.707);

    this.outDcL = new BiquadFilter();
    this.outDcR = new BiquadFilter();
    this.outDcL.setHighpass(sampleRate, 24, 0.707);
    this.outDcR.setHighpass(sampleRate, 24, 0.707);

    // Exhaust Sculpting EQ
    this.subShelfL = new BiquadFilter();
    this.subShelfR = new BiquadFilter();
    this.throatPeakL = new BiquadFilter();
    this.throatPeakR = new BiquadFilter();
    this.raspPeakL = new BiquadFilter();
    this.raspPeakR = new BiquadFilter();
    this.mufflerLpL = new BiquadFilter();
    this.mufflerLpR = new BiquadFilter();
    this.micFilterL = new BiquadFilter();
    this.micFilterR = new BiquadFilter();

    // 3-Band Acoustic Voiceprint Formant Cavity Bank (Subaru / Mustang / BMW / AMG / Porsche / etc.)
    this.vp1L = new BiquadFilter();
    this.vp1R = new BiquadFilter();
    this.vp2L = new BiquadFilter();
    this.vp2R = new BiquadFilter();
    this.vp3L = new BiquadFilter();
    this.vp3R = new BiquadFilter();

    // User Sound Lab 3-Band Studio Tone Sculptor (Bass / Mid Growl / Metallic Rasp)
    this.userBassL = new BiquadFilter();
    this.userBassR = new BiquadFilter();
    this.userMidL = new BiquadFilter();
    this.userMidR = new BiquadFilter();
    this.userRaspL = new BiquadFilter();
    this.userRaspR = new BiquadFilter();

    // Pre-allocated voiceprint blend scratch (zero per-sample allocations in AudioWorklet)
    this._blendedVp = {
      f1: [90, 1.15, 0],
      f2: [260, 520, 1.3, 0],
      f3: [1200, 2200, 1.6, 0],
      ripGain: 0.14,
      intakeBoost: 1.0,
      subOrderGain: 0.12,
      upperOrderGain: 1.0,
      pipeMerge: 'auto',
      scWhineBoost: 1.0,
      burbleCluster: 1.0,
    };

    // Intake, Exhaust Rip, Mechanical & Forced Induction Filters
    this.intakeBp = new BiquadFilter();
    this.gasBp = new BiquadFilter();
    this.ripBp = new BiquadFilter();
    this.knockBp = new BiquadFilter();
    this.bovBp = new BiquadFilter();
    this.bovBp.setBandpass(sampleRate, 1650, 1.8);
    this.turboAirBp = new BiquadFilter();
    this.turboAirBp.setBandpass(sampleRate, 2550, 1.3);

    // Engine Defect & Mechanical Failure Synthesizers (zero per-sample allocations)
    this.prevSRpm = 800;
    this.prevSThrottle = 0;
    this.rodKnockAge = 1.0;
    this.rodKnockAmp = 0;
    this.rodKnockPitch = 1.0;
    this.tickAge = 1.0;
    this.tickAmp = 0;
    this.tickPitch = 1.0;
    this.squealPhase = 0;
    this.squealLfoPhase = 0;
    this.squealEnv = 0;
    this.grindPhase = 0;
    this.grindLfoPhase = 0;
    this.crunchAge = 1.0;
    this.crunchAmp = 0;
    this.crunchPitch = 1.0;
    this.rodKnockBp = new BiquadFilter();
    this.rodKnockBp.setBandpass(sampleRate, 1080, 1.65);
    this.tickBp = new BiquadFilter();
    this.tickBp.setBandpass(sampleRate, 3950, 2.2);
    this.squealBp = new BiquadFilter();
    this.squealBp.setBandpass(sampleRate, 3150, 3.2);
    this.leakBp = new BiquadFilter();
    this.leakBp.setBandpass(sampleRate, 880, 0.85);
    this.grindBp = new BiquadFilter();
    this.grindBp.setBandpass(sampleRate, 1850, 2.4);

    this.ctrlCounter = 0;
    this._stereoScratch = [0, 0];

    this.config = {
      cylinders: 8,
      layout: 'v_crossplane',
      soundSignature: 'default',
      displacementL: 6.2,
      isDiesel: false,
      idleRpm: 720,
      redlineRpm: 6500,
      limiterType: 'ignition',
      limiterCutHz: 16,
      limiterBounceRpm: 260,
      roughness: 0.45,
      valvetrainCrispness: 0.42,
      combustionPunch: 0.88,
      exhaustType: 'muscle',
      headerLength: 0.68,
      exhaustResonance: 0.58,
      mufflerDamping: 0.24,
      popsAndBangs: 0.52,
      intakeRoar: 0.72,
      inductionType: 'na',
      boostMaxBar: 1.5,
      bovStyle: 'pssh',
      micPosition: 'chase',
    };

    if (initialConfig) {
      this.setConfig(initialConfig);
    } else {
      this._rebuildSchedule();
    }
    this._updateFilters();
  }

  _getVoiceprint() {
    const sig = this.config.soundSignature || 'default';
    const primary = VOICEPRINT_PROFILES[sig] || VOICEPRINT_PROFILES.default;
    const secKey = this.config.secondarySignature;
    const blend = Math.max(0, Math.min(1, Number(this.config.signatureBlend) || 0));
    if (!secKey || secKey === 'none' || blend <= 0.001) {
      return primary;
    }
    const secondary = VOICEPRINT_PROFILES[secKey];
    if (!secondary || secondary === primary) {
      return primary;
    }
    const inv = 1 - blend;
    const out = this._blendedVp;
    out.f1[0] = primary.f1[0] * inv + secondary.f1[0] * blend;
    out.f1[1] = primary.f1[1] * inv + secondary.f1[1] * blend;
    out.f1[2] = primary.f1[2] * inv + secondary.f1[2] * blend;
    out.f2[0] = primary.f2[0] * inv + secondary.f2[0] * blend;
    out.f2[1] = primary.f2[1] * inv + secondary.f2[1] * blend;
    out.f2[2] = primary.f2[2] * inv + secondary.f2[2] * blend;
    out.f2[3] = primary.f2[3] * inv + secondary.f2[3] * blend;
    out.f3[0] = primary.f3[0] * inv + secondary.f3[0] * blend;
    out.f3[1] = primary.f3[1] * inv + secondary.f3[1] * blend;
    out.f3[2] = primary.f3[2] * inv + secondary.f3[2] * blend;
    out.f3[3] = primary.f3[3] * inv + secondary.f3[3] * blend;
    out.ripGain = primary.ripGain * inv + secondary.ripGain * blend;
    out.intakeBoost = primary.intakeBoost * inv + secondary.intakeBoost * blend;
    out.subOrderGain = primary.subOrderGain * inv + secondary.subOrderGain * blend;
    out.upperOrderGain = primary.upperOrderGain * inv + secondary.upperOrderGain * blend;
    out.scWhineBoost = primary.scWhineBoost * inv + secondary.scWhineBoost * blend;
    out.burbleCluster = primary.burbleCluster * inv + secondary.burbleCluster * blend;
    out.pipeMerge = blend >= 0.5 ? secondary.pipeMerge : primary.pipeMerge;
    return out;
  }

  _getPitchScale() {
    const semi = Math.max(-6, Math.min(6, Number(this.config.pitchShiftSemitones) || 0));
    return semi === 0 ? 1.0 : Math.pow(2, semi / 12);
  }

  nextRand() {
    let x = this.rngState;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rngState = x >>> 0;
    return this.rngState / 4294967296;
  }

  nextNoise() {
    return this.nextRand() * 2 - 1;
  }

  setConfig(cfg) {
    const prevCyl = this.config.cylinders;
    const prevLayout = this.config.layout;
    const prevSig = this.config.soundSignature;
    const prevLimiter = this.config.limiterType;
    Object.assign(this.config, cfg);
    if (!this.config.micPosition) this.config.micPosition = 'chase';
    if (!this.config.soundSignature) this.config.soundSignature = 'default';
    if (
      prevCyl !== this.config.cylinders ||
      prevLayout !== this.config.layout ||
      prevSig !== this.config.soundSignature ||
      this.schedule.length === 0
    ) {
      this._rebuildSchedule();
    }
    if (prevLimiter !== this.config.limiterType || prevCyl !== this.config.cylinders || prevLayout !== this.config.layout) {
      this.limiterFuelCutLatched = false;
      this.limiterPhase = 0;
      this.prevSparkCut = false;
    }
    this._updateFilters();
  }

  _rebuildSchedule() {
    this.cycleDeg = getCycleDegrees(this.config.layout);
    this.schedule = getFiringSchedule(this.config.cylinders, this.config.layout, this.config.soundSignature);
    this.cylVoices = this.schedule.map(() => ({
      active: false,
      age: 1,
      amp: 0,
      pulseRate: 120,
      bodyFreq: 95,
      bodyPhase: 0,
      harmonicMix: 0.5,
      knockAmp: 0,
      turbulenceAmp: 0,
    }));
  }

  setState(state) {
    if (state.running !== undefined) this.running = state.running;
    if (state.cranking !== undefined) this.cranking = state.cranking;
    if (state.rpm !== undefined) this.rpm = Math.max(0, state.rpm);
    if (state.limiterActive !== undefined) {
      this.extLimiterActive = Boolean(state.limiterActive);
      this.hasExtLimiter = true;
    }
    if (state.throttle !== undefined) {
      const nextThr = Math.max(0, Math.min(1, state.throttle));
      const drop = this.throttle - nextThr;
      const rise = nextThr - this.throttle;
      // Throttle tip-in vacuum collapse surge ("BWAAP!")
      if (rise > 0.12 && this.running) {
        this.throttleSurge = Math.min(1.0, this.throttleSurge + rise * 0.95);
      }
      // Track peak throttle during boosted pulls so both instant and smooth dashpot lift-offs trigger BOV
      if (nextThr > this.pullPeakThrottle) {
        this.pullPeakThrottle = nextThr;
      }
      const instantBov = drop > 0.28 && this.boostBar > 0.42 && nextThr < 0.2;
      const smoothBov =
        this.pullPeakThrottle > 0.55 && this.boostBar > 0.38 && nextThr < 0.32 && drop > 0.01;
      if (
        this.config.inductionType === 'turbo' &&
        this.bovCooldown <= 0 &&
        (instantBov || smoothBov)
      ) {
        const boostRatio = Math.min(1, this.boostBar / Math.max(0.6, this.config.boostMaxBar));
        this.bovEnv = 0.36 + boostRatio * 0.56;
        this.bovFlutterPhase = 0;
        this.bovCooldown = 0.52;
        this.pullPeakThrottle = nextThr;
      }
      this.throttle = nextThr;
    }
    if (state.load !== undefined) this.load = Math.max(0, Math.min(1, state.load));
    if (state.boostBar !== undefined) this.boostBar = state.boostBar;
    if (state.masterGain !== undefined) this.masterGain = Math.max(0, Math.min(1.5, state.masterGain));
    if (state.triggerBackfire) {
      this._spawnPop(state.triggerBackfire, true);
    }
  }

  _spawnPop(intensity, isHeavy) {
    if (this.popVoices.length > 5) this.popVoices.shift();
    const amp = Math.max(0.22, Math.min(0.95, intensity));
    this.popVoices.push({
      age: 0,
      amp,
      thudFreq: isHeavy ? 80 + this.nextRand() * 44 : 130 + this.nextRand() * 82,
      thudPhase: 0,
      thudDecay: isHeavy ? 26 + this.nextRand() * 14 : 46 + this.nextRand() * 24,
      crackDecay: isHeavy ? 240 + this.nextRand() * 120 : 400 + this.nextRand() * 180,
      bank: this.nextRand() > 0.5 ? 1 : 0,
    });
  }

  _updateFilters() {
    const cfg = this.config;
    const vp = this._getVoiceprint();
    const rpmNorm = Math.max(0, Math.min(1.2, (this.sRpm - 450) / Math.max(1500, cfg.redlineRpm - 450)));
    const dispScale = Math.max(0.46, Math.min(2.15, Math.pow(3.0 / Math.max(0.04, cfg.displacementL), 0.26)));

    // Calibrated Exhaust EQ
    let subFreq = 84 * dispScale;
    let subDb = 1.8 + cfg.combustionPunch * 4.4 + this.sLoad * 2.8;
    let throatFreq = (195 + rpmNorm * 310) * dispScale;
    let throatQ = 1.15;
    let throatDb = 2.6 + this.sLoad * 2.6;
    let raspFreq = (1180 + rpmNorm * 1450) * dispScale;
    let raspQ = 1.6;
    let raspDb = 1.2;
    let lpCut = 4900;

    if (cfg.exhaustType === 'stock') {
      subDb -= 1.0;
      throatDb = 1.8 + this.sLoad * 1.8;
      raspDb = -4.5;
      lpCut = 1550 + rpmNorm * 1500;
    } else if (cfg.exhaustType === 'sport') {
      throatQ = 1.35;
      throatDb = 3.8 + this.sLoad * 2.6;
      raspDb = 4.0 + rpmNorm * 2.0;
      lpCut = 4700 + rpmNorm * 2800;
    } else if (cfg.exhaustType === 'titanium') {
      subDb -= 0.6;
      throatFreq *= 1.18;
      throatQ = 1.6;
      raspFreq = (1950 + rpmNorm * 2200) * dispScale;
      raspQ = 2.15;
      raspDb = 6.8 + rpmNorm * 2.2;
      lpCut = 7400 + rpmNorm * 3200;
    } else if (cfg.exhaustType === 'muscle') {
      subFreq = 68 * dispScale;
      subDb = 4.0 + cfg.combustionPunch * 4.8 + this.sLoad * 3.0;
      throatFreq = (155 + rpmNorm * 215) * dispScale;
      throatQ = 1.25;
      throatDb = 4.2 + this.sLoad * 2.8;
      raspFreq = 980 + rpmNorm * 950;
      raspDb = 2.4;
      lpCut = 4000 + rpmNorm * 2400;
    } else if (cfg.exhaustType === 'rally') {
      throatFreq = (235 + rpmNorm * 330) * dispScale;
      throatQ = 1.45;
      throatDb = 4.4 + this.sLoad * 2.5;
      raspFreq = 1520 + rpmNorm * 1620;
      raspQ = 1.8;
      raspDb = 5.2;
      lpCut = 6000 + rpmNorm * 2800;
    }

    const leakBypass = Math.max(0, Math.min(1, Number(cfg.exhaustLeak) || 0));
    const damp = Math.max(0, Math.min(1, cfg.mufflerDamping * (1 - leakBypass * 0.72)));
    lpCut = Math.max(480, Math.min(11500, lpCut * (1.26 - damp * 0.78)));
    raspDb -= damp * 6.0;

    const pitchScale = this._getPitchScale();
    const maxSafeFreq = this.sr * 0.41;

    this.subShelfL.setLowShelf(this.sr, Math.max(38, Math.min(260, subFreq * pitchScale)), subDb);
    this.subShelfR.setLowShelf(this.sr, Math.max(38, Math.min(270, subFreq * 1.03 * pitchScale)), subDb);
    this.throatPeakL.setPeaking(this.sr, Math.max(70, Math.min(maxSafeFreq, throatFreq * pitchScale)), throatQ, throatDb);
    this.throatPeakR.setPeaking(this.sr, Math.max(70, Math.min(maxSafeFreq, throatFreq * 1.04 * pitchScale)), throatQ, throatDb);
    this.raspPeakL.setPeaking(this.sr, Math.max(250, Math.min(maxSafeFreq, raspFreq * pitchScale)), raspQ, raspDb);
    this.raspPeakR.setPeaking(this.sr, Math.max(250, Math.min(maxSafeFreq, raspFreq * 0.96 * pitchScale)), raspQ, raspDb);
    this.mufflerLpL.setLowpass(this.sr, Math.max(420, Math.min(maxSafeFreq, lpCut * (0.65 + 0.35 * pitchScale))), 0.72);
    this.mufflerLpR.setLowpass(this.sr, Math.max(420, Math.min(maxSafeFreq, lpCut * 0.97 * (0.65 + 0.35 * pitchScale))), 0.72);

    // 3-Band Real-World Acoustic Voiceprint Formant Bank
    const vpWeight = 1.0 - damp * 0.45;
    const f1Freq = Math.max(45, Math.min(maxSafeFreq, vp.f1[0] * pitchScale));
    const f1Q = vp.f1[1];
    const f1Db = vp.f1[2] * vpWeight;
    const f2Freq = Math.max(90, Math.min(maxSafeFreq, (vp.f2[0] + (vp.f2[1] - vp.f2[0]) * Math.min(1, rpmNorm)) * pitchScale));
    const f2Q = vp.f2[2];
    const f2Db = vp.f2[3] * vpWeight * (0.65 + 0.35 * Math.min(1, rpmNorm + this.sLoad * 0.4));
    const f3Freq = Math.max(240, Math.min(maxSafeFreq, (vp.f3[0] + (vp.f3[1] - vp.f3[0]) * Math.min(1, rpmNorm)) * pitchScale));
    const f3Q = vp.f3[2];
    const f3Db = vp.f3[3] * vpWeight * (0.45 + 0.55 * Math.min(1, rpmNorm * 1.15));

    this.vp1L.setPeaking(this.sr, f1Freq, f1Q, f1Db);
    this.vp1R.setPeaking(this.sr, Math.min(maxSafeFreq, f1Freq * 1.03), f1Q, f1Db);
    this.vp2L.setPeaking(this.sr, f2Freq, f2Q, f2Db);
    this.vp2R.setPeaking(this.sr, Math.max(80, f2Freq * 0.97), f2Q, f2Db);
    this.vp3L.setPeaking(this.sr, f3Freq, f3Q, f3Db);
    this.vp3R.setPeaking(this.sr, Math.min(maxSafeFreq, f3Freq * 1.025), f3Q, f3Db);

    // User Sound Lab 3-Band Studio Tone Sculptor (exact 0dB pass-through when untouched)
    const userBassDb = Math.max(-12, Math.min(14, Number(cfg.bassGainDb) || 0));
    const userMidDb = Math.max(-12, Math.min(12, Number(cfg.midGrowlDb) || 0));
    const userRaspDb = Math.max(-12, Math.min(14, Number(cfg.raspGainDb) || 0));
    const bassCorner = Math.max(65, Math.min(180, 108 * Math.min(1.25, Math.max(0.75, pitchScale))));
    const midCenter = Math.max(180, Math.min(maxSafeFreq, 420 * pitchScale));
    const raspCenter = Math.max(700, Math.min(maxSafeFreq, 2150 * pitchScale));

    this.userBassL.setLowShelf(this.sr, bassCorner, userBassDb);
    this.userBassR.setLowShelf(this.sr, bassCorner * 1.02, userBassDb);
    this.userMidL.setPeaking(this.sr, midCenter, 1.08, userMidDb);
    this.userMidR.setPeaking(this.sr, midCenter * 0.98, 1.08, userMidDb);
    this.userRaspL.setPeaking(this.sr, raspCenter, 1.32, userRaspDb);
    this.userRaspR.setPeaking(this.sr, Math.min(maxSafeFreq, raspCenter * 1.02), 1.32, userRaspDb);

    // Exhaust gas flow, crank-synced rip, intake airbox & mechanical knock filters
    this.gasBp.setBandpass(this.sr, Math.min(maxSafeFreq, (280 + rpmNorm * 880) * dispScale * pitchScale), 0.85);
    this.ripBp.setBandpass(this.sr, Math.min(maxSafeFreq, Math.min(3600, (540 + rpmNorm * 1650) * Math.min(1.4, dispScale)) * pitchScale), 1.35);
    this.intakeBp.setBandpass(this.sr, Math.min(maxSafeFreq, (175 + rpmNorm * 580 + this.sThrottle * 165) * dispScale * pitchScale), 1.5);
    this.knockBp.setBandpass(this.sr, Math.min(maxSafeFreq, cfg.isDiesel ? 2150 + rpmNorm * 750 : 1320 + rpmNorm * 1050), cfg.isDiesel ? 1.7 : 1.45);

    // Mic Perspective Spectral Contour
    const mic = cfg.micPosition || 'chase';
    if (mic === 'cabin') {
      this.micFilterL.setLowpass(this.sr, 860 + rpmNorm * 560, 0.78);
      this.micFilterR.setLowpass(this.sr, 820 + rpmNorm * 540, 0.78);
    } else if (mic === 'exhaust') {
      this.micFilterL.setHighShelf(this.sr, 1550, 4.2);
      this.micFilterR.setHighShelf(this.sr, 1600, 4.2);
    } else if (mic === 'engine_bay') {
      this.micFilterL.setPeaking(this.sr, 1450, 0.95, 3.6);
      this.micFilterR.setPeaking(this.sr, 1500, 0.95, 3.6);
    } else {
      this.micFilterL.setHighShelf(this.sr, 4800, -1.0);
      this.micFilterR.setHighShelf(this.sr, 4800, -1.0);
    }

    // Refresh sample-rate-independent asymmetric envelope coefficients (fast tip-in, organic plenum/exhaust tail)
    const inertiaNorm = Math.max(0.15, Math.min(1.0, Number(cfg.flywheelInertia) || 0.45));
    this.kRpm = 1 - Math.exp(-26 * this.dt);
    this.kThrAttack = 1 - Math.exp(-(28 - inertiaNorm * 10) * this.dt);
    this.kThrRelease = 1 - Math.exp(-(4.0 + (1 - inertiaNorm) * 2.8) * this.dt);
    this.kLoadAttack = 1 - Math.exp(-(18 - inertiaNorm * 6) * this.dt);
    this.kLoadRelease = 1 - Math.exp(-(2.6 + (1 - inertiaNorm) * 2.2) * this.dt);
    this.kBoostAttack = 1 - Math.exp(-14 * this.dt);
    this.kBoostRelease = 1 - Math.exp(-5.0 * this.dt);
  }

  _fireCylinder(idx, effectiveRpm, idleFactor, boostImpact) {
    const cfg = this.config;
    const v = this.cylVoices[idx];
    const ev = this.schedule[idx];
    const rpmNorm = Math.max(0, Math.min(1.25, effectiveRpm / Math.max(1800, cfg.redlineRpm)));
    const dispFactor = Math.max(0.42, Math.min(1.65, Math.pow(Math.max(0.05, cfg.displacementL) / 3.0, 0.24)));
    const rough = cfg.roughness * (0.2 + idleFactor * 0.8);

    // Rotary bridgeport idle overlap misfire cadence ("brap-brap-brap")
    if (cfg.layout === 'rotary' && idleFactor > 0.35 && cfg.roughness > 0.25) {
      if (this.nextRand() < idleFactor * cfg.roughness * 0.42) {
        v.active = true;
        v.age = 0;
        v.amp = 0.2;
        v.pulseRate = 120;
        v.bodyFreq = 72;
        v.bodyPhase = 0;
        v.harmonicMix = 0.2;
        v.knockAmp = 0.04;
        v.turbulenceAmp = 0.08;
        return;
      }
    }

    const cycleVar = 1 + (this.nextRand() * 2 - 1) * (0.04 + rough * 0.34);
    const gainTrim = ev.gainTrim || 1.0;
    const pitchTrim = ev.pitchTrim || 1.0;
    const surgeBoost = 1 + this.throttleSurge * 0.32;
    // Real engines keep pumping high volumes of gas through the headers on lift-off above idle!
    const overrunPump =
      Math.max(0, (rpmNorm - 0.14) * 0.44) * (1 - this.sThrottle) * (cfg.isDiesel ? 1.12 : 1.0);
    const loadDrive =
      (0.28 + this.sThrottle * 0.36 + this.sLoad * 0.54 + overrunPump) * (1 + boostImpact * 0.22) * surgeBoost;

    // Firing frequency locks blowdown pulse duration naturally to RPM
    const firingRateHz = Math.max(12, (effectiveRpm / 60) * (this.schedule.length * 360) / this.cycleDeg);

    v.active = true;
    v.age = 0;
    v.amp = loadDrive * cycleVar * gainTrim * (0.76 + cfg.combustionPunch * 0.44);
    const pitchScale = this._getPitchScale();
    const baseSpeed = cfg.layout === 'two_stroke' ? 1.55 : cfg.layout === 'rotary' ? 1.45 : 1.0;
    v.pulseRate = ((46 + firingRateHz * 1.38) * baseSpeed) / dispFactor;
    v.bodyFreq = Math.max(32, Math.min(720, ((56 + firingRateHz * 0.74) / dispFactor) * pitchTrim * pitchScale));
    v.bodyPhase = 0;
    v.harmonicMix = 0.38 + rpmNorm * 0.48 + (cfg.exhaustType === 'titanium' ? 0.22 : 0);
    const dieselBrakeKnock = cfg.isDiesel ? overrunPump * 0.42 : 0;
    v.knockAmp = (cfg.isDiesel ? 0.95 : cfg.valvetrainCrispness * 0.3) * (0.48 + this.sLoad * 0.62 + dieselBrakeKnock);
    v.turbulenceAmp = (0.16 + this.sLoad * 0.2 + rpmNorm * 0.18 + overrunPump * 0.28 + this.throttleSurge * 0.14) * cycleVar;
  }

  processStereo(outPair) {
    const cfg = this.config;
    const vp = this._getVoiceprint();

    // Sample-rate-independent asymmetric smoothing (prevents 4ms mute-cliff on throttle release!)
    this.sRpm += (this.rpm - this.sRpm) * this.kRpm;
    this.sThrottle += (this.throttle - this.sThrottle) * (this.throttle > this.sThrottle ? this.kThrAttack : this.kThrRelease);
    this.sLoad += (this.load - this.sLoad) * (this.load > this.sLoad ? this.kLoadAttack : this.kLoadRelease);
    this.sBoost += (this.boostBar - this.sBoost) * (this.boostBar > this.sBoost ? this.kBoostAttack : this.kBoostRelease);
    if (this.throttleSurge > 0.001) {
      this.throttleSurge *= Math.exp(-7.5 * this.dt);
    } else {
      this.throttleSurge = 0;
    }

    if (this.bovCooldown > 0) this.bovCooldown -= this.dt;

    const targetEnv = this.running ? 1 : 0;
    this.engineEnv += (targetEnv - this.engineEnv) * (this.running ? 0.003 : 0.0014);

    if ((this.ctrlCounter++ & 63) === 0) {
      this._updateFilters();
    }

    // 1. Realistic Multi-Layer Starter Motor & Solenoid Synthesis
    // Solenoid engagement clack + compression-stroke lugging ("вжик-вжик-вжик") + ring-gear tooth whine + DC torque groan + air chuffs + bendix spin-down tail
    if (!this.prevCranking && this.cranking) {
      this.starterSolenoidAge = 0;
      this.starterCrankTime = 0;
      this.starterTailEnv = 0;
    } else if (this.prevCranking && !this.cranking) {
      this.starterTailEnv = 0.52;
      this.starterTailFreq = Math.max(360, this.lastStarterGearFreq * 1.18);
      if (this.running) {
        // Authentic cold-start ignition bark right as the cylinders catch!
        this.throttleSurge = Math.max(this.throttleSurge, 0.88);
      }
    }
    this.prevCranking = this.cranking;

    const starterWhite = this.nextNoise();
    let starterOut = 0;

    if (this.cranking || this.starterTailEnv > 0.0025 || this.starterSolenoidAge < 0.045) {
      const isPullStart = cfg.layout === 'two_stroke' || (cfg.cylinders === 1 && cfg.displacementL < 0.6);
      const isHeavyDiesel = cfg.isDiesel || cfg.displacementL >= 8.0;
      const isLargeV8 = !isHeavyDiesel && cfg.displacementL >= 4.5 && cfg.cylinders >= 8;

      // Engine-class starter mechanical tuning
      const baseGearHz = isPullStart ? 960 : isHeavyDiesel ? 470 : isLargeV8 ? 640 : 860;
      const baseArmHz = isPullStart ? 210 : isHeavyDiesel ? 112 : isLargeV8 ? 152 : 185;
      const lugDepth = isHeavyDiesel ? 0.34 : isLargeV8 ? 0.28 : isPullStart ? 0.22 : 0.24;

      if (this.cranking) {
        this.starterCrankTime += this.dt;
        const compEventsPerRev = Math.max(1, (this.schedule.length * 360) / this.cycleDeg);
        const compPhase = this.crankDeg * (Math.PI / 180) * compEventsPerRev;
        // Compression resistance peaks sharply as each piston approaches TDC!
        const compPeak = Math.pow(0.5 + 0.5 * Math.cos(compPhase), 1.65);
        const crankSpeedRatio = Math.max(0.45, Math.min(1.75, this.sRpm / (isHeavyDiesel ? 175 : isPullStart ? 320 : 235)));
        const instGearHz = baseGearHz * crankSpeedRatio * (1.08 - compPeak * lugDepth);
        const instArmHz = baseArmHz * crankSpeedRatio * (1.06 - compPeak * (lugDepth * 0.82));
        this.lastStarterGearFreq = instGearHz;

        // Track starter resonant filters on control-rate ticks
        if ((this.ctrlCounter & 31) === 0) {
          this.starterGearBp.setBandpass(this.sr, Math.min(this.sr * 0.4, instGearHz * 1.15), isPullStart ? 1.8 : 2.6);
          this.starterChuffBp.setBandpass(this.sr, isHeavyDiesel ? 195 : isPullStart ? 460 : 285, 1.35);
        }

        this.starterGearPhase += 2 * Math.PI * instGearHz * this.dt;
        if (this.starterGearPhase > 6283.18) this.starterGearPhase -= 6283.18;
        this.starterArmPhase += 2 * Math.PI * instArmHz * this.dt;
        if (this.starterArmPhase > 6283.18) this.starterArmPhase -= 6283.18;

        // 1a. Planetary & flywheel ring-gear tooth mesh whine (steel spur gear timbre)
        const gearRaw =
          Math.sin(this.starterGearPhase) * 0.56 +
          Math.sin(this.starterGearPhase * 2.0 + 0.35) * 0.32 +
          Math.sin(this.starterGearPhase * 3.01 + 0.8) * 0.16;
        const gearWhine = this.starterGearBp.process(gearRaw) * (0.62 + 0.48 * (1 - compPeak * 0.55));

        // 1b. High-amperage DC starter armature torque groan (spikes during TDC compression load!)
        const dcGroan =
          (Math.sin(this.starterArmPhase) * 0.65 +
            Math.sin(this.starterArmPhase * 2.02 + 0.2) * 0.35 +
            Math.sin(this.starterArmPhase * 3.0) * 0.12) *
          (0.32 + 0.68 * compPeak) *
          (isPullStart ? 0.22 : isHeavyDiesel ? 0.66 : 0.48);

        // 1c. Carbon commutator brush friction grit (or pull-cord ratchet ticks for 2T)
        const brushEnv = isPullStart
          ? 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(this.starterGearPhase * 0.25), 4)
          : 0.45 + 0.55 * compPeak;
        const brushGrit = this.starterBrushBp.process(starterWhite) * brushEnv * (isPullStart ? 0.38 : 0.22);

        // 1d. Pneumatic cylinder compression air-pumping chuffs ("пуф-пуф-пуф" into intake/exhaust)
        const chuffPulse = Math.pow(Math.max(0, Math.sin(compPhase + 0.55)), 4.2);
        const airChuff =
          this.starterChuffBp.process(starterWhite * 0.88 + Math.sin(this.starterArmPhase * 0.5) * 0.34) *
          chuffPulse *
          (isHeavyDiesel ? 1.08 : isLargeV8 ? 0.84 : 0.72);

        // 1e. Solenoid engagement metallic pinion slam "CLACK!" (first 48ms of cranking)
        let solenoidClick = 0;
        if (this.starterSolenoidAge < 0.048) {
          this.starterSolenoidAge += this.dt;
          const sAge = this.starterSolenoidAge;
          const clackEnv = Math.exp(-sAge * 125);
          const thudEnv = Math.exp(-sAge * 68);
          const springEnv = Math.exp(-Math.max(0, sAge - 0.008) * 180);
          solenoidClick =
            (this.starterSolenoidBp.process(starterWhite) * 1.75 * clackEnv +
              Math.sin(2 * Math.PI * (isHeavyDiesel ? 960 : 1480) * sAge) * clackEnv * 0.5 +
              Math.sin(2 * Math.PI * (isHeavyDiesel ? 2200 : 2850) * sAge) * springEnv * 0.22 +
              Math.sin(2 * Math.PI * 135 * sAge) * thudEnv * 0.62) *
            (isPullStart ? 0.45 : isHeavyDiesel ? 1.2 : 0.92);
        }

        // 1f. Authentic pre-catch first-cylinder cough/sputter right before engine catches
        const coughCenter = isHeavyDiesel ? 0.88 : isPullStart ? 0.28 : 0.56;
        const coughEnv = Math.exp(-Math.pow((this.starterCrankTime - coughCenter) / 0.065, 2));
        const preCatchCough =
          !isPullStart && coughEnv > 0.02
            ? (Math.sin(2 * Math.PI * (isHeavyDiesel ? 68 : 96) * this.starterCrankTime) * 0.55 +
                this.starterChuffBp.process(starterWhite) * 0.65) *
              coughEnv *
              Math.pow(Math.max(0, Math.sin(compPhase + 0.2)), 2.2) *
              0.52
            : 0;

        // Smooth 18ms ramp-in after solenoid engagement so DC motor torque loads up organically
        const spinRamp = Math.min(1, Math.max(0, (this.starterCrankTime - 0.012) / 0.045));
        starterOut += solenoidClick + (gearWhine * 0.55 + dcGroan + brushGrit + airChuff + preCatchCough) * spinRamp * 0.76;
      } else if (this.starterTailEnv > 0.0025) {
        // 1g. Bendix freewheel release spin-down tail ("виииууу...") right after engine catches!
        this.starterTailFreq *= Math.exp(-3.6 * this.dt);
        this.starterTailEnv *= Math.exp(-10.5 * this.dt);
        this.starterGearPhase += 2 * Math.PI * this.starterTailFreq * this.dt;
        if (this.starterGearPhase > 6283.18) this.starterGearPhase -= 6283.18;
        const tailTone =
          Math.sin(this.starterGearPhase) * 0.62 +
          Math.sin(this.starterGearPhase * 2.0) * 0.28 +
          this.starterBrushBp.process(starterWhite) * 0.18;
        starterOut += tailTone * this.starterTailEnv * 0.48;
      }
    }

    if (this.engineEnv < 0.0005 && !this.cranking && this.starterTailEnv <= 0.0025) {
      outPair[0] = 0;
      outPair[1] = 0;
      return;
    }

    // 2. Organic Idle Lope + Misfire Shudder ("троит" uneven stumbling idle!)
    const misfireSev = Math.max(0, Math.min(1, Number(cfg.misfireSeverity) || 0));
    const rodKnockSev = Math.max(0, Math.min(1, Number(cfg.rodKnock) || 0));
    const tickSev = Math.max(0, Math.min(1, Number(cfg.valvetrainTick) || 0));
    const squealSev = Math.max(0, Math.min(1, Number(cfg.beltSqueal) || 0));
    const leakSev = Math.max(0, Math.min(1, Number(cfg.exhaustLeak) || 0));
    const grindSev = Math.max(0, Math.min(1, Number(cfg.bearingGrind) || 0));

    const rpmDeriv = (this.sRpm - this.prevSRpm) / this.dt;
    const thrDeriv = (this.sThrottle - this.prevSThrottle) / this.dt;
    this.prevSRpm = this.sRpm;
    this.prevSThrottle = this.sThrottle;

    const idleFactor = Math.max(0, 1 - Math.max(0, this.sRpm - cfg.idleRpm) / 1350);
    this.rpmLopePhase += 2 * Math.PI * (3.1 + cfg.roughness * 4.4 + misfireSev * 2.8) * this.dt;
    const misfireWobble =
      misfireSev > 0.02
        ? (0.35 + idleFactor * 0.65) *
          misfireSev *
          (Math.sin(this.rpmLopePhase * 1.15) * 68 + Math.sin(this.rpmLopePhase * 2.7) * 38)
        : 0;
    const lopeDelta =
      idleFactor * cfg.roughness * (Math.sin(this.rpmLopePhase) * 22 + Math.sin(this.rpmLopePhase * 2.3) * 11) +
      misfireWobble;
    const effectiveRpm =
      this.cranking && !this.running ? Math.max(185, this.sRpm) : Math.max(0, this.sRpm + lopeDelta);
    const rpmNorm = Math.max(0, Math.min(1.25, effectiveRpm / Math.max(1800, cfg.redlineRpm)));

    // Advance crankshaft angle cleanly
    const degPerSample = (effectiveRpm / 60) * 360 * this.dt;
    const prevCrank = this.crankDeg;
    let nextCrank = prevCrank + degPerSample;
    const wrapped = nextCrank >= this.cycleDeg;
    if (wrapped) nextCrank -= this.cycleDeg;
    this.crankDeg = nextCrank;

    // 3. Crisp, Authoritative Rev Limiter (Осечка)
    const redline = cfg.redlineRpm;
    const inLimiterZone = this.running && (this.hasExtLimiter ? this.extLimiterActive : this.rpm >= redline - 55);
    let sparkCut = false;
    let softSkipProb = 0;
    let limiterReigniteBoost = 0;

    if (this.running) {
      if (cfg.limiterType === 'ignition') {
        if (inLimiterZone) {
          const cutHz = Math.max(7, Math.min(28, cfg.limiterCutHz));
          this.limiterPhase += cutHz * this.dt;
          if (this.limiterPhase >= 1) this.limiterPhase -= 1;
          sparkCut = this.limiterPhase < 0.38;
          if (this.prevSparkCut && !sparkCut) {
            limiterReigniteBoost = 0.72;
            if (cfg.popsAndBangs > 0.35 && this.nextRand() < 0.48) {
              this._spawnPop(0.36 + cfg.popsAndBangs * 0.3, false);
            }
          }
        } else {
          this.limiterPhase = 0;
        }
      } else if (cfg.limiterType === 'fuel') {
        if (this.hasExtLimiter) {
          sparkCut = this.extLimiterActive;
          this.limiterFuelCutLatched = sparkCut;
        } else {
          if (this.rpm >= redline - 20) {
            this.limiterFuelCutLatched = true;
          } else if (this.rpm <= redline - Math.max(100, cfg.limiterBounceRpm) + 25) {
            this.limiterFuelCutLatched = false;
          }
          sparkCut = this.limiterFuelCutLatched;
        }
      } else {
        const softBand = redline - 340;
        if (this.extLimiterActive) {
          softSkipProb = 0.52;
        } else if (this.sRpm > softBand) {
          const ratio = Math.min(1, Math.max(0, (this.sRpm - softBand) / Math.max(120, redline - softBand + 20)));
          softSkipProb = ratio * 0.52;
        }
        sparkCut = false;
      }
    }
    this.prevSparkCut = sparkCut;
    this.limiterCutting = sparkCut || softSkipProb > 0.25;

    const cutFloor = cfg.limiterType === 'fuel' ? 0.24 : 0.12;
    const targetGate = sparkCut ? cutFloor : softSkipProb > 0 ? 1.0 - softSkipProb * 0.35 : 1.0;
    this.limiterGate += (targetGate - this.limiterGate) * (sparkCut ? 0.022 : 0.038);

    // 4. Fire Cylinders on exact crank firing angles (with authentic dead-cylinder misfire skipping!)
    const sched = this.schedule;
    const schedLen = sched.length;
    const secondDeadIdx = schedLen >= 4 ? Math.floor(schedLen / 2) : -1;
    if (this.running && effectiveRpm > 120) {
      for (let i = 0; i < schedLen; i++) {
        const fireAngle = sched[i].angleDeg;
        const crossed = wrapped
          ? fireAngle >= prevCrank || fireAngle < nextCrank
          : fireAngle >= prevCrank && fireAngle < nextCrank;

        if (crossed && !sparkCut) {
          const softSkipped = softSkipProb > 0 && this.nextRand() < softSkipProb;
          let misfired = false;
          if (!softSkipped && misfireSev > 0.03) {
            if (schedLen === 1) {
              misfired = this.nextRand() < misfireSev * 0.45;
            } else if (i === 0) {
              misfired = this.nextRand() < Math.min(0.97, misfireSev * 1.18);
            } else if (i === secondDeadIdx && misfireSev > 0.52) {
              misfired = this.nextRand() < Math.min(0.92, (misfireSev - 0.52) * 1.65);
            }
          }

          if (misfired) {
            // Hollow dead-cylinder unburnt air cough + occasional raw-fuel exhaust backfire pop
            const v = this.cylVoices[i];
            v.active = true;
            v.age = 0;
            v.amp = 0.14;
            v.pulseRate = 95;
            v.bodyFreq = 62;
            v.bodyPhase = 0;
            v.harmonicMix = 0.12;
            v.knockAmp = 0.02;
            v.turbulenceAmp = 0.22;
            if (!cfg.isDiesel && this.nextRand() < misfireSev * (0.09 + this.sThrottle * 0.16)) {
              this._spawnPop(0.28 + misfireSev * 0.36, this.nextRand() < 0.35);
            }
          } else if (!softSkipped) {
            this._fireCylinder(i, effectiveRpm, idleFactor, limiterReigniteBoost);
          }
        }
      }
    }

    // 5. Synthesize Physical Pitch-Gliding EVO Blowdown Pulses -> Per-Cylinder Header Runner Delays!
    const white = this.nextNoise();
    const pinkGas = this.gasNoise.processPink(white);
    const intakeAir = this.intakeNoise.processPink(this.nextNoise());

    let bank0 = 0;
    let bank1 = 0;
    let knockSum = 0;
    let fireBurstEnv = 0;
    const normCyl = 1 / Math.pow(Math.max(1, schedLen), 0.46);
    const isBoxerUel = cfg.layout === 'boxer_uel' || cfg.soundSignature === 'subaru_ej';

    for (let i = 0; i < schedLen; i++) {
      const v = this.cylVoices[i];
      let runnerSig = 0;

      if (v.active) {
        v.age += this.dt;
        const u = v.age * v.pulseRate;
        if (u > 11.5) {
          v.active = false;
        } else {
          // 1) Sharp zero-mean EVO exhaust valve opening shockwave + scavenging rarefaction dip
          const shockWave = (1 - 1.9 * u) * Math.exp(-1.9 * u) * 1.48;
          // 2) Pitch-gliding gas-expansion pressure body (sweeps down ~38% as hot gas expands -> "BUP/BARK" not "BEEP"!)
          const instFreq = v.bodyFreq * (1 + 0.38 * Math.exp(-u * 2.6));
          v.bodyPhase += 2 * Math.PI * instFreq * this.dt;
          const bodyEnv = (1 - Math.exp(-u * 8.5)) * Math.exp(-u * 0.9);
          const bodyWave =
            (Math.sin(v.bodyPhase) * 0.72 +
              Math.sin(v.bodyPhase * 2.0 + 0.35) * 0.36 * v.harmonicMix +
              Math.sin(v.bodyPhase * 3.0 + 0.8) * 0.14 * v.harmonicMix) *
            bodyEnv;
          // 3) Crank-synced hot gas blowdown puff
          const puffEnv = Math.exp(-u * 1.35);
          const gasPuff = pinkGas * puffEnv * v.turbulenceAmp;
          fireBurstEnv += puffEnv * v.amp;

          runnerSig = (shockWave * 0.68 + bodyWave * 0.92 + gasPuff) * v.amp;

          // Mechanical TDC combustion knock / diesel injection clatter / Flat-6 dry mechanical tick
          if (u < 1.25 && v.knockAmp > 0.01) {
            const kEnv = Math.exp(-u * (cfg.isDiesel ? 5.5 : 8.2));
            const dieselTwin = cfg.isDiesel ? 1 + 0.6 * Math.exp(-Math.pow((v.age - 0.0018) * 1400, 2)) : 1;
            knockSum += (white * 0.6 + Math.sin(v.age * 13500) * 0.4) * kEnv * dieselTwin * v.knockAmp;
          }
        }
      }

      // Route through individual primary header runner delay!
      const rIdx = i < 12 ? i : i % 12;
      const rDelay = this.runnerDelays[rIdx];
      rDelay.write(runnerSig);
      const delayMs = sched[i].headerDelayMs * (0.55 + cfg.headerLength * 0.85);
      let delayed = rDelay.read(delayMs * 0.001 * this.sr);

      // Physical Subaru UEL Bank-1 Crossover Pipe acoustic low-pass damping!
      if (isBoxerUel && sched[i].bank === 1) {
        this.uelCrossLp += (delayed - this.uelCrossLp) * 0.16;
        delayed = this.uelCrossLp * 0.82 + delayed * 0.22;
      }

      if (sched[i].bank === 1) bank1 += delayed;
      else bank0 += delayed;
    }

    // 6. Bank Collector Mixing (Single vs H-Pipe Muscle/AMG vs X-Pipe Exotic/GT3 vs Twin-I6 BMW vs UEL Boxer)
    const hasTwoBanks =
      cfg.layout === 'v_crossplane' ||
      cfg.layout === 'v_flatplane' ||
      cfg.layout === 'v60' ||
      cfg.layout === 'boxer_uel' ||
      cfg.layout === 'boxer_el' ||
      vp.pipeMerge === 'twin_i6' ||
      (cfg.layout === 'rotary' && schedLen >= 2);

    let colL = bank0 * normCyl;
    let colR = hasTwoBanks ? bank1 * normCyl : colL;

    // Phase-locked continuous harmonic pressure body (sculpted by Voiceprint upper/sub orders)
    const crankRad = this.crankDeg * (Math.PI / 180);
    const fireOrder = (schedLen * 360) / this.cycleDeg;
    const uo = vp.upperOrderGain;
    const orderWave =
      Math.sin(crankRad * fireOrder) * 0.42 +
      Math.sin(crankRad * fireOrder * 2 + 0.42) * 0.25 +
      Math.sin(crankRad * fireOrder * 3 + 0.92) * 0.15 * uo +
      Math.sin(crankRad * fireOrder * 4 + 1.35) * 0.08 * uo;

    const baseSubWeight =
      vp.subOrderGain > 0.15
        ? vp.subOrderGain
        : cfg.layout === 'v_crossplane' || cfg.layout === 'boxer_uel'
          ? 0.36
          : 0.08;
    const subWeight =
      cfg.subHarmonicBoost !== undefined
        ? 0.04 + Math.max(0, Math.min(1, Number(cfg.subHarmonicBoost) || 0)) * 0.72
        : baseSubWeight;
    const subOrderWave =
      subWeight * Math.sin(crankRad * fireOrder * 0.5 + 0.22) +
      (isBoxerUel ? 0.22 * Math.sin(crankRad * 1.0 + 0.6) : 0);

    // Overrun pumping floor: keeps engine resonant, full, and audible when coasting off-throttle at speed/high RPM
    const overrunFloor = Math.max(0, Math.min(1, (1 - this.sThrottle) * Math.max(0, (rpmNorm - 0.14) / 0.52)));

    const bodyBed =
      (orderWave + subOrderWave) *
      (0.14 + rpmNorm * 0.31) *
      (0.46 + this.sLoad * 0.52 + overrunFloor * (cfg.isDiesel ? 0.34 : 0.26)) *
      this.limiterGate;

    // Crank-Synced Turbulent Exhaust Gas Flow & Dry Tearing Rip (transforms synth buzz into raw real exhaust!)
    const normBurst = Math.min(1.6, fireBurstEnv * normCyl);
    const gasTexture =
      this.gasBp.process(pinkGas) *
      (0.05 + this.sLoad * 0.12 + rpmNorm * 0.14 + overrunFloor * 0.09 + normBurst * 0.08) *
      (0.25 + 0.75 * this.limiterGate);

    const effectiveRipGain =
      cfg.exhaustRip !== undefined
        ? 0.04 + Math.max(0, Math.min(1, Number(cfg.exhaustRip) || 0)) * 0.68
        : vp.ripGain;
    const ripMod = 0.22 + normBurst * 0.78;
    const ripTexture =
      this.ripBp.process(pinkGas * 0.78 + white * 0.22) *
      effectiveRipGain *
      ripMod *
      (0.25 + this.sLoad * 0.52 + rpmNorm * 0.44 + overrunFloor * 0.26 + this.throttleSurge * 0.35) *
      (0.2 + 0.8 * this.limiterGate);

    let mergeL = colL;
    let mergeR = colR;
    if (hasTwoBanks) {
      const mergeMode = vp.pipeMerge !== 'auto' ? vp.pipeMerge : cfg.layout === 'boxer_uel' || cfg.layout === 'boxer_el' || cfg.inductionType === 'turbo' ? 'uel_single' : cfg.layout === 'v_crossplane' ? 'h_pipe' : 'x_pipe';
      if (mergeMode === 'uel_single') {
        const merged = (colL + colR) * 0.78;
        mergeL = merged + (colL - colR) * 0.14;
        mergeR = merged - (colL - colR) * 0.14;
      } else if (mergeMode === 'h_pipe') {
        // Classic H-pipe dual exhaust: keeps unmistakable choppy L/R V8 bank separation (Mustang / AMG / Muscle)!
        mergeL = colL * 0.8 + colR * 0.26;
        mergeR = colR * 0.8 + colL * 0.26;
      } else if (mergeMode === 'twin_i6') {
        // Split 3+3 twin-pipe BMW M / RB26 merge with subtle phase cancellation rasp!
        mergeL = colL * 0.68 + colR * 0.42;
        mergeR = colR * 0.68 + colL * 0.42;
      } else {
        // Exotic X-pipe blend (Ferrari / Lambo / Porsche GT3 / BMW S85 / Shelby Voodoo)
        mergeL = colL * 0.62 + colR * 0.46;
        mergeR = colR * 0.62 + colL * 0.46;
      }
    }

    // Remove any residual DC BEFORE asymmetric exhaust wave shaping!
    const acL = this.preDcL.process(mergeL + bodyBed + gasTexture + ripTexture);
    const acR = this.preDcR.process(mergeR + bodyBed + gasTexture + ripTexture * 0.94);

    // 7. Overrun Exhaust Pops, Burbles & Crackles (Прострелы и немецкий отстрел на сбросе газа)
    if (this.running && cfg.popsAndBangs > 0.05 && !cfg.isDiesel && !inLimiterZone) {
      this.popCooldown -= this.dt;
      const isOverrun = this.sThrottle < 0.22 && effectiveRpm > cfg.idleRpm * 1.65;
      if (isOverrun && this.popCooldown <= 0) {
        const prob = cfg.popsAndBangs * vp.burbleCluster * (0.45 + rpmNorm * 1.2 + overrunFloor * 0.3);
        if (this.nextRand() < prob * 0.36) {
          this._spawnPop((0.32 + this.nextRand() * 0.54) * cfg.popsAndBangs, this.nextRand() < 0.42);
          const rapidCluster = this.nextRand() < 0.46;
          this.popCooldown = (rapidCluster ? 0.042 : 0.1) + this.nextRand() * (0.14 / Math.max(0.8, vp.burbleCluster * 0.85));
        } else {
          this.popCooldown = 0.04;
        }
      }
    }

    let popL = 0;
    let popR = 0;
    for (let i = this.popVoices.length - 1; i >= 0; i--) {
      const p = this.popVoices[i];
      p.age += this.dt;
      const thudEnv = Math.exp(-p.age * p.thudDecay);
      if (thudEnv < 0.003) {
        this.popVoices.splice(i, 1);
        continue;
      }
      p.thudPhase += 2 * Math.PI * p.thudFreq * this.dt;
      const crackEnv = Math.exp(-p.age * p.crackDecay);
      const sig = (Math.sin(p.thudPhase) * thudEnv * 0.95 + pinkGas * crackEnv * 0.85) * p.amp;
      if (p.bank === 0) {
        popL += sig;
        popR += sig * 0.65;
      } else {
        popR += sig;
        popL += sig * 0.65;
      }
    }

    // Asymmetric hot-gas exhaust shockwave steepening (warm even + odd harmonics!)
    const satNorm = cfg.exhaustSaturation !== undefined ? Math.max(0, Math.min(1, Number(cfg.exhaustSaturation))) : 0.5;
    const satMult = 0.62 + satNorm * 0.76 + (satNorm > 0.5 ? (satNorm - 0.5) * 0.62 : 0);
    const drive =
      (1.32 + this.sLoad * 1.05 + this.sThrottle * 0.48 + overrunFloor * 0.34 + this.throttleSurge * 0.25) * satMult;
    const steepL = asymExhaustShape(acL * drive + popL * 0.72);
    const steepR = asymExhaustShape(acR * drive + popR * 0.72);

    // 8. Physical Exhaust Pipe Waveguide (Mid-Pipe + Tailpipe Quarter-Wave Resonator)
    const isTwoStroke = cfg.layout === 'two_stroke';
    const invPitch = 1 / this._getPitchScale();
    const midMsL = Math.max(0.7, Math.min(28, (1.3 + cfg.headerLength * 4.2) * invPitch));
    const midMsR = Math.min(30, midMsL * 1.035);
    const tailMsL = Math.max(1.2, Math.min(31, ((isTwoStroke ? 2.0 : 3.4) + cfg.headerLength * 7.6 + (cfg.exhaustType === 'muscle' ? 2.2 : 0)) * invPitch));
    const tailMsR = Math.min(33, tailMsL * 1.028);

    const pipeDamp = cfg.exhaustType === 'titanium' ? 0.72 : cfg.exhaustType === 'stock' ? 0.28 : 0.52;
    const fbMid = Math.min(0.58, (isTwoStroke ? 0.36 : 0.14) + cfg.exhaustResonance * 0.38);
    const fbTail = Math.min(0.54, (isTwoStroke ? 0.4 : 0.14) + cfg.exhaustResonance * 0.36);

    const mReadL = this.midPipeL.read(midMsL * 0.001 * this.sr);
    const mReadR = this.midPipeR.read(midMsR * 0.001 * this.sr);
    this.midLpL += (mReadL - this.midLpL) * pipeDamp;
    this.midLpR += (mReadR - this.midLpR) * pipeDamp;

    const midSign = isTwoStroke ? 1 : -1;
    const midOutL = Math.tanh(steepL + midSign * this.midLpL * fbMid);
    const midOutR = Math.tanh(steepR + midSign * this.midLpR * fbMid);
    this.midPipeL.write(midOutL);
    this.midPipeR.write(midOutR);

    const tReadL = this.tailPipeL.read(tailMsL * 0.001 * this.sr);
    const tReadR = this.tailPipeR.read(tailMsR * 0.001 * this.sr);
    this.tailLpL += (tReadL - this.tailLpL) * (cfg.exhaustType === 'stock' ? 0.24 : 0.55);
    this.tailLpR += (tReadR - this.tailLpR) * (cfg.exhaustType === 'stock' ? 0.24 : 0.55);

    let exL = Math.tanh(midOutL * 0.88 - this.tailLpL * fbTail) + popL * 0.28;
    let exR = Math.tanh(midOutR * 0.88 - this.tailLpR * fbTail) + popR * 0.28;
    this.tailPipeL.write(exL * 0.85);
    this.tailPipeR.write(exR * 0.85);

    // Exhaust EQ Chain + 3-Band Real-World Voiceprint Formant Cavity Sculptor
    exL = this.mufflerLpL.process(this.raspPeakL.process(this.throatPeakL.process(this.subShelfL.process(exL))));
    exR = this.mufflerLpR.process(this.raspPeakR.process(this.throatPeakR.process(this.subShelfR.process(exR))));

    exL = this.vp3L.process(this.vp2L.process(this.vp1L.process(exL)));
    exR = this.vp3R.process(this.vp2R.process(this.vp1R.process(exR)));

    // User Sound Lab 3-Band Studio Tone Sculptor
    exL = this.userRaspL.process(this.userMidL.process(this.userBassL.process(exL)));
    exR = this.userRaspR.process(this.userMidR.process(this.userBassR.process(exR)));

    // Subtle asphalt ground bounce (~2.2ms)
    this.groundDelayL.write(exL);
    this.groundDelayR.write(exR);
    exL = exL * 0.86 + this.groundDelayL.read(0.0022 * this.sr) * 0.18;
    exR = exR * 0.86 + this.groundDelayR.read(0.0025 * this.sr) * 0.18;

    // 9. Intake Induction Growl (Helmholtz airbox / Carbon ITB bellow under throttle + tip-in surge)
    let intakeOut = 0;
    if (cfg.intakeRoar > 0.02 && this.running) {
      const throttleOpen =
        Math.pow(this.sThrottle, 0.72) * (0.35 + this.sLoad * 0.75) +
        overrunFloor * (cfg.isDiesel ? 0.18 : 0.12) +
        this.throttleSurge * 0.48;
      const suctionMod = 0.52 + 0.48 * Math.sin(crankRad * fireOrder + 1.0);
      const rawIn = intakeAir * suctionMod + orderWave * 0.34;
      const inDel = this.intakeDelay.read((1.9 + (1 - rpmNorm * 0.32) * 2.1) * 0.001 * this.sr);
      this.intakeLp += (inDel - this.intakeLp) * 0.46;
      const plenumWave = Math.tanh(rawIn + this.intakeLp * 0.38);
      this.intakeDelay.write(plenumWave);
      intakeOut =
        this.intakeBp.process(plenumWave) *
        cfg.intakeRoar *
        vp.intakeBoost *
        throttleOpen *
        (0.42 + rpmNorm * 0.68) *
        0.82;
    }

    // 10. Mechanical Block Knock, Valvetrain Zing & Diesel Clatter
    const mechOut = this.knockBp.process(knockSum * normCyl) * (cfg.isDiesel ? 1.15 : 0.44);

    // 11. Tasteful, Realistic Forced Induction (NEVER drowns out the engine!)
    let inductionOut = 0;
    if (cfg.inductionType === 'turbo' && this.running) {
      const boostNorm = Math.max(0, Math.min(1, this.sBoost / Math.max(0.5, cfg.boostMaxBar)));
      const spoolFreq = 1650 + boostNorm * 3050 + rpmNorm * 650;
      this.turboPhase += 2 * Math.PI * spoolFreq * this.dt;
      if (this.turboPhase > 6283.18) this.turboPhase -= 6283.18;

      const turboLimiterDip = 0.36 + 0.64 * this.limiterGate;
      const turbineWhistle =
        (Math.sin(this.turboPhase) * 0.75 + Math.sin(this.turboPhase * 1.5) * 0.18) *
        Math.pow(boostNorm, 1.35) *
        (cfg.isDiesel ? 0.05 : 0.034) *
        turboLimiterDip;
      const chargeAir = this.turboAirBp.process(pinkGas) * Math.pow(boostNorm, 1.4) * 0.068 * turboLimiterDip;
      inductionOut += turbineWhistle + chargeAir;

      if (this.bovEnv > 0.004) {
        const decay = cfg.bovStyle === 'flutter' ? 3.2 : 5.6;
        this.bovEnv *= Math.exp(-decay * this.dt);
        const bovTone = this.bovBp.process(pinkGas * 1.3 + white * 0.3);
        if (cfg.bovStyle === 'flutter') {
          const flutterHz = 12 + this.bovEnv * 9;
          this.bovFlutterPhase += 2 * Math.PI * flutterHz * this.dt;
          const chop = Math.pow(0.5 + 0.5 * Math.sin(this.bovFlutterPhase), 2.4);
          inductionOut += bovTone * this.bovEnv * chop * 0.58;
        } else {
          inductionOut += bovTone * this.bovEnv * 0.45;
        }
      }
    } else if (cfg.inductionType === 'supercharger' && this.running) {
      const scFreq = 680 + rpmNorm * 3150;
      this.scPhase += 2 * Math.PI * scFreq * this.dt;
      if (this.scPhase > 6283.18) this.scPhase -= 6283.18;
      const scGain =
        (0.015 + this.sThrottle * 0.042 + this.sLoad * 0.024) * (0.3 + rpmNorm * 0.78) * vp.scWhineBoost;
      inductionOut += (Math.sin(this.scPhase) * 0.74 + Math.sin(this.scPhase * 2) * 0.26) * scGain;
    }

    // 11b. Mechanical Defects & Impending Engine Failure Acoustic Engine
    // (Rod bearing knock, valvetrain lifter tick/chain rattle, belt squeal, exhaust manifold leak, dry metal grind!)
    let defectOutL = 0;
    let defectOutR = 0;

    if (this.running && effectiveRpm > 100) {
      // Helper for crossing a specific crank angle inside [0, cycleDeg)
      const angleCrossed = (ang) => {
        const a = ang % this.cycleDeg;
        return wrapped ? a >= prevCrank || a < nextCrank : a >= prevCrank && a < nextCrank;
      };

      // A) ROD KNOCK / SPUN BEARING ("Стук шатуна / провернуло вкладыш" — loud hollow metallic ТУК-ТУК-ТУК!)
      if (rodKnockSev > 0.02) {
        const hitPrimary = angleCrossed(0) || (this.cycleDeg >= 720 && angleCrossed(360));
        const hitSecondary = angleCrossed(180) || (this.cycleDeg >= 720 && angleCrossed(540));
        if (hitPrimary || (hitSecondary && rodKnockSev > 0.25)) {
          this.rodKnockAge = 0;
          // Loudest under mid/high RPM and sudden throttle unload/transitions (real spun-bearing physics!)
          const unloadSurge = Math.min(0.65, Math.abs(thrDeriv) * 0.18 + (1 - this.sLoad) * 0.22);
          const rpmDrive = 0.52 + rpmNorm * 0.95;
          this.rodKnockAmp =
            rodKnockSev * rpmDrive * (0.75 + unloadSurge) * (hitPrimary ? 1.0 : 0.62) * (0.9 + this.nextRand() * 0.2);
          this.rodKnockPitch = (0.92 + this.nextRand() * 0.16) * (0.86 + (1 - Math.min(1, cfg.displacementL / 8)) * 0.24);
        }
        if (this.rodKnockAge < 0.065 && this.rodKnockAmp > 0.004) {
          this.rodKnockAge += this.dt;
          const t = this.rodKnockAge;
          const p = this.rodKnockPitch;
          // Hollow cast-iron crankcase thud + steel-on-steel connecting-rod journal slap
          const thud = Math.sin(2 * Math.PI * 430 * p * t) * Math.exp(-t * 92) * 0.85;
          const metal =
            (Math.sin(2 * Math.PI * 1140 * p * t) * 0.72 + Math.sin(2 * Math.PI * 2380 * p * t) * 0.45) *
            Math.exp(-t * 170);
          const impact = white * Math.exp(-t * 420) * 0.62;
          const knockRaw = (thud + metal + impact) * this.rodKnockAmp;
          const knockSig = (this.rodKnockBp.process(knockRaw) * 1.55 + thud * this.rodKnockAmp * 0.55) * 0.85;
          defectOutL += knockSig;
          defectOutR += knockSig * 0.92;
        }
      }

      // B) VALVETRAIN LIFTER TICK & TIMING CHAIN RATTLE ("Цокот клапанов / гидрики / цепь ГРМ")
      if (tickSev > 0.02) {
        const hitLifter =
          angleCrossed(42) ||
          (this.cycleDeg >= 720 && (angleCrossed(282) || (tickSev > 0.45 && angleCrossed(522)))) ||
          (this.cycleDeg <= 360 && angleCrossed(210));
        if (hitLifter) {
          this.tickAge = 0;
          this.tickAmp = tickSev * (0.55 + rpmNorm * 0.55) * (0.85 + this.nextRand() * 0.3);
          this.tickPitch = 0.9 + this.nextRand() * 0.22;
        }
        if (this.tickAge < 0.018 && this.tickAmp > 0.004) {
          this.tickAge += this.dt;
          const t = this.tickAge;
          const p = this.tickPitch;
          const tap =
            (Math.sin(2 * Math.PI * 3680 * p * t) * 0.55 +
              Math.sin(2 * Math.PI * 5450 * p * t) * 0.38 +
              white * 0.78) *
            Math.exp(-t * 480) *
            this.tickAmp;
          const tickSig = this.tickBp.process(tap) * 1.45;
          defectOutL += tickSig * 0.92;
          defectOutR += tickSig * 1.05;
        }
        // Loose timing chain metallic slap buzz on decel/high RPM
        if (tickSev > 0.35) {
          const chainEnv = (0.35 + Math.max(0, -rpmDeriv / 4500) * 0.9 + rpmNorm * 0.35) * (tickSev - 0.3);
          const chainMod = Math.pow(0.5 + 0.5 * Math.sin(crankRad * 6.0), 3);
          const chainSig = this.tickBp.process(white * chainMod) * chainEnv * 0.34;
          defectOutL += chainSig;
          defectOutR += chainSig;
        }
      }

      // C) SERPENTINE BELT SQUEAL / DYING PULLEY BEARING ("Свист ремня / ролик")
      if (squealSev > 0.02) {
        const rpmSlip = Math.min(1.1, Math.abs(rpmDeriv) / 3600);
        const targetSlip = Math.min(
          1.25,
          squealSev * (0.32 + idleFactor * 0.48 + this.throttleSurge * 0.9 + rpmSlip * 0.72)
        );
        this.squealEnv += (targetSlip - this.squealEnv) * (targetSlip > this.squealEnv ? 0.012 : 0.0028);
        this.squealLfoPhase += 2 * Math.PI * (12.5 + rpmNorm * 11.5) * this.dt;
        if (this.squealLfoPhase > 6283.18) this.squealLfoPhase -= 6283.18;
        const warble = Math.sin(this.squealLfoPhase) * 115 + Math.sin(this.squealLfoPhase * 2.37) * 48;
        const squealHz = Math.min(this.sr * 0.4, 2720 + rpmNorm * 880 + warble);
        this.squealPhase += 2 * Math.PI * squealHz * this.dt;
        if (this.squealPhase > 6283.18) this.squealPhase -= 6283.18;
        // Slipping rubber cuts intermittently like a real glazed belt!
        const slipGate = Math.pow(0.55 + 0.45 * Math.sin(this.squealLfoPhase * 0.42), 1.6);
        const squealRaw =
          (Math.sin(this.squealPhase) * 0.68 +
            Math.sin(this.squealPhase * 2.0 + 0.4) * 0.24 +
            white * 0.18) *
          this.squealEnv *
          slipGate;
        const squealSig = this.squealBp.process(squealRaw) * 0.32;
        defectOutL += squealSig * 1.08;
        defectOutR += squealSig * 0.86;
      }

      // D) BLOWN EXHAUST MUFFLER / CRACKED MANIFOLD LEAK ("Пробит глушитель / трещина коллектора")
      if (leakSev > 0.02) {
        const rawLeak = this.leakBp.process(
          (acL + acR) * 0.72 + (pinkGas * 0.65 + white * 0.35) * (0.25 + normBurst * 0.75)
        );
        const leakFlutter = Math.tanh(rawLeak * (2.6 + leakSev * 2.8)) * leakSev * (0.62 + this.sLoad * 0.45);
        defectOutL += leakFlutter * 1.15;
        defectOutR += leakFlutter * 1.05;
      }

      // E) DRY METAL BEARING GRIND & DYING TURBO SIREN — "СКОРО КЛИН!" (terrifying impending seizure!)
      if (grindSev > 0.02) {
        this.grindLfoPhase += 2 * Math.PI * (5.2 + rpmNorm * 14.0) * this.dt;
        if (this.grindLfoPhase > 6283.18) this.grindLfoPhase -= 6283.18;
        const wobble = Math.sin(this.grindLfoPhase) * 95 + Math.sin(this.grindLfoPhase * 3.1) * 55;
        const sirenHz = Math.min(this.sr * 0.4, 540 + rpmNorm * 2350 + wobble);
        this.grindPhase += 2 * Math.PI * sirenHz * this.dt;
        if (this.grindPhase > 6283.18) this.grindPhase -= 6283.18;

        // Track harsh metallic scraping bandpass frequency erratically
        if ((this.ctrlCounter & 31) === 0) {
          const scrapeCenter = Math.min(this.sr * 0.38, 1250 + rpmNorm * 1550 + Math.sin(this.grindLfoPhase) * 420);
          this.grindBp.setBandpass(this.sr, Math.max(420, scrapeCenter), 2.5);
        }

        const drySiren =
          (Math.sin(this.grindPhase) * 0.55 + Math.sin(this.grindPhase * 1.49) * 0.32 + Math.sin(this.grindPhase * 2.71) * 0.18) *
          grindSev *
          (0.16 + rpmNorm * 0.28);
        const dryScrape =
          this.grindBp.process(white * (0.55 + 0.45 * Math.sin(this.grindPhase * 0.37))) *
          grindSev *
          (0.28 + rpmNorm * 0.52 + this.sLoad * 0.28);

        // Intermittent horrifying metal-chewing crunch spikes as bearings bind!
        if (this.crunchAge >= 0.035 && this.nextRand() < grindSev * (0.00045 + rpmNorm * 0.0014)) {
          this.crunchAge = 0;
          this.crunchAmp = grindSev * (0.55 + this.nextRand() * 0.55);
          this.crunchPitch = 0.75 + this.nextRand() * 0.6;
        }
        let crunchSig = 0;
        if (this.crunchAge < 0.045 && this.crunchAmp > 0.01) {
          this.crunchAge += this.dt;
          const ct = this.crunchAge;
          crunchSig =
            (Math.sin(2 * Math.PI * 1650 * this.crunchPitch * ct) * 0.5 +
              Math.sin(2 * Math.PI * 2890 * this.crunchPitch * ct) * 0.4 +
              white * 0.85) *
            Math.exp(-ct * 115) *
            this.crunchAmp *
            0.72;
        }

        const grindMix = drySiren + dryScrape + crunchSig;
        defectOutL += grindMix * 0.95;
        defectOutR += grindMix * 1.05;
      }
    }

    // 12. Microphone Perspective Acoustic Mix
    const mic = cfg.micPosition || 'chase';
    let wEx = 1.0;
    let wIn = 0.72;
    let wMech = 0.55;
    let wInd = 0.75;
    let wDef = 0.92;

    if (mic === 'exhaust') {
      wEx = 1.2;
      wIn = 0.24;
      wMech = 0.2;
      wInd = 0.5;
      wDef = 0.72;
    } else if (mic === 'cabin') {
      wEx = 0.8;
      wIn = 1.15;
      wMech = 0.65;
      wInd = 0.92;
      wDef = 0.85;
    } else if (mic === 'engine_bay') {
      wEx = 0.55;
      wIn = 1.3;
      wMech = 1.3;
      wInd = 1.08;
      wDef = 1.35;
    }

    // Dynamic headroom: breathing idle -> full resonant overrun coast-down -> thunderous WOT load surge!
    const dynamicGain =
      (0.45 + this.sLoad * 0.38 + this.sThrottle * 0.3 + rpmNorm * 0.24 + overrunFloor * 0.18) *
      (1 + leakSev * 0.24);

    let mixL =
      (exL * wEx + intakeOut * wIn + mechOut * wMech + inductionOut * wInd + defectOutL * wDef) *
        dynamicGain *
        this.engineEnv +
      starterOut;
    let mixR =
      (exR * wEx + intakeOut * wIn * 0.96 + mechOut * wMech * 1.04 + inductionOut * wInd + defectOutR * wDef) *
        dynamicGain *
        this.engineEnv +
      starterOut;

    mixL = this.micFilterL.process(this.outDcL.process(mixL));
    mixR = this.micFilterR.process(this.outDcR.process(mixR));

    const finalL = Math.tanh(mixL * 0.85) * this.masterGain;
    const finalR = Math.tanh(mixR * 0.85) * this.masterGain;

    outPair[0] = Number.isFinite(finalL) ? finalL : 0;
    outPair[1] = Number.isFinite(finalR) ? finalR : 0;
  }

  processSample() {
    this.processStereo(this._stereoScratch);
    return (this._stereoScratch[0] + this._stereoScratch[1]) * 0.5;
  }
}
