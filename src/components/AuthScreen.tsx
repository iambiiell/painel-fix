import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  AtSign,
  CheckCircle2,
  CloudOff,
  CreditCard,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  QrCode,
  RefreshCw,
  Sparkles,
  User,
  UserPlus,
} from 'lucide-react';
import { AuthResponse } from '../types/sign';
import {
  ApiOfflineError,
  ApiSubscriptionExpiredError,
  BillingStatusResponse,
  bootstrapFirstActivationKey,
  completeStripeSignup,
  createStripeCheckout,
  fetchAuthSetupStatus,
  fetchBillingStatus,
  fetchHealth,
  loginAccount,
  registerAccount,
  renewSubscription,
  setForceOfflineMode,
} from '../utils/apiClient';

type AuthTab = 'login' | 'register';

interface AuthScreenProps {
  initialTab?: AuthTab;
  initialNotice?: string | null;
  onAuthenticated: (auth: AuthResponse) => void;
  onContinueLocal: () => void;
}

export function AuthScreen({
  initialTab = 'login',
  initialNotice = null,
  onAuthenticated,
  onContinueLocal,
}: AuthScreenProps) {
  const [tab, setTab] = useState<AuthTab>(initialTab);
  const [identifier, setIdentifier] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [activationKey, setActivationKey] = useState('');
  const [useActivationKeyMode, setUseActivationKeyMode] = useState(false);
  const [renewalKey, setRenewalKey] = useState('');
  const [needsRenewal, setNeedsRenewal] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [needsFirstAdminSetup, setNeedsFirstAdminSetup] = useState(false);
  const [isGeneratingFirstKey, setIsGeneratingFirstKey] = useState(false);

  const [checkoutSessionId, setCheckoutSessionId] = useState<string>('');
  const [billingStatus, setBillingStatus] = useState<BillingStatusResponse | null>(null);
  const [isStartingCheckout, setIsStartingCheckout] = useState(false);
  const [isCheckingBilling, setIsCheckingBilling] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(initialNotice);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [serverOnline, setServerOnline] = useState<boolean | null>(null);

  const applyBillingResult = useCallback(
    (status: BillingStatusResponse, fromCheckoutReturn: boolean) => {
      setBillingStatus(status);
      if (status.sessionId) {
        setCheckoutSessionId(status.sessionId);
      }
      if (status.fullName && !fullName.trim()) {
        setFullName(status.fullName);
      }
      if (status.email && !email.trim()) {
        setEmail(status.email);
      }

      if (status.active) {
        if (status.hasExistingAccount) {
          setTab('login');
          if (status.email) {
            setIdentifier(status.email);
          }
          setNeedsRenewal(false);
          setErrorMessage(null);
          setSuccessMessage(
            'Pagamento confirmado! Sua assinatura mensal foi renovada por 30 dias. Entre com sua senha para acessar.'
          );
        } else {
          setTab('register');
          setErrorMessage(null);
          setSuccessMessage(
            `Pagamento confirmado${
              status.paymentMethod === 'pix'
                ? ' via Pix'
                : status.paymentMethod === 'card'
                  ? ' via Cartão'
                  : ''
            }! Defina seu usuário e senha abaixo para concluir o cadastro.`
          );
        }
      } else if (fromCheckoutReturn) {
        setTab('register');
        setSuccessMessage(null);
        setErrorMessage(null);
      }
    },
    [email, fullName]
  );

  const checkBilling = useCallback(
    async (
      params: { email?: string; sessionId?: string },
      fromCheckoutReturn = false
    ) => {
      if (!params.email && !params.sessionId) return null;
      setIsCheckingBilling(true);
      try {
        const res = await fetchBillingStatus(params);
        applyBillingResult(res, fromCheckoutReturn);
        return res;
      } catch (err) {
        if (fromCheckoutReturn) {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : 'Não foi possível verificar o pagamento no momento.'
          );
        }
        return null;
      } finally {
        setIsCheckingBilling(false);
      }
    },
    [applyBillingResult]
  );

  useEffect(() => {
    let active = true;
    fetchHealth(true)
      .then((h) => {
        if (!active) return;
        const connected = Boolean(h.connected);
        setServerOnline(connected);
        if (connected) {
          fetchAuthSetupStatus()
            .then((status) => {
              if (active) {
                setNeedsFirstAdminSetup(status.needsFirstAdminSetup);
              }
            })
            .catch(() => {});
        }
      })
      .catch(() => {
        if (active) setServerOnline(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Detect return from Stripe Checkout (?checkout=success&session_id=... or ?checkout=cancel)
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const checkout = params.get('checkout');
      const returnedSessionId = (params.get('session_id') ?? '').trim();

      if (!checkout) return;

      const cleanUrl = `${window.location.pathname}${window.location.hash || ''}`;
      window.history.replaceState({}, document.title, cleanUrl);

      if (checkout === 'cancel') {
        setTab('register');
        setSuccessMessage(null);
        setErrorMessage(
          'Pagamento cancelado. Clique em "Pagar com Pix ou Cartão" quando desejar continuar.'
        );
        return;
      }

      if (checkout === 'success' && returnedSessionId) {
        setTab('register');
        setCheckoutSessionId(returnedSessionId);
        void checkBilling({ sessionId: returnedSessionId }, true);
      }
    } catch {
      // Ignore URL parsing issues
    }
  }, [checkBilling]);

  // Poll automatically while awaiting Pix / async confirmation after returning from Stripe
  useEffect(() => {
    if (!checkoutSessionId) return;
    if (billingStatus?.active) return;

    const timer = window.setInterval(() => {
      void checkBilling({ sessionId: checkoutSessionId }, true);
    }, 3500);

    return () => window.clearInterval(timer);
  }, [checkoutSessionId, billingStatus?.active, checkBilling]);

  const switchTab = (next: AuthTab) => {
    setTab(next);
    setErrorMessage(null);
    setSuccessMessage(null);
    setPassword('');
    setShowPassword(false);
    setNeedsRenewal(false);
    setRenewalKey('');
  };

  const handleBootstrapFirstKey = async () => {
    setErrorMessage(null);
    setIsGeneratingFirstKey(true);
    try {
      const generated = await bootstrapFirstActivationKey();
      setUseActivationKeyMode(true);
      setActivationKey(generated);
      setNeedsFirstAdminSetup(false);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Não foi possível gerar a chave inicial de administrador.'
      );
    } finally {
      setIsGeneratingFirstKey(false);
    }
  };

  const handleStartStripeCheckout = async (mode: 'signup' | 'renew') => {
    const cleanName = fullName.trim();
    const cleanEmail = (mode === 'renew' && identifier.includes('@')
      ? identifier
      : email
    )
      .trim()
      .toLowerCase();

    if (mode === 'signup' && cleanName.length < 2) {
      setErrorMessage('Informe seu nome completo antes de ir para o pagamento.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setErrorMessage('Informe um endereço de e-mail válido antes de pagar.');
      return;
    }

    setErrorMessage(null);
    setSuccessMessage(null);
    setIsStartingCheckout(true);
    try {
      const res = await createStripeCheckout({
        email: cleanEmail,
        fullName: cleanName || cleanEmail.split('@')[0],
        mode,
      });
      if (res.sessionId) {
        setCheckoutSessionId(res.sessionId);
      }
      window.location.href = res.url;
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Não foi possível iniciar o pagamento via Stripe.'
      );
      setIsStartingCheckout(false);
    }
  };

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanId = identifier.trim();
    if (!cleanId || !password) {
      setErrorMessage('Preencha seu e-mail ou usuário e sua senha.');
      return;
    }
    if (needsRenewal && !renewalKey.trim()) {
      setErrorMessage('Informe a nova chave de ativação mensal ou pague via Pix/Cartão para renovar.');
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);
    setForceOfflineMode(false);
    try {
      const auth = needsRenewal
        ? await renewSubscription({
            identifier: cleanId,
            password,
            activation_key: renewalKey.trim().toUpperCase(),
          })
        : await loginAccount({
            identifier: cleanId,
            password,
          });
      onAuthenticated(auth);
    } catch (err) {
      if (err instanceof ApiSubscriptionExpiredError) {
        setNeedsRenewal(true);
        setErrorMessage(err.message);
      } else if (err instanceof ApiOfflineError) {
        setServerOnline(false);
        setErrorMessage(
          'Servidor ou banco de dados indisponível no momento. Você pode continuar no modo local.'
        );
      } else {
        setErrorMessage(
          err instanceof Error ? err.message : 'Não foi possível fazer login.'
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const isSubscriptionExemptUser =
    username.trim().toLowerCase() === 'iambiiell';
  const hasConfirmedStripePayment = Boolean(billingStatus?.active);
  const canSubmitWithActivationKey =
    useActivationKeyMode && activationKey.trim().length >= 6;
  const canCompleteRegistration =
    isSubscriptionExemptUser ||
    hasConfirmedStripePayment ||
    canSubmitWithActivationKey;

  const handleRegisterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanName = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanUsername = username.trim().toLowerCase();
    const cleanKey = activationKey.trim().toUpperCase();
    const exemptFromPayment = cleanUsername === 'iambiiell';

    if (cleanName.length < 2) {
      setErrorMessage('Informe seu nome completo (mínimo 2 caracteres).');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setErrorMessage('Informe um endereço de e-mail válido.');
      return;
    }
    if (!/^[a-zA-Z0-9._-]{3,32}$/.test(cleanUsername)) {
      setErrorMessage(
        'O usuário deve ter entre 3 e 32 caracteres (letras, números, ".", "_" ou "-").'
      );
      return;
    }
    if (password.length < 6) {
      setErrorMessage('A senha deve ter pelo menos 6 caracteres.');
      return;
    }

    if (
      !exemptFromPayment &&
      !hasConfirmedStripePayment &&
      !(useActivationKeyMode && cleanKey.length >= 6)
    ) {
      setErrorMessage(
        'Conclua o pagamento via Pix ou Cartão antes de ativar sua conta.'
      );
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);
    setForceOfflineMode(false);
    try {
      const auth =
        useActivationKeyMode && cleanKey.length >= 6 && !exemptFromPayment
          ? await registerAccount({
              full_name: cleanName,
              email: cleanEmail,
              username: cleanUsername,
              password,
              activation_key: cleanKey,
            })
          : await completeStripeSignup({
              fullName: cleanName,
              email: cleanEmail,
              username: cleanUsername,
              password,
              sessionId: checkoutSessionId || billingStatus?.sessionId || undefined,
            });
      onAuthenticated(auth);
    } catch (err) {
      if (err instanceof ApiOfflineError) {
        setServerOnline(false);
        setErrorMessage(
          'Servidor ou banco de dados indisponível no momento. Você pode continuar no modo local.'
        );
      } else {
        setErrorMessage(
          err instanceof Error ? err.message : 'Não foi possível criar a conta.'
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-screen overflow-y-auto bg-[#0B0F17] text-slate-100 flex flex-col justify-between p-4 sm:p-6 relative">
      <div className="pointer-events-none fixed inset-0 opacity-25 bg-[radial-gradient(#f59e0b_0.75px,transparent_0.75px)] [background-size:20px_20px]" />

      <div className="relative z-10 flex-1 flex items-center justify-center py-6">
        <div className="w-full max-w-md rounded-xl border border-slate-800/90 bg-[#0F1522]/95 shadow-2xl overflow-hidden">
          {/* LED Display Brand Header */}
          <div className="px-6 pt-6 pb-5 border-b border-slate-800/80 bg-[#0B0F17]">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold tracking-tight text-slate-100">
                  Painel<span className="text-amber-400">Fix</span>
                </h1>
                <p className="text-xs text-slate-400 mt-0.5">
                  Acesse seus letreiros, fontes e presets de qualquer dispositivo
                </p>
              </div>
              {serverOnline !== null && (
                <div
                  className={`flex items-center gap-1.5 text-[11px] px-2 py-1 rounded border ${
                    serverOnline
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                      : 'border-slate-700 bg-slate-900 text-slate-400'
                  }`}
                >
                  {serverOnline ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <CloudOff className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>{serverOnline ? 'Nuvem ativa' : 'Modo Local'}</span>
                </div>
              )}
            </div>

            {/* Simulated miniature LED strip */}
            <div className="mt-4 rounded-md border border-slate-800 bg-black px-3 py-2 flex items-center justify-between font-mono text-xs tracking-wider">
              <span className="text-amber-400 font-bold">001</span>
              <span className="text-amber-300 truncate mx-3">
                PAINELFIX · CARTÃO OU PIX
              </span>
              <span className="text-[10px] text-amber-500/70">PRO</span>
            </div>
          </div>

          {/* Mode Tabs */}
          <div className="grid grid-cols-2 border-b border-slate-800 bg-[#0D121C]">
            <button
              type="button"
              onClick={() => switchTab('login')}
              className={`py-3 text-xs font-semibold tracking-wide transition-colors cursor-pointer border-b-2 ${
                tab === 'login'
                  ? 'border-amber-400 text-amber-300 bg-slate-900/50'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              Entrar
            </button>
            <button
              type="button"
              onClick={() => switchTab('register')}
              className={`py-3 text-xs font-semibold tracking-wide transition-colors cursor-pointer border-b-2 ${
                tab === 'register'
                  ? 'border-amber-400 text-amber-300 bg-slate-900/50'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              Assinatura e Cadastro
            </button>
          </div>

          {/* Form Body */}
          <div className="p-6 space-y-4">
            {successMessage && (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{successMessage}</span>
              </div>
            )}

            {errorMessage && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200"
              >
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            {tab === 'login' ? (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="login-identifier"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    E-mail ou Usuário
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-identifier"
                      type="text"
                      autoComplete="username"
                      required
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="seu@email.com ou usuario"
                      className="w-full rounded-lg border border-slate-700/90 bg-slate-950/90 pl-9 pr-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Senha
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Sua senha"
                      className="w-full rounded-lg border border-slate-700/90 bg-slate-950/90 pl-9 pr-10 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-200 cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {needsRenewal && (
                  <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-amber-300">
                        Renovar assinatura (30 dias)
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={isStartingCheckout}
                      onClick={() => void handleStartStripeCheckout('renew')}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-semibold text-xs py-2 px-3 transition-colors cursor-pointer"
                    >
                      {isStartingCheckout ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <>
                          <QrCode className="w-3.5 h-3.5" />
                          <CreditCard className="w-3.5 h-3.5" />
                        </>
                      )}
                      <span>Pagar renovação com Pix ou Cartão</span>
                    </button>

                    <div className="pt-1 border-t border-amber-500/20">
                      <label
                        htmlFor="login-renewal-key"
                        className="block text-[11px] font-medium text-amber-200 mb-1"
                      >
                        Ou informe uma chave de ativação mensal
                      </label>
                      <div className="relative">
                        <KeyRound className="w-4 h-4 text-amber-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="login-renewal-key"
                          type="text"
                          value={renewalKey}
                          onChange={(e) => setRenewalKey(e.target.value.toUpperCase())}
                          placeholder="PFX-XXXX-XXXX-XXXX"
                          className="w-full rounded-lg border border-amber-500/50 bg-slate-950 pl-9 pr-3 py-2 text-xs font-mono tracking-wider text-amber-200 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                        />
                      </div>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500 hover:bg-amber-400 active:bg-amber-600 disabled:opacity-60 text-slate-950 font-semibold text-sm py-2.5 px-4 transition-colors cursor-pointer disabled:cursor-wait"
                >
                  {isSubmitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ArrowRight className="w-4 h-4" />
                  )}
                  <span>
                    {isSubmitting
                      ? 'Validando...'
                      : needsRenewal
                        ? 'Renovar com chave e entrar'
                        : 'Entrar no PainelFix'}
                  </span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="space-y-3">
                <div>
                  <label
                    htmlFor="reg-fullname"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Nome completo
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="reg-fullname"
                      type="text"
                      autoComplete="name"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Ex.: João da Silva"
                      className="w-full rounded-lg border border-slate-700/90 bg-slate-950/90 pl-9 pr-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="reg-email"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    E-mail
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="reg-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="voce@exemplo.com"
                      className="w-full rounded-lg border border-slate-700/90 bg-slate-950/90 pl-9 pr-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>

                {/* Step 1: Payment / Access Pass */}
                {isSubscriptionExemptUser ? (
                  <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <div className="text-xs text-emerald-200 leading-relaxed">
                      <span className="font-semibold">Acesso liberado para iambiiell:</span>{' '}
                      não é necessário realizar pagamento de assinatura. Sua conta terá acesso completo ao sistema.
                    </div>
                  </div>
                ) : hasConfirmedStripePayment ? (
                  <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-emerald-200">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>Passe de acesso ativo (30 dias)</span>
                      </div>
                      <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                        {billingStatus?.paymentMethod === 'pix'
                          ? 'Pix pago'
                          : 'Pago'}
                      </span>
                    </div>
                    <p className="text-[11px] text-emerald-200/85">
                      Pagamento confirmado para <span className="font-medium">{billingStatus?.email || email}</span>. Escolha seu usuário e senha abaixo para entrar.
                    </p>
                  </div>
                ) : (
                  <div className="rounded-lg border border-amber-500/35 bg-slate-950/75 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-amber-300">
                        Passe de Acesso Mensal (30 dias)
                      </span>
                      <span className="text-[10px] text-slate-400">
                        Cartão ou Pix (BRL)
                      </span>
                    </div>

                    {checkoutSessionId && billingStatus?.status === 'pending' ? (
                      <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 flex items-center justify-between gap-2 text-xs text-amber-200">
                        <div className="flex items-center gap-2">
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400 shrink-0" />
                          <span>Aguardando confirmação do pagamento (Pix ou Cartão)...</span>
                        </div>
                        <button
                          type="button"
                          disabled={isCheckingBilling}
                          onClick={() =>
                            void checkBilling(
                              {
                                sessionId: checkoutSessionId,
                                email: email.trim().toLowerCase() || undefined,
                              },
                              true
                            )
                          }
                          className="shrink-0 text-[11px] font-semibold underline hover:text-amber-100 cursor-pointer"
                        >
                          Verificar
                        </button>
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        Para liberar a ativação do cadastro, realize o pagamento do passe mensal via Cartão ou Pix.
                      </p>
                    )}

                    <button
                      type="button"
                      disabled={isStartingCheckout}
                      onClick={() => void handleStartStripeCheckout('signup')}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 active:bg-emerald-600 disabled:opacity-60 text-slate-950 font-semibold text-xs py-2.5 px-3 transition-colors cursor-pointer disabled:cursor-wait"
                    >
                      {isStartingCheckout ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <>
                          <QrCode className="w-4 h-4 shrink-0" />
                          <CreditCard className="w-4 h-4 shrink-0" />
                        </>
                      )}
                      <span>
                        {isStartingCheckout
                          ? 'Abrindo Stripe Checkout...'
                          : 'Pagar com Pix ou Cartão'}
                      </span>
                    </button>

                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <button
                        type="button"
                        disabled={isCheckingBilling || !email.trim()}
                        onClick={() =>
                          void checkBilling(
                            { email: email.trim().toLowerCase() },
                            true
                          )
                        }
                        className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-amber-300 disabled:opacity-40 cursor-pointer"
                      >
                        <RefreshCw
                          className={`w-3 h-3 ${isCheckingBilling ? 'animate-spin' : ''}`}
                        />
                        <span>Já paguei — verificar e-mail</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setUseActivationKeyMode((prev) => !prev)}
                        className="text-[11px] text-slate-400 hover:text-slate-200 underline cursor-pointer"
                      >
                        {useActivationKeyMode ? 'Ocultar chave' : 'Usar chave'}
                      </button>
                    </div>

                    {useActivationKeyMode && (
                      <div className="pt-2 border-t border-slate-800 space-y-2">
                        <div className="relative">
                          <KeyRound className="w-4 h-4 text-amber-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            id="reg-activation-key"
                            type="text"
                            autoComplete="off"
                            value={activationKey}
                            onChange={(e) =>
                              setActivationKey(e.target.value.toUpperCase())
                            }
                            placeholder="PFX-XXXX-XXXX-XXXX"
                            className="w-full rounded-lg border border-amber-500/40 bg-slate-900 pl-9 pr-3 py-2 text-xs font-mono tracking-wider text-amber-200 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                          />
                        </div>
                        {needsFirstAdminSetup && (
                          <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-2 flex items-center justify-between gap-2">
                            <p className="text-[11px] text-amber-200/90 leading-snug">
                              Primeiro acesso admin: gerar 1ª chave.
                            </p>
                            <button
                              type="button"
                              onClick={() => void handleBootstrapFirstKey()}
                              disabled={isGeneratingFirstKey}
                              className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-[11px] font-semibold text-amber-200 cursor-pointer"
                            >
                              <Sparkles className="w-3 h-3" />
                              <span>Gerar</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="reg-username"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Usuário
                  </label>
                  <div className="relative">
                    <AtSign className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="reg-username"
                      type="text"
                      autoComplete="username"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="ex.: joao.silva"
                      className="w-full rounded-lg border border-slate-700/90 bg-slate-950/90 pl-9 pr-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    3 a 32 caracteres: letras, números, ponto, underline ou hífen.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="reg-password"
                    className="block text-xs font-medium text-slate-300 mb-1"
                  >
                    Senha
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="reg-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Mínimo 6 caracteres"
                      className="w-full rounded-lg border border-slate-700/90 bg-slate-950/90 pl-9 pr-10 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-200 cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting || !canCompleteRegistration}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500 hover:bg-amber-400 active:bg-amber-600 disabled:opacity-50 text-slate-950 font-semibold text-sm py-2.5 px-4 transition-colors cursor-pointer disabled:cursor-not-allowed mt-1"
                >
                  {isSubmitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <UserPlus className="w-4 h-4" />
                  )}
                  <span>
                    {isSubmitting
                      ? 'Concluindo cadastro...'
                      : isSubscriptionExemptUser
                        ? 'Criar conta com acesso completo'
                        : canCompleteRegistration
                          ? 'Concluir cadastro e entrar'
                          : 'Pague para liberar o cadastro'}
                  </span>
                </button>
              </form>
            )}

            <div className="pt-3 border-t border-slate-800/90 space-y-2.5">
              <button
                type="button"
                onClick={onContinueLocal}
                className={`w-full inline-flex items-center justify-center gap-2 rounded-lg border text-xs font-medium py-2 px-3 transition-colors cursor-pointer ${
                  serverOnline === false
                    ? 'border-amber-500/50 bg-amber-500/10 hover:bg-amber-500/20 text-amber-200'
                    : 'border-slate-700 bg-slate-900/70 hover:bg-slate-800 text-slate-300'
                }`}
              >
                <CloudOff className="w-3.5 h-3.5 text-slate-400" />
                <span>Continuar no modo local (offline)</span>
              </button>
              <p className="text-[11px] text-center text-slate-500 leading-relaxed">
                {serverOnline === false
                  ? 'Sem conexão com a API no momento — o modo local salva seus letreiros e edições diretamente neste navegador.'
                  : 'Com sua assinatura ativa, seus letreiros, fontes, edições e presets sincronizam na nuvem em qualquer dispositivo.'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
