'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import type { SyncProposalWithWrites } from '@/lib/ai/schemas';

export interface PrefillUpdateEventDetail {
  text?: string;
  linkedQuestionId?: string | null;
  questionLabel?: string | null;
  suggestEntity?: string | null;
  suggestName?: string | null;
}

interface LivingUpdateBarProps {
  worldSlug: string;
  onProposalCreated: (proposal: SyncProposalWithWrites) => void;
}

function LivingUpdateUrlSync({
  onApplyPrefill,
}: {
  onApplyPrefill: (detail: PrefillUpdateEventDetail) => void;
}) {
  const searchParams = useSearchParams();
  const lastAppliedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    const questionId = searchParams.get('questionId')?.trim() || null;
    const questionText = searchParams.get('questionText')?.trim() || null;
    const suggestEntity = searchParams.get('suggestEntity')?.trim() || null;
    const suggestName = searchParams.get('suggestName')?.trim() || null;

    if (!questionId && !questionText && !suggestEntity && !suggestName) {
      return;
    }

    const paramKey = `${questionId ?? ''}|${questionText ?? ''}|${suggestEntity ?? ''}|${suggestName ?? ''}`;
    if (lastAppliedKeyRef.current === paramKey) {
      return;
    }
    lastAppliedKeyRef.current = paramKey;

    let text = '';
    if (questionText) {
      text = questionText;
    } else if (suggestName || suggestEntity) {
      const target = suggestName || suggestEntity || '';
      text = `Atualização sobre ${target}: `;
    }

    onApplyPrefill({
      text,
      linkedQuestionId: questionId,
      questionLabel: questionText ?? questionId,
      suggestEntity,
      suggestName,
    });
  }, [searchParams, onApplyPrefill]);

  return null;
}

export function LivingUpdateBar({
  worldSlug,
  onProposalCreated,
}: LivingUpdateBarProps) {
  const [text, setText] = useState('');
  const [linkedQuestionId, setLinkedQuestionId] = useState<string | null>(null);
  const [linkedQuestionLabel, setLinkedQuestionLabel] = useState<string | null>(
    null
  );
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [authRequired, setAuthRequired] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const applyPrefill = useCallback((detail: PrefillUpdateEventDetail) => {
    if (typeof detail.text === 'string' && detail.text.length > 0) {
      setText(detail.text);
    } else if (detail.suggestName || detail.suggestEntity) {
      const target = detail.suggestName || detail.suggestEntity || '';
      setText(`Atualização sobre ${target}: `);
    }

    if (detail.linkedQuestionId !== undefined) {
      setLinkedQuestionId(detail.linkedQuestionId);
      setLinkedQuestionLabel(
        detail.questionLabel ?? detail.linkedQuestionId ?? null
      );
    }

    setError(null);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  }, []);

  useEffect(() => {
    setError(null);
    setAuthRequired(false);
    setLinkedQuestionId(null);
    setLinkedQuestionLabel(null);
  }, [worldSlug]);

  useEffect(() => {
    const handleCustomPrefill = (event: Event) => {
      const custom = event as CustomEvent<PrefillUpdateEventDetail>;
      if (custom.detail) {
        applyPrefill(custom.detail);
      }
    };
    window.addEventListener('alberon:prefill-update', handleCustomPrefill);
    return () => {
      window.removeEventListener('alberon:prefill-update', handleCustomPrefill);
    };
  }, [applyPrefill]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || analyzing) return;

    setAnalyzing(true);
    setError(null);
    setAuthRequired(false);

    try {
      const res = await fetch(
        `/api/worlds/${encodeURIComponent(worldSlug)}/updates/analyze`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: trimmed,
            ...(linkedQuestionId ? { linkedQuestionId } : {}),
          }),
        }
      );

      const data = (await res.json().catch(() => ({}))) as {
        proposal?: SyncProposalWithWrites;
        error?: string;
      };

      if (res.status === 401 || res.status === 403) {
        setAuthRequired(true);
        throw new Error(data.error || 'Autenticação Google necessária');
      }
      if (!res.ok || !data.proposal) {
        throw new Error(
          data.error || `Erro ${res.status} ao analisar atualização`
        );
      }

      setText('');
      setLinkedQuestionId(null);
      setLinkedQuestionLabel(null);
      onProposalCreated(data.proposal);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="border-b border-stone-800/90 bg-stone-900/75 px-4 py-2.5 sm:px-6">
      <Suspense fallback={null}>
        <LivingUpdateUrlSync onApplyPrefill={applyPrefill} />
      </Suspense>

      <div className="mx-auto max-w-[1640px]">
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="flex flex-col gap-2 sm:flex-row sm:items-center"
        >
          <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-stone-700/80 bg-stone-950/90 px-3 py-1.5 focus-within:border-amber-500/80">
            <span className="hidden shrink-0 rounded bg-amber-950/80 px-2 py-0.5 text-[10px] font-bold tracking-wider text-amber-300 uppercase md:inline-block">
              Atualização Viva
            </span>
            <input
              ref={inputRef}
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              disabled={analyzing}
              placeholder="Descreva um novo evento, ajuste de lore, decisão de sessão ou resposta de pendência..."
              aria-label="Atualização viva do mundo"
              className="min-w-0 flex-1 bg-transparent py-1 text-xs text-stone-100 placeholder:text-stone-500 focus:outline-none disabled:opacity-60 sm:text-sm"
            />
            {linkedQuestionId && (
              <span className="flex shrink-0 items-center gap-1 rounded-md border border-indigo-700/60 bg-indigo-950/70 px-2 py-0.5 text-[11px] font-medium text-indigo-200">
                <span className="max-w-[160px] truncate">
                  Pendência: {linkedQuestionLabel ?? linkedQuestionId}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setLinkedQuestionId(null);
                    setLinkedQuestionLabel(null);
                  }}
                  aria-label="Desvincular pendência"
                  className="ml-0.5 text-indigo-300 hover:text-white"
                >
                  ×
                </button>
              </span>
            )}
          </div>

          <button
            type="submit"
            disabled={analyzing || text.trim().length === 0}
            className="shrink-0 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-stone-950 shadow-sm transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {analyzing ? 'Analisando lore...' : 'Analisar e Pré-visualizar'}
          </button>
        </form>

        {error && (
          <div
            role="alert"
            className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-900/60 bg-red-950/50 px-3 py-1.5 text-xs text-red-200"
          >
            <span>{error}</span>
            <div className="flex items-center gap-2">
              {authRequired && (
                <a
                  href="/api/auth/google/login"
                  className="rounded bg-amber-500 px-2 py-0.5 text-[11px] font-semibold text-stone-950 hover:bg-amber-400"
                >
                  Entrar com Google
                </a>
              )}
              <button
                type="button"
                onClick={() => setError(null)}
                className="text-red-300 hover:text-white"
              >
                Fechar
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
