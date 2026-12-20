import React, { useMemo, useState } from 'react';
import { Check, Code2, Copy, Download, ExternalLink, Play, Terminal, Zap } from 'lucide-react';
import { ApiOutputFormat } from '../engine/apiService';
import { triggerFileDownload } from '../engine/exporter';
import { ENGINE_PRESETS } from '../engine/presets';
import { EngineConfig, ExportMode } from '../engine/types';
import { formatFileSizeLocalized, getPresetLocalized } from '../i18n';
import { useI18n } from '../i18n/I18nContext';
import { trackAnalyticsEvent } from '../lib/analytics';

interface AiToolsTabProps {
  config: EngineConfig;
  currentSeed: string;
  onPreviewAudio: (samples: Float32Array, sampleRate: number, onEnded?: () => void) => void;
}

type SnippetLang = 'curl' | 'python' | 'js' | 'mcp' | 'prompt';

const MODE_IDS: ExportMode[] = [
  'single_loop',
  'rpm_loop_pack',
  'dyno_sweep',
  'accel_run',
  'limiter_clip',
];

export const AiToolsTab: React.FC<AiToolsTabProps> = ({ config, currentSeed, onPreviewAudio }) => {
  const { lang, t } = useI18n();
  const [mode, setMode] = useState<ExportMode>('single_loop');
  const [format, setFormat] = useState<ApiOutputFormat>('wav');
  const [sampleRate, setSampleRate] = useState<22050 | 44100 | 48000>(44100);
  const [rpm, setRpm] = useState<number>(() => Math.round((config.idleRpm + config.redlineRpm) * 0.48));
  const [snippetLang, setSnippetLang] = useState<SnippetLang>('curl');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    status: number;
    elapsedMs: number;
    sizeBytes: number;
    contentType: string;
    filename: string;
    previewText?: string;
    rawBytes?: Uint8Array;
  } | null>(null);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
  const safeRpm = Math.max(config.idleRpm, Math.min(config.redlineRpm - 80, rpm));
  const localizedPreset = getPresetLocalized(config, lang);

  const getUrl = useMemo(() => {
    const params = new URLSearchParams({
      seed: currentSeed,
      mode,
      format,
      sampleRate: String(sampleRate),
      durationSec: mode === 'single_loop' ? '2' : mode === 'rpm_loop_pack' ? '1.5' : '4',
    });
    if (mode === 'single_loop') {
      params.set('rpm', String(safeRpm));
      params.set('load', '0.8');
    }
    return `${origin}/api/render?${params.toString()}`;
  }, [origin, currentSeed, mode, format, sampleRate, safeRpm]);

  const postBodyObj = useMemo(
    () => ({
      seed: currentSeed,
      preset: config.id,
      mode,
      format,
      rpm: mode === 'single_loop' ? safeRpm : undefined,
      load: 0.8,
      durationSec: mode === 'single_loop' ? 2.0 : mode === 'rpm_loop_pack' ? 1.5 : 4.0,
      sampleRate,
      bitDepth: 16,
    }),
    [currentSeed, config.id, mode, format, safeRpm, sampleRate]
  );

  const codeSnippet = useMemo(() => {
    const ext = format === 'wav' ? 'wav' : format === 'zip' ? 'zip' : 'json';
    const outFile = `${config.id}_${mode}.${ext}`;
    const bodyJson = JSON.stringify(postBodyObj, null, 2);

    if (snippetLang === 'curl') {
      return `# One-line GET render with exact Sound Seed:\ncurl -L "${getUrl}" -o "${outFile}"\n\n# Or POST JSON:\ncurl -X POST "${origin}/api/render" \\\n  -H "Content-Type: application/json" \\\n  -d '${JSON.stringify(postBodyObj)}' \\\n  -o "${outFile}"`;
    }

    if (snippetLang === 'python') {
      return `import requests\n\npayload = ${bodyJson.replace(/\btrue\b/g, 'True').replace(/\bfalse\b/g, 'False')}\nresp = requests.post("${origin}/api/render", json=payload, timeout=30)\nresp.raise_for_status()\n\nwith open("${outFile}", "wb") as f:\n    f.write(resp.content)\nprint("Saved:", "${outFile}", len(resp.content), "bytes")`;
    }

    if (snippetLang === 'js') {
      return `const res = await fetch("${origin}/api/render", {\n  method: "POST",\n  headers: { "Content-Type": "application/json" },\n  body: JSON.stringify(${bodyJson})\n});\nconst buffer = await res.arrayBuffer();\nconsole.log("Downloaded bytes:", buffer.byteLength);\n\n// Browser automation bridge:\n// const seed = window.MotorSynthAPI.getSeed();\n// await window.MotorSynthAPI.render({ seed, mode: "${mode}", format: "${format}" });`;
    }

    if (snippetLang === 'mcp') {
      return `# Model Context Protocol (MCP) JSON-RPC 2.0:\ncurl -X POST "${origin}/api/mcp" \\\n  -H "Content-Type: application/json" \\\n  -d '${JSON.stringify(
        {
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/call',
          params: {
            name: 'render_engine_audio',
            arguments: {
              seed: currentSeed,
              mode,
              rpm: mode === 'single_loop' ? safeRpm : undefined,
              durationSec: 1.5,
              format: 'json',
            },
          },
        },
        null,
        2
      )}'`;
    }

    return `You have access to the MotorSynth physical engine sound API (${ENGINE_PRESETS.length} presets + Sound Seeds):\n- Compact API guide: ${origin}/api/llms.txt\n- OpenAPI 3.1 schema: ${origin}/api/openapi.json\n- Function Calling / Tool JSON (JSON Schema / MCP): ${origin}/api/tools.json\n- MCP server (JSON-RPC 2.0): POST ${origin}/api/mcp\n\nCurrent Engine: ${localizedPreset.name}\nSound Seed: ${currentSeed}\nDirect download URL:\n${getUrl}`;
  }, [snippetLang, format, config.id, currentSeed, localizedPreset.name, mode, postBodyObj, getUrl, origin, safeRpm]);

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // Fallback ignored silently
    }
  };

  const handleLiveApiTest = async () => {
    setTesting(true);
    setTestResult(null);
    const t0 = performance.now();
    try {
      const res = await fetch('/api/render', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(postBodyObj),
      });
      const elapsedMs = Math.round(performance.now() - t0);
      const contentType = res.headers.get('content-type') || 'application/octet-stream';
      const disp = res.headers.get('content-disposition') || '';
      const fnMatch = disp.match(/filename="([^"]+)"/);
      const fallbackExt = format === 'wav' ? 'wav' : format === 'zip' ? 'zip' : 'json';
      const filename = fnMatch ? fnMatch[1] : `${config.id}_${mode}.${fallbackExt}`;

      const buf = await res.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let previewText: string | undefined;
      if (contentType.includes('json')) {
        const decoded = new TextDecoder().decode(bytes);
        previewText = decoded.length > 420 ? `${decoded.slice(0, 420)}…` : decoded;
      }

      setTestResult({
        ok: res.ok,
        status: res.status,
        elapsedMs,
        sizeBytes: bytes.byteLength,
        contentType,
        filename,
        previewText,
        rawBytes: bytes,
      });
      void trackAnalyticsEvent({
        eventType: 'api_test',
        presetId: config.id,
        presetName: localizedPreset.name,
        mode,
        source: 'api_tab',
        lang,
      });
    } catch {
      setTestResult({
        ok: false,
        status: 0,
        elapsedMs: Math.round(performance.now() - t0),
        sizeBytes: 0,
        contentType: 'text/plain',
        filename: 'error.txt',
        previewText: t.aiTab.networkError,
      });
    } finally {
      setTesting(false);
    }
  };

  const handlePlayWavResult = () => {
    if (!testResult?.rawBytes || !testResult.contentType.includes('audio/wav')) return;
    const bytes = testResult.rawBytes;
    if (bytes.byteLength < 44) return;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const sr = view.getUint32(24, true);
    const bits = view.getUint16(34, true);
    const dataLen = view.getUint32(40, true);
    const count = Math.min(Math.floor((bytes.byteLength - 44) / (bits / 8)), Math.floor(dataLen / (bits / 8)));
    const samples = new Float32Array(count);
    let offset = 44;
    if (bits === 16) {
      for (let i = 0; i < count; i++) {
        samples[i] = view.getInt16(offset, true) / 32768;
        offset += 2;
      }
    } else {
      for (let i = 0; i < count; i++) {
        const b0 = bytes[offset];
        const b1 = bytes[offset + 1];
        const b2 = bytes[offset + 2];
        let v = b0 | (b1 << 8) | (b2 << 16);
        if (v & 0x800000) v |= ~0xffffff;
        samples[i] = v / 8388608;
        offset += 3;
      }
    }
    onPreviewAudio(samples, sr);
  };

  const discoveryLinks = [
    { key: 'llms', label: 'llms.txt', desc: t.aiTab.llmsDesc, href: '/api/llms.txt' },
    { key: 'openapi', label: 'OpenAPI 3.1', desc: t.aiTab.openapiDesc, href: '/api/openapi.json' },
    { key: 'tools', label: 'AI Tools JSON', desc: t.aiTab.toolsDesc, href: '/api/tools.json' },
    { key: 'presets', label: 'Presets JSON', desc: t.aiTab.presetsDesc, href: '/api/presets' },
  ];

  const formatLabels: { id: ApiOutputFormat; label: string }[] = [
    { id: 'wav', label: t.aiTab.formatWav },
    { id: 'zip', label: t.aiTab.formatZip },
    { id: 'json', label: t.aiTab.formatJson },
    { id: 'manifest', label: t.aiTab.formatManifest },
  ];

  return (
    <div className="space-y-5">
      {/* Discovery Endpoints for AI Agents */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-200">{t.aiTab.discoveryTitle}</span>
          <span className="text-[11px] font-mono-num text-emerald-400">REST · MCP JSON-RPC 2.0 · Browser API</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {discoveryLinks.map((item) => (
            <div
              key={item.key}
              className="bg-[#0D1017] border border-[#232836] rounded p-2.5 flex flex-col justify-between gap-2"
            >
              <div>
                <div className="text-xs font-semibold text-slate-100 font-mono-num">{item.label}</div>
                <div className="text-[11px] text-slate-400">{item.desc}</div>
              </div>
              <div className="flex items-center gap-1.5">
                <a
                  href={item.href}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] bg-[#161B26] border border-[#2A3142] text-slate-200 hover:border-amber-500"
                >
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  {t.aiTab.open}
                </a>
                <button
                  type="button"
                  onClick={() => handleCopy(`${origin}${item.href}`, item.key)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] bg-[#161B26] border border-[#2A3142] text-slate-300 hover:border-amber-500 cursor-pointer"
                >
                  {copiedKey === item.key ? (
                    <Check className="w-3 h-3 text-emerald-400" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3 h-3" aria-hidden="true" />
                  )}
                  URL
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Interactive API Request Builder */}
      <div className="bg-[#0D1017] border border-[#1E2432] rounded p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold text-slate-200">
            {t.aiTab.builderTitle} · <span className="text-amber-400 font-mono-num">{config.id}</span>
          </div>
          <span className="text-[11px] text-slate-400">{t.aiTab.builderNote}</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <label htmlFor="api-mode-select" className="block text-[11px] font-medium text-slate-300">
              {t.aiTab.modeLabel}
            </label>
            <select
              id="api-mode-select"
              value={mode}
              onChange={(e) => {
                const nextMode = e.target.value as ExportMode;
                setMode(nextMode);
                if (nextMode === 'rpm_loop_pack' && format === 'wav') setFormat('zip');
              }}
              className="w-full bg-[#0A0C10] border border-[#2A3142] rounded px-2.5 py-2 text-xs text-slate-100"
            >
              {MODE_IDS.map((modeId) => (
                <option key={modeId} value={modeId}>
                  {t.enums.exportModes[modeId].short}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="api-format-select" className="block text-[11px] font-medium text-slate-300">
              {t.aiTab.formatLabel}
            </label>
            <select
              id="api-format-select"
              value={format}
              onChange={(e) => setFormat(e.target.value as ApiOutputFormat)}
              className="w-full bg-[#0A0C10] border border-[#2A3142] rounded px-2.5 py-2 text-xs text-slate-100"
            >
              {formatLabels.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="api-sr-select" className="block text-[11px] font-medium text-slate-300">
              {t.aiTab.srLabel}
            </label>
            <select
              id="api-sr-select"
              value={sampleRate}
              onChange={(e) => setSampleRate(Number(e.target.value) as 22050 | 44100 | 48000)}
              className="w-full bg-[#0A0C10] border border-[#2A3142] rounded px-2.5 py-2 text-xs text-slate-100 font-mono-num"
            >
              <option value={22050}>{t.aiTab.srFast}</option>
              <option value={44100}>{t.aiTab.srStd}</option>
              <option value={48000}>{t.aiTab.srStudio}</option>
            </select>
          </div>
        </div>

        {mode === 'single_loop' && (
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-slate-300">
              <label htmlFor="api-rpm-slider">{t.aiTab.targetRpm}</label>
              <span className="font-mono-num text-amber-400">
                {safeRpm} {t.units.rpm}
              </span>
            </div>
            <input
              id="api-rpm-slider"
              type="range"
              min={config.idleRpm}
              max={config.redlineRpm - 80}
              step={50}
              value={safeRpm}
              onChange={(e) => setRpm(Number(e.target.value))}
              className="dyno-slider w-full"
            />
          </div>
        )}

        {/* Direct GET URL preview + Live Test Actions */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={handleLiveApiTest}
            disabled={testing}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded text-xs font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 disabled:opacity-50 cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5" aria-hidden="true" />
            {testing ? t.aiTab.testing : t.aiTab.testApiNow}
          </button>

          <a
            href={getUrl}
            download
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded text-xs font-medium bg-[#161B26] border border-[#2A3142] text-slate-100 hover:border-amber-500"
          >
            <Download className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
            {t.aiTab.downloadGet}
          </a>

          <button
            type="button"
            onClick={() => handleCopy(getUrl, 'get-url')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded text-xs font-medium bg-[#11141B] border border-[#232836] text-slate-300 hover:text-slate-100 hover:border-[#3A445C] cursor-pointer"
          >
            {copiedKey === 'get-url' ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
            ) : (
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            {t.aiTab.copyUrl}
          </button>
        </div>

        {/* Live API Test Output */}
        {testResult && (
          <div
            data-testid="api-test-result"
            className={`rounded border p-3 text-xs space-y-2 ${
              testResult.ok
                ? 'bg-emerald-950/20 border-emerald-500/40 text-slate-200'
                : 'bg-red-950/25 border-red-500/40 text-red-200'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-mono-num flex items-center gap-2">
                <span className={testResult.ok ? 'text-emerald-400 font-semibold' : 'text-red-400 font-semibold'}>
                  HTTP {testResult.status}
                </span>
                <span className="text-slate-400">·</span>
                <span>
                  {testResult.elapsedMs} {t.units.ms}
                </span>
                <span className="text-slate-400">·</span>
                <span>{formatFileSizeLocalized(testResult.sizeBytes, t)}</span>
                <span className="text-slate-400">·</span>
                <span className="text-sky-400">{testResult.contentType.split(';')[0]}</span>
              </div>

              {testResult.ok && testResult.rawBytes && (
                <div className="flex items-center gap-2">
                  {testResult.contentType.includes('audio/wav') && (
                    <button
                      type="button"
                      onClick={handlePlayWavResult}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#161B26] border border-[#2A3142] text-slate-100 hover:border-amber-500 cursor-pointer"
                    >
                      <Play className="w-3 h-3 text-amber-400" aria-hidden="true" />
                      {t.aiTab.listen}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      triggerFileDownload(testResult.rawBytes!, testResult.filename, testResult.contentType)
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-500 text-slate-950 font-semibold hover:bg-amber-400 cursor-pointer"
                  >
                    <Download className="w-3 h-3" aria-hidden="true" />
                    {t.aiTab.saveFile} {testResult.filename}
                  </button>
                </div>
              )}
            </div>

            {testResult.previewText && (
              <pre className="text-[11px] font-mono-num bg-[#090B10] border border-[#1E2432] rounded p-2.5 overflow-x-auto text-slate-300 whitespace-pre-wrap break-all">
                {testResult.previewText}
              </pre>
            )}
          </div>
        )}
      </div>

      {/* Ready-to-Copy Snippets for AI Agents & Scripts */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div role="tablist" aria-label={t.aiTab.snippetAria} className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'curl', label: 'cURL', icon: Terminal },
                { id: 'python', label: 'Python', icon: Code2 },
                { id: 'js', label: 'JavaScript', icon: Code2 },
                { id: 'mcp', label: 'MCP JSON-RPC', icon: Zap },
                { id: 'prompt', label: t.aiTab.aiPromptTab, icon: Code2 },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={snippetLang === tab.id}
                onClick={() => setSnippetLang(tab.id)}
                className={`px-2.5 py-1.5 rounded text-[11px] font-medium border transition-colors cursor-pointer ${
                  snippetLang === tab.id
                    ? 'bg-amber-500/15 border-amber-500 text-amber-300'
                    : 'bg-[#0D1017] border-[#232836] text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => handleCopy(codeSnippet, 'snippet')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium bg-[#161B26] border border-[#2A3142] text-slate-200 hover:border-amber-500 cursor-pointer"
          >
            {copiedKey === 'snippet' ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                {t.aiTab.copied}
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                {t.aiTab.copyCode}
              </>
            )}
          </button>
        </div>

        <pre className="bg-[#090B10] border border-[#1E2432] rounded p-3.5 text-[11px] leading-relaxed font-mono-num text-slate-200 overflow-x-auto max-h-56">
          <code>{codeSnippet}</code>
        </pre>

        <p className="text-[11px] text-slate-400">{t.aiTab.bridgeNote}</p>
      </div>
    </div>
  );
};
