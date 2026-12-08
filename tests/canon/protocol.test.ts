import { describe, it, expect } from 'vitest';
import {
  CANON_STATUSES,
  CANON_STATUS_META,
  isValidCanonStatus,
  detectCanonSeverity,
} from '@/lib/canon/protocol';

describe('Canon Protocol', () => {
  it('defines all 5 canonical statuses and their metadata', () => {
    expect(CANON_STATUSES).toEqual([
      'CONFIRMADO',
      'INFERIDO',
      'TRADIÇÃO',
      'INCERTO',
      'CAMPANHA',
    ]);

    for (const status of CANON_STATUSES) {
      expect(CANON_STATUS_META[status]).toBeDefined();
      expect(CANON_STATUS_META[status].key).toBe(status);
      expect(CANON_STATUS_META[status].label.length).toBeGreaterThan(0);
      expect(CANON_STATUS_META[status].description.length).toBeGreaterThan(0);
      expect(CANON_STATUS_META[status].badgeColor.length).toBeGreaterThan(0);
    }
  });

  it('validates all 5 statuses and rejects unknown strings', () => {
    for (const status of CANON_STATUSES) {
      expect(isValidCanonStatus(status)).toBe(true);
    }

    expect(isValidCanonStatus('')).toBe(false);
    expect(isValidCanonStatus('confirmado')).toBe(false);
    expect(isValidCanonStatus('TRADICAO')).toBe(false);
    expect(isValidCanonStatus('DESCONHECIDO')).toBe(false);
  });

  it('detects CONFLICT when contradicting CONFIRMADO and WARNING otherwise', () => {
    expect(detectCanonSeverity('CONFIRMADO', 'CAMPANHA')).toBe('CONFLICT');
    expect(detectCanonSeverity('CONFIRMADO', 'INFERIDO')).toBe('CONFLICT');
    expect(detectCanonSeverity('CONFIRMADO', 'CONFIRMADO')).toBe('CONFLICT');

    expect(detectCanonSeverity('INFERIDO', 'CONFIRMADO')).toBe('WARNING');
    expect(detectCanonSeverity('TRADIÇÃO', 'CAMPANHA')).toBe('WARNING');
    expect(detectCanonSeverity('INCERTO', 'CONFIRMADO')).toBe('WARNING');
    expect(detectCanonSeverity('CAMPANHA', 'INFERIDO')).toBe('WARNING');
  });
});
