import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  AtSign,
  CheckCircle2,
  CloudOff,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User,
  UserPlus,
} from 'lucide-react';
import { AuthResponse } from '../types/sign';
import {
  ApiOfflineError,
  fetchHealth,
  loginAccount,
  registerAccount,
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
  const [showPassword, setShowPassword] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(initialNotice);
  const [serverOnline, setServerOnline] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    fetchHealth(true)
      .then((h) => {
        if (active) setServerOnline(Boolean(h.connected));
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
  };

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanId = identifier.trim();
    if (!cleanId || !password) {
      setErrorMessage('Preencha seu e-mail ou usuário e sua senha.');
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);
    setForceOfflineMode(false);
    try {
      const auth = await loginAccount({
        identifier: cleanId,
        password,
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

    setErrorMessage(null);
    setIsSubmitting(true);
    setForceOfflineMode(false);
    try {
      const auth = await registerAccount({
        full_name: cleanName,
        email: cleanEmail,
        username: cleanUsername,
        password,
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
                  <span>{serverOnline ? 'Nuvem ativa' : 'Offline'}</span>
                </div>
              )}
            </div>

            {/* Simulated miniature LED strip */}
            <div className="mt-4 rounded-md border border-slate-800 bg-black px-3 py-2 flex items-center justify-between font-mono text-xs tracking-wider">
              <span className="text-amber-400 font-bold">001</span>
              <span className="text-amber-300 truncate mx-3">
                PAINELFIX CLOUD SYNC
              </span>
              <span className="text-[10px] text-amber-500/70">AIVEN</span>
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
                  <span>{isSubmitting ? 'Entrando...' : 'Entrar no PainelFix'}</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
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
                  <p className="text-[11px] text-slate-500 mt-1">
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
                  disabled={isSubmitting}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500 hover:bg-amber-400 active:bg-amber-600 disabled:opacity-60 text-slate-950 font-semibold text-sm py-2.5 px-4 transition-colors cursor-pointer disabled:cursor-wait mt-1"
                >
                  {isSubmitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <UserPlus className="w-4 h-4" />
                  )}
                  <span>
                    {isSubmitting ? 'Criando conta...' : 'Criar conta e entrar'}
                  </span>
                </button>
              </form>
            )}

            <div className="pt-3 border-t border-slate-800/90 space-y-2.5">
              <button
                type="button"
                onClick={onContinueLocal}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-900/70 hover:bg-slate-800 text-slate-300 text-xs font-medium py-2 px-3 transition-colors cursor-pointer"
              >
                <CloudOff className="w-3.5 h-3.5 text-slate-400" />
                <span>Continuar no modo local (offline)</span>
              </button>
              <p className="text-[11px] text-center text-slate-500 leading-relaxed">
                Ao entrar com sua conta, todos os letreiros, edições salvas, fontes e
                presets ficam protegidos na nuvem para acesso em outros dispositivos.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
