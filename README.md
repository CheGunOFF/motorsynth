# MotorSynth — Physical ICE Engine Sound & RPM Synthesizer

[![Live Demo](https://img.shields.io/badge/Live%20Demo-motorsynth.ai.studio-F59E0B.svg)](https://motorsynth.ai.studio)
[![License: MIT](https://img.shields.io/badge/License-MIT-amber.svg)](./LICENSE)
[![Author](https://img.shields.io/badge/Author-devcheg.com-111827.svg)](https://devcheg.com)
[![Languages](https://img.shields.io/badge/Languages-10-2563EB.svg)](#key-features)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-devcheg-FFDD00.svg?logo=buymeacoffee&logoColor=000)](https://buymeacoffee.com/devcheg)

![MotorSynth cockpit: road preview, tachometer, speedometer, gear selector and pedals](./docs/preview.png)

**MotorSynth** (by [devcheg.com](https://devcheg.com)) is an interactive, physics-driven internal combustion engine (ICE) sound synthesizer, virtual dyno & acceleration bench, Sound Seed studio, and lossless game-audio exporter built with React, TypeScript, Express, and Web Audio `AudioWorklet`.

**Try the Live Demo:** [https://motorsynth.ai.studio](https://motorsynth.ai.studio)

> ☕ **MotorSynth is free.** I once needed tools like this myself, so I make them free for everyone. If it helps you, you can [buy me a coffee](https://buymeacoffee.com/devcheg) — ideally with a cinnamon bun :)

---

## About This Project

MotorSynth was conceived, designed, and directed by [devcheg.com](https://devcheg.com) — covering the concept, physical-audio design decisions, 39-engine preset catalog, Sound Seed architecture, failure-diagnostics feature set, and UI/UX direction. AI-assisted development tools (including Google AI Studio / Gemini) were used during implementation to help write and iterate on the code.

---

## Key Features

- **Real-Time Physical Engine DSP**: Per-cylinder firing schedules, primary header runner delays (including unequal-length Subaru UEL boxer rumble), exhaust waveguides, asymmetric shockwave saturation, forced induction (turbo spool, BOV flutter, supercharger whine), multi-stage starter motor synthesis, and ignition/fuel/soft rev limiters.
- **Driver's Cockpit**: Drive the engine like a car — engine START/STOP, N · D · M gear selector (automatic or manual 6-speed, `Q` / `E` to shift), gas and brake pedals (`W` / `Space`, `S`), tachometer, speedometer, live gear display, launch control, and an automatic 0→max acceleration pull with 0–100 km/h timing.
- **39 Real-World Engine & Machinery Presets**: Iconic production & motorsport engines (Ford Mustang GT 5.0 Coyote & Shelby GT350 Voodoo, Subaru WRX STI EJ257, Mercedes-AMG C63 M156 & E63 M177, BMW M3 E46 S54 / M4 S58 / M5 E60 V10, Porsche 911 GT3, Nissan GT-R RB26/VR38, Dodge Hellcat, Audi RS, Ferrari, Lamborghini, Mazda RX-7 13B Rotary, Mazda 787B 4-rotor Le Mans, 3.0L V10 Formula 1 at 18,500 RPM, 8.0L W16 quad-turbo hypercar) plus Harley-Davidson V-Twin and Yamaha YZF-R1 crossplane motorcycles, a 15.0L turbo-diesel semi truck, monster trucks, farm tractors, heavy crawler bulldozers, 2-stroke chainsaw, moped, and gas generator. Browse them with the ‹ › arrows above the road preview.
- **Sound Lab & Voiceprint Morphing**: Blend any two real-world engine voiceprints (`A ↔ B`), shape 3-band EQ (Sub Bass, Mid Growl, Metallic Rasp), sub-harmonic rumble, exhaust rip, saturation, and formant pitch shift, or invent new motors with 3 procedural randomizers — optionally constrained by category (car, motorcycle, truck, tractor, monster truck, tools), fuel, layout, cylinder count, displacement, and induction.
- **Engine Defects & Failure Diagnostics**: Simulate ignition misfire, rod / spun bearing knock, valvetrain lifter tick & timing chain rattle, serpentine belt squeal, blown exhaust leak, and dry bearing seizure grind — coupled with realistic torque loss, overheating, smoke, and Check Engine warnings.
- **Virtual Dyno & Side-Profile Road Bench**: Animated side-profile road preview, cylinder kinematics & firing order, live FFT exhaust spectrum analyzer with four mic perspectives (exterior, exhaust, cabin, engine bay), throttle lock, road grade, and dyno brake load.
- **10 Languages Built-In**: English (default), French, Russian, Spanish, German, Chinese, Japanese, Portuguese, Italian, and Korean.
- **Game Audio Export**: Render phase-locked seamless RPM loop packs (`.ZIP` + JSON manifest tailored for Unity, Unreal Engine, Godot, FMOD, and Wwise), single RPM loops, dyno sweeps, full acceleration runs, and rev-limiter clips as 16-bit or 24-bit `.WAV`.

---

## Screenshots

| Engine faults & diagnostics | Exhaust spectrum & mic perspectives |
| --- | --- |
| ![Spun rod bearing fault with engine health, torque loss and Check Engine warning](./docs/faults.png) | ![Waveform and FFT exhaust spectrum analyzer](./docs/spectrum.png) |
| **Engines & machinery library (39)** | **Game engine audio exporter** |
| ![Library of 39 real-world engine and machinery presets](./docs/engines.png) | ![WAV / ZIP export for Unity, Unreal, Godot, FMOD and Wwise](./docs/export.png) |

---

## Sound Seeds (`MS1-...`)

![MotorSynth Exhaust Spectrum Analyzer and Sound Seed Studio](./docs/sound-seed.png)

Every engine configuration — including cylinder layout, redline, exhaust, turbo, Sound Lab EQ, voiceprint morphing, and active mechanical defects — is encoded live into a compact, checksummed **Sound Seed** string (`MS1-...`).

- **Exact DNA Seeds (`MS1-...`)**: Save, copy, or share a seed to reproduce the exact same sound anywhere.
- **Deterministic Generator Seeds**: Paste any short code (`MS-7K4P-9X2M`), word (`drift-king`), or number (`42069`) to deterministically generate and replay the exact same custom engine every time.
- **Shareable URL Parameters**:
  - `?seed=MS1-...` or `?seed=drift-king` — loads the sound seed automatically on open.
  - `?lang=en` (`fr`, `ru`, `es`, `de`, `zh`, `ja`, `pt`, `it`, `ko`) — opens the interface directly in the selected language.
- **Local Saved Library**: Save favorite custom seeds in the browser (`localStorage`) for one-click replay, copy, or deletion.

---

## Quick Start

### Prerequisites

- **Node.js 20+** and **npm**

### Install & Run Locally

```bash
git clone https://github.com/CheGunOFF/motorsynth.git
cd motorsynth
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Express + Vite development server on port `3000` |
| `npm run build` | Build the production frontend bundle into `dist/` |
| `npm start` | Start the production Express server (`node server.ts`) |
| `npm run lint` | Run strict TypeScript typechecking (`tsc --noEmit`) |
| `npx tsx --test src/engine/engine.test.ts` | Run the full deterministic DSP, physics, Sound Seed, API, and i18n unit test suite |

---

## REST API & Automation / MCP Integration

MotorSynth exposes a built-in HTTP REST API and an **MCP (Model Context Protocol) JSON-RPC 2.0** endpoint so game pipelines, build scripts, and external automation tools can inspect presets and synthesize `.WAV` / `.ZIP` / Base64 JSON audio headlessly.

### Endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/presets` | List all 39 engine presets with acoustic & mechanical metadata |
| `GET` / `POST` | `/api/render` | Synthesize audio (`format=wav`, `zip`, or `json`) from a `preset` or `seed` |
| `POST` | `/api/batch` | Batch-render multiple engine clips into a single `.ZIP` archive or JSON payload |
| `POST` | `/api/mcp` | MCP JSON-RPC 2.0 server (`initialize`, `tools/list`, `tools/call`) |
| `GET` | `/api/openapi.json` | OpenAPI 3.1 specification |
| `GET` | `/api/tools.json` | Standard JSON function-calling / tool schema definitions |
| `GET` | `/api/llms.txt` | Compact plain-text API reference for CLI tools and integrations |

### Examples

Render a seamless loop from a real-world preset:

```bash
curl "http://localhost:3000/api/render?preset=subaru-wrx-sti&mode=single_loop&rpm=3500&load=0.8&durationSec=1.2&format=wav" -o subaru_3500rpm.wav
```

Render directly from a Sound Seed (`MS1-...` or custom phrase):

```bash
curl "http://localhost:3000/api/render?seed=drift-king&mode=single_loop&rpm=4500&durationSec=1.0&format=wav" -o drift_king.wav
```

A programmatic browser bridge is also exposed via `window.MotorSynthAPI` (`getSeed()`, `loadSeed(seed, autoPlay?)`, `listPresets()`, `getConfig()`, and endpoint discovery).

---

## Support ☕

MotorSynth is and will stay **free** — for hobby projects, game jams and commercial games alike. I built it because I once needed exactly this kind of tool and could not afford one.

If MotorSynth saves you time, you can say thanks with a coffee (and, if you are feeling generous, a cinnamon bun):

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-buymeacoffee.com%2Fdevcheg-FFDD00.svg?style=for-the-badge&logo=buymeacoffee&logoColor=000)](https://buymeacoffee.com/devcheg)

More free tools for games and graphics: [devcheg.com](https://devcheg.com).

---

## Contributing & Security

- Contributions are welcome — see [CONTRIBUTING.md](./CONTRIBUTING.md) for guidelines on adding presets, translations, and running tests.
- To report a security vulnerability, please follow [SECURITY.md](./SECURITY.md) or email **contact.devcheg@gmail.com**.

---

## License & Attribution

This project is licensed under the **MIT License** — see the [LICENSE](./LICENSE) file for full details.

- **Free for personal, educational, and commercial use**: You may use, modify, distribute, and integrate MotorSynth into commercial games, apps, and products.
- **Attribution required**: You must preserve the copyright notice (`Copyright (c) 2026 devcheg.com (https://devcheg.com)`) and credit **devcheg.com** in copies, distributions, or commercial products using this software.
- **Generated audio files**: `.WAV` and `.ZIP` audio packs rendered by MotorSynth are free to use in personal and commercial projects.

### Ready-to-Copy Commercial Credit Line

> Engine sound synthesis powered by **MotorSynth** by [devcheg.com](https://devcheg.com) (MIT License).

For licensing questions or inquiries, contact **contact.devcheg@gmail.com**.
