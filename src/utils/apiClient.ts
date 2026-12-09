import {
  DbExportRecord,
  DbFontRecord,
  DbPresetRecord,
  DbSignRecord,
  SignRevisionRecord,
} from '../types/sign';

export class ApiOfflineError extends Error {
  readonly offline = true;

  constructor(message = 'Modo local / offline ativo.') {
    super(message);
    this.name = 'ApiOfflineError';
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

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 12000);

  try {
    const response = await fetch(url, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
      signal: controller.signal,
    });

    const data = await response.json().catch(() => ({}));

    if (response.status === 503 || (data && data.offline === true)) {
      throw new ApiOfflineError(
        typeof data?.error === 'string'
          ? data.error
          : 'Banco de dados Aiven indisponível no momento.'
      );
    }

    if (!response.ok) {
      throw new Error(
        typeof data?.error === 'string'
          ? data.error
          : `Erro na API (${response.status}).`
      );
    }

    return data as T;
  } catch (err) {
    if (err instanceof ApiOfflineError) {
      throw err;
    }
    if (err instanceof TypeError || (err instanceof DOMException && err.name === 'AbortError')) {
      throw new ApiOfflineError('Sem conexão com o servidor PainelFix.');
    }
    throw err;
  } finally {
    window.clearTimeout(timeout);
  }
}

export function fetchHealth(): Promise<HealthResponse> {
  return requestJson<HealthResponse>('/api/health');
}

export async function fetchPresets(): Promise<DbPresetRecord[]> {
  const res = await requestJson<{ presets: DbPresetRecord[] }>('/api/presets');
  return res.presets ?? [];
}

export async function upsertPreset(preset: DbPresetRecord): Promise<DbPresetRecord> {
  const res = await requestJson<{ preset: DbPresetRecord }>('/api/presets', {
    method: 'POST',
    body: JSON.stringify(preset),
  });
  return res.preset;
}

export async function updatePreset(
  id: string,
  preset: Partial<DbPresetRecord>
): Promise<DbPresetRecord> {
  const res = await requestJson<{ preset: DbPresetRecord }>(
    `/api/presets/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      body: JSON.stringify(preset),
    }
  );
  return res.preset;
}

export async function deletePreset(id: string): Promise<void> {
  await requestJson(`/api/presets/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function fetchFonts(): Promise<DbFontRecord[]> {
  const res = await requestJson<{ fonts: DbFontRecord[] }>('/api/fonts');
  return res.fonts ?? [];
}

export async function upsertFont(font: DbFontRecord): Promise<DbFontRecord> {
  const res = await requestJson<{ font: DbFontRecord }>('/api/fonts', {
    method: 'POST',
    body: JSON.stringify(font),
  });
  return res.font;
}

export async function deleteFont(id: string): Promise<void> {
  await requestJson(`/api/fonts/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function fetchSigns(): Promise<DbSignRecord[]> {
  const res = await requestJson<{ signs: DbSignRecord[] }>('/api/signs');
  return res.signs ?? [];
}

export async function createSign(sign: DbSignRecord): Promise<DbSignRecord> {
  const res = await requestJson<{ sign: DbSignRecord }>('/api/signs', {
    method: 'POST',
    body: JSON.stringify(sign),
  });
  return res.sign;
}

export async function updateSign(
  id: string,
  sign: Partial<DbSignRecord>
): Promise<DbSignRecord> {
  const res = await requestJson<{ sign: DbSignRecord }>(
    `/api/signs/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      body: JSON.stringify(sign),
    }
  );
  return res.sign;
}

export async function deleteSign(id: string): Promise<void> {
  await requestJson(`/api/signs/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function fetchExports(): Promise<DbExportRecord[]> {
  const res = await requestJson<{ exports: DbExportRecord[] }>('/api/exports');
  return res.exports ?? [];
}

export async function createExportRecord(
  record: DbExportRecord
): Promise<DbExportRecord> {
  const res = await requestJson<{ exportRecord: DbExportRecord }>('/api/exports', {
    method: 'POST',
    body: JSON.stringify(record),
  });
  return res.exportRecord;
}

export async function fetchRevisions(signId?: string): Promise<SignRevisionRecord[]> {
  const qs = signId ? `?sign_id=${encodeURIComponent(signId)}` : '';
  const res = await requestJson<{ revisions: SignRevisionRecord[] }>(`/api/revisions${qs}`);
  return res.revisions ?? [];
}

export async function createRevision(
  revision: SignRevisionRecord
): Promise<SignRevisionRecord> {
  const res = await requestJson<{ revision: SignRevisionRecord }>('/api/revisions', {
    method: 'POST',
    body: JSON.stringify(revision),
  });
  return res.revision;
}

export async function deleteRevision(id: string): Promise<void> {
  await requestJson(`/api/revisions/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function syncWorkspace(
  payload: SyncWorkspacePayload
): Promise<SyncWorkspaceResponse> {
  return requestJson<SyncWorkspaceResponse>('/api/sync', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
