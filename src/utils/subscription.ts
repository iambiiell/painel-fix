import { AuthUser } from '../types/sign';

export type SubscriptionHealthState =
  | 'admin'
  | 'up_to_date'
  | 'expiring_soon'
  | 'expired';

export interface SubscriptionSummary {
  state: SubscriptionHealthState;
  badgeLabel: string;
  headline: string;
  detail: string;
  needsRenewal: boolean;
  daysRemaining: number | null;
  expiresAtFormatted: string | null;
  createdAtFormatted: string | null;
}

const EXPIRING_SOON_DAYS = 5;

function formatDatePtBr(value: string | null | undefined, includeTime = true): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    ...(includeTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  });
}

export function getSubscriptionSummary(user: AuthUser): SubscriptionSummary {
  const createdAtFormatted = formatDatePtBr(user.created_at, false);
  const expiresAtFormatted = formatDatePtBr(user.subscription_expires_at, true);

  if (user.is_admin) {
    return {
      state: 'admin',
      badgeLabel: 'Administrador',
      headline: 'Assinatura ativa (Administrador)',
      detail: expiresAtFormatted
        ? `Conta administrativa com acesso liberado. Validade registrada: ${expiresAtFormatted}.`
        : 'Conta administrativa com acesso completo ao PainelFix e gerenciamento de chaves.',
      needsRenewal: false,
      daysRemaining: null,
      expiresAtFormatted,
      createdAtFormatted,
    };
  }

  const statusInactive =
    Boolean(user.subscription_status) && user.subscription_status !== 'active';

  if (!user.subscription_expires_at) {
    if (statusInactive) {
      return {
        state: 'expired',
        badgeLabel: 'Renovar agora',
        headline: 'Você precisa renovar sua assinatura',
        detail:
          'Sua assinatura está inativa no momento. Insira uma nova chave mensal para continuar usando a nuvem.',
        needsRenewal: true,
        daysRemaining: 0,
        expiresAtFormatted: null,
        createdAtFormatted,
      };
    }

    return {
      state: 'up_to_date',
      badgeLabel: 'Em dia',
      headline: 'Sua assinatura está em dia',
      detail: 'Conta ativa sem data de expiração definida.',
      needsRenewal: false,
      daysRemaining: null,
      expiresAtFormatted: null,
      createdAtFormatted,
    };
  }

  const expTime = new Date(user.subscription_expires_at).getTime();
  const msRemaining = expTime - Date.now();
  const daysRemaining = Number.isFinite(msRemaining)
    ? Math.max(0, Math.ceil(msRemaining / (1000 * 60 * 60 * 24)))
    : 0;

  if (statusInactive || !Number.isFinite(msRemaining) || msRemaining <= 0) {
    return {
      state: 'expired',
      badgeLabel: 'Precisa renovar',
      headline: 'Sua assinatura venceu — é necessário renovar',
      detail: expiresAtFormatted
        ? `Sua assinatura mensal expirou em ${expiresAtFormatted}. Informe uma nova chave de ativação abaixo para renovar imediatamente.`
        : 'Sua assinatura mensal expirou. Informe uma nova chave de ativação abaixo para renovar.',
      needsRenewal: true,
      daysRemaining: 0,
      expiresAtFormatted,
      createdAtFormatted,
    };
  }

  if (daysRemaining <= EXPIRING_SOON_DAYS) {
    const hoursRemaining = Math.max(1, Math.ceil(msRemaining / (1000 * 60 * 60)));
    const timeLabel =
      msRemaining < 1000 * 60 * 60 * 24
        ? `menos de ${hoursRemaining} hora${hoursRemaining === 1 ? '' : 's'}`
        : `${daysRemaining} dia${daysRemaining === 1 ? '' : 's'}`;

    return {
      state: 'expiring_soon',
      badgeLabel:
        daysRemaining <= 1 && msRemaining < 1000 * 60 * 60 * 24
          ? 'Vence hoje'
          : `Vence em ${daysRemaining}d`,
      headline: `Atenção: sua assinatura vai vencer em ${timeLabel}`,
      detail: expiresAtFormatted
        ? `Vencimento em ${expiresAtFormatted}. Você já pode inserir uma nova chave abaixo para somar +30 dias antes do bloqueio.`
        : 'Renove com antecedência para não interromper a sincronização na nuvem.',
      needsRenewal: true,
      daysRemaining,
      expiresAtFormatted,
      createdAtFormatted,
    };
  }

  return {
    state: 'up_to_date',
    badgeLabel: `Em dia · ${daysRemaining}d`,
    headline: `Assinatura em dia (${daysRemaining} dias restantes)`,
    detail: expiresAtFormatted
      ? `Seu acesso mensal está ativo e válido até ${expiresAtFormatted}.`
      : 'Seu acesso mensal está ativo e em dia.',
    needsRenewal: false,
    daysRemaining,
    expiresAtFormatted,
    createdAtFormatted,
  };
}
