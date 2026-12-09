import React from 'react';
import { AlertTriangle, HardDrive, RefreshCw, RotateCcw, Trash2 } from 'lucide-react';
import { setForceOfflineMode } from '../utils/apiClient';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      error: error instanceof Error ? error : new Error(String(error)),
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[PainelFix ErrorBoundary]', error, info.componentStack);
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleSwitchToLocalMode = () => {
    setForceOfflineMode(true);
    this.setState({ hasError: false, error: null });
  };

  private handleRetry = () => {
    this.setState({ hasError: false, error: null });
  };

  private handleResetLocalCache = () => {
    try {
      const keysToClear: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const key = window.localStorage.key(i);
        if (
          key &&
          (key.startsWith('painelfix_') || key.startsWith('protonbus_sign_'))
        ) {
          keysToClear.push(key);
        }
      }
      for (const k of keysToClear) {
        window.localStorage.removeItem(k);
      }
    } catch {
      // Ignore storage access errors in restricted environments
    }
    setForceOfflineMode(true);
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const message =
      this.state.error?.message?.trim() ||
      'Ocorreu um erro inesperado ao renderizar a interface.';

    return (
      <div className="min-h-screen w-screen bg-[#0B0F17] text-slate-100 flex items-center justify-center p-6">
        <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-[#0F1522] p-6 shadow-2xl space-y-5">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-400 shrink-0">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h1 className="text-base font-bold text-slate-100">
                Ops! O PainelFix encontrou um erro na interface
              </h1>
              <p className="text-xs text-slate-400 leading-relaxed">
                Para evitar uma tela em branco, o aplicativo interrompeu a renderização com segurança. Você pode voltar ao modo local ou recarregar a página.
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-slate-950/90 border border-red-500/30 p-3 space-y-1">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-red-300">
              Detalhes do erro
            </div>
            <p className="text-xs font-mono text-red-200 break-words">
              {message}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={this.handleSwitchToLocalMode}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
            >
              <HardDrive className="w-4 h-4 shrink-0" />
              <span>Voltar ao modo local</span>
            </button>

            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-semibold transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4 shrink-0" />
              <span>Recarregar página</span>
            </button>

            <button
              type="button"
              onClick={this.handleRetry}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 text-xs font-medium transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>Tentar novamente</span>
            </button>
          </div>

          <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-3">
            <span className="text-[11px] text-slate-500">
              Se o erro persistir ao voltar ao modo local:
            </span>
            <button
              type="button"
              onClick={this.handleResetLocalCache}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-red-300 hover:text-red-200 cursor-pointer shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Limpar cache local e reiniciar</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
