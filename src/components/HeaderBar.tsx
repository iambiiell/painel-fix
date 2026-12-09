import {
  AlertCircle,
  CheckCircle2,
  CloudOff,
  Download,
  FolderArchive,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { SyncStatus } from '../types/sign';

interface HeaderBarProps {
  batchCount: number;
  isExportingZip: boolean;
  syncStatus: SyncStatus;
  lastSyncedAt: string | null;
  syncError: string | null;
  onSyncNow: () => void;
  onExportPng: () => void;
  onExportZip: () => void;
}

export function HeaderBar({
  batchCount,
  isExportingZip,
  syncStatus,
  lastSyncedAt,
  syncError,
  onSyncNow,
  onExportPng,
  onExportZip,
}: HeaderBarProps) {
  const formattedSyncTime = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  const statusLabel =
    syncStatus === 'syncing'
      ? 'Salvando...'
      : syncStatus === 'synced'
        ? 'Sincronizado com Aiven'
        : syncStatus === 'error'
          ? 'Falha ao sincronizar'
          : 'Modo Local / Offline';

  const statusTitle =
    syncStatus === 'error' && syncError
      ? syncError
      : formattedSyncTime
        ? `Última sincronização às ${formattedSyncTime}`
        : syncStatus === 'offline'
          ? 'Alterações salvas localmente no navegador'
          : 'Conectado ao Aiven PostgreSQL';

  return (
    <header className="h-14 shrink-0 border-b border-slate-800/90 bg-[#0D121C] px-5 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <h1 className="text-base font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0">
          PainelFix
        </h1>

        <div
          title={statusTitle}
          className="hidden sm:flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full border border-slate-800 bg-slate-900/70 text-[11px] text-slate-300"
        >
          {syncStatus === 'syncing' && (
            <Loader2 className="w-3.5 h-3.5 text-amber-400 animate-spin shrink-0" />
          )}
          {syncStatus === 'synced' && (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          )}
          {syncStatus === 'offline' && (
            <CloudOff className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          )}
          {syncStatus === 'error' && (
            <AlertCircle className="w-3.5 h-3.5 text-red-400 shrink-0" />
          )}
          <span
            className={`whitespace-nowrap ${
              syncStatus === 'synced'
                ? 'text-emerald-300'
                : syncStatus === 'syncing'
                  ? 'text-amber-300'
                  : syncStatus === 'error'
                    ? 'text-red-300'
                    : 'text-slate-400'
            }`}
          >
            {statusLabel}
          </span>
          {formattedSyncTime && syncStatus === 'synced' && (
            <span className="text-[10px] text-slate-500 font-mono tabular-nums">
              {formattedSyncTime}
            </span>
          )}
          <button
            type="button"
            onClick={onSyncNow}
            disabled={syncStatus === 'syncing'}
            title="Sincronizar agora com Aiven PostgreSQL"
            className="ml-0.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-[10px] font-medium text-slate-200 transition-colors cursor-pointer disabled:cursor-wait whitespace-nowrap"
          >
            <RefreshCw
              className={`w-3 h-3 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`}
            />
            <span>Sincronizar agora</span>
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onSyncNow}
          disabled={syncStatus === 'syncing'}
          title={statusTitle}
          aria-label="Sincronizar agora"
          className="sm:hidden inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-medium cursor-pointer disabled:opacity-50"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${
              syncStatus === 'syncing'
                ? 'animate-spin text-amber-400'
                : syncStatus === 'synced'
                  ? 'text-emerald-400'
                  : 'text-slate-400'
            }`}
          />
          <span>Sincronizar</span>
        </button>

        <button
          type="button"
          onClick={onExportPng}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 font-semibold text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-4 h-4 shrink-0 text-amber-400" />
          <span>Exportar PNG</span>
        </button>

        <button
          type="button"
          disabled={isExportingZip}
          onClick={onExportZip}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 active:bg-amber-600 disabled:opacity-60 text-slate-950 font-semibold text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-wait focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
        >
          {isExportingZip ? (
            <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
          ) : (
            <FolderArchive className="w-4 h-4 shrink-0" />
          )}
          <span>
            {isExportingZip
              ? 'Gerando ZIP...'
              : `Baixar ZIP (${batchCount})`}
          </span>
        </button>
      </div>
    </header>
  );
}
