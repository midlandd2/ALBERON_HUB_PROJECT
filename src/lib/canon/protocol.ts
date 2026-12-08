export const CANON_STATUSES = [
  'CONFIRMADO',
  'INFERIDO',
  'TRADIÇÃO',
  'INCERTO',
  'CAMPANHA',
] as const;

export type CanonStatus = (typeof CANON_STATUSES)[number];

export interface CanonStatusMeta {
  key: CanonStatus;
  label: string;
  description: string;
  badgeColor: string;
}

export const CANON_STATUS_META: Record<CanonStatus, CanonStatusMeta> = {
  CONFIRMADO: {
    key: 'CONFIRMADO',
    label: 'Confirmado',
    description:
      'Fato estabelecido explicitamente nos documentos canônicos ativos.',
    badgeColor: '#10b981',
  },
  INFERIDO: {
    key: 'INFERIDO',
    label: 'Inferido',
    description:
      'Conclusão derivada de evidências canônicas sem declaração explícita.',
    badgeColor: '#3b82f6',
  },
  TRADIÇÃO: {
    key: 'TRADIÇÃO',
    label: 'Tradição',
    description:
      'Relato cultural, mito ou crença interna de Alberon; sujeito a viés.',
    badgeColor: '#f59e0b',
  },
  INCERTO: {
    key: 'INCERTO',
    label: 'Incerto',
    description:
      'Lacuna de lore, informação divergente ou ponto ainda não decidido.',
    badgeColor: '#6b7280',
  },
  CAMPANHA: {
    key: 'CAMPANHA',
    label: 'Campanha',
    description:
      'Evento ou detalhe estabelecido em sessão de jogo ou registrado via Hub.',
    badgeColor: '#8b5cf6',
  },
};

export const DEFAULT_CANON_PROTOCOL: CanonStatusMeta[] = CANON_STATUSES.map(
  (status) => CANON_STATUS_META[status]
);

/**
 * Type guard verifying whether a string is a valid CanonStatus.
 */
export function isValidCanonStatus(s: string): s is CanonStatus {
  return (CANON_STATUSES as readonly string[]).includes(s);
}

export type CanonConflictSeverity = 'CONFLICT' | 'WARNING';

/**
 * Classifies conflict severity when an incoming proposal touches an existing canon record.
 * Contradicting or altering a CONFIRMADO record is always a hard CONFLICT; lower tiers produce WARNING.
 */
export function detectCanonSeverity(
  existing: CanonStatus,
  incoming: CanonStatus
): CanonConflictSeverity {
  void incoming;
  if (existing === 'CONFIRMADO') {
    return 'CONFLICT';
  }
  return 'WARNING';
}
