import { describe, it, expect } from 'vitest';
import {
  formatHubEntryBlock,
  parseHubEntries,
  stripKnownHubEntries,
} from '@/lib/docs-sync/hub-entry';
import { computeAba1Diff } from '@/lib/docs-sync/diff';

describe('HUB-ENTRY Anti-Loop Parser & Formatter', () => {
  const uuid1 = '11111111-1111-4111-8111-111111111111';
  const uuid2 = '22222222-2222-4222-8222-222222222222';

  it('formats and parses a canonical HUB-ENTRY block deterministically', () => {
    const formatted = formatHubEntryBlock({
      uuid: uuid1,
      isoTimestamp: '2026-12-08T12:00:00Z',
      canonStatus: 'CAMPANHA',
      title: 'Nova Cidade',
      bodyMarkdown: 'Fundada às margens do Rio Garian.\r\nSem muros ainda.',
    });

    expect(formatted).toContain(
      `### [HUB-ENTRY:${uuid1} | 2026-12-08T12:00:00Z | CAMPANHA] Nova Cidade`
    );
    expect(formatted).toContain('---');

    const parsed = parseHubEntries(formatted);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({
      uuid: uuid1,
      isoTimestamp: '2026-12-08T12:00:00Z',
      canonStatus: 'CAMPANHA',
      title: 'Nova Cidade',
      bodyMarkdown: 'Fundada às margens do Rio Garian.\nSem muros ainda.',
    });
  });

  it('parses HUB-ENTRY blocks even when Google Docs alters CRLF, trailing spaces, and extra blank lines', () => {
    const googleNormalized = [
      '',
      '  ',
      `### [HUB-ENTRY:${uuid1} | 2026-12-08T12:00:00Z | CAMPANHA] Nova Cidade   `,
      '',
      'Fundada na Sessão 8.   ',
      '',
      '---   ',
      '',
      '',
      `### [HUB-ENTRY:${uuid2} | 2026-12-08T13:00:00Z | CONFIRMADO] Tratado de Stonehaven  `,
      'Assinado pelos regentes.',
      '',
      '---',
      '   ',
    ].join('\r\n');

    const parsed = parseHubEntries(googleNormalized);
    expect(parsed).toHaveLength(2);
    expect(parsed[0]).toMatchObject({
      uuid: uuid1,
      canonStatus: 'CAMPANHA',
      title: 'Nova Cidade',
      bodyMarkdown: 'Fundada na Sessão 8.',
    });
    expect(parsed[1]).toMatchObject({
      uuid: uuid2,
      canonStatus: 'CONFIRMADO',
      title: 'Tratado de Stonehaven',
      bodyMarkdown: 'Assinado pelos regentes.',
    });
  });

  it('strips known HUB-ENTRY blocks regardless of Google Docs whitespace drift while preserving unknown blocks and manual notes', () => {
    const tabText = [
      'Notas manuais anteriores do mestre.',
      '',
      `### [HUB-ENTRY:${uuid1} | 2026-12-08T12:00:00Z | CAMPANHA] Nova Cidade   `,
      '',
      'Corpo já aplicado pelo Hub.   ',
      '',
      '---  ',
      '',
      '',
      `### [HUB-ENTRY:${uuid2} | 2026-12-08T13:00:00Z | INFERIDO] Entrada Desconhecida`,
      'Esta entrada ainda não está no audit log.',
      '',
      '---',
      '',
      'Nota adicionada manualmente depois.',
    ].join('\r\n');

    const knownUuids = new Set<string>([uuid1]);
    const result = stripKnownHubEntries(tabText, knownUuids);

    expect(result.ignoredUuids).toEqual([uuid1]);
    expect(result.cleanedText).not.toContain(uuid1);
    expect(result.cleanedText).not.toContain('Corpo já aplicado pelo Hub.');
    expect(result.cleanedText).toContain('Notas manuais anteriores do mestre.');
    expect(result.cleanedText).toContain(uuid2);
    expect(result.cleanedText).toContain(
      'Esta entrada ainda não está no audit log.'
    );
    expect(result.cleanedText).toContain('Nota adicionada manualmente depois.');
  });

  it('returns empty cleanedText when all HUB-ENTRY blocks in Registros do Hub are known', () => {
    const tabText = [
      '',
      `### [HUB-ENTRY:${uuid1} | 2026-12-08T12:00:00Z | CAMPANHA] Nova Cidade  `,
      'Detalhes da cidade.   ',
      '',
      '---   ',
      '   ',
      '',
    ].join('\r\n');

    const result = stripKnownHubEntries(tabText, new Set([uuid1]));
    expect(result.ignoredUuids).toEqual([uuid1]);
    expect(result.cleanedText).toBe('');
  });

  it('handles blocks separated directly by next HUB-ENTRY or EOF without ---', () => {
    const tabText = [
      `### [HUB-ENTRY:${uuid1} | 2026-12-08T12:00:00Z | CAMPANHA] Bloco Um`,
      'Linha 1',
      `### [HUB-ENTRY:${uuid2} | 2026-12-08T12:05:00Z | INCERTO] Bloco Dois`,
      'Linha 2',
    ].join('\n');

    const parsed = parseHubEntries(tabText);
    expect(parsed).toHaveLength(2);
    expect(parsed[0]?.bodyMarkdown).toBe('Linha 1');
    expect(parsed[1]?.bodyMarkdown).toBe('Linha 2');

    const stripped = stripKnownHubEntries(tabText, new Set([uuid1]));
    expect(stripped.ignoredUuids).toEqual([uuid1]);
    expect(stripped.cleanedText).toContain('Bloco Dois');
    expect(stripped.cleanedText).not.toContain('Bloco Um');
  });

  it('sanitizes standalone --- inside bodyMarkdown and strips raw HUB-ENTRY blocks containing internal --- cleanly', () => {
    const formatted = formatHubEntryBlock({
      uuid: uuid1,
      isoTimestamp: '2026-12-08T12:00:00Z',
      canonStatus: 'CAMPANHA',
      title: 'Entrada com Divisor',
      bodyMarkdown: 'Seção 1\n\n---\n\nSeção 2',
    });

    const formattedLines = formatted.trimEnd().split('\n');
    expect(formattedLines.filter((line) => line.trim() === '---')).toHaveLength(
      1
    );
    expect(formatted).toContain('***');

    const strippedFormatted = stripKnownHubEntries(
      formatted,
      new Set([uuid1])
    );
    expect(strippedFormatted.ignoredUuids).toEqual([uuid1]);
    expect(strippedFormatted.cleanedText).toBe('');

    const rawTabWithInternalHr = [
      `### [HUB-ENTRY:${uuid1} | 2026-12-08T12:00:00Z | CAMPANHA] Entrada Legada`,
      'Primeira parte.',
      '---',
      'Segunda parte.',
      '',
      '---',
      '',
      'Nota manual preservada.',
    ].join('\r\n');

    const parsed = parseHubEntries(rawTabWithInternalHr);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]?.bodyMarkdown).toContain('Segunda parte.');

    const strippedRaw = stripKnownHubEntries(
      rawTabWithInternalHr,
      new Set([uuid1])
    );
    expect(strippedRaw.ignoredUuids).toEqual([uuid1]);
    expect(strippedRaw.cleanedText).toBe('Nota manual preservada.');
  });
});

describe('computeAba1Diff', () => {
  it('detects both additions and deletions in Aba 1 prose', () => {
    const previousText = [
      '# Reino de Stonehaven',
      'Capital murada do norte.',
      'Governada pelo Duque Varek.',
      'Aliada de Turnarus.',
    ].join('\n');

    const currentText = [
      '# Reino de Stonehaven',
      'Capital murada do norte.',
      'Aliada de Turnarus.',
      'Agora sob proteção da Ordem do Sol.',
    ].join('\n');

    const diff = computeAba1Diff(previousText, currentText);
    expect(diff.hasChanges).toBe(true);
    expect(diff.removedLines).toEqual(['Governada pelo Duque Varek.']);
    expect(diff.addedLines).toEqual([
      'Agora sob proteção da Ordem do Sol.',
    ]);
    expect(diff.summaryPatch).toContain('- Governada pelo Duque Varek.');
    expect(diff.summaryPatch).toContain(
      '+ Agora sob proteção da Ordem do Sol.'
    );
  });

  it('ignores pure CRLF, trailing spaces, and blank-line formatting differences', () => {
    const previousText = '# Alberon\n\nParágrafo um.\nParágrafo dois.\n';
    const currentText =
      '# Alberon   \r\n\r\n\r\nParágrafo um.  \r\nParágrafo dois.\r\n  \r\n';

    const diff = computeAba1Diff(previousText, currentText);
    expect(diff.hasChanges).toBe(false);
    expect(diff.removedLines).toEqual([]);
    expect(diff.addedLines).toEqual([]);
    expect(diff.summaryPatch).toBe('');
  });

  it('tracks line multiplicity accurately when one of duplicate lines is removed', () => {
    const previousText = 'Item A\nItem A\nItem B';
    const currentText = 'Item A\nItem B';

    const diff = computeAba1Diff(previousText, currentText);
    expect(diff.hasChanges).toBe(true);
    expect(diff.removedLines).toEqual(['Item A']);
    expect(diff.addedLines).toEqual([]);
  });
});
