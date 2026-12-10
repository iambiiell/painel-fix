import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivationKeysModal } from './components/ActivationKeysModal';
import { AuthScreen } from './components/AuthScreen';
import { CanvasPreview, CanvasToolMode } from './components/CanvasPreview';
import { HeaderBar } from './components/HeaderBar';
import { ProfileModal } from './components/ProfileModal';
import { SidebarControls, SidebarTab } from './components/SidebarControls';
import {
  BUILTIN_FONTS,
  LAYER_ORDER,
  SIGN_PRESETS,
  computeAreaAutoFontSizes,
  createAreaFromRect,
  createInitialState,
  extractPresetConfigFromState,
  mergeDbPresetsWithLocal,
  presetToDbRecord,
} from './data/presets';
import {
  AuthResponse,
  AuthUser,
  BatchSignItem,
  CustomBackgroundConfig,
  DbExportRecord,
  DbPresetRecord,
  DuplicateFontCandidate,
  ExportBackground,
  ExportProfile,
  FontOption,
  PreviewMode,
  ResolutionPresetId,
  ScrollPanelItem,
  SelectionRect,
  SignArea,
  SignPreset,
  SignRevisionRecord,
  SignState,
  SyncStatus,
  TextLayerConfig,
  TextLayerId,
} from './types/sign';
import {
  ApiOfflineError,
  ApiSubscriptionExpiredError,
  ApiUnauthorizedError,
  clearAuthToken,
  createExportRecord,
  createRevision,
  deleteFont,
  deletePreset,
  deleteRevision,
  deleteSign,
  fetchExports,
  fetchFonts,
  fetchHealth,
  fetchPresets,
  fetchRevisions,
  fetchSigns,
  getAuthToken,
  isForceOfflineMode,
  logoutAccount,
  setAuthToken,
  setForceOfflineMode,
  syncWorkspace,
  updateSign,
  upsertFont,
  upsertPreset,
} from './utils/apiClient';
import {
  SINGLE_WEIGHT_400_FONTS,
  buildDefaultSignFilename,
  computeQuickAlign,
  computeRemainingCenterX,
  exportSignToPng,
  isScrollPanelWidth,
} from './utils/canvasRenderer';
import {
  ensureCanvasFontLoaded,
  findDuplicateFont,
  getFontBaseName,
  isSupportedFontFile,
  loadCustomFontFile,
  loadCustomFontFromRecord,
  removeCustomFont,
} from './utils/fontLoader';
import {
  addDeletedSignId,
  applyExportProfileToState,
  clearLocalUserWorkspaceCache,
  compactStateForRevision,
  createProfileFromState,
  dbSignToBatchItem,
  enqueuePendingExport,
  fontOptionToDbRecord,
  loadBatchWorkspace,
  loadDeletedFontIds,
  loadDeletedPresetIds,
  loadDeletedRevisionIds,
  loadDeletedSignIds,
  loadExportProfiles,
  loadLocalCustomFonts,
  loadLocalCustomPresets,
  loadLocalExportHistory,
  loadLocalRevisions,
  loadPendingExports,
  sanitizeSignState,
  saveAutosavedState,
  saveBatchWorkspace,
  saveDeletedFontIds,
  saveDeletedPresetIds,
  saveDeletedRevisionIds,
  saveDeletedSignIds,
  saveExportProfiles,
  saveLocalCustomFonts,
  saveLocalCustomPresets,
  saveLocalExportHistory,
  saveLocalRevisions,
  savePendingExports,
  signItemToDbPayload,
} from './utils/storage';
import { exportBatchToZip } from './utils/zipExport';

function computeCenteredTwoLineY(
  height: number,
  mainSize: number,
  subSize: number
): { mainY: number; subY: number } {
  const gap = Math.max(8, Math.round(height * 0.07));
  const h1 = mainSize * 0.78;
  const h2 = subSize * 0.78;
  const blockH = h1 + gap + h2;
  const topEdge = (height - blockH) / 2;
  return {
    mainY: Math.round(topEdge + h1 / 2),
    subY: Math.round(topEdge + h1 + gap + h2 / 2),
  };
}

function computeScrollSlotFactor(
  width: number,
  height: number,
  hasLineNumber: boolean,
  splitRatio: number,
  panelCount: number
): number {
  if (!isScrollPanelWidth(width)) return 1;
  const startX = hasLineNumber ? width * splitRatio : 0;
  const availW = width - startX;
  const effectivePanels = Math.max(1, panelCount);
  const slotW = availW / effectivePanels;
  return Math.max(0.45, Math.min(1, slotW / Math.max(640, height * 2.5)));
}

function computeAutoFontSizes(
  width: number,
  height: number,
  itineraryLines: 1 | 2,
  hasLineNumber: boolean,
  splitRatio: number,
  panelCount: number
): { mainSize: number; subSize: number; mainY: number; subY: number } {
  const slotFactor = computeScrollSlotFactor(
    width,
    height,
    hasLineNumber,
    splitRatio,
    panelCount
  );

  if (itineraryLines === 1) {
    const baseMain = height * 0.44;
    return {
      mainSize: Math.max(18, Math.round(baseMain * slotFactor)),
      subSize: Math.max(14, Math.round(height * 0.16 * slotFactor)),
      mainY: Math.round(height / 2),
      subY: Math.round(height * 0.72),
    };
  }

  const mainSize = Math.max(16, Math.round(height * 0.24 * slotFactor));
  const subSize = Math.max(12, Math.round(height * 0.18 * slotFactor));
  const { mainY, subY } = computeCenteredTwoLineY(height, mainSize, subSize);
  return {
    mainSize,
    subSize,
    mainY,
    subY,
  };
}

function hasSavedLocalBatchWorkspace(): boolean {
  try {
    return window.localStorage.getItem('protonbus_sign_batch_v1') !== null;
  } catch {
    return false;
  }
}

export default function App() {
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [guestLocalMode, setGuestLocalMode] = useState<boolean>(() => {
    try {
      const qs = new URLSearchParams(window.location.search);
      if (qs.has('checkout')) {
        setForceOfflineMode(false);
        return false;
      }
    } catch {
      // ignore
    }
    return isForceOfflineMode();
  });
  const [showAuthOverlay, setShowAuthOverlay] = useState<boolean>(false);
  const [showKeysModal, setShowKeysModal] = useState<boolean>(false);
  const [showProfileModal, setShowProfileModal] = useState<boolean>(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const hasLocalWorkspaceRef = useRef<boolean>(hasSavedLocalBatchWorkspace());
  const [initialWorkspace] = useState(() => loadBatchWorkspace());
  const [batchItems, setBatchItems] = useState<BatchSignItem[]>(initialWorkspace.items);
  const [activeBatchId, setActiveBatchId] = useState<string>(initialWorkspace.activeItemId);
  const [zipFileName, setZipFileName] = useState<string>(initialWorkspace.zipFileName);
  const [isExportingZip, setIsExportingZip] = useState(false);

  const [profiles, setProfiles] = useState<ExportProfile[]>(() => loadExportProfiles());
  const [selectedProfileId, setSelectedProfileId] = useState<string>(
    () => loadExportProfiles()[0]?.id ?? ''
  );
  const [presets, setPresets] = useState<SignPreset[]>(() =>
    mergeDbPresetsWithLocal(SIGN_PRESETS, loadLocalCustomPresets())
  );
  const [exportHistory, setExportHistory] = useState<DbExportRecord[]>(() =>
    loadLocalExportHistory()
  );
  const [revisions, setRevisions] = useState<SignRevisionRecord[]>(() =>
    loadLocalRevisions()
  );
  const [historyFlags, setHistoryFlags] = useState<{ canUndo: boolean; canRedo: boolean }>({
    canUndo: false,
    canRedo: false,
  });
  const [activeTab, setActiveTab] = useState<SidebarTab>('layout');
  const [activeLayer, setActiveLayer] = useState<TextLayerId>('mainText');
  const [canvasTool, setCanvasTool] = useState<CanvasToolMode>('move');
  const [selectedAreaId, setSelectedAreaId] = useState<string | null>(null);
  const [fonts, setFonts] = useState<FontOption[]>(BUILTIN_FONTS);
  const [fontsVersion, setFontsVersion] = useState(0);
  const [pendingDuplicateFonts, setPendingDuplicateFonts] = useState<DuplicateFontCandidate[]>([]);
  const [bgImage, setBgImage] = useState<HTMLImageElement | null>(null);

  const [syncStatus, setSyncStatus] = useState<SyncStatus>('offline');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const batchItemsRef = useRef(batchItems);
  batchItemsRef.current = batchItems;
  const activeBatchIdRef = useRef(activeBatchId);
  activeBatchIdRef.current = activeBatchId;
  const fontsRef = useRef(fonts);
  fontsRef.current = fonts;
  const presetsRef = useRef(presets);
  presetsRef.current = presets;
  const revisionsRef = useRef(revisions);
  revisionsRef.current = revisions;

  const historyBySignRef = useRef<
    Record<string, { past: SignState[]; future: SignState[]; lastPushAt: number }>
  >({});

  const dirtySignIdsRef = useRef<Set<string>>(new Set());
  const syncInFlightRef = useRef(false);
  const skipNextLocalPersistSyncRef = useRef(false);

  const fallbackActiveItemRef = useRef<BatchSignItem | null>(null);
  const activeItem =
    batchItems.find((item) => item.id === activeBatchId) ??
    batchItems[0] ??
    (fallbackActiveItemRef.current ??= {
      id: `sign-${Date.now()}`,
      fileName: 'letreiro_proton_bus',
      hasCustomFileName: false,
      state: createInitialState(),
      updatedAt: Date.now(),
    });
  const state = activeItem.state;

  const markSignDirty = useCallback((id: string) => {
    dirtySignIdsRef.current.add(id);
  }, []);

  const syncUndoRedoFlags = useCallback((signId: string) => {
    const stack = historyBySignRef.current[signId];
    setHistoryFlags({
      canUndo: Boolean(stack && stack.past.length > 0),
      canRedo: Boolean(stack && stack.future.length > 0),
    });
  }, []);

  useEffect(() => {
    syncUndoRedoFlags(activeItem.id);
  }, [activeItem.id, syncUndoRedoFlags]);

  const setState = useCallback(
    (
      updater: SignState | ((prev: SignState) => SignState),
      options?: { discrete?: boolean }
    ) => {
      const targetId = activeBatchIdRef.current;
      const currentItem =
        batchItemsRef.current.find((it) => it.id === targetId) ?? batchItemsRef.current[0];
      if (currentItem) {
        const now = Date.now();
        const stack = historyBySignRef.current[currentItem.id] ?? {
          past: [],
          future: [],
          lastPushAt: 0,
        };
        const shouldCoalesce =
          !options?.discrete && stack.past.length > 0 && now - stack.lastPushAt < 450;
        if (!shouldCoalesce) {
          const snapshot = JSON.parse(JSON.stringify(currentItem.state)) as SignState;
          historyBySignRef.current[currentItem.id] = {
            past: [...stack.past, snapshot].slice(-50),
            future: [],
            lastPushAt: now,
          };
        } else {
          historyBySignRef.current[currentItem.id] = {
            ...stack,
            future: [],
            lastPushAt: now,
          };
        }
        syncUndoRedoFlags(currentItem.id);
      }

      const resolvedId = currentItem?.id ?? targetId;
      markSignDirty(resolvedId);
      setBatchItems((prevItems) =>
        prevItems.map((item) => {
          if (item.id !== resolvedId) return item;
          const nextState =
            typeof updater === 'function' ? updater(item.state) : updater;
          const nextFileName = item.hasCustomFileName
            ? item.fileName
            : buildDefaultSignFilename(nextState);
          return {
            ...item,
            state: nextState,
            fileName: nextFileName,
            updatedAt: Date.now(),
          };
        })
      );
    },
    [markSignDirty, syncUndoRedoFlags]
  );

  const handleUndo = useCallback(() => {
    const currentItem =
      batchItemsRef.current.find((it) => it.id === activeBatchIdRef.current) ??
      batchItemsRef.current[0];
    if (!currentItem) return;
    const stack = historyBySignRef.current[currentItem.id];
    if (!stack || stack.past.length === 0) return;

    const previousState = stack.past[stack.past.length - 1];
    const currentSnapshot = JSON.parse(JSON.stringify(currentItem.state)) as SignState;

    historyBySignRef.current[currentItem.id] = {
      past: stack.past.slice(0, -1),
      future: [currentSnapshot, ...stack.future].slice(0, 50),
      lastPushAt: 0,
    };
    syncUndoRedoFlags(currentItem.id);
    markSignDirty(currentItem.id);

    setBatchItems((prevItems) =>
      prevItems.map((item) =>
        item.id === currentItem.id
          ? {
              ...item,
              state: previousState,
              fileName: item.hasCustomFileName
                ? item.fileName
                : buildDefaultSignFilename(previousState),
              updatedAt: Date.now(),
            }
          : item
      )
    );
  }, [markSignDirty, syncUndoRedoFlags]);

  const handleRedo = useCallback(() => {
    const currentItem =
      batchItemsRef.current.find((it) => it.id === activeBatchIdRef.current) ??
      batchItemsRef.current[0];
    if (!currentItem) return;
    const stack = historyBySignRef.current[currentItem.id];
    if (!stack || stack.future.length === 0) return;

    const nextState = stack.future[0];
    const currentSnapshot = JSON.parse(JSON.stringify(currentItem.state)) as SignState;

    historyBySignRef.current[currentItem.id] = {
      past: [...stack.past, currentSnapshot].slice(-50),
      future: stack.future.slice(1),
      lastPushAt: 0,
    };
    syncUndoRedoFlags(currentItem.id);
    markSignDirty(currentItem.id);

    setBatchItems((prevItems) =>
      prevItems.map((item) =>
        item.id === currentItem.id
          ? {
              ...item,
              state: nextState,
              fileName: item.hasCustomFileName
                ? item.fileName
                : buildDefaultSignFilename(nextState),
              updatedAt: Date.now(),
            }
          : item
      )
    );
  }, [markSignDirty, syncUndoRedoFlags]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (tag === 'TEXTAREA' || target.isContentEditable) return;
        if (tag === 'INPUT') {
          const inputType = (target as HTMLInputElement).type;
          if (!['checkbox', 'radio', 'range', 'color', 'button', 'submit'].includes(inputType)) {
            return;
          }
        }
      }
      const key = e.key.toLowerCase();
      if (key === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
      } else if (key === 'y' && !e.shiftKey) {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleUndo, handleRedo]);

  const applyRemoteFonts = useCallback(async (dbFonts: Awaited<ReturnType<typeof fetchFonts>>) => {
    try {
      const safeFonts = Array.isArray(dbFonts) ? dbFonts : [];
      const customRecords = safeFonts.filter(
        (r) => r && r.is_active !== false && (r.source_type === 'upload' || r.category === 'custom')
      );
      const loadedCustoms = (
        await Promise.all(customRecords.map((rec) => loadCustomFontFromRecord(rec).catch(() => null)))
      ).filter((f): f is FontOption => f !== null);

      saveLocalCustomFonts(
        loadedCustoms.map((f) => fontOptionToDbRecord(f))
      );

      const activeBuiltinIds = new Set(
        safeFonts
          .filter((r) => r && r.source_type !== 'upload' && r.category !== 'custom' && r.is_active !== false)
          .map((r) => r.id)
      );
      const filteredBuiltins =
        activeBuiltinIds.size > 0
          ? BUILTIN_FONTS.filter((b) => activeBuiltinIds.has(b.id) || !safeFonts.some((d) => d && d.id === b.id))
          : BUILTIN_FONTS;

      const mergedById = new Map<string, FontOption>();
      for (const custom of loadedCustoms) {
        mergedById.set(custom.id, custom);
      }
      for (const builtin of filteredBuiltins) {
        if (!mergedById.has(builtin.id)) {
          mergedById.set(builtin.id, builtin);
        }
      }

      setFonts(Array.from(mergedById.values()));
      setFontsVersion((v) => v + 1);
    } catch {
      // Keep existing local fonts if remote font reconciliation fails
    }
  }, []);

  const handleUnauthorizedSession = useCallback((message?: string) => {
    clearAuthToken();
    setCurrentUser(null);
    setGuestLocalMode(true);
    setSyncStatus('offline');
    setSyncError(
      message || 'Sessão expirada. Entre novamente para sincronizar na nuvem.'
    );
  }, []);

  const performAivenSync = useCallback(
    async (preferCloudWhenEmptyLocal: boolean) => {
      if (isForceOfflineMode() || !getAuthToken()) {
        setSyncStatus('offline');
        setSyncError(
          isForceOfflineMode()
            ? 'Modo local ativado.'
            : 'Entre com sua conta para sincronizar entre dispositivos.'
        );
        return;
      }
      if (syncInFlightRef.current) return;
      syncInFlightRef.current = true;
      setSyncStatus('syncing');
      setSyncError(null);

      try {
        const health = await fetchHealth();
        if (!health.connected) {
          setSyncStatus('offline');
          setSyncError(health.error ?? null);
          return;
        }

        // Handle pending deletions for presets and fonts first
        const deletedPresetIds = loadDeletedPresetIds();
        for (const pId of deletedPresetIds) {
          await deletePreset(pId).catch((err) => {
            if (err instanceof ApiUnauthorizedError) throw err;
          });
        }
        saveDeletedPresetIds([]);

        const deletedFontIds = loadDeletedFontIds();
        for (const fId of deletedFontIds) {
          await deleteFont(fId).catch((err) => {
            if (err instanceof ApiUnauthorizedError) throw err;
          });
        }
        saveDeletedFontIds([]);

        const deletedRevisionIds = loadDeletedRevisionIds();

        // Fetch authoritative state from Aiven PostgreSQL with per-endpoint safe fallbacks
        let fetchFailedError: unknown = null;
        const [remotePresets, remoteFonts, remoteSigns, remoteExports, remoteRevisions] =
          await Promise.all([
            fetchPresets().catch((err) => {
              fetchFailedError = fetchFailedError ?? err;
              return loadLocalCustomPresets();
            }),
            fetchFonts().catch((err) => {
              fetchFailedError = fetchFailedError ?? err;
              return loadLocalCustomFonts();
            }),
            fetchSigns().catch((err) => {
              fetchFailedError = fetchFailedError ?? err;
              return [];
            }),
            fetchExports().catch((err) => {
              fetchFailedError = fetchFailedError ?? err;
              return loadLocalExportHistory();
            }),
            fetchRevisions().catch((err) => {
              fetchFailedError = fetchFailedError ?? err;
              return loadLocalRevisions();
            }),
          ]);

        if (fetchFailedError) {
          throw fetchFailedError;
        }

        // Reconcile Presets (DB presets + local custom presets)
        const remotePresetIds = new Set(remotePresets.map((p) => p.id));
        const localCustomPresets = loadLocalCustomPresets();
        const unsyncedPresets = localCustomPresets.filter(
          (p) => !remotePresetIds.has(p.id) && !deletedPresetIds.includes(p.id)
        );

        // Reconcile Fonts (DB fonts + local custom fonts)
        const remoteFontIds = new Set(remoteFonts.map((f) => f.id));
        const localCustomFonts = loadLocalCustomFonts();
        const stateCustomFonts = fontsRef.current
          .filter((f) => f.isCustom)
          .map((f) => fontOptionToDbRecord(f));
        const allLocalCustomFonts = [...localCustomFonts];
        for (const sf of stateCustomFonts) {
          if (!allLocalCustomFonts.some((lf) => lf.id === sf.id)) {
            allLocalCustomFonts.push(sf);
          }
        }
        const unsyncedFonts = allLocalCustomFonts.filter(
          (f) => !remoteFontIds.has(f.id) && !deletedFontIds.includes(f.id)
        );

        // Reconcile Revisions (saved edits)
        const remoteRevisionIds = new Set(remoteRevisions.map((r) => r.id));
        const localRevisions = revisionsRef.current;
        const unsyncedRevisions = localRevisions.filter(
          (r) => !remoteRevisionIds.has(r.id) && !deletedRevisionIds.includes(r.id)
        );

        // Reconcile Signs
        const deletedSignIds = loadDeletedSignIds();
        const localItems = batchItemsRef.current;
        const remoteItems = remoteSigns.map(dbSignToBatchItem);
        const remoteMap = new Map(remoteItems.map((it) => [it.id, it]));
        const localMap = new Map(localItems.map((it) => [it.id, it]));

        let signsToPush: BatchSignItem[] = [];
        let mergedSigns: BatchSignItem[] = [];

        if (
          preferCloudWhenEmptyLocal &&
          !hasLocalWorkspaceRef.current &&
          remoteItems.length > 0
        ) {
          // Fresh device/browser or post-logout login -> load directly from user's Aiven workspace
          mergedSigns = remoteItems.filter((it) => !deletedSignIds.includes(it.id));
        } else {
          const allIds = new Set([...remoteMap.keys(), ...localMap.keys()]);
          for (const id of allIds) {
            if (deletedSignIds.includes(id)) continue;
            const localIt = localMap.get(id);
            const remoteIt = remoteMap.get(id);
            if (localIt && !remoteIt) {
              mergedSigns.push(localIt);
              signsToPush.push(localIt);
            } else if (!localIt && remoteIt) {
              mergedSigns.push(remoteIt);
            } else if (localIt && remoteIt) {
              if (
                dirtySignIdsRef.current.has(id) ||
                localIt.updatedAt > remoteIt.updatedAt + 500
              ) {
                mergedSigns.push(localIt);
                signsToPush.push(localIt);
              } else {
                mergedSigns.push(remoteIt);
              }
            }
          }
        }

        if (mergedSigns.length === 0) {
          mergedSigns = localItems;
          signsToPush = localItems;
        }

        const pendingExports = loadPendingExports();
        const needsSyncPush =
          signsToPush.length > 0 ||
          deletedSignIds.length > 0 ||
          unsyncedPresets.length > 0 ||
          unsyncedFonts.length > 0 ||
          pendingExports.length > 0 ||
          unsyncedRevisions.length > 0 ||
          deletedRevisionIds.length > 0;

        let finalPresets = remotePresets;
        let finalFonts = remoteFonts;
        let finalSigns = mergedSigns;
        let finalExports = remoteExports;
        let finalRevisions = remoteRevisions;
        let syncedTimestamp = new Date().toISOString();

        if (needsSyncPush) {
          const syncRes = await syncWorkspace({
            signs: signsToPush.map(signItemToDbPayload),
            deletedSignIds,
            presets: unsyncedPresets,
            fonts: unsyncedFonts,
            pendingExports,
            revisions: unsyncedRevisions,
            deletedRevisionIds,
          });
          finalPresets = Array.isArray(syncRes.presets) ? syncRes.presets : remotePresets;
          finalFonts = Array.isArray(syncRes.fonts) ? syncRes.fonts : remoteFonts;
          finalExports = Array.isArray(syncRes.exports) ? syncRes.exports : remoteExports;
          finalRevisions =
            Array.isArray(syncRes.revisions) && syncRes.revisions.length > 0
              ? syncRes.revisions
              : remoteRevisions;
          syncedTimestamp = syncRes.syncedAt || syncedTimestamp;
          if (Array.isArray(syncRes.signs) && syncRes.signs.length > 0) {
            finalSigns = syncRes.signs.map(dbSignToBatchItem);
          }
          saveDeletedSignIds([]);
          savePendingExports([]);
          saveDeletedRevisionIds([]);
          dirtySignIdsRef.current.clear();
        }

        // Update UI states cleanly
        const mergedPresetList = mergeDbPresetsWithLocal(SIGN_PRESETS, finalPresets);
        setPresets(mergedPresetList);
        saveLocalCustomPresets(
          finalPresets.filter((p) => p && !p.is_builtin)
        );

        await applyRemoteFonts(finalFonts);

        if (finalSigns.length > 0) {
          skipNextLocalPersistSyncRef.current = true;
          setBatchItems(finalSigns);
          if (!finalSigns.some((s) => s.id === activeBatchIdRef.current) && finalSigns[0]) {
            setActiveBatchId(finalSigns[0].id);
          }
        }

        const safeExports = Array.isArray(finalExports) ? finalExports : [];
        setExportHistory(safeExports);
        saveLocalExportHistory(safeExports);

        const safeRevs = Array.isArray(finalRevisions)
          ? finalRevisions.filter((r) => Boolean(r && r.id && r.sign_id))
          : [];
        setRevisions(safeRevs);
        saveLocalRevisions(safeRevs);

        hasLocalWorkspaceRef.current = true;
        setSyncStatus('synced');
        setLastSyncedAt(syncedTimestamp);
        setSyncError(null);
      } catch (err) {
        if (
          err instanceof ApiUnauthorizedError ||
          err instanceof ApiSubscriptionExpiredError
        ) {
          handleUnauthorizedSession(err.message);
        } else if (err instanceof ApiOfflineError) {
          setSyncStatus('offline');
          setSyncError(err.message);
        } else {
          setSyncStatus('error');
          setSyncError(err instanceof Error ? err.message : 'Erro ao sincronizar.');
        }
      } finally {
        syncInFlightRef.current = false;
      }
    },
    [applyRemoteFonts, handleUnauthorizedSession]
  );

  // Preload built-in Google Fonts + any locally cached custom fonts on boot
  useEffect(() => {
    let active = true;
    const cachedCustomFonts = loadLocalCustomFonts();

    Promise.all([
      ...BUILTIN_FONTS.map((f) => ensureCanvasFontLoaded(f.family, '400', false, 48).catch(() => {})),
      ...cachedCustomFonts.map((rec) => loadCustomFontFromRecord(rec).catch(() => null)),
    ])
      .then((results) => {
        if (!active) return;
        const loadedCustomOpts = results
          .slice(BUILTIN_FONTS.length)
          .filter((f): f is FontOption => f !== null);
        if (loadedCustomOpts.length > 0) {
          setFonts((prev) => {
            const existingIds = new Set(prev.map((p) => p.id));
            const additions = loadedCustomOpts.filter((c) => !existingIds.has(c.id));
            return additions.length > 0 ? [...additions, ...prev] : prev;
          });
        }
        setFontsVersion((v) => v + 1);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  // Online reconnect listener when user is authenticated
  useEffect(() => {
    const handleOnline = () => {
      if (!isForceOfflineMode() && getAuthToken()) {
        void performAivenSync(false);
      }
    };
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('online', handleOnline);
    };
  }, [performAivenSync]);

  // Retry connection periodically when authenticated and temporarily offline
  useEffect(() => {
    if (!currentUser || syncStatus !== 'offline' || isForceOfflineMode()) return;
    const interval = window.setInterval(async () => {
      try {
        const health = await fetchHealth();
        if (health.connected && getAuthToken()) {
          void performAivenSync(false);
        }
      } catch {
        // Stay offline until server/database recovers
      }
    }, 25000);
    return () => window.clearInterval(interval);
  }, [currentUser, syncStatus, performAivenSync]);

  // Automatic localStorage persistence of batch workspace and active sign state
  useEffect(() => {
    if ((!currentUser && !guestLocalMode) || showAuthOverlay) return;
    const timer = window.setTimeout(() => {
      saveAutosavedState(state);
      saveBatchWorkspace({
        items: batchItems,
        activeItemId: activeItem.id,
        zipFileName,
      });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [currentUser, guestLocalMode, showAuthOverlay, batchItems, activeItem.id, zipFileName, state]);

  // Debounced auto-save of modified signs to Aiven PostgreSQL
  useEffect(() => {
    if (skipNextLocalPersistSyncRef.current) {
      skipNextLocalPersistSyncRef.current = false;
      return;
    }
    if (!currentUser || !getAuthToken() || isForceOfflineMode()) return;
    if (dirtySignIdsRef.current.size === 0) return;

    const timer = window.setTimeout(async () => {
      if (syncInFlightRef.current || !getAuthToken()) return;
      const idsToPush = Array.from(dirtySignIdsRef.current);
      if (idsToPush.length === 0) return;

      const itemsToPush = batchItemsRef.current.filter((it) => idsToPush.includes(it.id));
      if (itemsToPush.length === 0) return;

      setSyncStatus('syncing');
      try {
        for (const item of itemsToPush) {
          await updateSign(item.id, signItemToDbPayload(item));
          dirtySignIdsRef.current.delete(item.id);
        }
        setSyncStatus('synced');
        setLastSyncedAt(new Date().toISOString());
        setSyncError(null);
      } catch (err) {
        if (
          err instanceof ApiUnauthorizedError ||
          err instanceof ApiSubscriptionExpiredError
        ) {
          handleUnauthorizedSession(err.message);
        } else if (err instanceof ApiOfflineError) {
          setSyncStatus('offline');
          setSyncError(err.message);
        } else {
          setSyncStatus('error');
          setSyncError(err instanceof Error ? err.message : 'Erro ao salvar letreiro.');
        }
      }
    }, 1100);

    return () => window.clearTimeout(timer);
  }, [batchItems, currentUser, handleUnauthorizedSession]);

  useEffect(() => {
    const url = state.background.imageUrl;
    if (!url) {
      setBgImage(null);
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (!cancelled) setBgImage(img);
    };
    img.onerror = () => {
      if (!cancelled) setBgImage(null);
    };
    img.src = url;

    return () => {
      cancelled = true;
    };
  }, [state.background.imageUrl]);

  const recordExportToHistory = async (record: DbExportRecord) => {
    const optimistic: DbExportRecord = {
      ...record,
      created_at: new Date().toISOString(),
    };
    setExportHistory((prev) => {
      const next = [optimistic, ...prev].slice(0, 50);
      saveLocalExportHistory(next);
      return next;
    });

    if (!getAuthToken() || isForceOfflineMode()) {
      enqueuePendingExport(record);
      setSyncStatus('offline');
      return;
    }

    try {
      const saved = await createExportRecord(record);
      if (saved && saved.output_filename) {
        setExportHistory((prev) => {
          const next = [saved, ...prev.slice(1)].slice(0, 50);
          saveLocalExportHistory(next);
          return next;
        });
      }
    } catch (err) {
      enqueuePendingExport(record);
      if (err instanceof ApiUnauthorizedError) {
        handleUnauthorizedSession(err.message);
      } else if (err instanceof ApiOfflineError) {
        setSyncStatus('offline');
      }
    }
  };

  const handleExportPng = async () => {
    const summary = await exportSignToPng(state, 0, bgImage, activeItem.fileName);
    if (!summary) return;
    await recordExportToHistory({
      sign_id: activeItem.id,
      output_filename: summary.outputFilename,
      width: summary.width,
      height: summary.height,
      file_size_bytes: summary.fileSizeBytes,
      metadata_json: {
        ...summary.metadata,
        format: 'png',
      },
    });
  };

  const handleChangeResolution = (
    presetId: ResolutionPresetId,
    newWidth?: number,
    newHeight?: number
  ) => {
    setState((prev) => {
      const targetW = newWidth ?? prev.width;
      const targetH = newHeight ?? prev.height;
      const ratioX = targetW / prev.width;
      const ratioY = targetH / prev.height;
      const fontScale = Math.min(ratioX, ratioY);

      const nextLayers = { ...prev.layers };
      for (const id of LAYER_ORDER) {
        const l = prev.layers[id];
        nextLayers[id] = {
          ...l,
          x: Math.round(l.x * ratioX),
          y: Math.round(l.y * ratioY),
          fontSize: Math.max(12, Math.round(l.fontSize * ratioY)),
          letterSpacing: Math.round(l.letterSpacing * fontScale),
          boxPaddingX: Math.max(4, Math.round(l.boxPaddingX * ratioX)),
          boxPaddingY: Math.max(2, Math.round(l.boxPaddingY * ratioY)),
        };
      }

      const nextAreas = (prev.areas ?? []).map((area) => ({
        ...area,
        x: Math.round(area.x * ratioX),
        y: Math.round(area.y * ratioY),
        width: Math.max(24, Math.round(area.width * ratioX)),
        height: Math.max(20, Math.round(area.height * ratioY)),
        fontSize: Math.max(8, Math.round(area.fontSize * ratioY)),
        subFontSize: Math.max(8, Math.round(area.subFontSize * ratioY)),
        letterSpacing: Math.round(area.letterSpacing * fontScale),
        paddingX: Math.max(4, Math.round(area.paddingX * ratioX)),
        paddingY: Math.max(2, Math.round(area.paddingY * ratioY)),
      }));

      const nextBase: SignState = {
        ...prev,
        mode: prev.mode,
        resolutionPreset: presetId,
        width: targetW,
        height: targetH,
        led: {
          ...prev.led,
          dotPitch: Math.max(3, Math.round(prev.led.dotPitch * fontScale)),
        },
        layers: nextLayers,
        areas: nextAreas,
      };

      const centerX = computeRemainingCenterX(nextBase);
      nextLayers.mainText = {
        ...nextLayers.mainText,
        x: centerX,
        align: 'center',
      };
      nextLayers.subText = {
        ...nextLayers.subText,
        x: centerX,
        align: 'center',
      };

      if (isScrollPanelWidth(targetW)) {
        const sizes = computeAutoFontSizes(
          targetW,
          targetH,
          prev.itineraryLines,
          prev.layers.lineNumber.enabled && prev.led.showSplitArea,
          prev.led.splitRatio,
          prev.scrollPanels.length
        );
        nextLayers.lineNumber.y = Math.round(targetH / 2);
        nextLayers.mainText.fontSize = sizes.mainSize;
        nextLayers.mainText.y = sizes.mainY;
        nextLayers.subText.fontSize = sizes.subSize;
        nextLayers.subText.y = sizes.subY;
      }

      return nextBase;
    });
  };

  const handleApplyPreset = (preset: SignPreset) => {
    setState((prev) => {
      const patch = preset.apply(prev.width, prev.height);
      return {
        ...prev,
        ...patch,
        mode: patch.mode ?? preset.mode ?? prev.mode,
        presetId: preset.id,
        layers: patch.layers ?? prev.layers,
      };
    });
  };

  const handleSaveCustomPreset = async (
    name: string,
    description: string,
    existingId?: string
  ) => {
    const id =
      existingId ?? `preset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const configJson = extractPresetConfigFromState(state);
    const dbRecord: DbPresetRecord = {
      id,
      name: name.trim(),
      description: description.trim() || 'Preset personalizado do PainelFix.',
      sign_mode: state.mode === 'petropolis' ? 'petropolis' : 'led',
      config_json: configJson,
      is_builtin: false,
      is_active: true,
    };

    const nextPresets = mergeDbPresetsWithLocal(presetsRef.current, [dbRecord]);
    setPresets(nextPresets);
    saveLocalCustomPresets(
      nextPresets
        .filter((p) => !p.isBuiltin)
        .map((p) => presetToDbRecord(p, configJson))
    );
    setState((prev) => ({ ...prev, presetId: id }));

    if (!getAuthToken() || isForceOfflineMode()) {
      setSyncStatus('offline');
      return;
    }

    try {
      setSyncStatus('syncing');
      await upsertPreset(dbRecord);
      setSyncStatus('synced');
      setLastSyncedAt(new Date().toISOString());
    } catch (err) {
      if (err instanceof ApiUnauthorizedError) {
        handleUnauthorizedSession(err.message);
      } else if (err instanceof ApiOfflineError) {
        setSyncStatus('offline');
      } else {
        setSyncStatus('error');
      }
    }
  };

  const handleDeleteCustomPreset = async (presetId: string) => {
    const nextPresets = presetsRef.current.filter((p) => p.id !== presetId || p.isBuiltin);
    setPresets(nextPresets);
    saveLocalCustomPresets(
      nextPresets.filter((p) => !p.isBuiltin).map((p) => presetToDbRecord(p))
    );

    if (!getAuthToken() || isForceOfflineMode()) {
      saveDeletedPresetIds([...loadDeletedPresetIds(), presetId]);
      setSyncStatus('offline');
      return;
    }

    try {
      await deletePreset(presetId);
    } catch (err) {
      saveDeletedPresetIds([...loadDeletedPresetIds(), presetId]);
      if (err instanceof ApiUnauthorizedError) {
        handleUnauthorizedSession(err.message);
      } else if (err instanceof ApiOfflineError) {
        setSyncStatus('offline');
      }
    }
  };

  const handleUpdateLayer = (layerId: TextLayerId, patch: Partial<TextLayerConfig>) => {
    if (patch.fontFamily !== undefined) {
      const nextFamily = patch.fontFamily;
      const targetFont = fonts.find((f) => f.family === nextFamily);
      const isSingleWeight =
        SINGLE_WEIGHT_400_FONTS.has(nextFamily) || Boolean(targetFont?.isCustom);
      if (isSingleWeight && patch.fontWeight === undefined) {
        patch = { ...patch, fontWeight: '400' };
      }
      ensureCanvasFontLoaded(
        nextFamily,
        patch.fontWeight ?? state.layers[layerId].fontWeight,
        patch.italic ?? state.layers[layerId].italic,
        patch.fontSize ?? state.layers[layerId].fontSize
      ).then(() => setFontsVersion((v) => v + 1));
    }
    if (patch.extraFonts !== undefined && patch.extraFonts.length > 0) {
      Promise.all(
        patch.extraFonts.map((fam) =>
          ensureCanvasFontLoaded(
            fam,
            patch.fontWeight ?? state.layers[layerId].fontWeight,
            patch.italic ?? state.layers[layerId].italic,
            patch.fontSize ?? state.layers[layerId].fontSize
          )
        )
      ).then(() => setFontsVersion((v) => v + 1));
    }

    setState((prev) => {
      const updatedLayer: TextLayerConfig = {
        ...prev.layers[layerId],
        ...patch,
      };
      const nextState: SignState = {
        ...prev,
        layers: {
          ...prev.layers,
          [layerId]: updatedLayer,
        },
      };

      // Sync itineraryLines if user toggles subText.enabled directly
      if (layerId === 'subText' && patch.enabled !== undefined) {
        nextState.itineraryLines = patch.enabled ? 2 : 1;
        if (!patch.enabled) {
          nextState.layers.mainText = {
            ...nextState.layers.mainText,
            y: Math.round(prev.height / 2),
          };
        } else {
          const { mainY, subY } = computeCenteredTwoLineY(
            prev.height,
            nextState.layers.mainText.fontSize,
            nextState.layers.subText.fontSize
          );
          nextState.layers.mainText = { ...nextState.layers.mainText, y: mainY };
          nextState.layers.subText = { ...nextState.layers.subText, y: subY };
        }
      }

      // If user adjusts fontSize in scrollPanel (> 2048px) and didn't explicitly set y, re-center vertically taking fontSize into account
      if (
        isScrollPanelWidth(prev.width) &&
        patch.fontSize !== undefined &&
        patch.y === undefined
      ) {
        if (layerId === 'lineNumber') {
          nextState.layers.lineNumber = {
            ...nextState.layers.lineNumber,
            y: Math.round(prev.height / 2),
          };
        } else if (!nextState.layers.subText.enabled && layerId === 'mainText') {
          nextState.layers.mainText = {
            ...nextState.layers.mainText,
            y: Math.round(prev.height / 2),
          };
        } else if (
          nextState.layers.subText.enabled &&
          (layerId === 'mainText' || layerId === 'subText')
        ) {
          const { mainY, subY } = computeCenteredTwoLineY(
            prev.height,
            nextState.layers.mainText.fontSize,
            nextState.layers.subText.fontSize
          );
          nextState.layers.mainText = { ...nextState.layers.mainText, y: mainY };
          nextState.layers.subText = { ...nextState.layers.subText, y: subY };
        }
      }

      // If user toggles lineNumber.enabled, center mainText & subText in remaining space
      if (layerId === 'lineNumber' && patch.enabled !== undefined) {
        const centerX = computeRemainingCenterX(nextState);
        nextState.layers.mainText = {
          ...nextState.layers.mainText,
          align: 'center',
          x: centerX,
        };
        nextState.layers.subText = {
          ...nextState.layers.subText,
          align: 'center',
          x: centerX,
        };
      }

      // Keep scrollPanels[0] mirrored with mainText / subText text edits
      if (
        (layerId === 'mainText' || layerId === 'subText') &&
        patch.text !== undefined &&
        nextState.scrollPanels.length > 0
      ) {
        const nextPanels = [...nextState.scrollPanels];
        nextPanels[0] = {
          ...nextPanels[0],
          mainText: layerId === 'mainText' ? patch.text : nextPanels[0].mainText,
          subText: layerId === 'subText' ? patch.text : nextPanels[0].subText,
        };
        nextState.scrollPanels = nextPanels;
      }

      return nextState;
    });
  };

  const handleChangeItineraryLines = (lines: 1 | 2) => {
    setState((prev) => {
      const hasLine = prev.layers.lineNumber.enabled && prev.led.showSplitArea;
      const sizes = computeAutoFontSizes(
        prev.width,
        prev.height,
        lines,
        hasLine,
        prev.led.splitRatio,
        prev.scrollPanels.length
      );
      const centerX = computeRemainingCenterX(prev);

      const nextMainFont = lines === 1 ? 'DotGothic16' : 'VT323';
      const nextSubFont = 'Silkscreen';

      return {
        ...prev,
        itineraryLines: lines,
        layers: {
          ...prev.layers,
          mainText: {
            ...prev.layers.mainText,
            fontFamily: nextMainFont,
            fontWeight: SINGLE_WEIGHT_400_FONTS.has(nextMainFont) ? '400' : '700',
            fontSize: sizes.mainSize,
            x: centerX,
            y: sizes.mainY,
            align: 'center',
          },
          subText: {
            ...prev.layers.subText,
            enabled: lines === 2,
            fontFamily: nextSubFont,
            fontWeight: '400',
            fontSize: sizes.subSize,
            x: centerX,
            y: sizes.subY,
            align: 'center',
          },
        },
      };
    });
  };

  const handleApplyMobitecPreset = (variant: '6x6' | '7x6') => {
    setState((prev) => {
      const family = variant === '6x6' ? 'Silkscreen' : 'VT323';
      const hasLine = prev.layers.lineNumber.enabled && prev.led.showSplitArea;
      const sizes = computeAutoFontSizes(
        prev.width,
        prev.height,
        2,
        hasLine,
        prev.led.splitRatio,
        prev.scrollPanels.length
      );
      const centerX = computeRemainingCenterX(prev);
      const mainSize = variant === '6x6' ? Math.round(sizes.mainSize * 0.86) : sizes.mainSize;
      const subSize = variant === '6x6' ? Math.round(sizes.subSize * 0.85) : sizes.subSize;
      const { mainY, subY } = computeCenteredTwoLineY(prev.height, mainSize, subSize);

      return {
        ...prev,
        itineraryLines: 2,
        layers: {
          ...prev.layers,
          mainText: {
            ...prev.layers.mainText,
            fontFamily: family,
            fontWeight: '400',
            fontSize: mainSize,
            x: centerX,
            y: mainY,
            align: 'center',
          },
          subText: {
            ...prev.layers.subText,
            enabled: true,
            fontFamily: family,
            fontWeight: '400',
            fontSize: subSize,
            x: centerX,
            y: subY,
            align: 'center',
          },
        },
      };
    });
  };

  const handleAddScrollPanel = () => {
    setState((prev) => ({
      ...prev,
      scrollPanels: [
        ...prev.scrollPanels,
        {
          id: `panel-${Date.now()}-${prev.scrollPanels.length + 1}`,
          mainText: `DESTINO ${prev.scrollPanels.length + 1}`,
          subText: 'VIA PRINCIPAL',
        },
      ],
    }));
  };

  const handleUpdateScrollPanel = (id: string, patch: Partial<ScrollPanelItem>) => {
    setState((prev) => {
      const idx = prev.scrollPanels.findIndex((p) => p.id === id);
      if (idx === -1) return prev;
      const nextPanels = [...prev.scrollPanels];
      nextPanels[idx] = { ...nextPanels[idx], ...patch };

      const nextLayers = { ...prev.layers };
      if (idx === 0) {
        if (patch.mainText !== undefined) {
          nextLayers.mainText = { ...nextLayers.mainText, text: patch.mainText };
        }
        if (patch.subText !== undefined) {
          nextLayers.subText = { ...nextLayers.subText, text: patch.subText };
        }
      }

      return {
        ...prev,
        scrollPanels: nextPanels,
        layers: nextLayers,
      };
    });
  };

  const handleRemoveScrollPanel = (id: string) => {
    setState((prev) => {
      if (prev.scrollPanels.length <= 1) return prev;
      const nextPanels = prev.scrollPanels.filter((p) => p.id !== id);
      return {
        ...prev,
        scrollPanels: nextPanels,
        layers: {
          ...prev.layers,
          mainText: {
            ...prev.layers.mainText,
            text: nextPanels[0]?.mainText ?? prev.layers.mainText.text,
          },
          subText: {
            ...prev.layers.subText,
            text: nextPanels[0]?.subText ?? prev.layers.subText.text,
          },
        },
      };
    });
  };

  const handleQuickAlign = (
    layerId: TextLayerId,
    action: 'left' | 'center' | 'right' | 'middleY'
  ) => {
    setState((prev) => {
      const patch = computeQuickAlign(prev, layerId, action);
      return {
        ...prev,
        layers: {
          ...prev.layers,
          [layerId]: {
            ...prev.layers[layerId],
            ...patch,
          },
        },
      };
    });
  };

  const persistCustomFontsToDbAndLocal = async (savedFonts: FontOption[]) => {
    const allCustom = fontsRef.current
      .filter((f) => f.isCustom)
      .concat(savedFonts.filter((sf) => !fontsRef.current.some((ef) => ef.id === sf.id)));
    saveLocalCustomFonts(allCustom.map(fontOptionToDbRecord));

    if (!getAuthToken() || isForceOfflineMode()) {
      setSyncStatus('offline');
      return;
    }

    for (const font of savedFonts) {
      try {
        await upsertFont(fontOptionToDbRecord(font));
      } catch (err) {
        if (err instanceof ApiUnauthorizedError) {
          handleUnauthorizedSession(err.message);
          break;
        }
        if (err instanceof ApiOfflineError) {
          setSyncStatus('offline');
        }
      }
    }
  };

  const handleUploadFonts = async (files: FileList) => {
    const loaded: FontOption[] = [];
    const duplicates: DuplicateFontCandidate[] = [];
    let invalidCount = 0;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (!isSupportedFontFile(file.name)) {
        invalidCount++;
        continue;
      }
      const existingMatch = findDuplicateFont(file.name, [...fonts, ...loaded]);
      if (existingMatch) {
        duplicates.push({
          id: `dup-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
          file,
          displayName: getFontBaseName(file.name),
          existingFont: existingMatch,
        });
        continue;
      }
      const font = await loadCustomFontFile(file);
      loaded.push(font);
    }

    if (loaded.length > 0) {
      const nextFontList = [...loaded, ...fontsRef.current];
      setFonts(nextFontList);
      saveLocalCustomFonts(
        nextFontList.filter((f) => f.isCustom).map(fontOptionToDbRecord)
      );
      setFontsVersion((v) => v + 1);
      handleUpdateLayer(activeLayer, {
        fontFamily: loaded[0].family,
        fontWeight: '400',
        italic: false,
      });
      void persistCustomFontsToDbAndLocal(loaded);
    }

    if (duplicates.length > 0) {
      setPendingDuplicateFonts((prev) => {
        const next = [...prev];
        for (const dup of duplicates) {
          const existingIdx = next.findIndex(
            (item) => item.existingFont.id === dup.existingFont.id
          );
          if (existingIdx >= 0) {
            next[existingIdx] = dup;
          } else {
            next.push(dup);
          }
        }
        return next;
      });
    }

    if (loaded.length === 0 && duplicates.length === 0 && invalidCount > 0) {
      throw new Error('Formato inválido. Use arquivos .ttf, .otf, .woff ou .woff2.');
    }

    return {
      addedCount: loaded.length,
      duplicateNames: duplicates.map((d) => d.file.name),
      invalidCount,
    };
  };

  const replaceFontWithCandidate = async (candidate: DuplicateFontCandidate) => {
    const existing = candidate.existingFont;
    const replaced = await loadCustomFontFile(candidate.file, existing.id);
    if (existing.isCustom) {
      removeCustomFont(existing.family);
    }

    const nextFonts = fontsRef.current.map((f) => (f.id === existing.id ? replaced : f));
    setFonts(nextFonts);
    saveLocalCustomFonts(
      nextFonts.filter((f) => f.isCustom).map(fontOptionToDbRecord)
    );
    void persistCustomFontsToDbAndLocal([replaced]);

    setBatchItems((prevItems) =>
      prevItems.map((item) => {
        let changed = false;
        const nextLayers = { ...item.state.layers };
        for (const id of LAYER_ORDER) {
          const layer = nextLayers[id];
          const updatedPrimary =
            layer.fontFamily === existing.family ? replaced.family : layer.fontFamily;
          const updatedExtras = (layer.extraFonts ?? []).map((fam) =>
            fam === existing.family ? replaced.family : fam
          );
          const updatedRules = (layer.fontTextRules ?? []).map((r) =>
            r.fontFamily === existing.family ? { ...r, fontFamily: replaced.family } : r
          );
          if (
            updatedPrimary !== layer.fontFamily ||
            updatedExtras.some((fam, idx) => fam !== (layer.extraFonts ?? [])[idx]) ||
            updatedRules.some(
              (r, idx) => r.fontFamily !== (layer.fontTextRules ?? [])[idx]?.fontFamily
            )
          ) {
            changed = true;
            nextLayers[id] = {
              ...layer,
              fontFamily: updatedPrimary,
              extraFonts: updatedExtras,
              fontTextRules: updatedRules,
            };
          }
        }

        const nextAreas = (item.state.areas ?? []).map((area) => {
          const updatedPrimary =
            area.fontFamily === existing.family ? replaced.family : area.fontFamily;
          const updatedSub =
            area.subFontFamily === existing.family ? replaced.family : area.subFontFamily;
          const updatedExtras = (area.extraFonts ?? []).map((fam) =>
            fam === existing.family ? replaced.family : fam
          );
          const updatedRules = (area.fontTextRules ?? []).map((r) =>
            r.fontFamily === existing.family ? { ...r, fontFamily: replaced.family } : r
          );
          if (
            updatedPrimary !== area.fontFamily ||
            updatedSub !== area.subFontFamily ||
            updatedExtras.some((fam, idx) => fam !== (area.extraFonts ?? [])[idx]) ||
            updatedRules.some(
              (r, idx) => r.fontFamily !== (area.fontTextRules ?? [])[idx]?.fontFamily
            )
          ) {
            changed = true;
            return {
              ...area,
              fontFamily: updatedPrimary,
              subFontFamily: updatedSub,
              extraFonts: updatedExtras,
              fontTextRules: updatedRules,
            };
          }
          return area;
        });

        if (!changed) return item;
        markSignDirty(item.id);
        return {
          ...item,
          state: {
            ...item.state,
            layers: nextLayers,
            areas: nextAreas,
          },
          updatedAt: Date.now(),
        };
      })
    );

    setFontsVersion((v) => v + 1);
  };

  const handleResolveDuplicateFont = async (
    candidateId: string,
    action: 'replace' | 'ignore'
  ) => {
    const candidate = pendingDuplicateFonts.find((d) => d.id === candidateId);
    setPendingDuplicateFonts((prev) => prev.filter((d) => d.id !== candidateId));
    if (!candidate || action === 'ignore') return;
    await replaceFontWithCandidate(candidate);
  };

  const handleResolveAllDuplicateFonts = async (action: 'replace' | 'ignore') => {
    const snapshot = [...pendingDuplicateFonts];
    setPendingDuplicateFonts([]);
    if (action === 'ignore') return;
    for (const candidate of snapshot) {
      await replaceFontWithCandidate(candidate);
    }
  };

  const handleRemoveCustomFont = async (font: FontOption) => {
    removeCustomFont(font.family);
    const remainingFonts = fontsRef.current.filter((f) => f.id !== font.id);
    setFonts(remainingFonts);
    saveLocalCustomFonts(
      remainingFonts.filter((f) => f.isCustom).map(fontOptionToDbRecord)
    );

    setBatchItems((prevItems) =>
      prevItems.map((item) => {
        let changed = false;
        const nextLayers = { ...item.state.layers };
        for (const id of LAYER_ORDER) {
          const layer = nextLayers[id];
          const filteredExtras = (layer.extraFonts ?? []).filter(
            (f) => f !== font.family
          );
          const filteredRules = (layer.fontTextRules ?? []).filter(
            (r) => r.fontFamily !== font.family
          );
          if (
            layer.fontFamily === font.family ||
            filteredExtras.length !== (layer.extraFonts ?? []).length ||
            filteredRules.length !== (layer.fontTextRules ?? []).length
          ) {
            changed = true;
            nextLayers[id] = {
              ...layer,
              fontFamily: layer.fontFamily === font.family ? 'Oswald' : layer.fontFamily,
              extraFonts: filteredExtras,
              fontTextRules: filteredRules,
            };
          }
        }
        const nextAreas = (item.state.areas ?? []).map((area) => {
          const filteredExtras = (area.extraFonts ?? []).filter((f) => f !== font.family);
          const filteredRules = (area.fontTextRules ?? []).filter(
            (r) => r.fontFamily !== font.family
          );
          if (
            area.fontFamily === font.family ||
            area.subFontFamily === font.family ||
            filteredExtras.length !== (area.extraFonts ?? []).length ||
            filteredRules.length !== (area.fontTextRules ?? []).length
          ) {
            changed = true;
            return {
              ...area,
              fontFamily: area.fontFamily === font.family ? 'Oswald' : area.fontFamily,
              subFontFamily: area.subFontFamily === font.family ? 'Oswald' : area.subFontFamily,
              extraFonts: filteredExtras,
              fontTextRules: filteredRules,
            };
          }
          return area;
        });

        if (!changed) return item;
        markSignDirty(item.id);
        return {
          ...item,
          state: {
            ...item.state,
            layers: nextLayers,
            areas: nextAreas,
          },
          updatedAt: Date.now(),
        };
      })
    );
    setFontsVersion((v) => v + 1);

    if (!getAuthToken() || isForceOfflineMode()) {
      saveDeletedFontIds([...loadDeletedFontIds(), font.id]);
      setSyncStatus('offline');
      return;
    }

    try {
      await deleteFont(font.id);
    } catch (err) {
      saveDeletedFontIds([...loadDeletedFontIds(), font.id]);
      if (err instanceof ApiUnauthorizedError) {
        handleUnauthorizedSession(err.message);
      } else if (err instanceof ApiOfflineError) {
        setSyncStatus('offline');
      }
    }
  };

  const handleResetCurrent = () => {
    setState((prev) => {
      const fresh = createInitialState();
      return {
        ...fresh,
        width: prev.width,
        height: prev.height,
        resolutionPreset: prev.resolutionPreset,
      };
    });
  };

  const handleChangeExportBackground = (bg: ExportBackground) => {
    setState((prev) => ({
      ...prev,
      exportBackground: bg,
      background: {
        ...prev.background,
        type:
          bg === 'transparent'
            ? 'transparent'
            : prev.background.type === 'transparent'
              ? 'preset'
              : prev.background.type,
      },
    }));
  };

  const handleUploadBackgroundImage = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : null;
      if (!dataUrl) return;
      setState((prev) => ({
        ...prev,
        background: {
          ...prev.background,
          type: 'image',
          imageUrl: dataUrl,
          imageName: file.name,
        },
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleApplyProfile = (profileId: string, keepTexts = true) => {
    const target = profiles.find((p) => p.id === profileId);
    if (!target) return;
    setSelectedProfileId(profileId);
    setState((prev) => applyExportProfileToState(target, prev, keepTexts));
  };

  const handleSaveProfile = (name: string) => {
    const created = createProfileFromState(name, state);
    setProfiles((prev) => {
      const next = [...prev, created];
      saveExportProfiles(next);
      return next;
    });
    setSelectedProfileId(created.id);
  };

  const handleDeleteProfile = (profileId: string) => {
    setProfiles((prev) => {
      const next = prev.filter((p) => p.id !== profileId || p.isBuiltin);
      saveExportProfiles(next);
      setSelectedProfileId(next[0]?.id ?? '');
      return next;
    });
  };

  // Multi-image Batch Handlers
  const handleDuplicateBatchItem = (sourceId: string) => {
    const source = batchItems.find((b) => b.id === sourceId) ?? activeItem;
    const clonedState = JSON.parse(JSON.stringify(source.state)) as SignState;
    const newId = `sign-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nextNum = batchItems.length + 1;
    const newItem: BatchSignItem = {
      id: newId,
      fileName: `${source.fileName || 'letreiro'}_${nextNum}`,
      hasCustomFileName: true,
      state: clonedState,
      updatedAt: Date.now(),
    };
    markSignDirty(newId);
    setBatchItems((prev) => [...prev, newItem]);
    setActiveBatchId(newId);
  };

  const handleAddFreshBatchItem = () => {
    // Preserve active Typography, colors, layout and resolution; reset only texts for the new sign
    const clonedState = JSON.parse(JSON.stringify(state)) as SignState;
    const nextNum = batchItems.length + 1;
    clonedState.layers.lineNumber = {
      ...clonedState.layers.lineNumber,
      text: '000',
      phases: [],
    };
    clonedState.layers.mainText = {
      ...clonedState.layers.mainText,
      text: `DESTINO ${nextNum}`,
      phases: [],
    };
    clonedState.layers.subText = {
      ...clonedState.layers.subText,
      text: 'VIA PRINCIPAL',
      phases: [],
    };
    clonedState.scrollPanels = [
      {
        id: `panel-${Date.now()}`,
        mainText: `DESTINO ${nextNum}`,
        subText: 'VIA PRINCIPAL',
      },
    ];

    const newId = `sign-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newItem: BatchSignItem = {
      id: newId,
      fileName: buildDefaultSignFilename(clonedState),
      hasCustomFileName: false,
      state: clonedState,
      updatedAt: Date.now(),
    };
    markSignDirty(newId);
    setBatchItems((prev) => [...prev, newItem]);
    setActiveBatchId(newId);
  };

  const handleRemoveBatchItem = async (id: string) => {
    if (batchItems.length <= 1) return;
    dirtySignIdsRef.current.delete(id);
    setBatchItems((prev) => {
      if (prev.length <= 1) return prev;
      const filtered = prev.filter((b) => b.id !== id);
      if (activeBatchId === id) {
        setActiveBatchId(filtered[0].id);
      }
      return filtered;
    });

    if (!getAuthToken() || isForceOfflineMode()) {
      addDeletedSignId(id);
      setSyncStatus('offline');
      return;
    }

    try {
      await deleteSign(id);
    } catch (err) {
      addDeletedSignId(id);
      if (err instanceof ApiUnauthorizedError) {
        handleUnauthorizedSession(err.message);
      } else if (err instanceof ApiOfflineError) {
        setSyncStatus('offline');
      }
    }
  };

  const handleUpdateBatchItemName = (id: string, fileName: string) => {
    markSignDirty(id);
    setBatchItems((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              fileName,
              hasCustomFileName: fileName.trim().length > 0,
              updatedAt: Date.now(),
            }
          : item
      )
    );
  };

  const handleUpdateBatchItemLayerText = (
    itemId: string,
    layerId: 'lineNumber' | 'mainText' | 'subText',
    text: string
  ) => {
    markSignDirty(itemId);
    setBatchItems((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item;
        const nextState: SignState = {
          ...item.state,
          layers: {
            ...item.state.layers,
            [layerId]: {
              ...item.state.layers[layerId],
              text,
            },
          },
        };
        if (
          (layerId === 'mainText' || layerId === 'subText') &&
          nextState.scrollPanels.length > 0
        ) {
          const panels = [...nextState.scrollPanels];
          panels[0] = {
            ...panels[0],
            mainText: layerId === 'mainText' ? text : panels[0].mainText,
            subText: layerId === 'subText' ? text : panels[0].subText,
          };
          nextState.scrollPanels = panels;
        }
        return {
          ...item,
          state: nextState,
          fileName: item.hasCustomFileName
            ? item.fileName
            : buildDefaultSignFilename(nextState),
          updatedAt: Date.now(),
        };
      })
    );
  };

  const handleApplyStyleToAllBatch = () => {
    setBatchItems((prev) =>
      prev.map((item) => {
        if (item.id === activeItem.id) return item;
        markSignDirty(item.id);
        const nextLayers = JSON.parse(JSON.stringify(state.layers)) as SignState['layers'];
        (['lineNumber', 'mainText', 'subText', 'auxText'] as TextLayerId[]).forEach((id) => {
          nextLayers[id].text = item.state.layers[id].text;
          nextLayers[id].phases = [...item.state.layers[id].phases];
        });
        const nextState: SignState = {
          ...JSON.parse(JSON.stringify(state)),
          layers: nextLayers,
          scrollPanels: item.state.scrollPanels,
        };
        return {
          ...item,
          state: nextState,
          updatedAt: Date.now(),
        };
      })
    );
  };

  const handleExportZip = async () => {
    if (isExportingZip || batchItems.length === 0) return;
    setIsExportingZip(true);
    try {
      const summary = await exportBatchToZip(batchItems, zipFileName);
      if (summary) {
        await recordExportToHistory({
          sign_id: summary.signIds?.[0] ?? activeItem.id,
          output_filename: summary.outputFilename,
          width: summary.width,
          height: summary.height,
          file_size_bytes: summary.fileSizeBytes,
          metadata_json: {
            ...summary.metadata,
            format: 'zip',
            signIds: summary.signIds ?? [],
          },
        });
      }
    } finally {
      setIsExportingZip(false);
    }
  };

  // Area Selection & Specific Sign Handlers
  const handleCreateAreaFromRect = (rect: SelectionRect) => {
    const newArea = createAreaFromRect(rect, state, (state.areas ?? []).length + 1);
    setState((prev) => ({
      ...prev,
      areas: [...(prev.areas ?? []), newArea],
    }));
    setSelectedAreaId(newArea.id);
    setCanvasTool('move');
    setActiveTab('areas');
  };

  const handleAddDefaultArea = () => {
    const w = Math.max(120, Math.round(state.width * 0.45));
    const h = Math.max(60, Math.round(state.height * 0.45));
    const x = Math.round((state.width - w) / 2);
    const y = Math.round((state.height - h) / 2);
    handleCreateAreaFromRect({ x, y, width: w, height: h });
  };

  const handleUpdateArea = (areaId: string, patch: Partial<SignArea>) => {
    const existing = (state.areas ?? []).find((a) => a.id === areaId);
    if (patch.fontFamily !== undefined) {
      const nextFamily = patch.fontFamily;
      const targetFont = fonts.find((f) => f.family === nextFamily);
      const isSingleWeight =
        SINGLE_WEIGHT_400_FONTS.has(nextFamily) || Boolean(targetFont?.isCustom);
      if (isSingleWeight && patch.fontWeight === undefined) {
        patch = { ...patch, fontWeight: '400' };
      }
      ensureCanvasFontLoaded(
        nextFamily,
        patch.fontWeight ?? existing?.fontWeight ?? '400',
        patch.italic ?? existing?.italic ?? false,
        patch.fontSize ?? existing?.fontSize ?? 48
      ).then(() => setFontsVersion((v) => v + 1));
    }
    if (patch.subFontFamily !== undefined) {
      const nextSubFamily = patch.subFontFamily;
      const targetFont = fonts.find((f) => f.family === nextSubFamily);
      const isSingleWeight =
        SINGLE_WEIGHT_400_FONTS.has(nextSubFamily) || Boolean(targetFont?.isCustom);
      if (isSingleWeight && patch.subFontWeight === undefined) {
        patch = { ...patch, subFontWeight: '400' };
      }
      ensureCanvasFontLoaded(
        nextSubFamily,
        patch.subFontWeight ?? existing?.subFontWeight ?? '400',
        patch.italic ?? existing?.italic ?? false,
        patch.subFontSize ?? existing?.subFontSize ?? 32
      ).then(() => setFontsVersion((v) => v + 1));
    }
    if (patch.extraFonts !== undefined && patch.extraFonts.length > 0) {
      Promise.all(
        patch.extraFonts.map((fam) =>
          ensureCanvasFontLoaded(
            fam,
            patch.fontWeight ?? existing?.fontWeight ?? '400',
            patch.italic ?? existing?.italic ?? false,
            patch.fontSize ?? existing?.fontSize ?? 48
          )
        )
      ).then(() => setFontsVersion((v) => v + 1));
    }

    setState((prev) => ({
      ...prev,
      areas: (prev.areas ?? []).map((area) =>
        area.id === areaId ? { ...area, ...patch } : area
      ),
    }));
  };

  const handleRemoveArea = (areaId: string) => {
    setState((prev) => {
      const nextAreas = (prev.areas ?? []).filter((a) => a.id !== areaId);
      if (selectedAreaId === areaId) {
        setSelectedAreaId(nextAreas[0]?.id ?? null);
      }
      return {
        ...prev,
        areas: nextAreas,
      };
    });
  };

  const handleDuplicateArea = (areaId: string) => {
    const source = (state.areas ?? []).find((a) => a.id === areaId);
    if (!source) return;
    const offset = Math.min(24, Math.max(8, Math.round(state.height * 0.05)));
    const newArea: SignArea = {
      ...source,
      id: `area-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: `${source.name} (cópia)`,
      x: Math.max(0, Math.min(state.width - source.width, source.x + offset)),
      y: Math.max(0, Math.min(state.height - source.height, source.y + offset)),
    };
    setState((prev) => ({
      ...prev,
      areas: [...(prev.areas ?? []), newArea],
    }));
    setSelectedAreaId(newArea.id);
  };

  const handleFitAreaFontsToBox = (areaId: string) => {
    setState((prev) => ({
      ...prev,
      areas: (prev.areas ?? []).map((area) => {
        if (area.id !== areaId) return area;
        const fitted = computeAreaAutoFontSizes(area.width, area.height, area.lines);
        return {
          ...area,
          fontSize: fitted.fontSize,
          subFontSize: fitted.subFontSize,
          paddingX: fitted.paddingX,
          paddingY: fitted.paddingY,
        };
      }),
    }));
  };

  const handleCopyMainStyleToArea = (areaId: string) => {
    const main = state.layers.mainText;
    const sub = state.layers.subText;
    handleUpdateArea(areaId, {
      fontFamily: main.fontFamily,
      extraFonts: [...(main.extraFonts ?? [])],
      multiFontMode: main.multiFontMode ?? 'fallback',
      fontTextRules: (main.fontTextRules ?? []).map((r) => ({ ...r })),
      fontWeight: main.fontWeight,
      italic: main.italic,
      subFontFamily: sub.fontFamily,
      subFontWeight: sub.fontWeight,
      letterSpacing: main.letterSpacing,
      scaleX: main.scaleX,
      color: main.color,
      subColor: sub.color,
      strokeColor: main.strokeColor,
      strokeWidth: main.strokeWidth,
      shadowEnabled: main.shadowEnabled,
      shadowBlur: main.shadowBlur,
    });
  };

  const handleSaveRevision = async (label: string) => {
    const rev: SignRevisionRecord = {
      id: `rev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      sign_id: activeItem.id,
      label: label.trim() || 'Edição salva',
      file_name: activeItem.fileName,
      state_json: compactStateForRevision(state),
      created_at: new Date().toISOString(),
    };

    setRevisions((prev) => {
      const next = [rev, ...prev];
      saveLocalRevisions(next);
      return next;
    });

    if (!getAuthToken() || isForceOfflineMode()) {
      setSyncStatus('offline');
      return;
    }

    try {
      setSyncStatus('syncing');
      const saved = await createRevision(rev);
      if (saved && saved.id) {
        setRevisions((prev) => {
          const next = prev.map((item) => (item.id === rev.id ? saved : item));
          saveLocalRevisions(next);
          return next;
        });
      }
      setSyncStatus('synced');
      setLastSyncedAt(new Date().toISOString());
    } catch (err) {
      if (err instanceof ApiUnauthorizedError) {
        handleUnauthorizedSession(err.message);
      } else if (err instanceof ApiOfflineError) {
        setSyncStatus('offline');
      } else {
        setSyncStatus('error');
      }
    }
  };

  const handleRestoreRevision = (revision: SignRevisionRecord) => {
    const restored = sanitizeSignState(revision?.state_json);
    setState(() => restored, { discrete: true });
  };

  const handleDeleteRevision = async (revisionId: string) => {
    setRevisions((prev) => {
      const next = prev.filter((r) => r.id !== revisionId);
      saveLocalRevisions(next);
      return next;
    });

    if (!getAuthToken() || isForceOfflineMode()) {
      saveDeletedRevisionIds([...loadDeletedRevisionIds(), revisionId]);
      setSyncStatus('offline');
      return;
    }

    try {
      await deleteRevision(revisionId);
    } catch (err) {
      saveDeletedRevisionIds([...loadDeletedRevisionIds(), revisionId]);
      if (err instanceof ApiUnauthorizedError) {
        handleUnauthorizedSession(err.message);
      } else if (err instanceof ApiOfflineError) {
        setSyncStatus('offline');
      }
    }
  };

  const handleAuthenticated = (auth: AuthResponse) => {
    const wasGuestLocal = guestLocalMode;
    setAuthToken(auth.token);
    setForceOfflineMode(false);
    setCurrentUser(auth.user);
    setGuestLocalMode(false);
    setShowAuthOverlay(false);
    setAuthNotice(null);
    if (wasGuestLocal) {
      hasLocalWorkspaceRef.current = true;
      void performAivenSync(false);
    } else {
      void performAivenSync(true);
    }
  };

  const handleLogout = () => {
    void logoutAccount().catch(() => {});
    clearAuthToken();
    setForceOfflineMode(false);

    fontsRef.current
      .filter((f) => f.isCustom)
      .forEach((f) => removeCustomFont(f.family));

    clearLocalUserWorkspaceCache();
    hasLocalWorkspaceRef.current = false;
    dirtySignIdsRef.current.clear();
    historyBySignRef.current = {};

    const freshState = createInitialState();
    const freshItem: BatchSignItem = {
      id: `sign-${Date.now()}`,
      fileName: buildDefaultSignFilename(freshState),
      hasCustomFileName: false,
      state: freshState,
      updatedAt: Date.now(),
    };

    skipNextLocalPersistSyncRef.current = true;
    setBatchItems([freshItem]);
    setActiveBatchId(freshItem.id);
    setZipFileName('letreiros_proton_bus');
    setPresets(SIGN_PRESETS);
    setFonts(BUILTIN_FONTS);
    setFontsVersion((v) => v + 1);
    setRevisions([]);
    setExportHistory([]);
    setSelectedAreaId(null);
    setLastSyncedAt(null);
    setSyncError(null);
    setSyncStatus('offline');
    setCurrentUser(null);
    setGuestLocalMode(false);
    setShowAuthOverlay(false);
    setShowKeysModal(false);
    setShowProfileModal(false);
    setAuthNotice(null);
  };

  if ((!currentUser && !guestLocalMode) || showAuthOverlay) {
    return (
      <AuthScreen
        initialNotice={authNotice}
        onAuthenticated={handleAuthenticated}
        onContinueLocal={() => {
          setGuestLocalMode(true);
          setShowAuthOverlay(false);
          setAuthNotice(null);
        }}
      />
    );
  }

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#0B0F17] text-slate-100">
      <HeaderBar
        batchCount={batchItems.length}
        isExportingZip={isExportingZip}
        syncStatus={syncStatus}
        lastSyncedAt={lastSyncedAt}
        syncError={syncError}
        currentUser={currentUser}
        onSyncNow={() => {
          setForceOfflineMode(false);
          void performAivenSync(false);
        }}
        onOpenLogin={() => {
          setForceOfflineMode(false);
          setAuthNotice(null);
          setShowAuthOverlay(true);
        }}
        onOpenProfile={() => setShowProfileModal(true)}
        onOpenActivationKeys={() => setShowKeysModal(true)}
        onLogout={handleLogout}
        onExportPng={() => void handleExportPng()}
        onExportZip={handleExportZip}
      />

      <ActivationKeysModal
        open={showKeysModal}
        onClose={() => setShowKeysModal(false)}
      />

      <ProfileModal
        open={showProfileModal}
        user={currentUser}
        onClose={() => setShowProfileModal(false)}
        onUserUpdated={(updatedUser) => setCurrentUser(updatedUser)}
        onSessionExpired={(msg) => {
          setShowProfileModal(false);
          handleUnauthorizedSession(msg);
        }}
        onOpenActivationKeys={() => setShowKeysModal(true)}
        onLogout={handleLogout}
      />

      <main className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        <SidebarControls
          state={state}
          activeTab={activeTab}
          activeLayer={activeLayer}
          fonts={fonts}
          presets={presets}
          exportHistory={exportHistory}
          onChangeTab={setActiveTab}
          onSelectLayer={(id) => setActiveLayer(id)}
          onChangeResolution={handleChangeResolution}
          onApplyPreset={handleApplyPreset}
          onSaveCustomPreset={(name, desc, existingId) =>
            void handleSaveCustomPreset(name, desc, existingId)
          }
          onDeleteCustomPreset={(presetId) => void handleDeleteCustomPreset(presetId)}
          onUpdateLed={(patch) =>
            setState((prev) => {
              const nextState: SignState = {
                ...prev,
                led: { ...prev.led, ...patch },
              };
              if (patch.showSplitArea !== undefined || patch.splitRatio !== undefined) {
                const centerX = computeRemainingCenterX(nextState);
                nextState.layers = {
                  ...nextState.layers,
                  mainText: { ...nextState.layers.mainText, x: centerX, align: 'center' },
                  subText: { ...nextState.layers.subText, x: centerX, align: 'center' },
                };
              }
              return nextState;
            })
          }
          onUpdateAnimation={(patch) =>
            setState((prev) => ({
              ...prev,
              animation: { ...prev.animation, ...patch },
            }))
          }
          onUpdateLayer={handleUpdateLayer}
          onQuickAlign={handleQuickAlign}
          onChangeItineraryLines={handleChangeItineraryLines}
          onApplyMobitecPreset={handleApplyMobitecPreset}
          onAddScrollPanel={handleAddScrollPanel}
          onUpdateScrollPanel={handleUpdateScrollPanel}
          onRemoveScrollPanel={handleRemoveScrollPanel}
          onChangeExportBackground={handleChangeExportBackground}
          onUpdateBackground={(patch: Partial<CustomBackgroundConfig>) =>
            setState((prev) => ({
              ...prev,
              background: { ...prev.background, ...patch },
            }))
          }
          onUploadBackgroundImage={handleUploadBackgroundImage}
          onUploadFonts={handleUploadFonts}
          onRemoveCustomFont={(font) => void handleRemoveCustomFont(font)}
          pendingDuplicateFonts={pendingDuplicateFonts}
          onResolveDuplicateFont={handleResolveDuplicateFont}
          onResolveAllDuplicateFonts={handleResolveAllDuplicateFonts}
          profiles={profiles}
          selectedProfileId={selectedProfileId}
          onSelectProfile={setSelectedProfileId}
          onApplyProfile={handleApplyProfile}
          onSaveProfile={handleSaveProfile}
          onDeleteProfile={handleDeleteProfile}
          batchItems={batchItems}
          activeBatchId={activeItem.id}
          zipFileName={zipFileName}
          isExportingZip={isExportingZip}
          onChangeZipFileName={setZipFileName}
          onSelectBatchItem={(id) => {
            setActiveBatchId(id);
            const target = batchItems.find((b) => b.id === id);
            setSelectedAreaId(target?.state.areas?.[0]?.id ?? null);
          }}
          onAddFreshBatchItem={handleAddFreshBatchItem}
          onDuplicateBatchItem={handleDuplicateBatchItem}
          onRemoveBatchItem={(id) => void handleRemoveBatchItem(id)}
          onUpdateBatchItemName={handleUpdateBatchItemName}
          onUpdateBatchItemLayerText={handleUpdateBatchItemLayerText}
          onApplyStyleToAllBatch={handleApplyStyleToAllBatch}
          onExportZip={handleExportZip}
          canvasTool={canvasTool}
          selectedAreaId={selectedAreaId}
          onChangeCanvasTool={setCanvasTool}
          onSelectArea={setSelectedAreaId}
          onAddDefaultArea={handleAddDefaultArea}
          onUpdateArea={handleUpdateArea}
          onRemoveArea={handleRemoveArea}
          onDuplicateArea={handleDuplicateArea}
          onFitAreaFontsToBox={handleFitAreaFontsToBox}
          onCopyMainStyleToArea={handleCopyMainStyleToArea}
        />

        <CanvasPreview
          state={state}
          activeLayer={activeLayer}
          canvasTool={canvasTool}
          selectedAreaId={selectedAreaId}
          fontsVersion={fontsVersion}
          bgImage={bgImage}
          profiles={profiles}
          selectedProfileId={selectedProfileId}
          batchItems={batchItems}
          activeBatchId={activeItem.id}
          onChangeCanvasTool={setCanvasTool}
          onSelectArea={(id) => {
            setSelectedAreaId(id);
            if (id) setActiveTab('areas');
          }}
          onCreateAreaFromRect={handleCreateAreaFromRect}
          onUpdateArea={handleUpdateArea}
          onSelectBatchItem={(id) => {
            setActiveBatchId(id);
            const target = batchItems.find((b) => b.id === id);
            setSelectedAreaId(target?.state.areas?.[0]?.id ?? null);
          }}
          onUpdateBatchItemName={handleUpdateBatchItemName}
          onDuplicateBatchItem={handleDuplicateBatchItem}
          onOpenBatchTab={() => setActiveTab('batch')}
          onApplyProfile={(id) => handleApplyProfile(id, true)}
          onChangePreviewMode={(previewMode: PreviewMode) =>
            setState((prev) => ({ ...prev, previewMode }))
          }
          onToggleGuides={() =>
            setState((prev) => ({ ...prev, showGuides: !prev.showGuides }))
          }
          onChangeExportBackground={handleChangeExportBackground}
          onTogglePlay={() =>
            setState((prev) => ({
              ...prev,
              animation: { ...prev.animation, playing: !prev.animation.playing },
            }))
          }
          onNudgeLayer={(layerId, x, y) => handleUpdateLayer(layerId, { x, y })}
          onSelectLayer={(id) => {
            setSelectedAreaId(null);
            setActiveLayer(id);
            setActiveTab('text');
          }}
          onResetCurrent={handleResetCurrent}
          canUndo={historyFlags.canUndo}
          canRedo={historyFlags.canRedo}
          onUndo={handleUndo}
          onRedo={handleRedo}
          revisions={revisions}
          onSaveRevision={(label) => void handleSaveRevision(label)}
          onRestoreRevision={handleRestoreRevision}
          onDeleteRevision={(revId) => void handleDeleteRevision(revId)}
        />
      </main>
    </div>
  );
}
