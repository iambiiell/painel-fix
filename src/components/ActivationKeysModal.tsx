import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  KeyRound,
  Loader2,
  Plus,
  Power,
  RefreshCw,
  X,
} from 'lucide-react';
import { ActivationKeyRecord, GeneratedActivationKey } from '../types/sign';
import {
  createAdminActivationKeys,
  fetchAdminActivationKeys,
  toggleAdminActivationKey,
} from '../utils/apiClient';

interface ActivationKeysModalProps {
  open: boolean;
  onClose: () => void;
}

export function ActivationKeysModal({ open, onClose }: ActivationKeysModalProps) {
  const [keys, setKeys] = useState<ActivationKeyRecord[]>([]);
  const [freshKeys, setFreshKeys] = useState<GeneratedActivationKey[]>([]);
  const [durationDays, setDurationDays] = useState<number>(30);
  const [count, setCount] = useState<number>(1);
  const [planName, setPlanName] = useState<string>('Assinatura Mensal');
  const [isLoading, setIsLoading] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadKeys = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const list = await fetchAdminActivationKeys();
      setKeys(list);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao carregar chaves de ativação.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      void loadKeys();
    } else {
      setFreshKeys([]);
      setError(null);
    }
  }, [open, loadKeys]);

  if (!open) return null;

  const handleCreate = async () => {
    setIsCreating(true);
    setError(null);
    try {
      const created = await createAdminActivationKeys({
        count,
        duration_days: durationDays,
        max_uses: 1,
        plan_name: planName.trim() || 'Assinatura Mensal',
      });
      setFreshKeys((prev) => [...created, ...prev]);
      await loadKeys();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar chave mensal.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleToggle = async (record: ActivationKeyRecord) => {
    setTogglingId(record.id);
    setError(null);
    try {
      const updated = await toggleAdminActivationKey(record.id, !record.is_active);
      setKeys((prev) => prev.map((k) => (k.id === updated.id ? { ...k, ...updated } : k)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao alterar status da chave.');
    } finally {
      setTogglingId(null);
    }
  };

  const handleCopy = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-2xl max-h-[88vh] rounded-xl border border-slate-800 bg-[#0F1522] text-slate-100 shadow-2xl flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 bg-[#0B0F17] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <KeyRound className="w-4 h-4 text-amber-400 shrink-0" />
            <div>
              <h2 className="text-sm font-bold text-slate-100">
                Chaves de Ativação Mensal
              </h2>
              <p className="text-[11px] text-slate-400">
                Gere e controle chaves de assinatura para liberar acesso ao PainelFix
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Create Keys Form */}
          <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-300 mb-1">
                  Plano
                </label>
                <input
                  type="text"
                  value={planName}
                  onChange={(e) => setPlanName(e.target.value)}
                  className="w-full rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-300 mb-1">
                  Duração (dias)
                </label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={durationDays}
                  onChange={(e) =>
                    setDurationDays(Math.max(1, Math.min(365, Number(e.target.value) || 30)))
                  }
                  className="w-full rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-300 mb-1">
                  Quantidade
                </label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={count}
                  onChange={(e) =>
                    setCount(Math.max(1, Math.min(20, Number(e.target.value) || 1)))
                  }
                  className="w-full rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>

            <div className="flex items-center justify-end">
              <button
                type="button"
                disabled={isCreating}
                onClick={() => void handleCreate()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-semibold text-xs cursor-pointer"
              >
                {isCreating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                <span>Gerar chave{count > 1 ? 's' : ''} de assinatura</span>
              </button>
            </div>
          </div>

          {/* Newly generated keys (shown once in plaintext for copying) */}
          {freshKeys.length > 0 && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3.5 space-y-2">
              <p className="text-xs font-semibold text-amber-200">
                Novas chaves geradas (copie agora antes de fechar):
              </p>
              <div className="space-y-1.5">
                {freshKeys.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded bg-slate-950/90 border border-amber-500/30 px-3 py-1.5"
                  >
                    <code className="text-xs font-mono tracking-wider text-amber-300">
                      {item.activationKey}
                    </code>
                    <button
                      type="button"
                      onClick={() => void handleCopy(item.id, item.activationKey)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-200 cursor-pointer"
                    >
                      {copiedId === item.id ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-400" />
                          <span>Copiada</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copiar</span>
                        </>
                      )}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Existing keys table */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-300">
                Chaves emitidas ({keys.length})
              </h3>
              <button
                type="button"
                onClick={() => void loadKeys()}
                disabled={isLoading}
                className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${isLoading ? 'animate-spin' : ''}`} />
                <span>Atualizar</span>
              </button>
            </div>

            {isLoading && keys.length === 0 ? (
              <div className="py-8 flex items-center justify-center text-xs text-slate-400 gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Carregando chaves...</span>
              </div>
            ) : keys.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                Nenhuma chave emitida ainda.
              </p>
            ) : (
              <div className="divide-y divide-slate-800/80 rounded-lg border border-slate-800 overflow-hidden">
                {keys.map((item) => {
                  const used = item.uses_count >= item.max_uses;
                  return (
                    <div
                      key={item.id}
                      className="px-3.5 py-2.5 bg-slate-950/40 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <code className="font-mono text-slate-200">{item.key_hint}</code>
                          <span className="text-[10px] text-slate-400">
                            {item.plan_name} · {item.duration_days}d
                          </span>
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded border ${
                              used
                                ? 'border-slate-700 bg-slate-800 text-slate-300'
                                : item.is_active
                                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                                  : 'border-red-500/30 bg-red-500/10 text-red-300'
                            }`}
                          >
                            {used
                              ? 'Utilizada'
                              : item.is_active
                                ? 'Disponível'
                                : 'Desativada'}
                          </span>
                        </div>
                        {item.redeemed_username && (
                          <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                            Ativada por @{item.redeemed_username}
                            {item.redeemed_email ? ` (${item.redeemed_email})` : ''}
                          </p>
                        )}
                      </div>

                      {!used && (
                        <button
                          type="button"
                          disabled={togglingId === item.id}
                          onClick={() => void handleToggle(item)}
                          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-700 bg-slate-900 hover:bg-slate-800 text-[11px] text-slate-200 cursor-pointer disabled:opacity-50"
                        >
                          <Power className="w-3 h-3" />
                          <span>{item.is_active ? 'Desativar' : 'Reativar'}</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
