import React, { useEffect, useRef } from 'react';
import { getCycleDegrees } from '../engine/dspCore.js';
import { MIC_LABELS } from '../engine/presets';
import { DynoTelemetry, EngineConfig, MicPosition } from '../engine/types';
import { useI18n } from '../i18n/I18nContext';

interface SpectrumAnalyzerProps {
  getAnalyser: () => AnalyserNode | null;
  config: EngineConfig;
  telemetryRef: React.MutableRefObject<DynoTelemetry>;
  onMicChange: (mic: MicPosition) => void;
}

export const SpectrumAnalyzer: React.FC<SpectrumAnalyzerProps> = ({
  getAnalyser,
  config,
  telemetryRef,
  onMicChange,
}) => {
  const { t } = useI18n();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const configRef = useRef(config);
  const tRef = useRef(t);
  configRef.current = config;
  tRef.current = t;

  useEffect(() => {
    let rafId = 0;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const timeData = new Uint8Array(512);
    const freqData = new Uint8Array(512);

    const draw = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(280, Math.floor(rect.width));
      const h = Math.max(110, Math.floor(rect.height));

      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      ctx.fillStyle = '#0D1017';
      ctx.fillRect(0, 0, w, h);

      // Split horizontally: Left = Oscilloscope, Right = FFT Spectrum
      const splitX = Math.floor(w * 0.48);

      // Subtle grid lines
      ctx.strokeStyle = '#181D29';
      ctx.lineWidth = 1;
      for (let y = 24; y < h; y += 24) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      ctx.strokeStyle = '#232836';
      ctx.beginPath();
      ctx.moveTo(splitX, 0);
      ctx.lineTo(splitX, h);
      ctx.stroke();

      const analyser = getAnalyser();
      const tel = telemetryRef.current;
      const cfg = configRef.current;

      // Left: Time-domain Waveform
      ctx.strokeStyle = tel.limiterActive ? '#EF4444' : '#F59E0B';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      if (analyser && (tel.running || tel.cranking)) {
        analyser.getByteTimeDomainData(timeData);
        const count = timeData.length;
        for (let i = 0; i < count; i++) {
          const x = (i / (count - 1)) * (splitX - 10) + 5;
          const v = (timeData[i] - 128) / 128;
          const y = h / 2 + v * (h * 0.42);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
      } else {
        ctx.strokeStyle = '#334155';
        ctx.moveTo(5, h / 2);
        ctx.lineTo(splitX - 5, h / 2);
      }
      ctx.stroke();

      // Right: FFT Spectrum Bars (20Hz - 8kHz focus)
      const specX = splitX + 10;
      const specW = w - specX - 8;
      const barCount = 48;
      const barW = Math.max(2, specW / barCount - 2);

      if (analyser && (tel.running || tel.cranking)) {
        analyser.getByteFrequencyData(freqData);
        for (let b = 0; b < barCount; b++) {
          // Logarithmic bin distribution to emphasize rich bass & midrange exhaust harmonics
          const binIdx = Math.min(
            freqData.length - 1,
            Math.floor(Math.pow(b / barCount, 1.55) * 190) + 1
          );
          const mag = freqData[binIdx] / 255;
          const barH = Math.max(2, mag * (h - 24));
          const x = specX + b * (barW + 2);
          const y = h - 8 - barH;
          ctx.fillStyle = b < 12 ? '#F59E0B' : b < 30 ? '#38BDF8' : '#64748B';
          ctx.fillRect(x, y, barW, barH);
        }
      } else {
        ctx.fillStyle = '#1E2432';
        for (let b = 0; b < barCount; b++) {
          const x = specX + b * (barW + 2);
          ctx.fillRect(x, h - 10, barW, 2);
        }
      }

      // Corner coordinate labels
      const cycleDeg = getCycleDegrees(cfg.layout);
      const firingHz = ((tel.rpm / 60) * cfg.cylinders * 360) / cycleDeg;
      const loc = tRef.current;

      ctx.fillStyle = '#64748B';
      ctx.font = '500 10px JetBrains Mono, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(loc.spectrum.oscilloscope, 10, 15);
      ctx.fillText(loc.spectrum.fftSpectrum, specX, 15);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#94A3B8';
      ctx.fillText(`${loc.spectrum.fundFreq}: ${firingHz.toFixed(1)} ${loc.units.hz}`, w - 10, 15);

      ctx.restore();
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [getAnalyser, telemetryRef]);

  const activeMic: MicPosition = config.micPosition ?? 'chase';

  return (
    <section
      aria-label={t.spectrum.sectionAria}
      className="bg-[#11141B] border border-[#232836] rounded-lg p-4 space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-300">{t.spectrum.title}</span>
        <div role="group" aria-label={t.spectrum.micAria} className="inline-flex items-center gap-1 bg-[#0A0C10] border border-[#232836] rounded p-0.5">
          {(Object.keys(MIC_LABELS) as MicPosition[]).map((mic) => (
            <button
              key={mic}
              type="button"
              aria-pressed={activeMic === mic}
              onClick={() => onMicChange(mic)}
              className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeMic === mic
                  ? 'bg-amber-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {t.enums.mic[mic]}
            </button>
          ))}
        </div>
      </div>

      <div className="h-[104px] rounded border border-[#1E2432] overflow-hidden">
        <canvas
          ref={canvasRef}
          data-testid="spectrum-canvas"
          className="w-full h-full block"
          aria-label={t.spectrum.canvasAria}
        />
      </div>
    </section>
  );
};
