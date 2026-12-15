import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Dices,
  Fingerprint,
  Link2,
  Play,
  Save,
  Trash2,
} from 'lucide-react';
import type { SavedSoundSeed } from '../engine/storage';
import { generateRandomSeedCode } from '../engine/soundSeed';
import { useI18n } from '../i18n/I18nContext';

interface SoundSeedPanelProps {
  currentSeed: string;
  savedSeeds: SavedSoundSeed[];
  onLoadSeed: (
    seedStr: string,
    autoPlay: boolean
  ) => { ok: boolean; kind?: 'exact' | 'generated'; error?: string };
  onSaveSeed: (name: string, seedStr: string) => void;
  onDeleteSeed: (id: string) => void;
}

export const SoundSeedPanel: React.FC<SoundSeedPanelProps> = ({
  currentSeed,
  savedSeeds,
  onLoadSeed,
  onSaveSeed,
  onDeleteSeed,
}) => {
  const { t } = useI18n();
  const [inputSeed, setInputSeed] = useState(currentSeed);
  const [seedName, setSeedName] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  useEffect(() => {
    setInputSeed(currentSeed);
  }, [currentSeed]);

  const copyText = async (value: string, id: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
    } catch {
      // Clipboard may be restricted in non-HTTPS contexts
    }
  };

  const handleLoadAndPlay = (seedStr: string, autoPlay: boolean) => {
    const trimmed = seedStr.trim();
    if (!trimmed) return;
    const res = onLoadSeed(trimmed, autoPlay);
    if (!res.ok) {
      setStatusMsg({ type: 'err', text: res.error || t.seed.invalidSeed });
    } else {
      const kindLabel =
        res.kind === 'generated' ? t.seed.kindGenerated : t.seed.kindExact;
      setStatusMsg({
        type: 'ok',
        text: `${t.seed.loadedNotice} (${kindLabel})`,
      });
      setTimeout(() => {
        setStatusMsg((prev) => (prev?.type === 'ok' ? null : prev));
      }, 2600);
    }
  };

  const handleRandomSeed = () => {
    const randomCode = generateRandomSeedCode();
    setInputSeed(randomCode);
    handleLoadAndPlay(randomCode, true);
  };

  const handleShareUrl = () => {
    const url = new URL(window.location.href);
    url.searchParams.set('seed', currentSeed);
    void copyText(url.toString(), 'share');
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const targetSeed = inputSeed.trim() || currentSeed;
    onSaveSeed(seedName.trim(), targetSeed);
    setSeedName('');
  };

  return (
    <section
      aria-label={t.seed.sectionAria}
      className="bg-[#12161E] border border-[#242B38] rounded-xl p-4 flex flex-col gap-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Fingerprint className="w-4 h-4 text-[#FF6B1A] shrink-0" />
          <div className="min-w-0">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#E6ECF5]">
              {t.seed.title}
            </h2>
            <p className="text-[11px] text-[#8E9BB0] truncate">{t.seed.subtitle}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleRandomSeed}
            className="h-7 px-2.5 rounded-md bg-[#1C222E] hover:bg-[#242C3B] border border-[#2D3648] text-[#E6ECF5] text-[11px] font-medium flex items-center gap-1.5 transition-colors"
          >
            <Dices className="w-3.5 h-3.5 text-[#FF6B1A]" />
            {t.seed.randomSeed}
          </button>
          <button
            type="button"
            onClick={() => void copyText(currentSeed, 'current')}
            className="h-7 px-2.5 rounded-md bg-[#1C222E] hover:bg-[#242C3B] border border-[#2D3648] text-[#E6ECF5] text-[11px] font-medium flex items-center gap-1.5 transition-colors"
          >
            {copiedId === 'current' ? (
              <Check className="w-3.5 h-3.5 text-[#38BDF8]" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-[#8E9BB0]" />
            )}
            {copiedId === 'current' ? t.seed.copied : t.seed.copySeed}
          </button>
          <button
            type="button"
            onClick={handleShareUrl}
            className="h-7 px-2.5 rounded-md bg-[#1C222E] hover:bg-[#242C3B] border border-[#2D3648] text-[#E6ECF5] text-[11px] font-medium flex items-center gap-1.5 transition-colors"
          >
            {copiedId === 'share' ? (
              <Check className="w-3.5 h-3.5 text-[#38BDF8]" />
            ) : (
              <Link2 className="w-3.5 h-3.5 text-[#8E9BB0]" />
            )}
            {copiedId === 'share' ? t.seed.copied : t.seed.shareLink}
          </button>
        </div>
      </div>

      {/* Live Seed input + Load & Play */}
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          value={inputSeed}
          onChange={(e) => {
            setInputSeed(e.target.value);
            if (statusMsg?.type === 'err') setStatusMsg(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleLoadAndPlay(inputSeed, true);
            }
          }}
          placeholder={t.seed.inputPlaceholder}
          aria-label={t.seed.inputAria}
          spellCheck={false}
          className="flex-1 min-w-0 h-9 px-3 rounded-lg bg-[#0B0D12] border border-[#242B38] focus:border-[#FF6B1A] focus:outline-none text-xs font-mono text-[#E6ECF5] placeholder-[#5A6577]"
        />
        <button
          type="button"
          onClick={() => handleLoadAndPlay(inputSeed, true)}
          className="h-9 px-3.5 rounded-lg bg-[#FF6B1A] hover:bg-[#FF7B33] text-[#0B0D12] text-xs font-semibold flex items-center justify-center gap-1.5 shrink-0 transition-colors"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          {t.seed.playSeed}
        </button>
      </div>

      {statusMsg && (
        <div
          role="status"
          className={`text-[11px] px-2.5 py-1.5 rounded-md border ${
            statusMsg.type === 'err'
              ? 'bg-[#EF4444]/10 border-[#EF4444]/40 text-[#FCA5A5]'
              : 'bg-[#38BDF8]/10 border-[#38BDF8]/30 text-[#7DD3FC]'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      {/* Save current seed + Saved seeds list */}
      <div className="pt-2 border-t border-[#1D2330] flex flex-col gap-2">
        <form onSubmit={handleSave} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={seedName}
            onChange={(e) => setSeedName(e.target.value)}
            placeholder={t.seed.saveNamePlaceholder}
            aria-label={t.seed.saveNamePlaceholder}
            className="flex-1 min-w-0 h-8 px-2.5 rounded-md bg-[#0B0D12] border border-[#242B38] focus:border-[#38BDF8] focus:outline-none text-xs text-[#E6ECF5] placeholder-[#5A6577]"
          />
          <button
            type="submit"
            className="h-8 px-3 rounded-md bg-[#1C222E] hover:bg-[#242C3B] border border-[#2D3648] text-[#E6ECF5] text-xs font-medium flex items-center justify-center gap-1.5 shrink-0 transition-colors"
          >
            <Save className="w-3.5 h-3.5 text-[#38BDF8]" />
            {t.seed.saveSeed}
          </button>
        </form>

        <div className="flex items-center justify-between">
          <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8E9BB0]">
            {t.seed.savedTitle} ({savedSeeds.length})
          </span>
        </div>

        {savedSeeds.length === 0 ? (
          <p className="text-[11px] text-[#64748B]">{t.seed.noSaved}</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 max-h-36 overflow-y-auto pr-0.5">
            {savedSeeds.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#0B0D12] border border-[#1E2430] hover:border-[#2E384B] transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-[#E6ECF5] truncate">
                    {item.name}
                  </div>
                  <div className="text-[10px] font-mono text-[#64748B] truncate">
                    {item.seed}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleLoadAndPlay(item.seed, true)}
                    aria-label={`${t.seed.playSavedAria} ${item.name}`}
                    title={t.seed.playSeed}
                    className="w-7 h-7 rounded-md bg-[#FF6B1A]/15 hover:bg-[#FF6B1A] text-[#FF6B1A] hover:text-[#0B0D12] flex items-center justify-center transition-colors"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void copyText(item.seed, item.id)}
                    aria-label={`${t.seed.copySavedAria} ${item.name}`}
                    title={t.seed.copySeed}
                    className="w-7 h-7 rounded-md bg-[#161B24] hover:bg-[#242C3B] text-[#8E9BB0] hover:text-[#E6ECF5] flex items-center justify-center transition-colors"
                  >
                    {copiedId === item.id ? (
                      <Check className="w-3.5 h-3.5 text-[#38BDF8]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSeed(item.id)}
                    aria-label={`${t.seed.deleteSavedAria} ${item.name}`}
                    title={t.seed.deleteSavedAria}
                    className="w-7 h-7 rounded-md bg-[#161B24] hover:bg-[#EF4444]/20 text-[#64748B] hover:text-[#FCA5A5] flex items-center justify-center transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
