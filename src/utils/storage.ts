import { createInitialState } from '../data/presets';
import {
  BatchSignItem,
  DbExportRecord,
  DbFontRecord,
  DbPresetRecord,
  DbSignRecord,
  ExportProfile,
  FontOption,
  SignArea,
  SignRevisionRecord,
  SignState,
  TextLayerId,
} from '../types/sign';
import {
  SINGLE_WEIGHT_400_FONTS,
  buildDefaultSignFilename,
  computeRemainingCenterX,
} from './canvasRenderer';

const AUTOSAVE_STORAGE_KEY = 'protonbus_sign_autosave_v1';
const PROFILES_STORAGE_KEY = 'protonbus_sign_profiles_v1';
const BATCH_STORAGE_KEY = 'protonbus_sign_batch_v1';
const CUSTOM_PRESETS_STORAGE_KEY = 'painelfix_custom_presets_v1';
const CUSTOM_FONTS_STORAGE_KEY = 'painelfix_custom_fonts_v1';
const EXPORT_HISTORY_STORAGE_KEY = 'painelfix_export_history_v1';
const PENDING_EXPORTS_STORAGE_KEY = 'painelfix_pending_exports_v1';
const DELETED_SIGNS_STORAGE_KEY = 'painelfix_deleted_signs_v1';
const DELETED_PRESETS_STORAGE_KEY = 'painelfix_deleted_presets_v1';
const DELETED_FONTS_STORAGE_KEY = 'painelfix_deleted_fonts_v1';
const REVISIONS_STORAGE_KEY = 'painelfix_revisions_v1';
const DELETED_REVISIONS_STORAGE_KEY = 'painelfix_deleted_revisions_v1';

function createBuiltinExportProfiles(): ExportProfile[] {
  const ledBase = createInitialState();
  const scrollBase = createInitialState();

  return [
    {
      id: 'builtin-1024-led',
      name: 'Padrão 1024 LED',
      isBuiltin: true,
      createdAt: 1,
      snapshot: {
        resolutionPreset: '1024x512',
        width: 1024,
        height: 512,
        mode: 'led',
        itineraryLines: 2,
        exportBackground: 'black',
        background: ledBase.background,
        led: ledBase.led,
        petropolis: ledBase.petropolis,
        layers: ledBase.layers,
      },
    },
    {
      id: 'builtin-scrollpanel-4096',
      name: 'scrollPanel 4096 LED',
      isBuiltin: true,
      createdAt: 2,
      snapshot: {
        resolutionPreset: 'custom',
        width: 4096,
        height: 256,
        mode: 'led',
        itineraryLines: 2,
        exportBackground: 'black',
        background: scrollBase.background,
        led: {
          ...scrollBase.led,
          dotPitch: 4,
          glowIntensity: 0,
        },
        petropolis: scrollBase.petropolis,
        layers: {
          ...scrollBase.layers,
          lineNumber: {
            ...scrollBase.layers.lineNumber,
            fontSize: 90,
            x: 530,
            y: 128,
          },
          mainText: {
            ...scrollBase.layers.mainText,
            fontSize: 64,
            x: 2580,
            y: 88,
          },
          subText: {
            ...scrollBase.layers.subText,
            fontSize: 44,
            x: 2580,
            y: 184,
          },
          auxText: {
            ...scrollBase.layers.auxText,
            fontSize: 28,
            x: 530,
            y: 215,
          },
        },
      },
    },
  ];
}

export function sanitizeSignState(parsed: Partial<SignState> | null | undefined): SignState {
  const fallback = createInitialState();
  if (!parsed || typeof parsed !== 'object') return fallback;

  const isLegacySchema = !parsed.schemaVersion || parsed.schemaVersion < 2;
  const mergedLayers = { ...fallback.layers };

  if (parsed.layers) {
    (['lineNumber', 'mainText', 'subText', 'auxText'] as TextLayerId[]).forEach((id) => {
      if (parsed.layers?.[id]) {
        const layer = {
          ...fallback.layers[id],
          ...parsed.layers[id],
        };
        if (isLegacySchema) {
          layer.shadowEnabled = false;
          layer.shadowBlur = 10;
          if (SINGLE_WEIGHT_400_FONTS.has(layer.fontFamily)) {
            layer.fontWeight = '400';
          }
        } else {
          layer.shadowEnabled = layer.shadowEnabled ?? false;
          layer.shadowBlur = layer.shadowBlur ?? 10;
        }
        layer.extraFonts = Array.isArray(layer.extraFonts)
          ? layer.extraFonts.filter((f): f is string => typeof f === 'string' && f.trim().length > 0)
          : [];
        layer.fontTextRules = Array.isArray(layer.fontTextRules)
          ? layer.fontTextRules.filter(
              (r) =>
                Boolean(
                  r &&
                    typeof r.id === 'string' &&
                    typeof r.fontFamily === 'string' &&
                    typeof r.text === 'string' &&
                    r.text.length > 0
                )
            )
          : [];
        mergedLayers[id] = layer;
      }
    });
  }

  return {
    ...fallback,
    ...parsed,
    mode: parsed.mode === 'petropolis' ? 'petropolis' : 'led',
    presetId: typeof parsed.presetId === 'string' ? parsed.presetId : fallback.presetId,
    schemaVersion: 2,
    width:
      typeof parsed.width === 'number' && parsed.width >= 64 && parsed.width <= 8192
        ? parsed.width
        : fallback.width,
    height:
      typeof parsed.height === 'number' && parsed.height >= 32 && parsed.height <= 2048
        ? parsed.height
        : fallback.height,
    background: {
      ...fallback.background,
      ...(parsed.background ?? {}),
    },
    led: {
      ...fallback.led,
      ...(parsed.led ?? {}),
      ...(isLegacySchema ? { glowIntensity: 0 } : {}),
    },
    petropolis: {
      ...fallback.petropolis,
      ...(parsed.petropolis ?? {}),
    },
    layers: mergedLayers,
    scrollPanels:
      Array.isArray(parsed.scrollPanels) && parsed.scrollPanels.length > 0
        ? parsed.scrollPanels
        : fallback.scrollPanels,
    areas: Array.isArray(parsed.areas)
      ? parsed.areas
          .filter(
            (a): a is SignArea =>
              Boolean(a && typeof a.id === 'string' && typeof a.width === 'number' && typeof a.height === 'number')
          )
          .map((a) => ({
            ...a,
            extraFonts: Array.isArray(a.extraFonts)
              ? a.extraFonts.filter((f): f is string => typeof f === 'string' && f.trim().length > 0)
              : [],
            fontTextRules: Array.isArray(a.fontTextRules)
              ? a.fontTextRules.filter(
                  (r) =>
                    Boolean(
                      r &&
                        typeof r.id === 'string' &&
                        typeof r.fontFamily === 'string' &&
                        typeof r.text === 'string' &&
                        r.text.length > 0
                    )
                )
              : [],
          }))
      : [],
    animation: {
      ...fallback.animation,
      ...(parsed.animation ?? {}),
      playing: false,
    },
  };
}

export function loadAutosavedState(): SignState {
  try {
    const raw = window.localStorage.getItem(AUTOSAVE_STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as Partial<SignState>;
    return sanitizeSignState(parsed);
  } catch {
    return createInitialState();
  }
}

export function saveAutosavedState(state: SignState): void {
  try {
    window.localStorage.setItem(AUTOSAVE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    try {
      const compact: SignState = {
        ...state,
        background: {
          ...state.background,
          imageUrl: null,
          imageName: null,
          type: state.background.type === 'image' ? 'preset' : state.background.type,
        },
      };
      window.localStorage.setItem(AUTOSAVE_STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // Ignore storage errors silently in restricted environments
    }
  }
}

export interface BatchWorkspaceData {
  items: BatchSignItem[];
  activeItemId: string;
  zipFileName: string;
}

export function loadBatchWorkspace(): BatchWorkspaceData {
  const fallbackState = loadAutosavedState();
  const fallbackItem: BatchSignItem = {
    id: `sign-${Date.now()}`,
    fileName: buildDefaultSignFilename(fallbackState),
    hasCustomFileName: false,
    state: fallbackState,
    updatedAt: Date.now(),
  };

  try {
    const raw = window.localStorage.getItem(BATCH_STORAGE_KEY);
    if (!raw) {
      return {
        items: [fallbackItem],
        activeItemId: fallbackItem.id,
        zipFileName: 'letreiros_proton_bus',
      };
    }

    const parsed = JSON.parse(raw) as Partial<BatchWorkspaceData>;
    if (!parsed || !Array.isArray(parsed.items) || parsed.items.length === 0) {
      return {
        items: [fallbackItem],
        activeItemId: fallbackItem.id,
        zipFileName: 'letreiros_proton_bus',
      };
    }

    const sanitizedItems: BatchSignItem[] = parsed.items.map((item, idx) => {
      const cleanState = sanitizeSignState(item?.state);
      return {
        id: item?.id || `sign-${Date.now()}-${idx}`,
        fileName:
          typeof item?.fileName === 'string' && item.fileName.trim()
            ? item.fileName
            : buildDefaultSignFilename(cleanState),
        hasCustomFileName: Boolean(item?.hasCustomFileName),
        state: cleanState,
        updatedAt: typeof item?.updatedAt === 'number' ? item.updatedAt : Date.now(),
      };
    });

    const activeExists = sanitizedItems.some((it) => it.id === parsed.activeItemId);
    return {
      items: sanitizedItems,
      activeItemId: activeExists ? (parsed.activeItemId as string) : sanitizedItems[0].id,
      zipFileName:
        typeof parsed.zipFileName === 'string' && parsed.zipFileName.trim()
          ? parsed.zipFileName
          : 'letreiros_proton_bus',
    };
  } catch {
    return {
      items: [fallbackItem],
      activeItemId: fallbackItem.id,
      zipFileName: 'letreiros_proton_bus',
    };
  }
}

export function saveBatchWorkspace(data: BatchWorkspaceData): void {
  try {
    window.localStorage.setItem(BATCH_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Strip large base64 background images on quota overflow
    try {
      const compacted: BatchWorkspaceData = {
        ...data,
        items: data.items.map((item) => ({
          ...item,
          state: {
            ...item.state,
            background: {
              ...item.state.background,
              imageUrl:
                item.state.background.imageUrl &&
                item.state.background.imageUrl.length < 150000
                  ? item.state.background.imageUrl
                  : null,
            },
          },
        })),
      };
      window.localStorage.setItem(BATCH_STORAGE_KEY, JSON.stringify(compacted));
    } catch {
      // Ignore quota errors silently
    }
  }
}

export function loadExportProfiles(): ExportProfile[] {
  const builtins = createBuiltinExportProfiles();
  try {
    const raw = window.localStorage.getItem(PROFILES_STORAGE_KEY);
    if (!raw) return builtins;
    const parsed = JSON.parse(raw) as ExportProfile[];
    if (!Array.isArray(parsed)) return builtins;

    const customProfiles = parsed.filter(
      (p) => p && p.id && p.name && p.snapshot && !p.isBuiltin
    );
    return [...builtins, ...customProfiles];
  } catch {
    return builtins;
  }
}

export function saveExportProfiles(profiles: ExportProfile[]): void {
  try {
    const customOnly = profiles.filter((p) => !p.isBuiltin);
    window.localStorage.setItem(PROFILES_STORAGE_KEY, JSON.stringify(customOnly));
  } catch {
    // Ignore storage quota errors
  }
}

export function createProfileFromState(name: string, state: SignState): ExportProfile {
  const clonedLayers = JSON.parse(JSON.stringify(state.layers)) as SignState['layers'];
  const clonedAreas = JSON.parse(JSON.stringify(state.areas ?? [])) as SignArea[];
  return {
    id: `profile-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim(),
    isBuiltin: false,
    createdAt: Date.now(),
    snapshot: {
      resolutionPreset: state.resolutionPreset,
      width: state.width,
      height: state.height,
      mode: state.mode === 'petropolis' ? 'petropolis' : 'led',
      itineraryLines: state.itineraryLines,
      exportBackground: state.exportBackground,
      background: {
        ...state.background,
        imageUrl:
          state.background.imageUrl && state.background.imageUrl.length < 300000
            ? state.background.imageUrl
            : null,
      },
      led: { ...state.led },
      petropolis: { ...state.petropolis },
      layers: clonedLayers,
      areas: clonedAreas,
    },
  };
}

export function applyExportProfileToState(
  profile: ExportProfile,
  current: SignState,
  keepCurrentTexts: boolean
): SignState {
  const snap = profile.snapshot;
  const nextLayers = JSON.parse(JSON.stringify(snap.layers)) as SignState['layers'];

  (['lineNumber', 'mainText', 'subText', 'auxText'] as TextLayerId[]).forEach((id) => {
    nextLayers[id] = {
      ...nextLayers[id],
      shadowEnabled: nextLayers[id].shadowEnabled ?? false,
      shadowBlur: nextLayers[id].shadowBlur ?? 10,
    };
    if (keepCurrentTexts) {
      nextLayers[id].text = current.layers[id].text;
      nextLayers[id].phases = [...current.layers[id].phases];
    }
  });

  const nextState: SignState = {
    ...current,
    resolutionPreset: snap.resolutionPreset,
    width: snap.width,
    height: snap.height,
    mode: snap.mode === 'petropolis' ? 'petropolis' : 'led',
    itineraryLines: snap.itineraryLines,
    exportBackground: snap.exportBackground,
    background: { ...snap.background },
    led: { ...snap.led },
    petropolis: { ...snap.petropolis },
    layers: nextLayers,
    areas: Array.isArray(snap.areas)
      ? (JSON.parse(JSON.stringify(snap.areas)) as SignArea[])
      : current.areas,
  };

  const centerX = computeRemainingCenterX(nextState);
  if (nextState.layers.mainText.align === 'center') {
    nextState.layers.mainText.x = centerX;
  }
  if (nextState.layers.subText.align === 'center') {
    nextState.layers.subText.x = centerX;
  }

  if (!keepCurrentTexts && nextState.scrollPanels.length > 0) {
    const panels = [...nextState.scrollPanels];
    panels[0] = {
      ...panels[0],
      mainText: nextState.layers.mainText.text,
      subText: nextState.layers.subText.text,
    };
    nextState.scrollPanels = panels;
  }

  return nextState;
}

function getSafeStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function readJsonArray<T>(key: string): T[] {
  try {
    const storage = getSafeStorage();
    if (!storage) return [];
    const raw = storage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? (parsed.filter((item) => item !== null && item !== undefined) as T[])
      : [];
  } catch {
    return [];
  }
}

function writeJsonArray<T>(key: string, items: T[]): void {
  try {
    const storage = getSafeStorage();
    if (!storage) return;
    storage.setItem(key, JSON.stringify(Array.isArray(items) ? items : []));
  } catch {
    // Ignore storage quota or security errors
  }
}

export function loadLocalCustomPresets(): DbPresetRecord[] {
  return readJsonArray<DbPresetRecord>(CUSTOM_PRESETS_STORAGE_KEY);
}

export function saveLocalCustomPresets(records: DbPresetRecord[]): void {
  writeJsonArray(CUSTOM_PRESETS_STORAGE_KEY, records);
}

export function loadLocalCustomFonts(): DbFontRecord[] {
  return readJsonArray<DbFontRecord>(CUSTOM_FONTS_STORAGE_KEY);
}

export function saveLocalCustomFonts(records: DbFontRecord[]): void {
  writeJsonArray(CUSTOM_FONTS_STORAGE_KEY, records);
}

export function loadLocalExportHistory(): DbExportRecord[] {
  return readJsonArray<DbExportRecord>(EXPORT_HISTORY_STORAGE_KEY);
}

export function saveLocalExportHistory(records: DbExportRecord[]): void {
  writeJsonArray(EXPORT_HISTORY_STORAGE_KEY, records.slice(0, 50));
}

export function loadPendingExports(): DbExportRecord[] {
  return readJsonArray<DbExportRecord>(PENDING_EXPORTS_STORAGE_KEY);
}

export function savePendingExports(records: DbExportRecord[]): void {
  writeJsonArray(PENDING_EXPORTS_STORAGE_KEY, records.slice(0, 50));
}

export function enqueuePendingExport(record: DbExportRecord): void {
  const existing = loadPendingExports();
  savePendingExports([...existing, record]);
}

export function loadDeletedSignIds(): string[] {
  return readJsonArray<string>(DELETED_SIGNS_STORAGE_KEY);
}

export function saveDeletedSignIds(ids: string[]): void {
  writeJsonArray(DELETED_SIGNS_STORAGE_KEY, Array.from(new Set(ids)));
}

export function addDeletedSignId(id: string): void {
  saveDeletedSignIds([...loadDeletedSignIds(), id]);
}

export function loadDeletedPresetIds(): string[] {
  return readJsonArray<string>(DELETED_PRESETS_STORAGE_KEY);
}

export function saveDeletedPresetIds(ids: string[]): void {
  writeJsonArray(DELETED_PRESETS_STORAGE_KEY, Array.from(new Set(ids)));
}

export function loadDeletedFontIds(): string[] {
  return readJsonArray<string>(DELETED_FONTS_STORAGE_KEY);
}

export function saveDeletedFontIds(ids: string[]): void {
  writeJsonArray(DELETED_FONTS_STORAGE_KEY, Array.from(new Set(ids)));
}

export function signItemToDbPayload(item: BatchSignItem): DbSignRecord {
  const { state } = item;
  const compactImageUrl =
    state.background.imageUrl && state.background.imageUrl.length <= 450_000
      ? state.background.imageUrl
      : null;

  const cleanState: SignState & {
    fileName?: string;
    hasCustomFileName?: boolean;
    updatedAt?: number;
  } = {
    ...state,
    background: {
      ...state.background,
      imageUrl: compactImageUrl,
    },
    fileName: item.fileName,
    hasCustomFileName: Boolean(item.hasCustomFileName),
    updatedAt: item.updatedAt,
  };

  return {
    id: item.id,
    title: item.fileName || buildDefaultSignFilename(state),
    line_number: state.layers.lineNumber.text || '',
    primary_destination: state.layers.mainText.text || '',
    secondary_route: state.layers.subText.text || '',
    auxiliary_text: state.layers.auxText.text || '',
    sign_mode: state.mode === 'petropolis' ? 'petropolis' : 'led',
    preset_id: state.presetId ?? null,
    canvas_width: Math.max(64, Math.round(state.width)),
    canvas_height: Math.max(32, Math.round(state.height)),
    transparent_bg: state.exportBackground === 'transparent',
    state_json: cleanState,
  };
}

export function dbSignToBatchItem(row: DbSignRecord): BatchSignItem {
  let rawState: DbSignRecord['state_json'] = {};
  try {
    if (typeof row?.state_json === 'string') {
      const parsed = JSON.parse(row.state_json);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        rawState = parsed;
      }
    } else if (row?.state_json && typeof row.state_json === 'object' && !Array.isArray(row.state_json)) {
      rawState = row.state_json;
    }
  } catch {
    rawState = {};
  }

  const sanitized = sanitizeSignState({
    ...rawState,
    mode: row?.sign_mode === 'petropolis' ? 'petropolis' : rawState.mode ?? 'led',
    presetId: row?.preset_id ?? rawState.presetId,
    width: row?.canvas_width || rawState.width,
    height: row?.canvas_height || rawState.height,
    exportBackground: row?.transparent_bg ? 'transparent' : rawState.exportBackground ?? 'black',
  });

  if (row?.line_number && !rawState.layers?.lineNumber?.text) {
    sanitized.layers.lineNumber.text = row.line_number;
  }
  if (row?.primary_destination && !rawState.layers?.mainText?.text) {
    sanitized.layers.mainText.text = row.primary_destination;
  }
  if (row?.secondary_route && !rawState.layers?.subText?.text) {
    sanitized.layers.subText.text = row.secondary_route;
  }
  if (row?.auxiliary_text && !rawState.layers?.auxText?.text) {
    sanitized.layers.auxText.text = row.auxiliary_text;
  }

  const parsedUpdated =
    typeof rawState.updatedAt === 'number'
      ? rawState.updatedAt
      : row?.updated_at
        ? Date.parse(row.updated_at) || Date.now()
        : Date.now();

  return {
    id: row?.id || `sign-${Date.now()}`,
    fileName:
      (typeof rawState.fileName === 'string' && rawState.fileName.trim()) ||
      row?.title ||
      buildDefaultSignFilename(sanitized),
    hasCustomFileName:
      rawState.hasCustomFileName !== undefined ? Boolean(rawState.hasCustomFileName) : true,
    state: sanitized,
    updatedAt: parsedUpdated,
  };
}

export function fontOptionToDbRecord(font: FontOption): DbFontRecord {
  const extMatch = font.fileName?.toLowerCase().match(/\.(ttf|otf|woff2?)$/);
  return {
    id: font.id,
    name: font.name,
    font_family: font.family,
    category: font.category,
    source_type: font.sourceType ?? (font.isCustom ? 'upload' : 'google'),
    file_format: font.fileFormat ?? (extMatch ? extMatch[1] : null),
    storage_url: font.storageUrl ?? null,
    is_active: font.isActive !== false,
  };
}

export function loadLocalRevisions(): SignRevisionRecord[] {
  const raw = readJsonArray<SignRevisionRecord>(REVISIONS_STORAGE_KEY);
  return raw
    .filter(
      (r): r is SignRevisionRecord =>
        Boolean(r && typeof r === 'object' && typeof r.id === 'string' && typeof r.sign_id === 'string')
    )
    .map((r) => ({
      ...r,
      label: typeof r.label === 'string' && r.label.trim() ? r.label : 'Edição salva',
      file_name: typeof r.file_name === 'string' ? r.file_name : '',
      state_json: sanitizeSignState(r.state_json),
    }));
}

export function saveLocalRevisions(records: SignRevisionRecord[]): void {
  try {
    const storage = getSafeStorage();
    if (!storage) return;
    storage.setItem(REVISIONS_STORAGE_KEY, JSON.stringify(records));
  } catch {
    try {
      const storage = getSafeStorage();
      if (!storage) return;
      const compacted = records.map((rec) => ({
        ...rec,
        state_json: rec.state_json
          ? {
              ...rec.state_json,
              background: {
                ...rec.state_json.background,
                imageUrl: null,
              },
            }
          : rec.state_json,
      }));
      storage.setItem(REVISIONS_STORAGE_KEY, JSON.stringify(compacted));
    } catch {
      // Ignore storage quota errors silently
    }
  }
}

export function loadDeletedRevisionIds(): string[] {
  return readJsonArray<string>(DELETED_REVISIONS_STORAGE_KEY);
}

export function saveDeletedRevisionIds(ids: string[]): void {
  writeJsonArray(DELETED_REVISIONS_STORAGE_KEY, Array.from(new Set(ids)));
}

export function compactStateForRevision(state: SignState): SignState {
  const compactImageUrl =
    state.background.imageUrl && state.background.imageUrl.length <= 350_000
      ? state.background.imageUrl
      : null;
  const cloned = JSON.parse(JSON.stringify(state)) as SignState;
  return {
    ...cloned,
    background: {
      ...cloned.background,
      imageUrl: compactImageUrl,
    },
  };
}

export function clearLocalUserWorkspaceCache(): void {
  const storage = getSafeStorage();
  if (!storage) return;
  const keys = [
    AUTOSAVE_STORAGE_KEY,
    PROFILES_STORAGE_KEY,
    BATCH_STORAGE_KEY,
    CUSTOM_PRESETS_STORAGE_KEY,
    CUSTOM_FONTS_STORAGE_KEY,
    EXPORT_HISTORY_STORAGE_KEY,
    PENDING_EXPORTS_STORAGE_KEY,
    DELETED_SIGNS_STORAGE_KEY,
    DELETED_PRESETS_STORAGE_KEY,
    DELETED_FONTS_STORAGE_KEY,
    REVISIONS_STORAGE_KEY,
    DELETED_REVISIONS_STORAGE_KEY,
  ];
  for (const key of keys) {
    try {
      storage.removeItem(key);
    } catch {
      // Ignore storage access errors
    }
  }
}


