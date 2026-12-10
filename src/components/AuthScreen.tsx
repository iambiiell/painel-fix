import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  AtSign,
  CheckCircle2,
  CloudOff,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Sparkles,
  User,
  UserPlus,
} from 'lucide-react';
import { AuthResponse } from '../types/sign';
import {
  ApiOfflineError,
  ApiSubscriptionExpiredError,
  bootstrapFirstActivationKey,
  fetchAuthSetupStatus,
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
  const [renewalKey, setRenewalKey] = useState('');
  const [needsRenewal, setNeedsRenewal] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [needsFirstAdminSetup, setNeedsFirstAdminSetup] = useState(false);
  const [isGeneratingFirstKey, setIsGeneratingFirstKey] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(initialNotice);
  const [serverOnline, setServerOnline] = useState<boolean | null>(null);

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

  const switchTab = (next: AuthTab) => {
    setTab(next);
    setErrorMessage(null);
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

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanId = identifier.trim();
    if (!cleanId || !password) {
      setErrorMessage('Preencha seu e-mail ou usuário e sua senha.');
      return;
    }
    if (needsRenewal && !renewalKey.trim()) {
      setErrorMessage('Informe a nova chave de ativação mensal para renovar.');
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

  const handleRegisterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanName = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanUsername = username.trim().toLowerCase();
    const cleanKey = activationKey.trim().toUpperCase();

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
    if (cleanKey.length < 6) {
      setErrorMessage(
        'Informe uma chave de ativação mensal válida para criar sua conta.'
      );
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);
    setForceOfflineMode(false);
    try {
      const auth = await registerAccount({
        full_name: cleanName,
        email: cleanEmail,
        username: cleanUsername,
        password,
        activation_key: cleanKey,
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
                PAINELFIX ASSINATURA MENSAL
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
              Criar Conta
            </button>
          </div>

          {/* Form Body */}
          <div className="p-6 space-y-4">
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
                  <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 space-y-2">
                    <label
                      htmlFor="login-renewal-key"
                      className="block text-xs font-semibold text-amber-300"
                    >
                      Chave de ativação mensal para renovação
                    </label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-amber-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="login-renewal-key"
                        type="text"
                        required
                        value={renewalKey}
                        onChange={(e) => setRenewalKey(e.target.value.toUpperCase())}
                        placeholder="PFX-XXXX-XXXX-XXXX"
                        className="w-full rounded-lg border border-amber-500/50 bg-slate-950 pl-9 pr-3 py-2 text-sm font-mono tracking-wider text-amber-200 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                      />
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
                        ? 'Renovar assinatura e entrar'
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

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label
                      htmlFor="reg-activation-key"
                      className="block text-xs font-medium text-amber-300"
                    >
                      Chave de ativação (assinatura mensal)
                    </label>
                    <span className="text-[10px] text-slate-400">Validade: 30 dias</span>
                  </div>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-amber-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="reg-activation-key"
                      type="text"
                      autoComplete="off"
                      required
                      value={activationKey}
                      onChange={(e) => setActivationKey(e.target.value.toUpperCase())}
                      placeholder="PFX-XXXX-XXXX-XXXX"
                      className="w-full rounded-lg border border-amber-500/40 bg-slate-950/90 pl-9 pr-3 py-2 text-sm font-mono tracking-wider text-amber-200 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Necessária para liberar o acesso ao sistema mediante assinatura mensal.
                  </p>

                  {needsFirstAdminSetup && (
                    <div className="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/5 p-2.5 flex items-center justify-between gap-2">
                      <p className="text-[11px] text-amber-200/90 leading-snug">
                        Primeiro acesso do administrador: gere sua chave inicial única.
                      </p>
                      <button
                        type="button"
                        onClick={() => void handleBootstrapFirstKey()}
                        disabled={isGeneratingFirstKey}
                        className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-[11px] font-semibold text-amber-200 cursor-pointer disabled:opacity-50"
                      >
                        {isGeneratingFirstKey ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Sparkles className="w-3 h-3" />
                        )}
                        <span>Gerar 1ª chave</span>
                      </button>
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500 hover:bg-amber-400 active:bg-amber-600 disabled:opacity-60 text-slate-950 font-semibold text-sm py-2.5 px-4 transition-colors cursor-pointer disabled:cursor-wait mt-1"
                >
                  {isSubmitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <UserPlus className="w-4 h-4" />
                  )}
                  <span>
                    {isSubmitting ? 'Ativando conta...' : 'Ativar assinatura e criar conta'}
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
                  : 'Com sua assinatura mensal ativa, seus letreiros, fontes, edições e presets sincronizam na nuvem em qualquer dispositivo.'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
