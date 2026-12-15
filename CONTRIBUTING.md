# Contributing to MotorSynth

Thank you for your interest in contributing to **MotorSynth** (by [devcheg.com](https://devcheg.com))!

## Getting Started

1. Fork the repository and clone your fork locally:
   ```bash
   git clone https://github.com/YOUR_USERNAME/motorsynth.git
   cd motorsynth
   npm install
   ```
2. Start the development server:
   ```bash
   npm run dev
   ```
3. Open `http://localhost:3000` to test your changes live.

## Ways to Contribute

- **New Engine Presets**: Add real-world engine configurations to `src/engine/presets.ts`, matching firing schedules/voiceprints in `src/engine/dspCore.js` if needed, and provide clean English copy in `src/i18n/presetTranslations.ts`.
- **Translations (i18n)**: Improve existing translations or add new languages under `src/i18n/` (`types.ts`, `localesCore.ts`, `localesGlobal.ts`, `presetTranslations.ts`, `index.ts`). English (`en`) is the canonical base language.
- **DSP & Physics Improvements**: Keep all pure DSP, physics, seed encoding, and export logic decoupled from React components under `src/engine/` so it remains fast and unit-testable.
- **Bug Fixes & UI Polish**: Open an issue with reproduction steps (and a `MS1-...` Sound Seed if audio-related) or submit a focused Pull Request.

## Verification Checklist Before Opening a PR

Please make sure all checks pass locally before submitting:

```bash
npm run lint
npm run build
npx tsx --test src/engine/engine.test.ts
```

- All unit tests in `src/engine/engine.test.ts` must pass.
- No TypeScript errors (`npm run lint`) or build failures (`npm run build`).
- Never commit `.env` files, API keys, or personal/private credentials.

## License

By contributing to MotorSynth, you agree that your contributions will be licensed under the repository's [MIT License](./LICENSE).
