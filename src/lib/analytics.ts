import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

export type AnalyticsEventType =
  | 'export_generate'
  | 'export_download_zip'
  | 'export_download_wav'
  | 'export_download_manifest'
  | 'coffee_click'
  | 'coffee_skip'
  | 'lab_generate'
  | 'preset_save'
  | 'api_test';

export interface AnalyticsTrackPayload {
  eventType: AnalyticsEventType;
  presetId?: string;
  presetName?: string;
  mode?: string;
  source?: string;
  lang?: string;
}

export interface AnalyticsTotalsDoc {
  exportsGenerated: number;
  downloadsZip: number;
  downloadsWav: number;
  downloadsManifest: number;
  coffeeClicks: number;
  coffeeSkips: number;
  labGenerations: number;
  presetSaves: number;
  apiTests: number;
  uniqueVisitors: number;
  updatedAt?: Timestamp | null;
}

export interface AnalyticsVisitorDoc {
  id: string;
  visitorId: string;
  displayName: string;
  userUid?: string;
  email?: string;
  isAuthenticated: boolean;
  totalActions: number;
  exportsGenerated: number;
  downloadsTotal: number;
  coffeeClicks: number;
  coffeeSkips: number;
  labGenerations: number;
  lastPresetId: string;
  lastPresetName: string;
  lastEvent: AnalyticsEventType;
  lang: string;
  firstSeenAt?: Timestamp | null;
  lastSeenAt?: Timestamp | null;
}

export interface AnalyticsEventDoc {
  id: string;
  visitorId: string;
  displayName: string;
  userUid?: string;
  eventType: AnalyticsEventType;
  presetId: string;
  presetName: string;
  mode: string;
  source: string;
  lang: string;
  createdAt?: Timestamp | null;
}

export interface AnalyticsDashboardData {
  totals: AnalyticsTotalsDoc;
  visitors: AnalyticsVisitorDoc[];
  events: AnalyticsEventDoc[];
}

const VISITOR_STORAGE_KEY = 'motorsynth_visitor_id_v1';
const SAFE_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/;

function cleanStr(val: string | undefined, maxLen: number, fallback = ''): string {
  const s = (val ?? fallback).trim();
  return s.slice(0, maxLen);
}

export function getOrCreateVisitorId(): string {
  const user = auth.currentUser;
  if (user?.uid) {
    const authId = `u_${user.uid}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    if (SAFE_ID_RE.test(authId)) return authId;
  }

  try {
    const existing = localStorage.getItem(VISITOR_STORAGE_KEY);
    if (existing && SAFE_ID_RE.test(existing)) {
      return existing;
    }
    const rand =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID().replace(/-/g, '')
        : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
    const nextId = `v_${rand}`.slice(0, 40);
    localStorage.setItem(VISITOR_STORAGE_KEY, nextId);
    return nextId;
  } catch {
    return `v_session_${Math.random().toString(36).slice(2, 12)}`;
  }
}

function totalFieldForEvent(eventType: AnalyticsEventType): keyof Omit<AnalyticsTotalsDoc, 'updatedAt' | 'uniqueVisitors'> {
  switch (eventType) {
    case 'export_generate':
      return 'exportsGenerated';
    case 'export_download_zip':
      return 'downloadsZip';
    case 'export_download_wav':
      return 'downloadsWav';
    case 'export_download_manifest':
      return 'downloadsManifest';
    case 'coffee_click':
      return 'coffeeClicks';
    case 'coffee_skip':
      return 'coffeeSkips';
    case 'lab_generate':
      return 'labGenerations';
    case 'preset_save':
      return 'presetSaves';
    case 'api_test':
      return 'apiTests';
  }
}

function isDownloadEvent(eventType: AnalyticsEventType): boolean {
  return (
    eventType === 'export_download_zip' ||
    eventType === 'export_download_wav' ||
    eventType === 'export_download_manifest'
  );
}

function isPermissionDenied(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes('PERMISSION_DENIED') || msg.includes('Missing or insufficient permissions');
}

function isNotFound(err: unknown): boolean {
  const code = (err as { code?: string })?.code;
  const msg = err instanceof Error ? err.message : String(err);
  return code === 'not-found' || msg.includes('No document to update');
}

function emptyTotals(): AnalyticsTotalsDoc {
  return {
    exportsGenerated: 0,
    downloadsZip: 0,
    downloadsWav: 0,
    downloadsManifest: 0,
    coffeeClicks: 0,
    coffeeSkips: 0,
    labGenerations: 0,
    presetSaves: 0,
    apiTests: 0,
    uniqueVisitors: 0,
  };
}

/**
 * Records a user action into Firestore (append-only event + per-visitor counter + global totals).
 * Safe & non-blocking: never breaks downloading, generating, or audio UX if offline.
 */
export async function trackAnalyticsEvent(payload: AnalyticsTrackPayload): Promise<void> {
  if (typeof window === 'undefined') return;

  const user = auth.currentUser;
  const visitorId = getOrCreateVisitorId();
  const displayName = cleanStr(
    user?.displayName || user?.email?.split('@')[0] || `Guest ${visitorId.slice(-4).toUpperCase()}`,
    80,
    'Guest'
  );
  const presetId = cleanStr(payload.presetId, 80, 'unknown');
  const presetName = cleanStr(payload.presetName, 100, 'Engine');
  const mode = cleanStr(payload.mode, 40, 'default');
  const source = cleanStr(payload.source, 40, 'app');
  const lang = cleanStr(payload.lang, 10, 'en');

  // 1. Append-only event log
  try {
    const eventData: Record<string, unknown> = {
      visitorId,
      displayName,
      eventType: payload.eventType,
      presetId,
      presetName,
      mode,
      source,
      lang,
      createdAt: serverTimestamp(),
    };
    if (user?.uid) {
      eventData.userUid = user.uid.slice(0, 128);
    }
    await addDoc(collection(db, 'analytics_events'), eventData);
  } catch (err) {
    if (isPermissionDenied(err)) {
      console.warn('Analytics event denied by rules:', err);
    }
  }

  // 2. Per-visitor summary counter
  const visitorInitKey = `motorsynth_visitor_doc_${visitorId}`;
  let isNewVisitor = false;
  let knownInitialized = false;
  try {
    knownInitialized = localStorage.getItem(visitorInitKey) === '1';
  } catch {
    knownInitialized = false;
  }

  const visitorRef = doc(db, 'analytics_visitors', visitorId);
  const buildInitialVisitor = (): Record<string, unknown> => {
    const initialVisitor: Record<string, unknown> = {
      visitorId,
      displayName,
      isAuthenticated: Boolean(user),
      totalActions: 1,
      exportsGenerated: payload.eventType === 'export_generate' ? 1 : 0,
      downloadsTotal: isDownloadEvent(payload.eventType) ? 1 : 0,
      coffeeClicks: payload.eventType === 'coffee_click' ? 1 : 0,
      coffeeSkips: payload.eventType === 'coffee_skip' ? 1 : 0,
      labGenerations: payload.eventType === 'lab_generate' ? 1 : 0,
      lastPresetId: presetId,
      lastPresetName: presetName,
      lastEvent: payload.eventType,
      lang,
      firstSeenAt: serverTimestamp(),
      lastSeenAt: serverTimestamp(),
    };
    if (user?.uid) initialVisitor.userUid = user.uid.slice(0, 128);
    if (user?.email && user.emailVerified) initialVisitor.email = user.email.slice(0, 160);
    return initialVisitor;
  };

  const buildVisitorUpdate = (): Record<string, unknown> => {
    const incPatch: Record<string, unknown> = {
      displayName,
      isAuthenticated: Boolean(user),
      totalActions: increment(1),
      lastPresetId: presetId,
      lastPresetName: presetName,
      lastEvent: payload.eventType,
      lang,
      lastSeenAt: serverTimestamp(),
    };
    if (payload.eventType === 'export_generate') incPatch.exportsGenerated = increment(1);
    if (isDownloadEvent(payload.eventType)) incPatch.downloadsTotal = increment(1);
    if (payload.eventType === 'coffee_click') incPatch.coffeeClicks = increment(1);
    if (payload.eventType === 'coffee_skip') incPatch.coffeeSkips = increment(1);
    if (payload.eventType === 'lab_generate') incPatch.labGenerations = increment(1);
    if (user?.uid) incPatch.userUid = user.uid.slice(0, 128);
    if (user?.email && user.emailVerified) incPatch.email = user.email.slice(0, 160);
    return incPatch;
  };

  if (!knownInitialized) {
    try {
      await setDoc(visitorRef, buildInitialVisitor());
      isNewVisitor = true;
      try {
        localStorage.setItem(visitorInitKey, '1');
      } catch {
        // ignore storage errors
      }
    } catch (createErr) {
      // If doc already exists (e.g. cleared localStorage), fall back to atomic updateDoc
      if (isPermissionDenied(createErr)) {
        try {
          await updateDoc(visitorRef, buildVisitorUpdate());
          try {
            localStorage.setItem(visitorInitKey, '1');
          } catch {
            // ignore storage errors
          }
        } catch (updateErr) {
          if (isPermissionDenied(updateErr)) {
            console.warn('Analytics visitor update denied by rules:', updateErr);
          }
        }
      }
    }
  } else {
    try {
      await updateDoc(visitorRef, buildVisitorUpdate());
    } catch (err) {
      // Firestore returns permission-denied when updateDoc targets a non-existent doc with rules checking resource.data
      if (isNotFound(err) || isPermissionDenied(err)) {
        try {
          await setDoc(visitorRef, buildInitialVisitor());
          isNewVisitor = true;
        } catch (createErr) {
          if (isPermissionDenied(createErr)) {
            console.warn('Analytics visitor write denied by rules:', createErr);
          }
        }
      }
    }
  }

  // 3. Global totals singleton counter
  const totalsRef = doc(db, 'analytics_totals', 'global');
  const metricKey = totalFieldForEvent(payload.eventType);
  try {
    const patch: Record<string, unknown> = {
      [metricKey]: increment(1),
      updatedAt: serverTimestamp(),
    };
    if (isNewVisitor) {
      patch.uniqueVisitors = increment(1);
    }
    await updateDoc(totalsRef, patch);
  } catch (err) {
    // Firestore returns permission-denied when updateDoc targets a non-existent singleton doc
    if (isNotFound(err) || isPermissionDenied(err)) {
      try {
        await setDoc(totalsRef, {
          ...emptyTotals(),
          [metricKey]: 1,
          uniqueVisitors: isNewVisitor ? 1 : 0,
          updatedAt: serverTimestamp(),
        });
      } catch (createErr) {
        if (isPermissionDenied(createErr)) {
          console.warn('Analytics totals write denied by rules:', createErr);
        }
      }
    }
  }
}

/**
 * Loads aggregate totals, top visitors, and recent events (admin-only per firestore.rules).
 */
export async function fetchAnalyticsDashboard(): Promise<AnalyticsDashboardData> {
  let totals: AnalyticsTotalsDoc = emptyTotals();
  try {
    const snap = await getDoc(doc(db, 'analytics_totals', 'global'));
    if (snap.exists()) {
      const d = snap.data();
      totals = {
        exportsGenerated: Number(d.exportsGenerated) || 0,
        downloadsZip: Number(d.downloadsZip) || 0,
        downloadsWav: Number(d.downloadsWav) || 0,
        downloadsManifest: Number(d.downloadsManifest) || 0,
        coffeeClicks: Number(d.coffeeClicks) || 0,
        coffeeSkips: Number(d.coffeeSkips) || 0,
        labGenerations: Number(d.labGenerations) || 0,
        presetSaves: Number(d.presetSaves) || 0,
        apiTests: Number(d.apiTests) || 0,
        uniqueVisitors: Number(d.uniqueVisitors) || 0,
        updatedAt: (d.updatedAt as Timestamp) ?? null,
      };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'analytics_totals/global');
  }

  let visitors: AnalyticsVisitorDoc[] = [];
  try {
    const vq = query(
      collection(db, 'analytics_visitors'),
      orderBy('lastSeenAt', 'desc'),
      limit(50)
    );
    const vSnap = await getDocs(vq);
    visitors = vSnap.docs.map((docSnap) => ({
      id: docSnap.id,
      ...(docSnap.data() as Omit<AnalyticsVisitorDoc, 'id'>),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'analytics_visitors');
  }

  let events: AnalyticsEventDoc[] = [];
  try {
    const eq = query(
      collection(db, 'analytics_events'),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const eSnap = await getDocs(eq);
    events = eSnap.docs.map((docSnap) => ({
      id: docSnap.id,
      ...(docSnap.data() as Omit<AnalyticsEventDoc, 'id'>),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'analytics_events');
  }

  return { totals, visitors, events };
}
