import {
  AuthResponse,
  AuthUser,
  DbExportRecord,
  DbFontRecord,
  DbPresetRecord,
  DbSignRecord,
  SignRevisionRecord,
} from '../types/sign';

const FORCE_OFFLINE_KEY = 'painelfix_force_offline_v1';

// Strictly in-memory session token (never stored in localStorage/sessionStorage)
let inMemoryAuthToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryAuthToken =
    typeof token === 'string' && token.trim().length > 0 ? token.trim() : null;
}

export function getAuthToken(): string | null {
  return inMemoryAuthToken;
}

export function clearAuthToken(): void {
  inMemoryAuthToken = null;
}

export class ApiOfflineError extends Error {
  readonly offline = true;

  constructor(message = 'Modo local / offline ativo.') {
    super(message);
    this.name = 'ApiOfflineError';
  }
}

export class ApiUnauthorizedError extends Error {
  readonly unauthorized = true;

  constructor(message = 'Autenticação necessária. Faça login novamente.') {
    super(message);
    this.name = 'ApiUnauthorizedError';
  }
}

export interface HealthResponse {
  configured: boolean;
  connected: boolean;
  mode: 'aiven' | 'offline';
  error: string | null;
  timestamp: string;
}

export interface SyncWorkspacePayload {
  signs: DbSignRecord[];
  deletedSignIds: string[];
  presets: DbPresetRecord[];
  fonts: DbFontRecord[];
  pendingExports: DbExportRecord[];
  revisions?: SignRevisionRecord[];
  deletedRevisionIds?: string[];
}

export interface SyncWorkspaceResponse {
  presets: DbPresetRecord[];
  fonts: DbFontRecord[];
  signs: DbSignRecord[];
  exports: DbExportRecord[];
  revisions?: SignRevisionRecord[];
  syncedAt: string;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function isForceOfflineMode(): boolean {
  try {
    return (
      typeof window !== 'undefined' &&
      window.sessionStorage?.getItem(FORCE_OFFLINE_KEY) === '1'
    );
  } catch {
    return false;
  }
}

export function setForceOfflineMode(enabled: boolean): void {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    if (enabled) {
      window.sessionStorage.setItem(FORCE_OFFLINE_KEY, '1');
    } else {
      window.sessionStorage.removeItem(FORCE_OFFLINE_KEY);
    }
  } catch {
    // Ignore storage access errors
  }
}

async function requestJson<T>(
  url: string,
  init?: RequestInit & { skipOfflineGuard?: boolean }
): Promise<T> {
  if (!init?.skipOfflineGuard && isForceOfflineMode()) {
    throw new ApiOfflineError('Modo local ativado.');
  }

  if (typeof fetch !== 'function') {
    throw new ApiOfflineError('Fetch indisponível neste ambiente.');
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 12000);

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...((init?.headers as Record<string, string> | undefined) ?? {}),
    };
    if (inMemoryAuthToken && !headers.Authorization) {
      headers.Authorization = `Bearer ${inMemoryAuthToken}`;
    }

    const response = await fetch(url, {
      ...init,
      headers,
      signal: controller.signal,
    });

    const contentType = response.headers.get('content-type') ?? '';
    const rawText = await response.text().catch(() => '');
    let data: unknown = null;

    if (rawText.trim().length > 0) {
      try {
        data = JSON.parse(rawText);
      } catch {
        // Non-JSON body (e.g., HTML SPA fallback when backend is not running)
        if (!contentType.includes('application/json')) {
          throw new ApiOfflineError('API PainelFix indisponível neste ambiente.');
        }
        data = null;
      }
    }

    const parsedObj = isPlainRecord(data) ? data : {};

    if (response.status === 503 || parsedObj.offline === true) {
      throw new ApiOfflineError(
        typeof parsedObj.error === 'string'
          ? parsedObj.error
          : 'Banco de dados Aiven indisponível no momento.'
      );
    }

    if (response.status === 401) {
      throw new ApiUnauthorizedError(
        typeof parsedObj.error === 'string'
          ? parsedObj.error
          : 'Autenticação necessária. Faça login novamente.'
      );
    }

    if (!response.ok) {
      throw new Error(
        typeof parsedObj.error === 'string'
          ? parsedObj.error
          : `Erro na API (${response.status}).`
      );
    }

    if (!isPlainRecord(data)) {
      throw new ApiOfflineError('Resposta da API inválida; mantendo modo local.');
    }

    return data as T;
  } catch (err) {
    if (err instanceof ApiOfflineError || err instanceof ApiUnauthorizedError) {
      throw err;
    }
    if (
      err instanceof TypeError ||
      (err instanceof DOMException && err.name === 'AbortError')
    ) {
      throw new ApiOfflineError('Sem conexão com o servidor PainelFix.');
    }
    throw err;
  } finally {
    window.clearTimeout(timeout);
  }
}

export async function fetchHealth(skipOfflineGuard = false): Promise<HealthResponse> {
  try {
    const res = await requestJson<Partial<HealthResponse>>('/api/health', {
      skipOfflineGuard,
    });
    return {
      configured: Boolean(res.configured),
      connected: Boolean(res.connected),
      mode: res.connected ? 'aiven' : 'offline',
      error: typeof res.error === 'string' ? res.error : null,
      timestamp:
        typeof res.timestamp === 'string' ? res.timestamp : new Date().toISOString(),
    };
  } catch (err) {
    return {
      configured: false,
      connected: false,
      mode: 'offline',
      error: err instanceof Error ? err.message : 'Modo local / offline ativo.',
      timestamp: new Date().toISOString(),
    };
  }
}

export async function registerAccount(payload: {
  full_name: string;
  email: string;
  username: string;
  password: string;
}): Promise<AuthResponse> {
  const res = await requestJson<Partial<AuthResponse>>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
    skipOfflineGuard: true,
  });
  if (typeof res.token !== 'string' || !isPlainRecord(res.user)) {
    throw new Error('Resposta inválida ao criar conta.');
  }
  const user = res.user as unknown as AuthUser;
  setAuthToken(res.token);
  return { token: res.token, user };
}

export async function loginAccount(payload: {
  identifier: string;
  password: string;
}): Promise<AuthResponse> {
  const res = await requestJson<Partial<AuthResponse>>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
    skipOfflineGuard: true,
  });
  if (typeof res.token !== 'string' || !isPlainRecord(res.user)) {
    throw new Error('Resposta inválida ao autenticar.');
  }
  const user = res.user as unknown as AuthUser;
  setAuthToken(res.token);
  return { token: res.token, user };
}

export async function fetchCurrentUser(): Promise<AuthUser> {
  const res = await requestJson<{ user?: unknown }>('/api/auth/me', {
    skipOfflineGuard: true,
  });
  if (!isPlainRecord(res.user)) {
    throw new ApiUnauthorizedError('Sessão inválida.');
  }
  return res.user as unknown as AuthUser;
}

export async function logoutAccount(): Promise<void> {
  try {
    if (inMemoryAuthToken) {
      await requestJson('/api/auth/logout', {
        method: 'POST',
        skipOfflineGuard: true,
      });
    }
  } finally {
    clearAuthToken();
  }
}

export async function fetchPresets(): Promise<DbPresetRecord[]> {
  try {
    const res = await requestJson<{ presets?: unknown }>('/api/presets');
    return Array.isArray(res.presets) ? (res.presets as DbPresetRecord[]) : [];
  } catch (err) {
    if (err instanceof ApiOfflineError || err instanceof ApiUnauthorizedError) throw err;
    throw new Error(err instanceof Error ? err.message : 'Erro ao listar presets.');
  }
}

export async function upsertPreset(preset: DbPresetRecord): Promise<DbPresetRecord> {
  const res = await requestJson<{ preset?: unknown }>('/api/presets', {
    method: 'POST',
    body: JSON.stringify(preset),
  });
  if (!isPlainRecord(res.preset)) {
    throw new ApiOfflineError('Resposta inválida ao salvar preset.');
  }
  return res.preset as unknown as DbPresetRecord;
}

export async function updatePreset(
  id: string,
  preset: Partial<DbPresetRecord>
): Promise<DbPresetRecord> {
  const res = await requestJson<{ preset?: unknown }>(
    `/api/presets/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      body: JSON.stringify(preset),
    }
  );
  if (!isPlainRecord(res.preset)) {
    throw new ApiOfflineError('Resposta inválida ao atualizar preset.');
  }
  return res.preset as unknown as DbPresetRecord;
}

export async function deletePreset(id: string): Promise<void> {
  await requestJson(`/api/presets/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function fetchFonts(): Promise<DbFontRecord[]> {
  try {
    const res = await requestJson<{ fonts?: unknown }>('/api/fonts');
    return Array.isArray(res.fonts) ? (res.fonts as DbFontRecord[]) : [];
  } catch (err) {
    if (err instanceof ApiOfflineError || err instanceof ApiUnauthorizedError) throw err;
    throw new Error(err instanceof Error ? err.message : 'Erro ao listar fontes.');
  }
}

export async function upsertFont(font: DbFontRecord): Promise<DbFontRecord> {
  const res = await requestJson<{ font?: unknown }>('/api/fonts', {
    method: 'POST',
    body: JSON.stringify(font),
  });
  if (!isPlainRecord(res.font)) {
    throw new ApiOfflineError('Resposta inválida ao salvar fonte.');
  }
  return res.font as unknown as DbFontRecord;
}

export async function deleteFont(id: string): Promise<void> {
  await requestJson(`/api/fonts/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function fetchSigns(): Promise<DbSignRecord[]> {
  try {
    const res = await requestJson<{ signs?: unknown }>('/api/signs');
    return Array.isArray(res.signs) ? (res.signs as DbSignRecord[]) : [];
  } catch (err) {
    if (err instanceof ApiOfflineError || err instanceof ApiUnauthorizedError) throw err;
    throw new Error(err instanceof Error ? err.message : 'Erro ao listar letreiros.');
  }
}

export async function createSign(sign: DbSignRecord): Promise<DbSignRecord> {
  const res = await requestJson<{ sign?: unknown }>('/api/signs', {
    method: 'POST',
    body: JSON.stringify(sign),
  });
  if (!isPlainRecord(res.sign)) {
    throw new ApiOfflineError('Resposta inválida ao criar letreiro.');
  }
  return res.sign as unknown as DbSignRecord;
}

export async function updateSign(
  id: string,
  sign: Partial<DbSignRecord>
): Promise<DbSignRecord> {
  const res = await requestJson<{ sign?: unknown }>(
    `/api/signs/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      body: JSON.stringify(sign),
    }
  );
  if (!isPlainRecord(res.sign)) {
    throw new ApiOfflineError('Resposta inválida ao atualizar letreiro.');
  }
  return res.sign as unknown as DbSignRecord;
}

export async function deleteSign(id: string): Promise<void> {
  await requestJson(`/api/signs/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function fetchExports(): Promise<DbExportRecord[]> {
  try {
    const res = await requestJson<{ exports?: unknown }>('/api/exports');
    return Array.isArray(res.exports) ? (res.exports as DbExportRecord[]) : [];
  } catch (err) {
    if (err instanceof ApiOfflineError || err instanceof ApiUnauthorizedError) throw err;
    throw new Error(err instanceof Error ? err.message : 'Erro ao listar exportações.');
  }
}

export async function createExportRecord(
  record: DbExportRecord
): Promise<DbExportRecord> {
  const res = await requestJson<{ exportRecord?: unknown }>('/api/exports', {
    method: 'POST',
    body: JSON.stringify(record),
  });
  if (!isPlainRecord(res.exportRecord)) {
    throw new ApiOfflineError('Resposta inválida ao registrar exportação.');
  }
  return res.exportRecord as unknown as DbExportRecord;
}

export async function fetchRevisions(signId?: string): Promise<SignRevisionRecord[]> {
  try {
    const qs = signId ? `?sign_id=${encodeURIComponent(signId)}` : '';
    const res = await requestJson<{ revisions?: unknown }>(`/api/revisions${qs}`);
    return Array.isArray(res.revisions) ? (res.revisions as SignRevisionRecord[]) : [];
  } catch (err) {
    if (err instanceof ApiOfflineError || err instanceof ApiUnauthorizedError) throw err;
    throw new Error(err instanceof Error ? err.message : 'Erro ao listar edições salvas.');
  }
}

export async function createRevision(
  revision: SignRevisionRecord
): Promise<SignRevisionRecord> {
  const res = await requestJson<{ revision?: unknown }>('/api/revisions', {
    method: 'POST',
    body: JSON.stringify(revision),
  });
  if (!isPlainRecord(res.revision)) {
    throw new ApiOfflineError('Resposta inválida ao salvar edição.');
  }
  return res.revision as unknown as SignRevisionRecord;
}

export async function deleteRevision(id: string): Promise<void> {
  await requestJson(`/api/revisions/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function syncWorkspace(
  payload: SyncWorkspacePayload
): Promise<SyncWorkspaceResponse> {
  const res = await requestJson<Partial<SyncWorkspaceResponse>>('/api/sync', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return {
    presets: Array.isArray(res.presets) ? res.presets : [],
    fonts: Array.isArray(res.fonts) ? res.fonts : [],
    signs: Array.isArray(res.signs) ? res.signs : [],
    exports: Array.isArray(res.exports) ? res.exports : [],
    revisions: Array.isArray(res.revisions) ? res.revisions : [],
    syncedAt:
      typeof res.syncedAt === 'string' ? res.syncedAt : new Date().toISOString(),
  };
}
