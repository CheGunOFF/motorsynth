import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { Coffee, Download, Lock, LogOut, RefreshCw, Sparkles, Users } from 'lucide-react';
import {
  AnalyticsDashboardData,
  AnalyticsEventType,
  fetchAnalyticsDashboard,
} from '../lib/analytics';
import { ADMIN_EMAIL, auth, googleProvider } from '../lib/firebase';
import { useI18n } from '../i18n/I18nContext';

function formatEventLabel(eventType: AnalyticsEventType, isRu: boolean): string {
  switch (eventType) {
    case 'export_generate':
      return isRu ? 'Генерация' : 'Generate';
    case 'export_download_zip':
      return isRu ? 'ZIP' : 'ZIP';
    case 'export_download_wav':
      return isRu ? 'WAV' : 'WAV';
    case 'export_download_manifest':
      return isRu ? 'JSON' : 'JSON';
    case 'coffee_click':
      return isRu ? 'Кофе' : 'Coffee';
    case 'coffee_skip':
      return isRu ? 'Без кофе' : 'No coffee';
    case 'lab_generate':
      return isRu ? 'Lab' : 'Lab';
    case 'preset_save':
      return isRu ? 'Пресет' : 'Save';
    case 'api_test':
      return isRu ? 'API тест' : 'API test';
  }
}

function formatTs(ts?: { toDate?: () => Date } | null): string {
  if (!ts?.toDate) return '—';
  try {
    return ts.toDate().toLocaleString([], {
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

export const AnalyticsStatsTab: React.FC = () => {
  const { lang } = useI18n();
  const isRu = lang === 'ru';
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [authReady, setAuthReady] = useState(false);
  const [data, setData] = useState<AnalyticsDashboardData | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const isAdminUser =
    Boolean(user?.emailVerified) && user?.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();

  const loadStats = useCallback(async () => {
    if (!isAdminUser) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const next = await fetchAnalyticsDashboard();
      setData(next);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message.slice(0, 180) : isRu ? 'Ошибка загрузки' : 'Load failed'
      );
    } finally {
      setLoading(false);
    }
  }, [isAdminUser, isRu]);

  useEffect(() => {
    if (authReady && isAdminUser) {
      void loadStats();
    }
  }, [authReady, isAdminUser, loadStats]);

  const handleSignIn = async () => {
    setErrorMsg(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : isRu ? 'Не удалось войти' : 'Sign-in failed'
      );
    }
  };

  if (!authReady) {
    return (
      <div className="py-10 text-center text-xs text-slate-400">
        {isRu ? 'Проверка доступа…' : 'Checking access…'}
      </div>
    );
  }

  if (!user) {
    return (
      <div className="bg-[#0D1017] border border-[#232836] rounded-lg p-6 text-center space-y-3">
        <div className="mx-auto w-10 h-10 rounded-full bg-amber-500/10 border border-amber-500/30 flex items-center justify-center">
          <Lock className="w-4 h-4 text-amber-400" aria-hidden="true" />
        </div>
        <h3 className="text-sm font-semibold text-slate-100">
          {isRu ? 'Статистика владельца' : 'Owner Analytics'}
        </h3>
        <p className="text-xs text-slate-400 max-w-md mx-auto">
          {isRu
            ? 'Войдите через Google-аккаунт владельца, чтобы видеть количество генераций, скачиваний, переходов на кофе и список пользователей.'
            : 'Sign in with the owner Google account to view generation counts, downloads, coffee clicks, and visitor activity.'}
        </p>
        <button
          type="button"
          onClick={handleSignIn}
          className="inline-flex items-center gap-2 px-4 py-2 rounded text-xs font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer"
        >
          {isRu ? 'Войти через Google' : 'Sign in with Google'}
        </button>
        {errorMsg && <p className="text-[11px] text-red-400">{errorMsg}</p>}
      </div>
    );
  }

  if (!isAdminUser) {
    return (
      <div className="bg-[#0D1017] border border-[#232836] rounded-lg p-6 text-center space-y-3">
        <p className="text-xs text-slate-300">
          {isRu
            ? `Аккаунт ${user.email || ''} не является владельцем статистики.`
            : `${user.email || 'This account'} does not have owner access to analytics.`}
        </p>
        <button
          type="button"
          onClick={() => void signOut(auth)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs bg-[#161B26] border border-[#2A3142] text-slate-200 hover:border-amber-500 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
          {isRu ? 'Выйти' : 'Sign out'}
        </button>
      </div>
    );
  }

  const t = data?.totals;
  const totalDownloads = (t?.downloadsZip ?? 0) + (t?.downloadsWav ?? 0) + (t?.downloadsManifest ?? 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-slate-400">
          {isRu ? 'Админ:' : 'Admin:'}{' '}
          <span className="text-slate-200 font-medium">{user.email}</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadStats()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs bg-[#0D1017] border border-[#2A3142] text-slate-200 hover:border-amber-500 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            {isRu ? 'Обновить' : 'Refresh'}
          </button>
          <button
            type="button"
            onClick={() => void signOut(auth)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs bg-[#0D1017] border border-[#2A3142] text-slate-400 hover:text-slate-100 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            {isRu ? 'Выйти' : 'Sign out'}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded border border-red-500/40 bg-red-500/10 text-xs text-red-300 break-words">
          {errorMsg}
        </div>
      )}

      {/* Global KPI Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="bg-[#0D1017] border border-[#232836] rounded p-3">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <Users className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
            {isRu ? 'Посетители' : 'Visitors'}
          </div>
          <div className="font-mono-num text-xl font-bold text-slate-100 mt-1">
            {t?.uniqueVisitors ?? 0}
          </div>
        </div>
        <div className="bg-[#0D1017] border border-[#232836] rounded p-3">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
            {isRu ? 'Генерации' : 'Generated'}
          </div>
          <div className="font-mono-num text-xl font-bold text-slate-100 mt-1">
            {t?.exportsGenerated ?? 0}
          </div>
          <div className="text-[10px] text-slate-500">
            Lab: {t?.labGenerations ?? 0} · API: {t?.apiTests ?? 0}
          </div>
        </div>
        <div className="bg-[#0D1017] border border-[#232836] rounded p-3">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <Download className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
            {isRu ? 'Скачивания' : 'Downloads'}
          </div>
          <div className="font-mono-num text-xl font-bold text-slate-100 mt-1">{totalDownloads}</div>
          <div className="text-[10px] text-slate-500">
            ZIP {t?.downloadsZip ?? 0} · WAV {t?.downloadsWav ?? 0} · JSON {t?.downloadsManifest ?? 0}
          </div>
        </div>
        <div className="bg-[#0D1017] border border-[#232836] rounded p-3">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <Coffee className="w-3.5 h-3.5 text-[#FFDD00]" aria-hidden="true" />
            {isRu ? 'Кофе / Отказ' : 'Coffee / Skip'}
          </div>
          <div className="font-mono-num text-xl font-bold text-[#FFDD00] mt-1">
            {t?.coffeeClicks ?? 0}{' '}
            <span className="text-sm font-normal text-slate-500">/ {t?.coffeeSkips ?? 0}</span>
          </div>
        </div>
      </div>

      {/* Visitors Breakdown */}
      <div className="space-y-2">
        <h3 className="text-xs font-semibold text-slate-200">
          {isRu ? 'Кто и сколько раз нажимал' : 'Visitors Breakdown'} ({data?.visitors.length ?? 0})
        </h3>
        <div className="border border-[#232836] rounded bg-[#0D1017] overflow-x-auto max-h-48 overflow-y-auto">
          <table className="w-full text-left text-[11px]">
            <thead className="bg-[#12161F] text-slate-400 sticky top-0">
              <tr>
                <th className="px-3 py-2 font-medium">{isRu ? 'Пользователь' : 'Visitor'}</th>
                <th className="px-2 py-2 font-medium text-right">{isRu ? 'Ген.' : 'Gen'}</th>
                <th className="px-2 py-2 font-medium text-right">{isRu ? 'Скач.' : 'DL'}</th>
                <th className="px-2 py-2 font-medium text-right">{isRu ? 'Кофе' : 'Coffee'}</th>
                <th className="px-2 py-2 font-medium text-right">{isRu ? 'Без' : 'Skip'}</th>
                <th className="px-3 py-2 font-medium">{isRu ? 'Последний мотор' : 'Last preset'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E2432]">
              {(data?.visitors ?? []).map((v) => (
                <tr key={v.id} className="text-slate-200">
                  <td className="px-3 py-2">
                    <div className="font-medium truncate max-w-[160px]">{v.displayName}</div>
                    <div className="text-[10px] text-slate-500 font-mono-num">
                      {v.email || v.visitorId.slice(0, 12)} · {formatTs(v.lastSeenAt)}
                    </div>
                  </td>
                  <td className="px-2 py-2 text-right font-mono-num">{v.exportsGenerated ?? 0}</td>
                  <td className="px-2 py-2 text-right font-mono-num">{v.downloadsTotal ?? 0}</td>
                  <td className="px-2 py-2 text-right font-mono-num text-[#FFDD00]">
                    {v.coffeeClicks ?? 0}
                  </td>
                  <td className="px-2 py-2 text-right font-mono-num text-slate-400">
                    {v.coffeeSkips ?? 0}
                  </td>
                  <td className="px-3 py-2 text-slate-300 truncate max-w-[150px]">
                    {v.lastPresetName || v.lastPresetId}
                  </td>
                </tr>
              ))}
              {!data?.visitors?.length && (
                <tr>
                  <td colSpan={6} className="px-3 py-4 text-center text-slate-500">
                    {isRu ? 'Данных пока нет' : 'No data yet'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Events Log */}
      <div className="space-y-2">
        <h3 className="text-xs font-semibold text-slate-200">
          {isRu ? 'Последние действия' : 'Recent Activity'} ({data?.events.length ?? 0})
        </h3>
        <div className="divide-y divide-[#1E2432] border border-[#232836] rounded bg-[#0D1017] max-h-48 overflow-y-auto">
          {(data?.events ?? []).map((ev) => (
            <div key={ev.id} className="px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
              <div className="min-w-0 flex items-center gap-2">
                <span className="px-1.5 py-0.5 rounded bg-[#161B26] border border-[#2A3142] text-amber-300 font-medium shrink-0">
                  {formatEventLabel(ev.eventType, isRu)}
                </span>
                <span className="text-slate-200 truncate">{ev.displayName}</span>
                <span className="text-slate-500 truncate">{ev.presetName}</span>
              </div>
              <span className="text-[10px] text-slate-500 font-mono-num shrink-0">
                {formatTs(ev.createdAt)}
              </span>
            </div>
          ))}
          {!data?.events?.length && (
            <div className="px-3 py-4 text-center text-[11px] text-slate-500">
              {isRu ? 'Событий пока нет' : 'No events yet'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
