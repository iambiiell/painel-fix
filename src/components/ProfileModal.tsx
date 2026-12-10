import { FormEvent, useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  KeyRound,
  Loader2,
  LogOut,
  QrCode,
  RefreshCw,
  Save,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { AuthUser } from '../types/sign';
import {
  ApiOfflineError,
  ApiUnauthorizedError,
  createStripeCheckout,
  fetchUserProfile,
  renewAuthenticatedSubscription,
  updateUserProfile,
} from '../utils/apiClient';
import { getSubscriptionSummary } from '../utils/subscription';

interface ProfileModalProps {
  open: boolean;
  user: AuthUser | null;
  onClose: () => void;
  onUserUpdated: (user: AuthUser) => void;
  onSessionExpired: (message?: string) => void;
  onOpenActivationKeys: () => void;
  onLogout: () => void;
}

export function ProfileModal({
  open,
  user,
  onClose,
  onUserUpdated,
  onSessionExpired,
  onOpenActivationKeys,
  onLogout,
}: ProfileModalProps) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');

  const [activationKey, setActivationKey] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isRenewing, setIsRenewing] = useState(false);
  const [isStartingStripeRenew, setIsStartingStripeRenew] = useState(false);

  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);
  const [renewError, setRenewError] = useState<string | null>(null);
  const [renewSuccess, setRenewSuccess] = useState<string | null>(null);
  const [offlineWarning, setOfflineWarning] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !user) return;
    setFullName(user.full_name ?? '');
    setEmail(user.email ?? '');
    setUsername(user.username ?? '');
    setProfileError(null);
    setProfileSuccess(null);
    setRenewError(null);
    setRenewSuccess(null);
    setOfflineWarning(null);
    setActivationKey('');
  }, [open, user?.id]);

  useEffect(() => {
    if (!open || !user) return;
    let cancelled = false;
    setIsRefreshing(true);

    void fetchUserProfile()
      .then((freshUser) => {
        if (cancelled) return;
        onUserUpdated(freshUser);
        setFullName(freshUser.full_name ?? '');
        setEmail(freshUser.email ?? '');
        setUsername(freshUser.username ?? '');
        setOfflineWarning(null);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiUnauthorizedError) {
          onSessionExpired(err.message);
        } else if (err instanceof ApiOfflineError) {
          setOfflineWarning(
            'Sem conexão com o servidor no momento. Exibindo os dados salvos da sessão atual.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsRefreshing(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open || !user) return null;

  const summary = getSubscriptionSummary(user);

  const hasProfileChanges =
    fullName.trim() !== (user.full_name ?? '').trim() ||
    email.trim().toLowerCase() !== (user.email ?? '').trim().toLowerCase() ||
    username.trim().toLowerCase() !== (user.username ?? '').trim().toLowerCase();

  const statusStyles = (() => {
    switch (summary.state) {
      case 'expired':
        return {
          card: 'border-red-500/40 bg-red-500/10',
          badge: 'border-red-500/40 bg-red-500/20 text-red-200',
          icon: <AlertCircle className="w-5 h-5 text-red-400 shrink-0" />,
          situationText: 'Vencida · Precisa renovar',
        };
      case 'expiring_soon':
        return {
          card: 'border-amber-500/45 bg-amber-500/10',
          badge: 'border-amber-500/40 bg-amber-500/20 text-amber-200',
          icon: <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />,
          situationText: 'Vai vencer em breve',
        };
      case 'admin':
        return {
          card: 'border-sky-500/35 bg-sky-500/10',
          badge: 'border-sky-500/40 bg-sky-500/20 text-sky-200',
          icon: <ShieldCheck className="w-5 h-5 text-sky-400 shrink-0" />,
          situationText: 'Administrador · Ativo',
        };
      default:
        return {
          card: 'border-emerald-500/35 bg-emerald-500/10',
          badge: 'border-emerald-500/40 bg-emerald-500/20 text-emerald-200',
          icon: <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />,
          situationText: 'Em dia',
        };
    }
  })();

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setProfileSuccess(null);

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedUsername = username.trim().toLowerCase();

    if (trimmedName.length < 2) {
      setProfileError('Informe seu nome completo (mínimo 2 caracteres).');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmedEmail)) {
      setProfileError('Informe um e-mail válido.');
      return;
    }
    if (!/^[a-zA-Z0-9._-]{3,32}$/.test(trimmedUsername)) {
      setProfileError(
        'O usuário deve ter de 3 a 32 caracteres (letras, números, ".", "_" ou "-").'
      );
      return;
    }

    setIsSavingProfile(true);
    try {
      const updated = await updateUserProfile({
        full_name: trimmedName,
        email: trimmedEmail,
        username: trimmedUsername,
      });
      onUserUpdated(updated);
      setFullName(updated.full_name ?? trimmedName);
      setEmail(updated.email ?? trimmedEmail);
      setUsername(updated.username ?? trimmedUsername);
      setProfileSuccess('Cadastro atualizado com sucesso.');
    } catch (err) {
      if (err instanceof ApiUnauthorizedError) {
        onSessionExpired(err.message);
        return;
      }
      setProfileError(
        err instanceof Error ? err.message : 'Não foi possível salvar o cadastro.'
      );
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleRenewSubscription = async (e: FormEvent) => {
    e.preventDefault();
    setRenewError(null);
    setRenewSuccess(null);

    const cleanedKey = activationKey.trim();
    if (!cleanedKey) {
      setRenewError('Informe a chave de ativação mensal para renovar.');
      return;
    }

    setIsRenewing(true);
    try {
      const res = await renewAuthenticatedSubscription(cleanedKey);
      onUserUpdated(res.user);
      setActivationKey('');
      const daysMsg = res.durationDays ? ` (+${res.durationDays} dias)` : '';
      setRenewSuccess(`Assinatura renovada com sucesso${daysMsg}.`);
    } catch (err) {
      if (err instanceof ApiUnauthorizedError) {
        onSessionExpired(err.message);
        return;
      }
      setRenewError(
        err instanceof Error ? err.message : 'Não foi possível validar a chave.'
      );
    } finally {
      setIsRenewing(false);
    }
  };

  const handleStripeRenew = async () => {
    setRenewError(null);
    setRenewSuccess(null);
    setIsStartingStripeRenew(true);
    try {
      const res = await createStripeCheckout({
        email: user.email,
        fullName: user.full_name,
        mode: 'renew',
      });
      window.location.href = res.url;
    } catch (err) {
      setRenewError(
        err instanceof Error
          ? err.message
          : 'Não foi possível iniciar o pagamento via Stripe.'
      );
      setIsStartingStripeRenew(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="painelfix-profile-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[90vh] rounded-xl border border-slate-800 bg-[#0F1522] text-slate-100 shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-slate-800 bg-[#0B0F17] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
              <User className="w-4 h-4 text-amber-400" />
            </div>
            <div className="min-w-0">
              <h2
                id="painelfix-profile-title"
                className="text-sm font-bold text-slate-100 truncate"
              >
                Meu Perfil e Assinatura
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                @{user.username} · {user.email}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isRefreshing && (
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 mr-1">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar perfil"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          {offlineWarning && (
            <div className="flex items-start gap-2 rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-2 text-xs text-slate-300">
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>{offlineWarning}</span>
            </div>
          )}

          {/* Subscription Status */}
          <section className={`rounded-xl border p-4 space-y-3 ${statusStyles.card}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                {statusStyles.icon}
                <div>
                  <h3 className="text-sm font-semibold text-slate-100">
                    {summary.headline}
                  </h3>
                  <p className="text-xs text-slate-300/90 mt-1 leading-relaxed">
                    {summary.detail}
                  </p>
                </div>
              </div>
              <span
                className={`shrink-0 text-[11px] font-semibold px-2.5 py-1 rounded-md border whitespace-nowrap ${statusStyles.badge}`}
              >
                {summary.badgeLabel}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
              <div className="rounded-lg border border-slate-800/80 bg-[#0B0F17]/75 px-3 py-2">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  Situação
                </div>
                <div className="text-xs font-semibold text-slate-100 mt-0.5">
                  {statusStyles.situationText}
                </div>
              </div>

              <div className="rounded-lg border border-slate-800/80 bg-[#0B0F17]/75 px-3 py-2">
                <div className="text-[10px] uppercase tracking-wider text-slate-400 flex items-center gap-1">
                  <CalendarClock className="w-3 h-3 text-slate-400" />
                  <span>Vencimento</span>
                </div>
                <div className="text-xs font-semibold text-slate-100 mt-0.5">
                  {summary.expiresAtFormatted ?? 'Sem expiração'}
                </div>
              </div>

              <div className="rounded-lg border border-slate-800/80 bg-[#0B0F17]/75 px-3 py-2">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  Cadastro desde
                </div>
                <div className="text-xs font-semibold text-slate-100 mt-0.5">
                  {summary.createdAtFormatted ?? '—'}
                </div>
              </div>
            </div>
          </section>

          {/* Renew / Extend Subscription with Activation Key */}
          {!user.is_admin && (
            <section className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-amber-400 shrink-0" />
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                    {summary.needsRenewal
                      ? 'Renovar assinatura agora'
                      : 'Adicionar chave / estender prazo'}
                  </h3>
                </div>
                {summary.daysRemaining !== null && summary.daysRemaining > 0 && (
                  <span className="text-[11px] text-slate-400">
                    Os dias da nova chave são somados ao prazo atual
                  </span>
                )}
              </div>

              {renewError && (
                <div className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <span>{renewError}</span>
                </div>
              )}

              {renewSuccess && (
                <div className="flex items-start gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>{renewSuccess}</span>
                </div>
              )}

              <button
                type="button"
                disabled={isStartingStripeRenew}
                onClick={() => void handleStripeRenew()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-semibold text-xs py-2.5 px-3 transition-colors cursor-pointer disabled:cursor-wait"
              >
                {isStartingStripeRenew ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <QrCode className="w-4 h-4 shrink-0" />
                    <CreditCard className="w-4 h-4 shrink-0" />
                  </>
                )}
                <span>
                  {isStartingStripeRenew
                    ? 'Abrindo Stripe Checkout...'
                    : 'Pagar com Pix ou Cartão (+30 dias)'}
                </span>
              </button>

              <form
                onSubmit={handleRenewSubscription}
                className="flex flex-col sm:flex-row gap-2"
              >
                <input
                  type="text"
                  value={activationKey}
                  onChange={(e) => setActivationKey(e.target.value.toUpperCase())}
                  placeholder="PFX-XXXX-XXXX-XXXX"
                  autoComplete="off"
                  className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-mono tracking-wider text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                />
                <button
                  type="submit"
                  disabled={isRenewing || !activationKey.trim()}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-semibold text-xs transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                >
                  {isRenewing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isRenewing ? 'Validando...' : 'Aplicar chave'}
                  </span>
                </button>
              </form>
            </section>
          )}

          {/* Account Registration Data */}
          <section className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                Dados do seu cadastro
              </h3>
              <span className="text-[11px] text-slate-500 font-mono">
                ID {user.id.slice(0, 12)}
              </span>
            </div>

            {profileError && (
              <div className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span>{profileError}</span>
              </div>
            )}

            {profileSuccess && (
              <div className="flex items-start gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{profileSuccess}</span>
              </div>
            )}

            <form onSubmit={handleSaveProfile} className="space-y-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-300 mb-1">
                  Nome completo
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    E-mail
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    Usuário
                  </label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    required
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end pt-1">
                <button
                  type="submit"
                  disabled={isSavingProfile || !hasProfileChanges}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 border border-slate-700 text-xs font-semibold text-slate-100 transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  {isSavingProfile ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
                  ) : (
                    <Save className="w-3.5 h-3.5 text-amber-400" />
                  )}
                  <span>
                    {isSavingProfile ? 'Salvando...' : 'Salvar alterações'}
                  </span>
                </button>
              </div>
            </form>
          </section>
        </div>

        <div className="px-5 py-3 border-t border-slate-800 bg-[#0B0F17] flex items-center justify-between gap-2">
          <div>
            {user.is_admin && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenActivationKeys();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-medium cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Gerenciar chaves</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-red-500/20 hover:text-red-200 text-slate-300 text-xs font-medium cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sair da conta</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold cursor-pointer"
            >
              Fechar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
